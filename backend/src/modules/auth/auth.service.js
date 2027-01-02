/**
 * @file auth.service.js
 * @module auth/auth.service.js
 * @description Coordinates business workflows for account registration, authentication and session renewal.
 */

import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import {
    createHash,
    createHmac,
    randomBytes,
    randomInt,
    timingSafeEqual
} from "node:crypto";

import User from "./user.model.js";
import Session from "../sessions/session.model.js";
import { isDemoRoleEnabled } from "../settings/settings.service.js";
import PasswordResetToken from "./passwordResetToken.model.js";
import RegistrationChallenge from "./registrationChallenge.model.js";
import GoogleSignInChallenge from "./googleSignInChallenge.model.js";
import { invalidateDemoCache } from "../demo/demo.cache.js";

import { HTTP_STATUS, ERROR_CODES } from "../../core/constants/index.js";

import AppError from "../../core/errors/AppError.js";
import { logger } from "../../core/utils/logger.js";
import {
    sendPasswordResetEmail,
    sendRegistrationCodeEmail
} from "../../core/utils/email.service.js";

import {
    generateAccessToken,
    generateRefreshToken,
    verifyRefreshToken,
    hashRefreshToken,
    getRefreshTokenMaxAge,
    hashPassword,
    comparePassword
} from "./auth.utils.js";

import env from "../../config/env.js";

const REGISTRATION_CODE_TTL_MS = 10 * 60 * 1000;
const REGISTRATION_RESEND_COOLDOWN_MS = 60 * 1000;
const REGISTRATION_MAX_ATTEMPTS = 5;
const REGISTRATION_MAX_RESENDS = 3;
const PASSWORD_CHANGE_MAX_ATTEMPTS = 5;
const googleOAuthClient = new OAuth2Client(
    env.auth.googleClientId || undefined
);
const validGoogleProof = (value) =>
    typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const googleProofHash = (proof) =>
    createHash("sha256").update(proof).digest("hex");
const matchesRegistrationBrowser = (challenge, proof) =>
    !challenge.googleIdentity ||
    (validGoogleProof(proof) &&
        challenge.googleIdentity.proofHash === googleProofHash(proof));

/**
 * Creates a controlled authentication error.
 *
 * @name createAuthError
 * @param {string} message - Error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError} Authentication error.
 */
const createAuthError = (message, statusCode, code) => {
    return new AppError(message, statusCode, code);
};

/**
 * Verifies that a user account can authenticate.
 *
 * @name assertActiveUser
 * @param {Object} user - User document.
 * @returns {void}
 * @throws {AppError} When the account is unavailable.
 */
const assertActiveUser = (user) => {
    if (!user || user.status !== "active") {
        throw createAuthError(
            "Your account is currently unavailable.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.ACCOUNT_SUSPENDED
        );
    }
};

/**
 * Creates a new authenticated session.
 *
 * @name createAuthenticatedSession
 * @param {Object} user - Authenticated user document.
 * @param {Object} requestMetadata - Request metadata.
 * @param {string} [requestMetadata.userAgent] - Client user agent.
 * @param {string} [requestMetadata.ipAddress] - Client IP address.
 * @param {string} [requestMetadata.device] - Client device description.
 * @param {Object} [mongoSession] - Optional MongoDB session.
 * @returns {Promise<Object>} Session and token pair.
 */
const createAuthenticatedSession = async (
    user,
    requestMetadata = {},
    mongoSession = null,
    sessionOptions = {}
) => {
    const sessionId = new mongoose.Types.ObjectId();

    const refreshToken = generateRefreshToken({
        userId: user._id.toString(),
        sessionId: sessionId.toString()
    });
    const refreshTokenExpiry = new Date(
        Date.now() + getRefreshTokenMaxAge(refreshToken)
    );

    const sessionData = {
        _id: sessionId,
        user: user._id,
        refreshTokenHash: hashRefreshToken(refreshToken),
        userAgent: requestMetadata.userAgent,
        ipAddress: requestMetadata.ipAddress,
        device: requestMetadata.device,
        lastUsedAt: new Date(),
        expiresAt: refreshTokenExpiry,
        isActive: true,
        ...sessionOptions
    };

    const [createdSession] = await Session.create(
        [sessionData],
        mongoSession ? { session: mongoSession } : {}
    );

    return {
        session: createdSession,
        accessToken: generateAccessToken({
            userId: user._id.toString(),
            sessionId
        }),
        refreshToken
    };
};

