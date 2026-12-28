/**
 * @file auth.controller.js
 * @module auth/auth.controller.js
 * @description Handles HTTP requests for account registration, authentication and session renewal.
 */

import {
    login,
    beginRegistration,
    verifyRegistration,
    resendRegistrationCode,
    beginGoogleSignIn,
    loginWithGoogle,
    refreshSession,
    logout,
    logoutAll,
    listActiveSessions,
    revokeSession,
    changePassword,
    requestPasswordChangeCode,
    confirmPasswordChangeCode,
    getCurrentUser,
    requestPasswordReset,
    requestPasswordSetup,
    resetPassword
} from "./auth.service.js";

import { getRefreshCookieName, getRefreshCookieOptions } from "./auth.utils.js";
import { ERROR_CODES, HTTP_STATUS } from "../../core/constants/index.js";
import AppError from "../../core/errors/AppError.js";

import ApiResponse from "../../core/responses/ApiResponse.js";
import { asyncHandler } from "../../core/utils/index.js";

const googleProofCookie = "ascendraGoogleProof";

/**
 * @name setRefreshCookie
 * @description Stores the refresh token in an HTTP-only cookie.
 * @param {Object} res - Express response.
 * @param {string} refreshToken - Refresh token.
 */
const setRefreshCookie = (res, refreshToken) => {
    res.cookie(
        getRefreshCookieName(),
        refreshToken,
        getRefreshCookieOptions(refreshToken)
    );
};

/**
 * @name clearRefreshCookie
 * @description Clears the refresh-token cookie.
 * @param {Object} res - Express response.
 */
const clearRefreshCookie = (res) => {
    const { ...cookieOptions } = getRefreshCookieOptions();

    res.clearCookie(getRefreshCookieName(), cookieOptions);
};

/**
 * @name getRequestMetadata
 * @description Extracts client metadata for session tracking.
 * @param {Object} req - Express request.
 * @returns {Object} Request metadata.
 */
const getRequestMetadata = (req) => ({
    userAgent: req.get("user-agent"),
    ipAddress: req.ip
});

/**
 * @name registerUser
 * @description Registers a new global user account.
 */
export const registerUser = asyncHandler(async (req, res) => {
    const result = await beginRegistration(req.validated.body);

    return ApiResponse.accepted(
        res,
        "If this address can be registered, a verification code has been sent.",
        result
    );
});

/** Confirms the one-time signup code and starts the newly verified session. */
export const verifyRegistrationUser = asyncHandler(async (req, res) => {
    const result = await verifyRegistration(
        req.validated.body,
        getRequestMetadata(req),
        req.cookies?.[googleProofCookie]
    );
    setRefreshCookie(res, result.refreshToken);
    return ApiResponse.created(res, "Email verified and account created.", {
        user: result.user,
        accessToken: result.accessToken
    });
});

/** Resends a signup code subject to per-challenge cooldown and attempt limits. */
export const resendRegistrationCodeUser = asyncHandler(async (req, res) => {
    const result = await resendRegistrationCode(
        req.validated.body.challengeId,
        req.cookies?.[googleProofCookie]
    );
    return ApiResponse.ok(
        res,
        result.sent
            ? "A new verification code has been sent."
            : "Please wait before requesting another verification code.",
        result
    );
});

/**
 * @name loginUser
 * @description Authenticates a user and creates a session.
 */
export const loginUser = asyncHandler(async (req, res) => {
    const { email, password } = req.validated.body;
    const result = await login({ email, password }, getRequestMetadata(req));

    setRefreshCookie(res, result.refreshToken);

    return ApiResponse.ok(res, "Login successful.", {
        user: result.user,
        accessToken: result.accessToken
    });
});

/** Binds the Google nonce to a browser-only cookie before requesting credentials. */
export const startGoogleSignIn = asyncHandler(async (req, res) => {
    const { nonce, proof } = await beginGoogleSignIn(
        req.cookies?.[googleProofCookie]
    );
    res.cookie(googleProofCookie, proof, {
        ...getRefreshCookieOptions(),
        maxAge: 20 * 60_000
    });
    return ApiResponse.ok(res, "Google sign-in ready.", { nonce });
});

/** Returns a verified session or the first-time email verification challenge. */
export const loginGoogleUser = asyncHandler(async (req, res) => {
    const result = await loginWithGoogle(
        req.validated.body.credential,
        req.cookies?.[googleProofCookie],
        getRequestMetadata(req)
    );
    if (result.verification) {
        return ApiResponse.accepted(
            res,
            "Verify your email to finish signing up.",
            result
        );
    }
    setRefreshCookie(res, result.refreshToken);
    return ApiResponse.ok(res, "Google sign-in successful.", {
        user: result.user,
        accessToken: result.accessToken
    });
});

