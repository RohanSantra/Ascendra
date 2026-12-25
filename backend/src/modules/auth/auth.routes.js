/**
 * @file auth.routes.js
 * @module auth/auth.routes.js
 * @description Composes routes and access middleware for account registration, authentication and session renewal.
 */

import { Router } from "express";

import { createRateLimiter } from "../../middleware/index.js";
import validateRequest from "../../middleware/validate.middleware.js";
import { authenticate, requireTrustedOrigin } from "./auth.middleware.js";
import { requireRecaptchaV2 } from "./recaptcha.middleware.js";

import {
    beginRegistrationSchema,
    verifyRegistrationSchema,
    resendRegistrationCodeSchema,
    googleLoginSchema,
    loginSchema,
    changePasswordSchema,
    passwordChangeCodeRequestSchema,
    passwordChangeCodeSchema,
    forgotPasswordSchema,
    resetPasswordSchema
} from "./auth.validation.js";

import {
    registerUser,
    verifyRegistrationUser,
    resendRegistrationCodeUser,
    loginUser,
    loginGoogleUser,
    startGoogleSignIn,
    refreshUserSession,
    logoutUser,
    logoutAllUserSessions,
    listUserSessions,
    revokeUserSession,
    getAuthenticatedUser,
    updateUserPassword,
    sendPasswordChangeCode,
    verifyPasswordChangeCode,
    requestUserPasswordReset,
    requestUserPasswordSetup,
    resetUserPassword
} from "./auth.controller.js";

const router = Router();
const passwordResetRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Too many password-reset requests. Please try again later."
});
const passwordResetVerificationRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many password reset attempts. Please try again later."
});
const loginRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: "Too many sign-in attempts. Please try again later."
});
const googleLoginRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: "Too many Google sign-in attempts. Please try again later."
});
const passwordChangeRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many password change attempts. Please try again later."
});
const registrationRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many registration attempts. Please try again later."
});
const registrationVerificationRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: "Too many verification attempts. Please try again later."
});
const registrationResendRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Too many verification-code requests. Please try again later."
});
const googleChallengeRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: "Too many Google sign-in requests. Please try again later."
});

router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

/**
 * @route POST /api/v1/auth/register
 * @description Registers a new global user account.
 * @access Public
 */
router.post(
    "/register",
    registrationRateLimit,
    requireTrustedOrigin,
    validateRequest(beginRegistrationSchema, { body: true }),
    requireRecaptchaV2,
    registerUser
);

router.post(
    "/register/verify",
    registrationVerificationRateLimit,
    requireTrustedOrigin,
    validateRequest(verifyRegistrationSchema, { body: true }),
    verifyRegistrationUser
);

router.post(
    "/register/resend",
    registrationResendRateLimit,
    requireTrustedOrigin,
    validateRequest(resendRegistrationCodeSchema, { body: true }),
    resendRegistrationCodeUser
);

/**
 * @route POST /api/v1/auth/login
 * @description Authenticates a user.
 * @access Public
 */
router.post(
    "/login",
    loginRateLimit,
    requireTrustedOrigin,
    validateRequest(loginSchema, { body: true }),
    requireRecaptchaV2,
    loginUser
);

router.post(
    "/google/challenge",
    googleChallengeRateLimit,
    requireTrustedOrigin,
    startGoogleSignIn
);

router.post(
    "/google",
    googleLoginRateLimit,
    requireTrustedOrigin,
    validateRequest(googleLoginSchema, { body: true }),
    requireRecaptchaV2,
    loginGoogleUser
);

/**
 * @route POST /api/v1/auth/forgot-password
 * @description Sends a password-reset link when an active account exists.
 * @access Public
 */
router.post(
    "/forgot-password",
    passwordResetRateLimit,
    requireTrustedOrigin,
    validateRequest(forgotPasswordSchema, { body: true }),
    requireRecaptchaV2,
    requestUserPasswordReset
);

/**
 * @route POST /api/v1/auth/reset-password
 * @description Resets a password using a single-use email token.
 * @access Public
 */
router.post(
    "/reset-password",
    passwordResetVerificationRateLimit,
    requireTrustedOrigin,
    validateRequest(resetPasswordSchema, { body: true }),
    resetUserPassword
);

/**
 * @route POST /api/v1/auth/refresh
 * @description Rotates the refresh token.
 * @access Public (refresh cookie required)
 */
router.post("/refresh", requireTrustedOrigin, refreshUserSession);

/**
 * @route POST /api/v1/auth/logout
 * @description Revokes the current session.
 * @access Public (refresh cookie used for revocation)
 */
router.post("/logout", requireTrustedOrigin, logoutUser);

/**
 * @route POST /api/v1/auth/logout-all
 * @description Revokes all sessions for the authenticated user.
 * @access Private
 */
router.post("/logout-all", authenticate, logoutAllUserSessions);

/**
 * @route GET /api/v1/auth/sessions
 * @description Lists active device sessions belonging to the authenticated user.
 * @access Private
 */
router.get("/sessions", authenticate, listUserSessions);

/**
 * @route DELETE /api/v1/auth/sessions/:sessionId
 * @description Revokes one active device session belonging to the authenticated user.
 * @access Private
 */
router.delete("/sessions/:sessionId", authenticate, revokeUserSession);

/**
 * @route GET /api/v1/auth/me
 * @description Retrieves the authenticated user's profile.
 * @access Private
 */
router.get("/me", authenticate, getAuthenticatedUser);

/**
 * @route PATCH /api/v1/auth/change-password
 * @description Changes the authenticated user's password.
 * @access Private
 */
router.post(
    "/change-password/code",
    authenticate,
    passwordChangeRateLimit,
    validateRequest(passwordChangeCodeRequestSchema, { body: true }),
    sendPasswordChangeCode
);

router.post(
    "/change-password/verify",
    authenticate,
    passwordChangeRateLimit,
    validateRequest(passwordChangeCodeSchema, { body: true }),
    verifyPasswordChangeCode
);

router.patch(
    "/change-password",
    authenticate,
    passwordChangeRateLimit,
    validateRequest(changePasswordSchema, { body: true }),
    updateUserPassword
);

router.post(
    "/password/setup",
    requireTrustedOrigin,
    authenticate,
    passwordResetRateLimit,
    requestUserPasswordSetup
);

/**
 * Provides router for this module.
 */
export default router;