/** Starts a normal JWT and refresh-cookie session for a validated demo user. */
export const createDemoAuthenticatedSession = async (
    user,
    { role, organizationId = null, currentRefreshToken, ...requestMetadata }
) => {
    if (!(await isDemoRoleEnabled(role))) {
        throw createAuthError(
            "Demo access for this role is currently disabled.",
            HTTP_STATUS.FORBIDDEN,
            "DEMO_ROLE_DISABLED"
        );
    }

    if (
        !user?.demoAccess?.enabled ||
        user.demoAccess.role !== role ||
        (role === "platform_admin" && organizationId) ||
        (role !== "platform_admin" &&
            String(user.demoAccess.organization) !== String(organizationId))
    ) {
        throw createAuthError(
            "This demo account is unavailable.",
            HTTP_STATUS.FORBIDDEN,
            "DEMO_ACCOUNT_UNAVAILABLE"
        );
    }

    let previousSession = null;
    if (currentRefreshToken) {
        let claims;
        try {
            claims = verifyRefreshToken(currentRefreshToken, {
                ignoreExpiration: true
            });
        } catch {
            throw createAuthError(
                "Your current session could not be verified. Sign out and try again.",
                HTTP_STATUS.CONFLICT,
                "DEMO_SIGN_OUT_REQUIRED"
            );
        }
        previousSession = await Session.findOne({
            _id: claims.sessionId,
            user: claims.sub,
            isActive: true,
            revokedAt: null,
            refreshTokenHash: hashRefreshToken(currentRefreshToken)
        });
        if (!previousSession?.isDemoSession) {
            throw createAuthError(
                "Sign out of your account before opening a demo workspace.",
                HTTP_STATUS.CONFLICT,
                "DEMO_SIGN_OUT_REQUIRED"
            );
        }
    }

    user.lastLoginAt = new Date();
    await user.save();
    const authentication = await createAuthenticatedSession(
        user,
        requestMetadata,
        null,
        {
            isDemoSession: true,
            demoRole: role,
            demoOrganization: organizationId
        }
    );

    if (previousSession) {
        const replacement = await Session.updateOne(
            {
                _id: previousSession._id,
                refreshTokenHash: hashRefreshToken(currentRefreshToken),
                isActive: true,
                revokedAt: null
            },
            {
                $set: {
                    isActive: false,
                    revokedAt: new Date(),
                    revokedReason: "logout"
                }
            }
        );
        if (replacement.modifiedCount !== 1) {
            await logout(authentication.refreshToken);
            throw createAuthError(
                "Your demo session changed while switching accounts. Please try again.",
                HTTP_STATUS.CONFLICT,
                "DEMO_SWITCH_CONFLICT"
            );
        }
    }

    return {
        user: {
            ...serializeUser(user),
            isDemoSession: true,
            demoRole: role,
            demoOrganizationId: organizationId
        },
        accessToken: authentication.accessToken,
        refreshToken: authentication.refreshToken
    };
};

/**
 * Returns safe public user details.
 *
 * @name serializeUser
 * @param {Object} user - User document.
 * @returns {Object} Public user information.
 */
const serializeUser = (user) => {
    return {
        id: user._id.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone ?? null,
        hasPassword: Boolean(user.passwordHash),
        emailVerified: Boolean(user.emailVerifiedAt),
        profileImage: user.profileImage
            ? {
                  storageProvider: user.profileImage.storageProvider,
                  originalName: user.profileImage.originalName,
                  mimeType: user.profileImage.mimeType,
                  size: user.profileImage.size,
                  uploadedAt: user.profileImage.uploadedAt
              }
            : null,
        status: user.status,
        platformRole: user.platformRole,
        platformPermissions: user.platformPermissions ?? []
    };
};

const registrationCodeHash = (challengeId, code) =>
    createHmac("sha256", env.auth.otpSecret)
        .update(`signup-email:${challengeId}:${code}`)
        .digest("hex");

const registrationCodeMatches = (storedHash, candidateHash) => {
    if (!/^[a-f0-9]{64}$/i.test(storedHash ?? "")) return false;
    return timingSafeEqual(
        Buffer.from(storedHash, "hex"),
        Buffer.from(candidateHash, "hex")
    );
};

const invalidRegistrationCode = () =>
    createAuthError(
        "This verification code is invalid or expired. Request a new code and try again.",
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.INVALID_REGISTRATION_CODE
    );

const registrationChallengeResponse = (challenge, email) => ({
    challengeId: challenge.challengeId,
    email,
    expiresAt: challenge.expiresAt,
    resendAllowedAt: challenge.resendAllowedAt
});

const presentRegistrationChallenge = (
    challenge,
    email,
    googleIdentity = null
) => {
    if (
        (challenge.googleIdentity?.subject ?? null) !==
            (googleIdentity?.subject ?? null) ||
        (challenge.googleIdentity?.proofHash ?? null) !==
            (googleIdentity?.proofHash ?? null) ||
        challenge.attempts >= REGISTRATION_MAX_ATTEMPTS
    ) {
        throw createAuthError(
            "A registration is already pending. Use the original sign-up method or wait for the code to expire.",
            HTTP_STATUS.TOO_MANY_REQUESTS,
            ERROR_CODES.RATE_LIMIT_EXCEEDED
        );
    }
    return registrationChallengeResponse(challenge, email);
};

