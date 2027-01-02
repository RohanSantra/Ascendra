/**
 * @file auth.middleware.js
 * @module auth/auth.middleware.js
 * @description Enforces request access boundaries for account registration, authentication and session renewal.
 */

import User from "./user.model.js";
import { requestContext } from "../../core/runtime/requestContext.js";
import Session from "../sessions/session.model.js";
import Organization from "../organizations/organization.model.js";
import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";
import TrainerProfile from "../trainerProfiles/trainerProfile.model.js";
import { isDemoRoleEnabled } from "../settings/settings.service.js";

import { HTTP_STATUS, ERROR_CODES } from "../../core/constants/index.js";
import AppError from "../../core/errors/AppError.js";
import { asyncHandler } from "../../core/utils/index.js";
import env from "../../config/env.js";

import { verifyAccessToken } from "./auth.utils.js";
import {
    getDeterministicDemoMemberIds,
    isDemoSeedOrganization
} from "../demo/demoIdentity.js";

const DEMO_ORG_ID_FIELDS = new Set([
    "org",
    "orgId",
    "organization",
    "organizationId",
    "demoOrganization",
    "demoOrganizationId"
]);

function collectDemoOrganizationIds(value, parentKey = "", ids = []) {
    if (value === null || value === undefined) return ids;
    if (typeof value === "string") {
        if (DEMO_ORG_ID_FIELDS.has(parentKey) && /^[a-f\d]{24}$/i.test(value))
            ids.push(value);
        return ids;
    }
    if (Array.isArray(value)) {
        for (const item of value)
            collectDemoOrganizationIds(item, parentKey, ids);
        return ids;
    }
    if (typeof value === "object") {
        for (const [key, nested] of Object.entries(value)) {
            collectDemoOrganizationIds(nested, key, ids);
        }
    }
    return ids;
}

/**
 * @name authenticate
 * @description Verifies the access token and validates the associated user and session.
 * Attaches authenticated user details to req.user.
 */
