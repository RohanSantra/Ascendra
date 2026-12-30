/**
 * @file auth.utils.js
 * @module auth/auth.utils.js
 * @description Provides shared identity and token helpers for account registration, authentication and session renewal.
 */

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";

import { env } from "../../config/index.js";

/**
 * @name generateAccessToken
 * @description Generates a short-lived JWT access token for an authenticated session.
 * @param {Object} payload - User and session identifiers.
 * @param {string} payload.userId - Authenticated user's ID.
 * @param {string} payload.sessionId - Associated session ID.
 * @returns {string} Signed access token.
 */
export const generateAccessToken = ({ userId, sessionId }) => {
    return jwt.sign({ sessionId }, env.auth.accessToken.secret, {
        algorithm: "HS256",
        subject: userId,
        expiresIn: env.auth.accessToken.expiresIn,
        issuer: env.app.name,
        audience: "ascendra-client"
    });
};

/**
 * Generates a refresh token associated with a session.
 *
 * @name generateRefreshToken
 * @param {Object} payload - Token payload.
 * @param {string} payload.userId - User identifier.
 * @param {string} payload.sessionId - Session identifier.
 * @returns {string} Signed refresh token.
 */
export const generateRefreshToken = ({ userId, sessionId }) => {
    return jwt.sign(
        {
            sessionId,
            jti: crypto.randomBytes(16).toString("hex")
        },
        env.auth.refreshToken.secret,
        {
            algorithm: "HS256",
            subject: userId,
            expiresIn: env.auth.refreshToken.expiresIn,
            issuer: env.app.name,
            audience: "ascendra-client"
        }
    );
};

/**
 * Verifies an access token.
 *
 * @name verifyAccessToken
 * @param {string} token - Access token.
 * @returns {Object} Decoded token payload.
 */
export const verifyAccessToken = (token) => {
    return jwt.verify(token, env.auth.accessToken.secret, {
        algorithms: ["HS256"],
        issuer: env.app.name,
        audience: "ascendra-client"
    });
};

/**
 * @name verifyRefreshToken
 * @description Verifies a refresh token, optionally allowing an expired token
 * for session revocation during logout.
 * @param {string} token - Refresh JWT.
 * @param {Object} [options] - Verification options.
 * @param {boolean} [options.ignoreExpiration=false] - Whether to ignore expiry.
 * @returns {Object} Verified JWT payload.
 */
export const verifyRefreshToken = (
    token,
    { ignoreExpiration = false } = {}
) => {
    return jwt.verify(token, env.auth.refreshToken.secret, {
        algorithms: ["HS256"],
        issuer: env.app.name,
        audience: "ascendra-client",
        ignoreExpiration
    });
};

/**
 * Creates a SHA-256 hash of a refresh token.
 *
 * @name hashRefreshToken
 * @param {string} token - Raw refresh token.
 * @returns {string} SHA-256 hash.
 */
export const hashRefreshToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};

/**
 * Hashes a user's password.
 *
 * @name hashPassword
 * @param {string} password - Plain-text password.
 * @returns {Promise<string>} Password hash.
 */
export const hashPassword = async (password) => {
    if (Buffer.byteLength(password, "utf8") > 72) {
        throw new Error("Password exceeds bcrypt's 72-byte input limit.");
    }
    return bcrypt.hash(password, env.auth.bcryptSaltRounds);
};

/**
 * Compares a password with its stored hash.
 *
 * @name comparePassword
 * @param {string} password - Submitted password.
 * @param {string} passwordHash - Stored password hash.
 * @returns {Promise<boolean>} Whether the passwords match.
 */
export const comparePassword = async (password, passwordHash) => {
    return bcrypt.compare(password, passwordHash);
};

/**
 * Returns the usable refresh-cookie lifetime, capped at the JWT expiry.
 *
 * @param {string} token Signed refresh token.
 * @param {number} [now] Current time in milliseconds.
 * @returns {number} Cookie/session lifetime in milliseconds.
 */
export const getRefreshTokenMaxAge = (token, now = Date.now()) => {
    const payload = jwt.decode(token);

    if (!Number.isSafeInteger(payload?.exp)) {
        throw new Error("The generated refresh token has no valid expiry.");
    }

    return Math.max(
        0,
        Math.min(env.auth.refreshToken.cookieMaxAge, payload.exp * 1000 - now)
    );
};

/**
 * Returns secure refresh-token cookie options.
 *
 * @name getRefreshCookieOptions
 * @param {string} [refreshToken] Signed refresh token.
 * @returns {Object} Express cookie options.
 */
export const getRefreshCookieOptions = (refreshToken) => {
    const isProduction = env.nodeEnv === "production";
    const sameSite = env.auth.refreshToken.sameSite;

    return {
        httpOnly: true,
        secure: isProduction || sameSite === "none",
        sameSite,
        path: `/api/${env.app.apiVersion}/auth`,
        maxAge: refreshToken
            ? getRefreshTokenMaxAge(refreshToken)
            : env.auth.refreshToken.cookieMaxAge
    };
};

/**
 * Returns the configured refresh-token cookie name.
 *
 * @name getRefreshCookieName
 * @returns {string} Cookie name.
 */
export const getRefreshCookieName = () => {
    return env.auth.refreshToken.cookieName;
};