const issueDecoyRegistrationChallenge = async (
    email,
    existingChallenge,
    now
) => {
    if (existingChallenge?.isDecoy && existingChallenge.expiresAt > now) {
        if (existingChallenge.attempts >= REGISTRATION_MAX_ATTEMPTS) {
            throw createAuthError(
                "A registration is already pending. Use the original sign-up method or wait for the code to expire.",
                HTTP_STATUS.TOO_MANY_REQUESTS,
                ERROR_CODES.RATE_LIMIT_EXCEEDED
            );
        }
        return registrationChallengeResponse(existingChallenge, email);
    }

    const challengeId = randomBytes(32).toString("hex");
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = new Date(now.getTime() + REGISTRATION_CODE_TTL_MS);
    const challengeValues = {
        email,
        challengeId,
        googleIdentity: null,
        isDecoy: true,
        codeHash: registrationCodeHash(challengeId, code),
        attempts: 0,
        resendCount: 0,
        resendAllowedAt: new Date(
            now.getTime() + REGISTRATION_RESEND_COOLDOWN_MS
        ),
        expiresAt
    };

    let challenge;
    try {
        if (existingChallenge) {
            challenge = await RegistrationChallenge.findOneAndUpdate(
                {
                    _id: existingChallenge._id,
                    challengeId: existingChallenge.challengeId
                },
                { $set: challengeValues },
                { returnDocument: "after", runValidators: true }
            );
        } else {
            challenge = await RegistrationChallenge.create(challengeValues);
        }
    } catch (error) {
        if (error.code !== 11000) throw error;
    }

    if (!challenge) {
        const racedChallenge = await RegistrationChallenge.findOne({ email });
        if (racedChallenge && racedChallenge.expiresAt > now) {
            if (racedChallenge.isDecoy) {
                return registrationChallengeResponse(racedChallenge, email);
            }
            return issueDecoyRegistrationChallenge(email, racedChallenge, now);
        }
        throw createAuthError(
            "A registration code could not be issued. Please try again.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    return registrationChallengeResponse(challenge, email);
};

/** Starts a short-lived signup email challenge without persisting a password or profile draft. */
export const beginRegistration = async ({ email }, googleIdentity = null) => {
    const now = new Date();
    const existingChallenge = await RegistrationChallenge.findOne({ email });
    if (await User.exists({ email })) {
        return issueDecoyRegistrationChallenge(email, existingChallenge, now);
    }

    if (
        existingChallenge &&
        existingChallenge.expiresAt > now &&
        !existingChallenge.isDecoy
    ) {
        return presentRegistrationChallenge(
            existingChallenge,
            email,
            googleIdentity
        );
    }

    const challengeId = randomBytes(32).toString("hex");
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = new Date(now.getTime() + REGISTRATION_CODE_TTL_MS);
    const challengeValues = {
        email,
        challengeId,
        googleIdentity,
        isDecoy: false,
        codeHash: registrationCodeHash(challengeId, code),
        attempts: 0,
        resendCount: 0,
        resendAllowedAt: new Date(
            now.getTime() + REGISTRATION_RESEND_COOLDOWN_MS
        ),
        expiresAt
    };

    let challenge;
    try {
        if (existingChallenge) {
            challenge = await RegistrationChallenge.findOneAndUpdate(
                {
                    _id: existingChallenge._id,
                    $or: [{ expiresAt: { $lte: now } }, { isDecoy: true }]
                },
                { $set: challengeValues },
                { returnDocument: "after", runValidators: true }
            );
        } else {
            challenge = await RegistrationChallenge.create(challengeValues);
        }
    } catch (error) {
        if (error.code !== 11000) throw error;
    }

    if (!challenge) {
        const racedChallenge = await RegistrationChallenge.findOne({ email });
        if (
            racedChallenge &&
            racedChallenge.expiresAt > now &&
            !racedChallenge.isDecoy
        ) {
            return presentRegistrationChallenge(
                racedChallenge,
                email,
                googleIdentity
            );
        }
        throw createAuthError(
            "A registration code could not be issued. Please try again.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    try {
        await sendRegistrationCodeEmail({ to: email, code, expiresAt });
    } catch (error) {
        await RegistrationChallenge.deleteOne({
            _id: challenge._id,
            challengeId
        });
        logger.error("Registration verification email delivery failed.", {
            errorName: error.name
        });
        throw createAuthError(
            "We could not send a verification code right now. Please try again later.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.SERVICE_UNAVAILABLE
        );
    }

    return {
        challengeId,
        email,
        expiresAt,
        resendAllowedAt: challenge.resendAllowedAt
    };
};

/** Resends a signup code with a cooldown and cumulative retry limits. */
export const resendRegistrationCode = async (challengeId, browserProof) => {
    const now = new Date();
    const challenge = await RegistrationChallenge.findOne({
        challengeId,
        expiresAt: { $gt: now }
    }).select("+codeHash");

    if (
        !challenge ||
        !matchesRegistrationBrowser(challenge, browserProof) ||
        challenge.attempts >= REGISTRATION_MAX_ATTEMPTS
    ) {
        throw invalidRegistrationCode();
    }

    const retryAfterSeconds = Math.max(
        0,
        Math.ceil((challenge.resendAllowedAt.getTime() - now.getTime()) / 1000)
    );
    if (retryAfterSeconds > 0) {
        return { sent: false, retryAfterSeconds };
    }

    if (challenge.resendCount >= REGISTRATION_MAX_RESENDS) {
        throw createAuthError(
            "The maximum number of verification codes has been reached. Start registration again later.",
            HTTP_STATUS.TOO_MANY_REQUESTS,
            ERROR_CODES.RATE_LIMIT_EXCEEDED
        );
    }

    if (challenge.isDecoy) {
        const expiresAt = new Date(now.getTime() + REGISTRATION_CODE_TTL_MS);
        const updated = await RegistrationChallenge.findOneAndUpdate(
            {
                _id: challenge._id,
                challengeId,
                isDecoy: true,
                attempts: challenge.attempts,
                resendCount: { $lt: REGISTRATION_MAX_RESENDS },
                resendAllowedAt: { $lte: now },
                expiresAt: { $gt: now }
            },
            {
                $set: {
                    expiresAt,
                    resendAllowedAt: new Date(
                        now.getTime() + REGISTRATION_RESEND_COOLDOWN_MS
                    )
                },
                $inc: { resendCount: 1 }
            },
            { returnDocument: "after", runValidators: true }
        );

        if (!updated) {
            return { sent: false, retryAfterSeconds: 60 };
        }

        return {
            sent: true,
            retryAfterSeconds: Math.ceil(
                REGISTRATION_RESEND_COOLDOWN_MS / 1000
            ),
            expiresAt
        };
    }

    let code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    while (registrationCodeHash(challengeId, code) === challenge.codeHash) {
        code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    }
    const codeHash = registrationCodeHash(challengeId, code);
    const expiresAt = new Date(now.getTime() + REGISTRATION_CODE_TTL_MS);
    const updated = await RegistrationChallenge.findOneAndUpdate(
        {
            _id: challenge._id,
            challengeId,
            attempts: challenge.attempts,
            resendCount: { $lt: REGISTRATION_MAX_RESENDS },
            resendAllowedAt: { $lte: now },
            expiresAt: { $gt: now }
        },
        {
            $set: {
                codeHash,
                expiresAt,
                resendAllowedAt: new Date(
                    now.getTime() + REGISTRATION_RESEND_COOLDOWN_MS
                )
            },
            $inc: { resendCount: 1 }
        },
        { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
        return { sent: false, retryAfterSeconds: 60 };
    }

    try {
        await sendRegistrationCodeEmail({
            to: updated.email,
            code,
            expiresAt
        });
    } catch (error) {
        // Keep the last delivered code usable if the replacement email fails.
        await RegistrationChallenge.updateOne(
            { _id: updated._id, challengeId, codeHash },
            {
                $set: {
                    codeHash: challenge.codeHash,
                    expiresAt: challenge.expiresAt
                }
            }
        ).catch((cleanupError) => {
            logger.error("Registration code rollback failed.", {
                errorName: cleanupError.name
            });
        });
        logger.error("Registration verification email delivery failed.", {
            errorName: error.name
        });
        throw createAuthError(
            "We could not send a new verification code right now. Please try again later.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.SERVICE_UNAVAILABLE
        );
    }

    return {
        sent: true,
        retryAfterSeconds: Math.ceil(REGISTRATION_RESEND_COOLDOWN_MS / 1000),
        expiresAt
    };
};

/** Verifies signup ownership, then atomically consumes the OTP and creates the user/session. */
export const verifyRegistration = async (
    registrationData,
    requestMetadata = {},
    browserProof
) => {
    const { challengeId, email, code, firstName, lastName, password, phone } =
        registrationData;
    const now = new Date();
    const challenge = await RegistrationChallenge.findOne({
        challengeId,
        email,
        expiresAt: { $gt: now },
        attempts: { $lt: REGISTRATION_MAX_ATTEMPTS }
    }).select("+codeHash");

    if (!challenge || !matchesRegistrationBrowser(challenge, browserProof))
        throw invalidRegistrationCode();

    const candidateHash = registrationCodeHash(challengeId, code);
    if (
        challenge.isDecoy ||
        !registrationCodeMatches(challenge.codeHash, candidateHash)
    ) {
        await RegistrationChallenge.updateOne(
            {
                _id: challenge._id,
                challengeId,
                codeHash: challenge.codeHash,
                attempts: { $lt: REGISTRATION_MAX_ATTEMPTS },
                expiresAt: { $gt: new Date() }
            },
            { $inc: { attempts: 1 } }
        );
        throw invalidRegistrationCode();
    }

    const googleIdentity = challenge.googleIdentity;
    if (
        googleIdentity
            ? [firstName, lastName, password, phone].some(
                  (value) => value !== undefined
              )
            : !firstName || !lastName || !password
    ) {
        throw createAuthError(
            "Complete verification using the original sign-up method and details.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.INVALID_REQUEST
        );
    }
    const accountCredentials = googleIdentity
        ? {
              firstName: googleIdentity.firstName,
              lastName: googleIdentity.lastName,
              googleSubject: googleIdentity.subject
          }
        : {
              firstName,
              lastName,
              phone,
              passwordHash: await hashPassword(password)
          };
    const mongoSession = await mongoose.startSession();

    try {
        let result;
        await mongoSession.withTransaction(async () => {
            const consumedChallenge =
                await RegistrationChallenge.findOneAndDelete(
                    {
                        _id: challenge._id,
                        challengeId,
                        email,
                        codeHash: candidateHash,
                        attempts: { $lt: REGISTRATION_MAX_ATTEMPTS },
                        expiresAt: { $gt: new Date() }
                    },
                    { session: mongoSession }
                );

            if (!consumedChallenge) throw invalidRegistrationCode();

            const [user] = await User.create(
                [
                    {
                        ...accountCredentials,
                        email,
                        emailVerifiedAt: new Date()
                    }
                ],
                { session: mongoSession }
            );
            const authentication = await createAuthenticatedSession(
                user,
                requestMetadata,
                mongoSession
            );
            result = {
                user: serializeUser(user),
                accessToken: authentication.accessToken,
                refreshToken: authentication.refreshToken
            };
        });
        return result;
    } catch (error) {
        if (error.code === 11000) {
            throw createAuthError(
                "An account with this email address already exists. Sign in or reset its password.",
                HTTP_STATUS.CONFLICT,
                ERROR_CODES.USER_EMAIL_ALREADY_EXISTS
            );
        }
        throw error;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * Authenticates a user and creates a session.
 *
 * @name login
 * @param {Object} credentials - Login credentials.
 * @param {string} credentials.email - User email.
 * @param {string} credentials.password - User password.
 * @param {Object} requestMetadata - Request metadata.
 * @returns {Promise<Object>} Authenticated user and tokens.
 */
export const login = async (credentials, requestMetadata = {}) => {
    const user = await User.findOne({
        email: credentials.email
    }).select("+passwordHash");

    if (!user || !user.passwordHash) {
        throw createAuthError(
            "Invalid email or password.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.INVALID_CREDENTIALS
        );
    }

    const passwordMatches = await comparePassword(
        credentials.password,
        user.passwordHash
    );

    if (!passwordMatches) {
        throw createAuthError(
            "Invalid email or password.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.INVALID_CREDENTIALS
        );
    }

    assertActiveUser(user);

    const mongoSession = await mongoose.startSession();

    try {
        let authenticationResult;

        let signedInUser;
        await mongoSession.withTransaction(async () => {
            const currentUser = await User.findById(user._id)
                .select("+passwordHash")
                .session(mongoSession);
            assertActiveUser(currentUser);
            if (currentUser.passwordHash !== user.passwordHash) {
                throw createAuthError(
                    "Invalid email or password.",
                    HTTP_STATUS.UNAUTHORIZED,
                    ERROR_CODES.INVALID_CREDENTIALS
                );
            }
            currentUser.lastLoginAt = new Date();
            await currentUser.save({ session: mongoSession });

            authenticationResult = await createAuthenticatedSession(
                currentUser,
                requestMetadata,
                mongoSession
            );
            signedInUser = currentUser;
        });

        return {
            user: serializeUser(signedInUser),
            accessToken: authenticationResult.accessToken,
            refreshToken: authenticationResult.refreshToken
        };
    } finally {
        await mongoSession.endSession();
    }
};

const googleSignInFailed = () =>
    createAuthError(
        "Google sign-in could not be verified. Please try again.",
        HTTP_STATUS.UNAUTHORIZED,
        ERROR_CODES.GOOGLE_AUTH_FAILED
    );

/** Issues a short-lived Google nonce and a separate browser-only proof. */
export const beginGoogleSignIn = async (browserProof) => {
    if (!env.auth.googleClientId) {
        throw createAuthError(
            "Google sign-in is not configured for this deployment.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.SERVICE_UNAVAILABLE
        );
    }
    const proof = validGoogleProof(browserProof)
        ? browserProof
        : randomBytes(32).toString("hex");
    const nonce = randomBytes(32).toString("hex");
    await GoogleSignInChallenge.create({
        nonce,
        proofHash: googleProofHash(proof),
        expiresAt: new Date(Date.now() + 10 * 60_000)
    });
    return { nonce, proof };
};

/** Verifies and consumes Google credentials before sign-in or email verification. */
export const loginWithGoogle = async (
    credential,
    browserProof,
    requestMetadata = {}
) => {
    const clientId = env.auth.googleClientId;
    if (!clientId) {
        throw createAuthError(
            "Google sign-in is not configured for this deployment.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.SERVICE_UNAVAILABLE
        );
    }

    if (!validGoogleProof(browserProof)) throw googleSignInFailed();
    let claims;
    try {
        const ticket = await googleOAuthClient.verifyIdToken({
            idToken: credential,
            audience: clientId
        });
        claims = ticket.getPayload();
    } catch {
        throw googleSignInFailed();
    }

    if (
        typeof claims?.sub !== "string" ||
        !claims.sub ||
        claims.sub.length > 255 ||
        typeof claims.email !== "string" ||
        claims.email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) ||
        claims.email_verified !== true ||
        !validGoogleProof(claims.nonce)
    ) {
        throw googleSignInFailed();
    }

    const challenge = await GoogleSignInChallenge.findOneAndDelete({
        nonce: claims.nonce,
        proofHash: googleProofHash(browserProof),
        expiresAt: { $gt: new Date() }
    });
    if (!challenge) throw googleSignInFailed();

    const email = claims.email.trim().toLowerCase();
    let user = await User.findOne({ googleSubject: claims.sub }).select(
        "+passwordHash +googleSubject"
    );
    if (!user) {
        const existingEmail = await User.findOne({ email }).select(
            "+passwordHash +googleSubject"
        );

        if (existingEmail) {
            throw createAuthError(
                "This email is already registered. Sign in with your existing account or use a supported secure account-linking flow.",
                HTTP_STATUS.CONFLICT,
                ERROR_CODES.USER_EMAIL_ALREADY_EXISTS
            );
        }

        const fullName = String(claims.name ?? "")
            .trim()
            .split(/\s+/);
        const givenName = String(claims.given_name ?? fullName[0] ?? "").trim();
        const familyName =
            String(claims.family_name ?? fullName.slice(1).join(" ")).trim() ||
            "User";
        const verification = await beginRegistration(
            { email },
            {
                subject: claims.sub,
                proofHash: googleProofHash(browserProof),
                firstName:
                    givenName.length >= 2 ? givenName.slice(0, 60) : "Google",
                lastName: familyName.slice(0, 60)
            }
        );
        return { verification };
    }

    assertActiveUser(user);
    const mongoSession = await mongoose.startSession();
    try {
        let authenticationResult;
        await mongoSession.withTransaction(async () => {
            const currentUser = await User.findById(user._id)
                .select("+passwordHash +googleSubject")
                .session(mongoSession);
            assertActiveUser(currentUser);
            currentUser.lastLoginAt = new Date();
            await currentUser.save({ session: mongoSession });
            authenticationResult = await createAuthenticatedSession(
                currentUser,
                requestMetadata,
                mongoSession
            );
            user = currentUser;
        });

        return {
            user: serializeUser(user),
            accessToken: authenticationResult.accessToken,
            refreshToken: authenticationResult.refreshToken
        };
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * Rotates an authenticated session's refresh token.
 *
 * The old token hash is replaced inside a MongoDB transaction.
 *
 * @name refreshSession
 * @param {string} refreshToken - Existing refresh token.
 * @returns {Promise<Object>} New access and refresh tokens.
 */
export const refreshSession = async (refreshToken) => {
    if (!refreshToken) {
        throw createAuthError(
            "Refresh token is required.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.INVALID_REFRESH_TOKEN
        );
    }

    let payload;

    try {
        payload = verifyRefreshToken(refreshToken);
    } catch (error) {
        const expired = error instanceof jwt.TokenExpiredError;

        throw createAuthError(
            expired
                ? "Refresh token has expired."
                : "Refresh token is invalid.",
            HTTP_STATUS.UNAUTHORIZED,
            expired
                ? ERROR_CODES.REFRESH_TOKEN_EXPIRED
                : ERROR_CODES.INVALID_REFRESH_TOKEN
        );
    }

    if (!payload.sub || !payload.sessionId) {
        throw createAuthError(
            "Refresh token is invalid.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.INVALID_REFRESH_TOKEN
        );
    }

    const oldTokenHash = hashRefreshToken(refreshToken);
    const mongoSession = await mongoose.startSession();

    try {
        let authenticationResult;

        await mongoSession.withTransaction(async () => {
            const now = new Date();

            const existingSession = await Session.findOne({
                _id: payload.sessionId,
                user: payload.sub,
                isActive: true,
                revokedAt: null,
                expiresAt: { $gt: now }
            })
                .select("+refreshTokenHash")
                .session(mongoSession);

            if (!existingSession) {
                throw createAuthError(
                    "Session is expired or revoked.",
                    HTTP_STATUS.UNAUTHORIZED,
                    ERROR_CODES.SESSION_EXPIRED
                );
            }

            if (existingSession.refreshTokenHash !== oldTokenHash) {
                throw createAuthError(
                    "Refresh token is no longer valid.",
                    HTTP_STATUS.UNAUTHORIZED,
                    ERROR_CODES.INVALID_REFRESH_TOKEN
                );
            }

            const user = await User.findById(payload.sub)
                .select("+passwordHash +googleSubject")
                .session(mongoSession);

            assertActiveUser(user);

            if (
                existingSession.isDemoSession &&
                (!(await isDemoRoleEnabled(existingSession.demoRole)) ||
                    !user.demoAccess?.enabled ||
                    user.demoAccess.role !== existingSession.demoRole ||
                    (existingSession.demoRole === "platform_admin"
                        ? Boolean(existingSession.demoOrganization)
                        : String(user.demoAccess.organization) !==
                          String(existingSession.demoOrganization)))
            ) {
                throw createAuthError(
                    "Demo access for this account is currently unavailable.",
                    HTTP_STATUS.FORBIDDEN,
                    "DEMO_ACCESS_DISABLED"
                );
            }

            const newRefreshToken = generateRefreshToken({
                userId: user._id.toString(),
                sessionId: existingSession._id.toString()
            });

            const newTokenHash = hashRefreshToken(newRefreshToken);
            const refreshTokenMaxAge = getRefreshTokenMaxAge(
                newRefreshToken,
                now.getTime()
            );

            const updatedSession = await Session.findOneAndUpdate(
                {
                    _id: existingSession._id,
                    user: user._id,
                    refreshTokenHash: oldTokenHash,
                    isActive: true,
                    revokedAt: null,
                    expiresAt: { $gt: now }
                },
                {
                    $set: {
                        refreshTokenHash: newTokenHash,
                        lastUsedAt: now,
                        expiresAt: new Date(now.getTime() + refreshTokenMaxAge)
                    }
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                    session: mongoSession
                }
            );

            if (!updatedSession) {
                throw createAuthError(
                    "Refresh token is no longer valid.",
                    HTTP_STATUS.UNAUTHORIZED,
                    ERROR_CODES.INVALID_REFRESH_TOKEN
                );
            }

            authenticationResult = {
                user: {
                    ...serializeUser(user),
                    isDemoSession: Boolean(existingSession.isDemoSession),
                    demoRole: existingSession.demoRole ?? null,
                    demoOrganizationId:
                        existingSession.demoOrganization?.toString() ?? null
                },
                accessToken: generateAccessToken({
                    userId: user._id.toString(),
                    sessionId: updatedSession._id
                }),
                refreshToken: newRefreshToken
            };
        });

        return authenticationResult;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * @name logout
 * @description Revokes the session associated with a refresh token.
 * Allows expired but correctly signed refresh tokens to revoke their sessions.
 * Invalid tokens are handled idempotently.
 * @param {string} refreshToken - Refresh token from the cookie.
 * @returns {Promise<void>}
 */
export const logout = async (refreshToken) => {
    if (!refreshToken) {
        return;
    }

    let payload;

    try {
        payload = verifyRefreshToken(refreshToken, {
            ignoreExpiration: true
        });
    } catch {
        // Invalid signatures or claims cannot be used to revoke a session.
        return;
    }

    if (!payload.sub || !payload.sessionId) {
        return;
    }

    await Session.updateOne(
        {
            _id: payload.sessionId,
            user: payload.sub,
            refreshTokenHash: hashRefreshToken(refreshToken),
            isActive: true,
            revokedAt: null
        },
        {
            $set: {
                isActive: false,
                revokedAt: new Date(),
                revokedReason: "logout"
            }
        }
    );
};

/**
 * Revokes every active session belonging to a user.
 *
 * @name logoutAll
 * @param {string} userId - User identifier.
 * @returns {Promise<number>} Number of sessions revoked.
 */
export const logoutAll = async (userId) => {
    const result = await Session.updateMany(
        {
            user: userId,
            isActive: true,
            revokedAt: null
        },
        {
            $set: {
                isActive: false,
                revokedAt: new Date(),
                revokedReason: "logout_all"
            }
        }
    );

    return result.modifiedCount;
};

/**
 * Returns active sessions owned by one authenticated account.
 * The response includes safe device metadata only, never refresh-token data.
 */
export const listActiveSessions = async (userId, currentSessionId) => {
    const sessions = await Session.find({
        user: userId,
        isActive: true,
        revokedAt: null,
        expiresAt: { $gt: new Date() }
    })
        .select("_id device userAgent ipAddress createdAt lastUsedAt expiresAt")
        .sort({ lastUsedAt: -1 })
        .lean();

    return sessions.map((session) => ({
        id: session._id.toString(),
        device: session.device ?? null,
        userAgent: session.userAgent ?? null,
        ipAddress: session.ipAddress ?? null,
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt,
        expiresAt: session.expiresAt,
        isCurrent: session._id.toString() === currentSessionId
    }));
};

/**
 * Revokes one active session belonging to the authenticated account.
 */
export const revokeSession = async (userId, sessionId, currentSessionId) => {
    if (sessionId === currentSessionId) {
        throw createAuthError(
            "Use the sign-out control to end this browser session.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.INVALID_REQUEST
        );
    }

    const session = await Session.findOneAndUpdate(
        {
            _id: sessionId,
            user: userId,
            isActive: true,
            revokedAt: null,
            expiresAt: { $gt: new Date() }
        },
        {
            $set: {
                isActive: false,
                revokedAt: new Date(),
                revokedReason: "admin_action"
            }
        },
        { new: false }
    )
        .select("_id")
        .lean();

    if (!session) {
        throw createAuthError(
            "This session is no longer active.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    return { revoked: true };
};

/**
 * Changes a user's password and revokes all active sessions.
 *
 * @name changePassword
 * @param {string} userId - Authenticated user identifier.
 * @param {Object} passwords - Password information.
 * @param {string} passwords.currentPassword - Existing password.
 * @param {string} passwords.newPassword - New password.
 * @returns {Promise<void>}
 */
const passwordChangeCodeHash = (userId, code) =>
    createHmac("sha256", env.auth.otpSecret)
        .update(`password-change:${userId}:${code}`)
        .digest("hex");

/** Emails a one-time code before an authenticated password change. */
export const requestPasswordChangeCode = async (userId) => {
    const user = await User.findById(userId).select(
        "+passwordHash +passwordChangeCodeHash +passwordChangeCodeAttempts"
    );
    assertActiveUser(user);

    if (!user.passwordHash) {
        throw createAuthError(
            "Password authentication is not configured for this account.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.INVALID_REQUEST
        );
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    user.passwordChangeCodeHash = passwordChangeCodeHash(userId, code);
    user.passwordChangeCodeExpiresAt = expiresAt;
    user.passwordChangeCodeAttempts = 0;
    user.passwordChangeAuthorizedUntil = null;
    await user.save();

    try {
        await sendRegistrationCodeEmail({
            to: user.email,
            code,
            expiresAt,
            purpose: "password-change"
        });
    } catch (error) {
        user.passwordChangeCodeHash = undefined;
        user.passwordChangeCodeExpiresAt = undefined;
        user.passwordChangeCodeAttempts = undefined;
        await user.save();
        logger.error("Password-change verification email delivery failed.", {
            errorName: error.name
        });
        throw createAuthError(
            "We could not send a verification code right now. Please try again later.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.SERVICE_UNAVAILABLE
        );
    }

    return { expiresAt };
};

/** Accepts the password-change code and opens a short window to set a new password. */
export const confirmPasswordChangeCode = async (userId, code) => {
    const user = await User.findById(userId).select(
        "+passwordChangeCodeHash +passwordChangeCodeExpiresAt +passwordChangeCodeAttempts"
    );
    assertActiveUser(user);

    const now = new Date();
    const storedHash = user.passwordChangeCodeHash;
    const candidateHash = passwordChangeCodeHash(userId, code);
    const attempts = user.passwordChangeCodeAttempts ?? 0;
    const challengeUsable =
        user.passwordChangeCodeExpiresAt > now &&
        attempts < PASSWORD_CHANGE_MAX_ATTEMPTS;
    const valid =
        challengeUsable && registrationCodeMatches(storedHash, candidateHash);

    if (!valid) {
        if (challengeUsable) {
            await User.updateOne(
                {
                    _id: userId,
                    passwordChangeCodeHash: storedHash,
                    passwordChangeCodeExpiresAt: { $gt: now },
                    $or: [
                        {
                            passwordChangeCodeAttempts: {
                                $lt: PASSWORD_CHANGE_MAX_ATTEMPTS
                            }
                        },
                        { passwordChangeCodeAttempts: { $exists: false } }
                    ]
                },
                { $inc: { passwordChangeCodeAttempts: 1 } }
            );
        }
        throw createAuthError(
            "This verification code is invalid or expired. Request a new code and try again.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.INVALID_REGISTRATION_CODE
        );
    }

    const authorizedUntil = new Date(Date.now() + 10 * 60_000);
    const consumed = await User.findOneAndUpdate(
        {
            _id: userId,
            status: "active",
            passwordChangeCodeHash: storedHash,
            passwordChangeCodeExpiresAt: { $gt: now },
            $or: [
                {
                    passwordChangeCodeAttempts: {
                        $lt: PASSWORD_CHANGE_MAX_ATTEMPTS
                    }
                },
                { passwordChangeCodeAttempts: { $exists: false } }
            ]
        },
        {
            $unset: {
                passwordChangeCodeHash: "",
                passwordChangeCodeExpiresAt: "",
                passwordChangeCodeAttempts: ""
            },
            $set: { passwordChangeAuthorizedUntil: authorizedUntil }
        },
        { returnDocument: "after", runValidators: true }
    );
    if (!consumed) throw invalidRegistrationCode();
};

/**
 * Changes the authenticated user's password after email verification.
 *
 * @param {string} userId - Authenticated user identifier.
 * @param {Object} passwords - Current and new password values.
 * @param {string} passwords.currentPassword - Existing password.
 * @param {string} passwords.newPassword - Requested password.
 * @returns {Promise<void>} Resolves after changing the password and revoking sessions.
 * @throws {AppError} When identity verification, account status or current password is invalid.
 */
export const changePassword = async (userId, passwords) => {
    if (passwords.currentPassword === passwords.newPassword) {
        throw createAuthError(
            "New password must be different from the current password.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.PASSWORD_MISMATCH
        );
    }

    const mongoSession = await mongoose.startSession();

    try {
        await mongoSession.withTransaction(async () => {
            const user = await User.findById(userId)
                .select("+passwordHash +passwordChangeAuthorizedUntil")
                .session(mongoSession);

            if (!user) {
                throw createAuthError(
                    "User account was not found.",
                    HTTP_STATUS.NOT_FOUND,
                    ERROR_CODES.USER_NOT_FOUND
                );
            }

            assertActiveUser(user);

            if (!user.passwordHash) {
                throw createAuthError(
                    "Password authentication is not configured for this account.",
                    HTTP_STATUS.BAD_REQUEST,
                    ERROR_CODES.INVALID_CREDENTIALS
                );
            }

            if (
                !user.passwordChangeAuthorizedUntil ||
                user.passwordChangeAuthorizedUntil <= new Date()
            ) {
                throw createAuthError(
                    "Verify the code sent to your email before changing your password.",
                    HTTP_STATUS.FORBIDDEN,
                    ERROR_CODES.INVALID_REQUEST
                );
            }

            const passwordMatches = await comparePassword(
                passwords.currentPassword,
                user.passwordHash
            );

            if (!passwordMatches) {
                throw createAuthError(
                    "Current password is incorrect.",
                    HTTP_STATUS.UNAUTHORIZED,
                    ERROR_CODES.INVALID_CREDENTIALS
                );
            }

            user.passwordHash = await hashPassword(passwords.newPassword);

            user.passwordChangedAt = new Date();
            user.passwordChangeAuthorizedUntil = null;

            await user.save({ session: mongoSession });

            await Session.updateMany(
                {
                    user: user._id,
                    isActive: true,
                    revokedAt: null
                },
                {
                    $set: {
                        isActive: false,
                        revokedAt: new Date(),
                        revokedReason: "password_changed"
                    }
                },
                { session: mongoSession }
            );

            await PasswordResetToken.deleteMany(
                { user: user._id },
                { session: mongoSession }
            );
        });
    } finally {
        await mongoSession.endSession();
    }
    invalidateDemoCache();
};

/**
 * Sends a password-reset link when an active account matches the email.
 *
 * The response is intentionally identical for known and unknown addresses
 * to prevent account enumeration.
 *
 * @param {string} email - Normalized account email address.
 * @returns {Promise<void>}
 */
export const requestPasswordReset = async (email) => {
    const user = await User.findOne({
        email,
        status: "active",
        passwordHash: { $type: "string" }
    })
        .select("_id email firstName")
        .lean();

    if (user) await sendPasswordLink(user, "reset");
};

/** Allows signed-in Google-only accounts to opt in to an email/password credential. */
export const requestPasswordSetup = async (userId) => {
    const user = await User.findById(userId).select(
        "+passwordHash +googleSubject"
    );
    assertActiveUser(user);
    if (user.passwordHash || !user.googleSubject || !user.emailVerifiedAt) {
        throw createAuthError(
            "Password setup is not available for this account.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.INVALID_REQUEST
        );
    }
    if (!(await sendPasswordLink(user, "setup"))) {
        throw createAuthError(
            "We couldn’t send the setup link. Please try again later.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.SERVICE_UNAVAILABLE
        );
    }
};

async function sendPasswordLink(user, purpose) {
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 30 * 60_000);

    try {
        await PasswordResetToken.findOneAndUpdate(
            {
                user: user._id,
                $or: [
                    { updatedAt: { $lte: new Date(Date.now() - 60_000) } },
                    { expiresAt: { $lte: new Date() } }
                ]
            },
            { $set: { tokenHash, purpose, expiresAt } },
            { upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
    } catch (error) {
        // A recent link is already outstanding; do not invalidate it or send another.
        if (error.code === 11000 && error.keyPattern?.user) return true;
        throw error;
    }

    const resetUrl = new URL("/reset-password", env.client.url);
    resetUrl.searchParams.set("token", rawToken);

    try {
        await sendPasswordResetEmail({
            to: user.email,
            firstName: user.firstName,
            resetUrl: resetUrl.toString(),
            expiresAt,
            purpose
        });
        return true;
    } catch (emailError) {
        try {
            await PasswordResetToken.deleteOne({
                user: user._id,
                tokenHash
            });
        } catch (cleanupError) {
            logger.error(
                "Failed to remove a password-reset token after email delivery failed.",
                {
                    userId: user._id.toString(),
                    errorName: cleanupError.name
                }
            );
        }

        logger.error("Password-reset email delivery failed.", {
            userId: user._id.toString(),
            errorName: emailError.name
        });
        return false;
    }
}

/**
 * Consumes a valid password-reset token and revokes existing sessions.
 *
 * @param {Object} options - Password-reset information.
 * @param {string} options.token - Raw reset token from the email.
 * @param {string} options.newPassword - New account password.
 * @returns {Promise<void>}
 */
export const resetPassword = async ({ token, newPassword }) => {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const mongoSession = await mongoose.startSession();

    try {
        await mongoSession.withTransaction(async () => {
            const resetToken = await PasswordResetToken.findOneAndDelete({
                tokenHash,
                expiresAt: { $gt: new Date() }
            }).session(mongoSession);

            if (!resetToken) {
                throw createAuthError(
                    "This password-reset link is invalid or has expired.",
                    HTTP_STATUS.BAD_REQUEST,
                    ERROR_CODES.INVALID_PASSWORD_RESET_TOKEN
                );
            }

            const user = await User.findOne({
                _id: resetToken.user,
                status: "active"
            })
                .select("+passwordHash +googleSubject")
                .session(mongoSession);

            const canApply =
                resetToken.purpose === "setup"
                    ? user?.googleSubject &&
                      user?.emailVerifiedAt &&
                      !user.passwordHash
                    : Boolean(user?.passwordHash);
            if (!canApply) {
                throw createAuthError(
                    "This password-reset link is invalid or has expired.",
                    HTTP_STATUS.BAD_REQUEST,
                    ERROR_CODES.INVALID_PASSWORD_RESET_TOKEN
                );
            }

            const now = new Date();
            user.passwordHash = await hashPassword(newPassword);
            user.passwordChangedAt = now;
            await user.save({ session: mongoSession });

            await Session.updateMany(
                {
                    user: user._id,
                    isActive: true,
                    revokedAt: null
                },
                {
                    $set: {
                        isActive: false,
                        revokedAt: now,
                        revokedReason: "password_changed"
                    }
                },
                { session: mongoSession }
            );

            await PasswordResetToken.deleteMany(
                { user: user._id },
                { session: mongoSession }
            );
        });
    } finally {
        await mongoSession.endSession();
    }
    invalidateDemoCache();
};

/**
 * Retrieves the authenticated user's public profile.
 *
 * @name getCurrentUser
 * @param {string} userId - Authenticated user identifier.
 * @returns {Promise<Object>} Public user information.
 */
export const getCurrentUser = async (userId) => {
    const user = await User.findById(userId).select(
        "+passwordHash +googleSubject"
    );

    if (!user) {
        throw createAuthError(
            "User account was not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.USER_NOT_FOUND
        );
    }

    assertActiveUser(user);

    return serializeUser(user);
};