/**
 * @name refreshUserSession
 * @description Rotates the refresh token and issues a new access token.
 */
export const refreshUserSession = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.[getRefreshCookieName()];

    const result = await refreshSession(refreshToken);

    setRefreshCookie(res, result.refreshToken);

    return ApiResponse.ok(res, "Session refreshed.", {
        user: result.user,
        accessToken: result.accessToken
    });
});

/**
 * @name logoutUser
 * @description Revokes the current session and clears its cookie.
 */
export const logoutUser = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.[getRefreshCookieName()];

    await logout(refreshToken);

    clearRefreshCookie(res);

    return ApiResponse.ok(res, "Logout successful.");
});

/**
 * @name logoutAllUserSessions
 * @description Revokes all active sessions belonging to the user.
 */
export const logoutAllUserSessions = asyncHandler(async (req, res) => {
    const revokedSessions = await logoutAll(req.user.userId);

    clearRefreshCookie(res);

    return ApiResponse.ok(res, "All sessions have been revoked.", {
        revokedSessions
    });
});

/**
 * Lists active devices for the authenticated account.
 */
export const listUserSessions = asyncHandler(async (req, res) => {
    const sessions = await listActiveSessions(
        req.user.userId,
        req.user.sessionId
    );

    return ApiResponse.ok(res, "Active sessions retrieved.", { sessions });
});

/**
 * Revokes one active device session belonging to the authenticated account.
 */
export const revokeUserSession = asyncHandler(async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.sessionId)) {
        throw new AppError(
            "The session identifier is invalid.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.INVALID_PARAMETER
        );
    }

    const result = await revokeSession(
        req.user.userId,
        req.params.sessionId,
        req.user.sessionId
    );

    return ApiResponse.ok(res, "Session revoked.", result);
});

/**
 * @name getAuthenticatedUser
 * @description Returns the current authenticated user's profile.
 */
export const getAuthenticatedUser = asyncHandler(async (req, res) => {
    const user = {
        ...(await getCurrentUser(req.user.userId)),
        isDemoSession: req.user.isDemoSession,
        demoRole: req.user.demoRole,
        demoOrganizationId: req.user.demoOrganizationId
    };

    return ApiResponse.ok(res, "User profile retrieved successfully.", {
        user
    });
});

/**
 * @name sendPasswordChangeCode
 * @description Sends an email verification code before a password change.
 */
export const sendPasswordChangeCode = asyncHandler(async (req, res) => {
    const result = await requestPasswordChangeCode(req.user.userId);
    return ApiResponse.ok(
        res,
        "A verification code has been sent to your email.",
        { expiresAt: result.expiresAt }
    );
});

/**
 * @name verifyPasswordChangeCode
 * @description Verifies the email code and authorizes a short password-change window.
 */
export const verifyPasswordChangeCode = asyncHandler(async (req, res) => {
    await confirmPasswordChangeCode(req.user.userId, req.validated.body.code);
    return ApiResponse.ok(
        res,
        "Email verified. You can now change your password."
    );
});

/**
 * @name updateUserPassword
 * @description Changes the authenticated user's password after identity verification.
 */
export const updateUserPassword = asyncHandler(async (req, res) => {
    await changePassword(req.user.userId, req.validated.body);

    clearRefreshCookie(res);

    return ApiResponse.ok(
        res,
        "Password changed successfully. Please log in again."
    );
});

/**
 * Requests a password-reset link for an account.
 */
export const requestUserPasswordReset = asyncHandler(async (req, res) => {
    await requestPasswordReset(req.validated.body.email);

    return ApiResponse.ok(
        res,
        "If an active account matches that email address, a password-reset link will be sent."
    );
});

/** Emails a password setup link only for the signed-in account. */
export const requestUserPasswordSetup = asyncHandler(async (req, res) => {
    await requestPasswordSetup(req.user.userId);
    return ApiResponse.ok(res, "Check your email for the password setup link.");
});

/**
 * Resets a user's password using a single-use email token.
 */
export const resetUserPassword = asyncHandler(async (req, res) => {
    await resetPassword(req.validated.body);
    clearRefreshCookie(res);

    return ApiResponse.ok(
        res,
        "Password reset successfully. Please log in again."
    );
});