export const authenticate = asyncHandler(async (req, res, next) => {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
        throw new AppError(
            "Authentication is required.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.AUTH_REQUIRED
        );
    }

    const accessToken = authorization.split(" ")[1];

    if (!accessToken) {
        throw new AppError(
            "Invalid authentication token.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.INVALID_ACCESS_TOKEN
        );
    }

    let decodedToken;

    try {
        decodedToken = verifyAccessToken(accessToken);
    } catch (error) {
        const isExpired = error.name === "TokenExpiredError";

        throw new AppError(
            isExpired ? "Access token has expired." : "Invalid access token.",
            HTTP_STATUS.UNAUTHORIZED,
            isExpired
                ? ERROR_CODES.ACCESS_TOKEN_EXPIRED
                : ERROR_CODES.INVALID_ACCESS_TOKEN
        );
    }

    const { sub: userId, sessionId, iat } = decodedToken;

    if (!userId || !sessionId || !iat) {
        throw new AppError(
            "Invalid access token.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.INVALID_ACCESS_TOKEN
        );
    }

    const session = await Session.findOne({
        _id: sessionId,
        user: userId,
        isActive: true,
        revokedAt: null,
        expiresAt: { $gt: new Date() }
    }).lean();

    if (!session) {
        throw new AppError(
            "Your session has expired or been revoked.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.SESSION_EXPIRED
        );
    }

    const user = await User.findById(userId)
        .select(
            "_id firstName lastName email status platformRole platformPermissions passwordChangedAt demoAccess"
        )
        .lean();

    if (!user) {
        throw new AppError(
            "User account was not found.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.USER_NOT_FOUND
        );
    }

    if (user.status !== "active") {
        throw new AppError(
            "Your account is currently unavailable.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.ACCOUNT_SUSPENDED
        );
    }

    if (
        user.passwordChangedAt &&
        iat < Math.floor(user.passwordChangedAt.getTime() / 1000)
    ) {
        throw new AppError(
            "Your session is no longer valid. Please log in again.",
            HTTP_STATUS.UNAUTHORIZED,
            ERROR_CODES.SESSION_REVOKED
        );
    }

    if (session.isDemoSession) {
        const demoRoleEnabled = await isDemoRoleEnabled(session.demoRole);
        if (
            !demoRoleEnabled ||
            !user.demoAccess?.enabled ||
            user.demoAccess.role !== session.demoRole ||
            (session.demoRole === "platform_admin"
                ? Boolean(session.demoOrganization)
                : String(user.demoAccess.organization) !==
                  String(session.demoOrganization))
        ) {
            throw new AppError(
                "Demo access for this account is currently unavailable.",
                HTTP_STATUS.FORBIDDEN,
                "DEMO_ACCESS_DISABLED"
            );
        }

        if (session.demoRole === "platform_admin") {
            if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
                throw new AppError(
                    "This platform demonstration has no administrative permissions.",
                    HTTP_STATUS.FORBIDDEN,
                    "DEMO_PLATFORM_ACCESS_RESTRICTED"
                );
            }
        } else {
            if (!session.demoOrganization) {
                throw new AppError(
                    "This demo account has no organization workspace.",
                    HTTP_STATUS.FORBIDDEN,
                    "DEMO_ACCOUNT_UNAVAILABLE"
                );
            }

            const organization = await Organization.findOne({
                _id: session.demoOrganization,
                status: "active",
                "demoAccess.enabled": true,
                "demoAccess.dataset": { $type: "string", $ne: "" }
            })
                .select("_id slug demoAccess.dataset")
                .lean();
            const membership = await OrganizationMembership.findOne({
                org: session.demoOrganization,
                user: user._id,
                status: "approved",
                endedAt: null
            }).lean();
            const expectedRole = {
                organization_admin: "admin",
                trainer: "trainer",
                trainee: "trainee"
            }[session.demoRole];
            const selectedOrganization = req.get("X-Organization-Id");

            if (
                !organization ||
                !membership ||
                membership.role !== expectedRole ||
                (selectedOrganization &&
                    String(selectedOrganization) !==
                        String(session.demoOrganization))
            ) {
                throw new AppError(
                    "The demo organization membership is no longer available.",
                    HTTP_STATUS.FORBIDDEN,
                    "DEMO_ACCOUNT_UNAVAILABLE"
                );
            }

            const allMemberships = await OrganizationMembership.find({
                org: session.demoOrganization
            })
                .select("user role")
                .lean();
            const identities = getDeterministicDemoMemberIds(
                organization.demoAccess.dataset,
                organization
            );
            const memberIds = allMemberships.map((item) => item.user);
            const members = await User.find({ _id: { $in: memberIds } })
                .select("_id platformRole demoAccess")
                .lean();
            const membersById = new Map(
                members.map((member) => [String(member._id), member])
            );
            const isolated =
                isDemoSeedOrganization(
                    organization.demoAccess.dataset,
                    organization
                ) &&
                allMemberships.length > 0 &&
                allMemberships.every((item) => {
                    const identity = identities.get(String(item.user));
                    const member = membersById.get(String(item.user));
                    if (
                        !identity ||
                        !member ||
                        member.platformRole !== "user"
                    ) {
                        return false;
                    }
                    if (identity.kind === "applicant")
                        return item.role !== "admin";
                    const expectedDemoRole = {
                        admin: "organization_admin",
                        trainer: "trainer",
                        trainee: "trainee"
                    }[item.role];
                    return (
                        identity.role === item.role &&
                        member.demoAccess?.enabled === true &&
                        member.demoAccess.role === expectedDemoRole &&
                        String(member.demoAccess.organization) ===
                            String(session.demoOrganization)
                    );
                });
            if (!isolated) {
                throw new AppError(
                    "This demo organization is unavailable because its membership is not fully isolated.",
                    HTTP_STATUS.FORBIDDEN,
                    "DEMO_ORGANIZATION_NOT_ISOLATED"
                );
            }

            const referencedOrganizations = [
                ...collectDemoOrganizationIds(req.params),
                ...collectDemoOrganizationIds(req.query),
                ...collectDemoOrganizationIds(req.body)
            ];
            if (
                referencedOrganizations.some(
                    (id) => id !== String(session.demoOrganization)
                )
            ) {
                throw new AppError(
                    "Demo sessions cannot access another organization's data.",
                    HTTP_STATUS.FORBIDDEN,
                    "DEMO_ORGANIZATION_SCOPE_DENIED"
                );
            }

            if (session.demoRole === "trainer") {
                const profile = await TrainerProfile.findOne({
                    org: session.demoOrganization,
                    user: user._id,
                    "approval.status": "approved"
                })
                    .select("_id")
                    .lean();
                if (!profile) {
                    throw new AppError(
                        "This trainer demo account is not approved.",
                        HTTP_STATUS.FORBIDDEN,
                        "DEMO_ACCOUNT_UNAVAILABLE"
                    );
                }
            }
        }
    }

    req.user = {
        userId: user._id.toString(),
        sessionId: session._id.toString(),
        platformRole: user.platformRole,
        platformPermissions: user.platformPermissions ?? [],
        isDemoSession: Boolean(session.isDemoSession),
        demoRole: session.demoRole ?? null,
        demoOrganizationId: session.demoOrganization?.toString() ?? null,
        role: undefined
    };
    const context = requestContext.getStore();
    if (context)
        context.actor = {
            userId: req.user.userId,
            platformRole: req.user.platformRole
        };

    next();
});

/**
 * Rejects browser requests originating outside the configured client.
 *
 * Requests without Origin or Referer are allowed for non-browser API
 * clients; browsers include Origin on cross-origin state-changing requests.
 */
export const requireTrustedOrigin = (req, res, next) => {
    const requestOrigin = req.get("origin") || req.get("referer");

    if (!requestOrigin) {
        return next();
    }

    let origin;

    try {
        origin = new URL(requestOrigin).origin;
    } catch {
        throw new AppError(
            "The request origin is not allowed.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.UNTRUSTED_ORIGIN
        );
    }

    if (!env.client.allowedOrigins.includes(origin)) {
        throw new AppError(
            "The request origin is not allowed.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.UNTRUSTED_ORIGIN
        );
    }

    return next();
};
