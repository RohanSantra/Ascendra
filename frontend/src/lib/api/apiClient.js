import axios from "axios";

import { appConfig } from "@/config/env.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { queryClient } from "@/lib/query/queryClient.js";
import { normalizeApiError } from "./apiError.js";

export const apiClient = axios.create({
  baseURL: appConfig.apiBaseUrl,
  timeout: 20_000,
  withCredentials: true,
  headers: {
    Accept: "application/json"
  }
});

/**
 * Shares one refresh operation between concurrent failed requests.
 *
 * @type {Promise<string> | null}
 */
let refreshPromise = null;

/**
 * Endpoints that must not trigger an automatic refresh retry.
 *
 * @param {string | undefined} url Request URL.
 * @returns {boolean}
 */
function isExcludedAuthEndpoint(url) {
  const path = String(url ?? "").split("?")[0];

  return /\/auth\/(login|register(?:\/(?:resend|verify))?|google(?:\/challenge)?|refresh|forgot-password|reset-password|logout)\/?$/.test(
    path
  );
}

/**
 * Clears all client-side state that is private to the previous session.
 *
 * The backend remains responsible for revoking server-side sessions.
 * Clearing query data prevents cached organization information from
 * being reused after an authentication failure or account switch.
 */
function clearLocalAuthenticationState() {
  useAuthStore.getState().clearSession();
  useOrganizationStore.getState().clearSelectedOrganization();
  queryClient.clear();
}

/**
 * Obtains a new access token using the HTTP-only refresh cookie.
 *
 * A separate Axios request is used to avoid recursively invoking the
 * shared response interceptor.
 *
 * @returns {Promise<string>} Refreshed access token.
 */
async function performTokenRefresh() {
  const response = await axios.post(
    `${appConfig.apiBaseUrl.replace(/\/+$/, "")}/auth/refresh`,
    undefined,
    {
      timeout: 20_000,
      withCredentials: true,
      headers: {
        Accept: "application/json"
      }
    }
  );

  const session = response?.data?.data;

  if (!session?.user || !session?.accessToken) {
    throw new Error("The server returned an invalid refresh response.");
  }

  useAuthStore.getState().setSession({
    user: session.user,
    accessToken: session.accessToken
  });

  return session.accessToken;
}

/**
 * Returns the active refresh operation or starts one.
 *
 * @returns {Promise<string>} Refreshed access token.
 */
function refreshAccessToken() {
  if (!refreshPromise) {
    const locks = globalThis.navigator?.locks;
    const refresh = () =>
      locks?.request
        ? locks.request("ascendra-auth-refresh", performTokenRefresh)
        : performTokenRefresh();

    refreshPromise = refresh()
      .catch((error) => {
        clearLocalAuthenticationState();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

/**
 * Attaches the access token and explicitly supplied organization context.
 *
 * Organization context is deliberately not global. Feature API functions
 * must supply organizationId only for endpoints that require it.
 */
apiClient.interceptors.request.use((config) => {
  const accessToken = useAuthStore.getState().accessToken;

  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  if (config.organizationId) {
    config.headers["X-Organization-Id"] = config.organizationId;
    delete config.organizationId;
  }

  return config;
});

/**
 * Refreshes expired access tokens and retries the original request once.
 *
 * If another request already refreshed the session, the failed request
 * reuses the newer token rather than rotating the refresh cookie again.
 */
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;

    const shouldRefresh =
      error?.response?.status === 401 &&
      error.response.data?.error?.code !== "INVALID_CREDENTIALS" &&
      originalRequest &&
      !originalRequest._retry &&
      !isExcludedAuthEndpoint(originalRequest.url);

    if (!shouldRefresh) {
      return Promise.reject(normalizeApiError(error));
    }

    originalRequest._retry = true;

    const currentToken = useAuthStore.getState().accessToken;
    const sentAuthorization =
      originalRequest.headers?.Authorization ??
      originalRequest.headers?.authorization;

    const sentToken =
      typeof sentAuthorization === "string"
        ? sentAuthorization.replace(/^Bearer\s+/i, "")
        : null;

    try {
      let accessToken = currentToken;

      if (!currentToken || currentToken === sentToken) {
        accessToken = await refreshAccessToken();
      }

      if (!accessToken) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      originalRequest.headers = originalRequest.headers ?? {};
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;

      return apiClient(originalRequest);
    } catch (refreshError) {
      clearLocalAuthenticationState();

      return Promise.reject(normalizeApiError(refreshError));
    }
  }
);
