import { apiClient } from "@/lib/api/apiClient.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  googleLoginSchema,
  registerRequestSchema,
  verifyRegistrationSchema,
  resetPasswordSchema,
  signInSchema
} from "@/features/auth/schemas/auth.schema.js";

/**
 * Extracts the standard backend response envelope.
 *
 * @param {object} response Axios response.
 * @returns {object} Backend response data.
 */
function getResponseData(response) {
  return response?.data?.data ?? null;
}

/**
 * Starts a new global Ascendra account registration.
 *
 * The returned challenge must be verified by email before the backend creates
 * the account and starts its session. Registration does not create an
 * organisation membership.
 *
 * @param {object} payload Registration details.
 * @returns {Promise<object>} Email verification challenge.
 */
export async function register(payload) {
  const request = registerRequestSchema.parse(payload);
  const publicDetails = {
    firstName: request.firstName,
    lastName: request.lastName,
    email: request.email,
    phone: request.phone,
    ...(request.captchaToken ? { captchaToken: request.captchaToken } : {})
  };
  const response = await apiClient.post("/auth/register", publicDetails);

  const data = getResponseData(response);

  if (!data?.challengeId || !data?.email) {
    throw new Error("The server returned an invalid registration challenge.");
  }

  return data;
}

/** Verifies a signup code and completes registration using the password entered by the email owner. */
export async function verifyRegistration(payload) {
  const request = verifyRegistrationSchema.parse(payload);
  const response = await apiClient.post("/auth/register/verify", request);
  const session = getResponseData(response);
  if (!session?.user || !session?.accessToken) {
    throw new Error(
      "The server returned an invalid verified-registration response."
    );
  }
  return session;
}

/** Requests a fresh signup code subject to server-enforced resend limits. */
export async function resendRegistrationCode(challengeId) {
  const response = await apiClient.post("/auth/register/resend", {
    challengeId
  });
  return getResponseData(response);
}

let googleChallengeRequest;

/** Gets a server nonce and lets the API set its HTTP-only browser proof. */
export function startGoogleSignIn() {
  googleChallengeRequest ??= apiClient
    .post("/auth/google/challenge")
    .then((response) => {
      const nonce = getResponseData(response)?.nonce;
      if (!/^[a-f0-9]{64}$/.test(nonce ?? "")) {
        throw new Error("Google sign-in could not be started.");
      }
      return nonce;
    })
    .finally(() => {
      googleChallengeRequest = undefined;
    });
  return googleChallengeRequest;
}

/** Exchanges a Google ID token for a session or first-time verification. */
export async function loginWithGoogle({ credential, captchaToken }) {
  const request = googleLoginSchema.parse({
    credential,
    ...(captchaToken ? { captchaToken } : {})
  });
  const response = await apiClient.post("/auth/google", {
    ...request
  });
  const session = getResponseData(response);
  if (session?.verification?.challengeId && session.verification.email) {
    return session;
  }
  if (!session?.user || !session?.accessToken) {
    throw new Error("The server returned an invalid Google sign-in response.");
  }
  return session;
}

/**
 * Authenticates an existing account.
 *
 * The backend sets the refresh token as an HTTP-only cookie and returns
 * the user and access token in the response body.
 *
 * @param {{ email: string, password: string }} credentials Login credentials.
 * @returns {Promise<{ user: object, accessToken: string }>} Session.
 */
export async function login(credentials) {
  const request = signInSchema.parse(credentials);
  const response = await apiClient.post("/auth/login", {
    email: request.email,
    password: request.password,
    ...(request.captchaToken ? { captchaToken: request.captchaToken } : {})
  });

  const session = getResponseData(response);

  if (!session?.user || !session?.accessToken) {
    throw new Error("The server returned an invalid login response.");
  }

  return session;
}

/**
 * Restores an existing session using the HTTP-only refresh cookie.
 *
 * @returns {Promise<{ user: object, accessToken: string }>} Refreshed session.
 */
export async function refreshSession() {
  const response = await apiClient.post("/auth/refresh");

  const session = getResponseData(response);

  if (!session?.user || !session?.accessToken) {
    throw new Error("The server returned an invalid refresh response.");
  }

  return session;
}

/**
 * Revokes the current refresh-token session.
 *
 * @returns {Promise<object | null>} Backend response data.
 */
export async function logout() {
  const response = await apiClient.post("/auth/logout");

  return getResponseData(response);
}

/**
 * Revokes all active sessions belonging to the authenticated account.
 *
 * @returns {Promise<{ revokedSessions: number }>} Revocation result.
 */
export async function logoutAll() {
  const response = await apiClient.post("/auth/logout-all");

  const data = getResponseData(response);

  if (typeof data?.revokedSessions !== "number") {
    throw new Error("The server returned an invalid logout response.");
  }

  return data;
}

/** Lists safe device metadata for this account's currently active sessions. */
export async function listActiveSessions() {
  const response = await apiClient.get("/auth/sessions");
  const data = getResponseData(response);
  if (!Array.isArray(data?.sessions)) {
    throw new Error("The server returned an invalid sessions response.");
  }
  return data.sessions;
}

/** Revokes one other active session owned by the signed-in account. */
export async function revokeSession(sessionId) {
  const response = await apiClient.delete(
    `/auth/sessions/${encodeURIComponent(sessionId)}`
  );
  return getResponseData(response);
}

/**
 * Retrieves the currently authenticated user.
 *
 * @returns {Promise<object>} Current user.
 */
export async function getCurrentUser() {
  const response = await apiClient.get("/auth/me");

  const data = getResponseData(response);

  if (!data?.user) {
    throw new Error("The server returned an invalid user response.");
  }

  return data.user;
}

/**
 * Changes the authenticated user's password.
 *
 * The backend revokes all active sessions after a successful password change.
 *
 * @param {{ currentPassword: string, newPassword: string }} payload Passwords.
 * @returns {Promise<object | null>} Backend response data.
 */
export async function changePassword(payload) {
  const request = changePasswordSchema.parse(payload);
  const response = await apiClient.patch("/auth/change-password", {
    currentPassword: request.currentPassword,
    newPassword: request.newPassword
  });

  return getResponseData(response);
}

/** Sends a short-lived email code before an authenticated password change. */
export async function requestPasswordChangeCode() {
  const response = await apiClient.post("/auth/change-password/code", {});
  return getResponseData(response);
}

/** Opens the backend password-change reauthentication window. */
export async function verifyPasswordChangeCode(code) {
  const response = await apiClient.post("/auth/change-password/verify", {
    code
  });
  return getResponseData(response);
}

/** Sends the current Google-only account a link to set its first password. */
export async function requestPasswordSetup() {
  await apiClient.post("/auth/password/setup");
}

/**
 * Requests a password-reset email.
 *
 * The frontend should not infer whether the account exists from this result.
 *
 * @param {{ email: string }} payload Account email.
 * @returns {Promise<object | null>} Backend response data.
 */
export async function forgotPassword(payload) {
  const request = forgotPasswordSchema.parse(payload);
  const response = await apiClient.post("/auth/forgot-password", {
    email: request.email,
    ...(request.captchaToken ? { captchaToken: request.captchaToken } : {})
  });

  return getResponseData(response);
}

/**
 * Resets a password using a valid password-reset token.
 *
 * @param {{ token: string, newPassword: string }} payload Reset details.
 * @returns {Promise<object | null>} Backend response data.
 */
export async function resetPassword(payload) {
  const request = resetPasswordSchema.parse(payload);
  const response = await apiClient.post("/auth/reset-password", {
    token: request.token,
    newPassword: request.newPassword
  });

  return getResponseData(response);
}
