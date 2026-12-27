const knownMessages = {
  ACCOUNT_SUSPENDED:
    "This account is currently unavailable. Contact support if you need help.",
  ACCESS_TOKEN_EXPIRED: "Your session has expired. Sign in again to continue.",
  AUTH_REQUIRED: "Sign in to continue.",
  CAPTCHA_FAILED:
    "The security check is incomplete or expired. Complete it again to continue.",
  CAPTCHA_UNAVAILABLE:
    "The security check is temporarily unavailable. Refresh the challenge and try again.",
  GOOGLE_AUTH_FAILED:
    "Google sign-in could not be verified. Try again or use email sign-in.",
  INVALID_ACCESS_TOKEN: "Your session has expired. Sign in again to continue.",
  INVALID_CREDENTIALS: "The email address or password is incorrect.",
  INVALID_PASSWORD_RESET_TOKEN:
    "This password reset link is invalid or expired. Request a new link.",
  INVALID_REGISTRATION_CODE:
    "That verification code is invalid or expired. Request a new code and try again.",
  INVALID_REFRESH_TOKEN: "Your session has expired. Sign in again to continue.",
  PASSWORD_MISMATCH:
    "Choose a new password that differs from your current one.",
  RATE_LIMIT_EXCEEDED: "Too many attempts. Wait a moment before trying again.",
  REFRESH_TOKEN_EXPIRED: "Your session has expired. Sign in again to continue.",
  SESSION_EXPIRED: "Your session has expired. Sign in again to continue.",
  SESSION_REVOKED: "Your session has ended. Sign in again to continue.",
  UNTRUSTED_ORIGIN:
    "This request could not be verified. Refresh the page and try again.",
  USER_EMAIL_ALREADY_EXISTS:
    "An account with this email may already exist. Try signing in or resetting your password."
};

const fallbackMessages = {
  forgot: "Reset instructions could not be requested. Please try again.",
  google:
    "Google sign-in could not be completed. Try again or use email sign-in.",
  passwordCode: "Unable to send a verification code. Please try again.",
  passwordCodeVerify: "We couldn't verify the code. Check it and try again.",
  passwordChange: "Unable to update your password. Please try again.",
  passwordSetup: "Unable to send a password setup link. Please try again.",
  registration: "We couldn't start registration. Please try again.",
  reset: "This reset link could not be used. Request a new link and try again.",
  signIn: "We couldn't sign you in. Check your details and try again.",
  verification: "We couldn't verify that code. Check it and try again."
};

const unavailableMessages = {
  forgot:
    "Password recovery is temporarily unavailable. Please try again shortly.",
  google:
    "Google sign-in is temporarily unavailable. Try again or use email sign-in.",
  passwordCode:
    "Password verification is temporarily unavailable. Please try again shortly.",
  passwordCodeVerify:
    "Password verification is temporarily unavailable. Please try again shortly.",
  passwordChange:
    "Password updates are temporarily unavailable. Please try again shortly.",
  passwordSetup:
    "Password setup is temporarily unavailable. Please try again shortly.",
  registration:
    "Account registration is temporarily unavailable. Please try again shortly.",
  reset: "Password reset is temporarily unavailable. Please try again shortly.",
  signIn: "Sign-in is temporarily unavailable. Please try again shortly.",
  verification:
    "Account verification is temporarily unavailable. Please try again shortly."
};

/** Returns a safe, concise message for a failed authentication request. */
export function getAuthErrorMessage(error, action = "signIn") {
  const code = error?.code ?? error?.response?.data?.error?.code;
  const status = error?.status ?? error?.response?.status;
  const transportCode = error?.cause?.code ?? error?.code;

  if (code === "INVALID_CREDENTIALS" && action === "passwordChange") {
    return "Your current password is incorrect. Check it and try again.";
  }

  if (Object.hasOwn(knownMessages, code)) return knownMessages[code];

  if (
    transportCode === "ECONNABORTED" ||
    transportCode === "ETIMEDOUT" ||
    status === 408 ||
    status === 504
  ) {
    return "The request timed out. Check your connection and try again.";
  }

  if (
    transportCode === "ERR_NETWORK" ||
    transportCode === "ERR_INTERNET_DISCONNECTED" ||
    error?.message === "Network Error"
  ) {
    return "Unable to reach Ascendra. Check your connection and try again.";
  }

  if (status === 429) {
    return knownMessages.RATE_LIMIT_EXCEEDED;
  }

  if (status >= 500) {
    return (
      (Object.hasOwn(unavailableMessages, action) &&
        unavailableMessages[action]) ??
      "The service is temporarily unavailable. Please try again shortly."
    );
  }

  return (
    (Object.hasOwn(fallbackMessages, action) && fallbackMessages[action]) ??
    fallbackMessages.signIn
  );
}

/** Builds a personalized welcome message without trusting missing profile data. */
export function getAuthWelcomeMessage(user, returning = false) {
  const firstName =
    typeof user?.firstName === "string" ? user.firstName.trim() : "";
  const displayName = firstName || "there";
  return returning
    ? `Welcome back, ${displayName}!`
    : `Welcome, ${displayName}!`;
}
