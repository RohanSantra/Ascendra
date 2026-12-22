import { useEffect } from "react";

import { refreshSession } from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { queryClient } from "@/lib/query/queryClient.js";

/**
 * Shared initialization promise.
 *
 * Prevents React Strict Mode's development effect replay from issuing
 * multiple session-restoration requests.
 *
 * @type {Promise<void> | null}
 */
let initializationPromise = null;

/**
 * Clears client-side state when session restoration fails.
 *
 * @returns {void}
 */
function clearInvalidSession() {
  useAuthStore.getState().clearSession();
  useOrganizationStore.getState().clearSelectedOrganization();
  queryClient.clear();
}

/**
 * Restores an existing session from the backend-managed refresh cookie.
 *
 * @returns {Promise<void>}
 */
function initializeAuthSession() {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      useAuthStore.getState().setStatus("initializing");

      try {
        const session = await refreshSession();

        useAuthStore.getState().setSession({
          user: session.user,
          accessToken: session.accessToken
        });
      } catch {
        clearInvalidSession();
      }
    })().finally(() => {
      initializationPromise = null;
    });
  }

  return initializationPromise;
}

/**
 * Restores authentication state when the application starts.
 *
 * Route guards render their loading state until restoration finishes.
 */
export function AuthSessionProvider({ children }) {
  useEffect(() => {
    void initializeAuthSession();
  }, []);

  return children;
}
