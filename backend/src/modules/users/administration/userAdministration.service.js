/**
 * @file userAdministration.service.js
 * @description Implements platform user administration workflows and
 * global administrator-governance rules.
 *
 * Responsibilities:
 * - Retrieve platform users using safe projections and pagination.
 * - Administer global user account properties.
 * - Protect platform administrator and governance-administrator invariants.
 * - Prevent platform and tenant identity conflicts.
 * - Revoke active sessions after access-affecting changes.
 * - Persist audit events and business notifications transactionally.
 *
 * Authorization boundaries:
 * - Only platform administrators can administer global users.
 * - Changing platform privileges requires manage_administrators.
 * - Platform administrators cannot acquire organization memberships.
 * - Promoting an organization identity to platform administrator is
 *   rejected when it has pending or active organization responsibilities.
 *
 * Concurrency:
 * - GovernanceGuard serializes global administrator-governance changes.
 * - lockIdentityAuthorization serializes changes to the target identity.
 * - Both writes participate in the same MongoDB transaction as the
 *   corresponding account update.
 *
 * @module users/administration/userAdministration.service.js
 */

import mongoose from "mongoose";

import User from "../../auth/user.model.js";
import { invalidateDemoCache } from "../../demo/demo.cache.js";
import Session from "../../sessions/session.model.js";
import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";
import Organization from "../../organizations/organization.model.js";

import GovernanceGuard from "./governanceGuard.model.js";

import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";

import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";

import { lockIdentityAuthorization } from "../../auth/identityAuthorization.service.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Named governance guard export used by bootstrap and platform
 * administration scripts.
 *
 * @type {import("mongoose").Model}
 */
export { GovernanceGuard };

const GOVERNANCE_GUARD_KEY = "platform-admins";

const SAFE_USER_FIELDS = [
    "firstName",
    "lastName",
    "email",
    "phone",
    "status",
    "platformRole",
    "platformPermissions",
    "createdAt",
    "updatedAt",
    "lastLoginAt"
].join(" ");

const MUTABLE_USER_FIELDS = new Set([
    "firstName",
    "lastName",
    "email",
    "phone",
    "status",
    "platformRole",
    "platformPermissions"
]);

const VALID_PLATFORM_ROLES = new Set(["user", "platform_admin"]);

const VALID_PLATFORM_STATUSES = new Set(["active", "suspended", "deactivated"]);

const VALID_PLATFORM_PERMISSIONS = new Set([
    "manage_administrators",
    "manage_settings",
    "confidential_cases"
]);

/**
 * Escapes regular-expression metacharacters in user-provided search text.
 *
 * Search input is treated as literal text rather than executable
 * regular-expression syntax.
 *
 * @param {string} value - Raw search input.
 * @returns {string} Escaped search value.
 */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Validates a MongoDB user identifier.
 *
 * @param {string} id - User identifier.
 * @returns {void}
 * @throws {AppError} When the identifier is invalid.
 */
const validateUserId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new AppError(
            "A valid user identifier is required.",
            400,
            "INVALID_USER_ID"
        );
    }
};

/**
 * Verifies the caller's platform-level authorization.
 *
 * @param {object} context - Authenticated platform request context.
 * @returns {void}
 * @throws {AppError} When the caller is not a platform administrator.
 */
const requirePlatformAdministrator = (context) => {
    if (context?.platformRole !== "platform_admin") {
        throw new AppError(
            "Platform administrator required.",
            403,
            "FORBIDDEN"
        );
    }

    if (!mongoose.isValidObjectId(context.userId)) {
        throw new AppError(
            "A valid administrator identity is required.",
            401,
            "INVALID_ACTOR"
        );
    }
};

/**
 * Requires the explicit permission for changing platform privileges.
 *
 * @param {object} context - Authenticated platform request context.
 * @returns {void}
 * @throws {AppError} When the caller lacks administrator-management permission.
 */
const requireAdministratorManagementPermission = (context) => {
    if (!context.platformPermissions?.includes("manage_administrators")) {
        throw new AppError(
            "Explicit administrator management permission required.",
            403,
            "ADMIN_MANAGEMENT_REQUIRED"
        );
    }
};

/**
 * Validates the service-level mutable-field allowlist.
 *
 * This is intentionally independent of route validation. It prevents
 * internal callers from accidentally changing fields such as passwordHash,
 * authorizationRevision, profileImage, or tenant membership data.
 *
 * @param {object} data - Requested update.
 * @returns {{updates: object, reason: string|undefined}}
 * @throws {AppError} When the payload contains unsupported properties.
 */
const validateAdministrationInput = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new AppError(
            "A valid administration payload is required.",
            400,
            "INVALID_ADMINISTRATION_DATA"
        );
    }

    const allowedKeys = new Set([...MUTABLE_USER_FIELDS, "reason"]);

    for (const key of Object.keys(data)) {
        if (!allowedKeys.has(key)) {
            throw new AppError(
                `The field '${key}' cannot be changed through user administration.`,
                400,
                "INVALID_ADMINISTRATION_FIELD"
            );
        }
    }

    const { reason, ...updates } = data;

    if (Object.keys(updates).length === 0) {
        throw new AppError(
            "At least one account field must be provided.",
            400,
            "EMPTY_ADMINISTRATION_UPDATE"
        );
    }

    if (
        updates.platformRole !== undefined &&
        !VALID_PLATFORM_ROLES.has(updates.platformRole)
    ) {
        throw new AppError(
            "Invalid platform role.",
            422,
            "INVALID_PLATFORM_ROLE"
        );
    }

    if (
        updates.status !== undefined &&
        !VALID_PLATFORM_STATUSES.has(updates.status)
    ) {
        throw new AppError(
            "Invalid account status.",
            422,
            "INVALID_USER_STATUS"
        );
    }

    if (updates.platformPermissions !== undefined) {
        if (
            !Array.isArray(updates.platformPermissions) ||
            updates.platformPermissions.some(
                (permission) => !VALID_PLATFORM_PERMISSIONS.has(permission)
            ) ||
            new Set(updates.platformPermissions).size !==
                updates.platformPermissions.length
        ) {
            throw new AppError(
                "Invalid or duplicate platform permissions.",
                422,
                "INVALID_PLATFORM_PERMISSIONS"
            );
        }
    }

    if (
        reason !== undefined &&
        (typeof reason !== "string" ||
            reason.trim().length === 0 ||
            reason.trim().length > 500)
    ) {
        throw new AppError(
            "The administration reason must contain between 1 and 500 characters.",
            422,
            "INVALID_ADMINISTRATION_REASON"
        );
    }

    return {
        updates,
        reason: reason?.trim()
    };
};

/**
 * Initializes the global governance guard if it does not exist.
 *
 * This initialization is idempotent. A duplicate-key error can occur
 * when two processes attempt the first initialization concurrently;
 * in that case the existing guard is already available.
 *
 * @returns {Promise<void>}
 * @throws {Error} For database errors other than duplicate initialization.
 */
const ensureGovernanceGuard = async () => {
    try {
        await GovernanceGuard.updateOne(
            {
                key: GOVERNANCE_GUARD_KEY
            },
            {
                $setOnInsert: {
                    key: GOVERNANCE_GUARD_KEY,
                    revision: 0
                }
            },
            {
                upsert: true,
                setDefaultsOnInsert: false
            }
        );
    } catch (error) {
        if (error?.code !== 11000) {
            throw error;
        }
    }
};

/**
 * Acquires the global governance serialization lock.
 *
 * The guard document must already exist. Incrementing its revision inside
 * the transaction creates a write conflict with concurrent governance
 * transactions, causing MongoDB to serialize or retry them.
 *
 * @param {mongoose.ClientSession} session - Active transaction session.
 * @returns {Promise<void>}
 */
const acquireGovernanceLock = async (session) => {
    const result = await GovernanceGuard.updateOne(
        {
            key: GOVERNANCE_GUARD_KEY
        },
        {
            $inc: {
                revision: 1
            }
        },
        {
            session
        }
    );

    if (result.matchedCount !== 1) {
        throw new AppError(
            "Platform governance state is unavailable.",
            503,
            "GOVERNANCE_GUARD_UNAVAILABLE"
        );
    }
};

/**
 * Determines whether the requested update changes administrator governance.
 *
 * Status, role, and platform permission changes can affect the platform's
 * administrator availability invariants.
 *
 * @param {object} updates - Validated user updates.
 * @returns {boolean} Whether the global governance lock is required.
 */
const isGovernanceChange = (updates) =>
    updates.status !== undefined ||
    updates.platformRole !== undefined ||
    updates.platformPermissions !== undefined;

/**
 * Prevents an administrator from disabling or demoting their own account.
 *
 * @param {object} context - Acting administrator.
 * @param {string} targetId - Target user identifier.
 * @param {object} updates - Requested changes.
 * @returns {void}
 * @throws {AppError} When the requested update causes self-lockout.
 */
const preventSelfLockout = (context, targetId, updates) => {
    const isSelf =
        String(targetId).toLowerCase() === String(context.userId).toLowerCase();

    if (!isSelf) {
        return;
    }

    const disablesSelf =
        updates.status !== undefined && updates.status !== "active";

    const demotesSelf =
        updates.platformRole !== undefined &&
        updates.platformRole !== "platform_admin";

    const removesManagementPermission =
        updates.platformPermissions !== undefined &&
        !updates.platformPermissions.includes("manage_administrators");

    if (disablesSelf || demotesSelf || removesManagementPermission) {
        throw new AppError(
            "You cannot disable or remove your own platform administrator access.",
            409,
            "SELF_LOCKOUT_DENIED"
        );
    }
};

/**
 * Ensures only platform administrators receive platform permissions.
 *
 * @param {object} next - Resulting user state.
 * @param {object} updates - Mutable update object.
 * @returns {void}
 * @throws {AppError} When permissions are assigned to a non-admin role.
 */
const normalizePlatformPermissions = (next, updates) => {
    if (next.platformRole !== "platform_admin") {
        if (updates.platformPermissions?.length > 0) {
            throw new AppError(
                "Only platform administrators can hold platform permissions.",
                422,
                "INVALID_PLATFORM_PERMISSIONS"
            );
        }

        updates.platformPermissions = [];
        next.platformPermissions = [];
    }
};

/**
 * Prevents promotion of a tenant identity with organization responsibilities.
 *
 * Platform administrators are platform operators and must use a separate
 * identity from organization members and pending organization applicants.
 *
 * @param {string|mongoose.Types.ObjectId} userId - Target user.
 * @param {mongoose.ClientSession} session - Active transaction session.
 * @returns {Promise<void>}
 * @throws {AppError} When the identity has tenant responsibilities.
 */
const preventTenantIdentityPromotion = async (userId, session) => {
    const membership = await OrganizationMembership.exists({
        user: userId,
        status: {
            $in: ["pending", "approved", "suspended"]
        },
        endedAt: null
    }).session(session);

    const application = await Organization.exists({
        createdBy: userId,
        status: "pending"
    }).session(session);

    if (membership || application) {
        throw new AppError(
            "Use a separate platform identity; this user has pending or active organization responsibilities.",
            409,
            "TENANT_IDENTITY_CONFLICT"
        );
    }
};

/**
 * Protects the last active platform administrator.
 *
 * The global governance lock must already be held by the transaction.
 *
 * @param {object} current - Existing user state.
 * @param {object} next - Proposed resulting user state.
 * @param {string|mongoose.Types.ObjectId} userId - Target user.
 * @param {mongoose.ClientSession} session - Active transaction session.
 * @returns {Promise<void>}
 * @throws {AppError} When the last active platform administrator would be removed.
 */
const protectLastPlatformAdministrator = async (
    current,
    next,
    userId,
    session
) => {
    const removesActiveAdministrator =
        current.status === "active" &&
        current.platformRole === "platform_admin" &&
        (next.status !== "active" || next.platformRole !== "platform_admin");

    if (!removesActiveAdministrator) {
        return;
    }

    const remaining = await User.countDocuments({
        _id: {
            $ne: userId
        },
        status: "active",
        platformRole: "platform_admin"
    }).session(session);

    if (remaining === 0) {
        throw new AppError(
            "The last active platform administrator must be retained.",
            409,
            "LAST_ADMIN_REQUIRED"
        );
    }
};

/**
 * Protects the last active administrator who can manage administrators.
 *
 * @param {object} current - Existing user state.
 * @param {object} next - Proposed resulting user state.
 * @param {string|mongoose.Types.ObjectId} userId - Target user.
 * @param {mongoose.ClientSession} session - Active transaction session.
 * @returns {Promise<void>}
 * @throws {AppError} When the last governance administrator would be removed.
 */
const protectLastGovernanceAdministrator = async (
    current,
    next,
    userId,
    session
) => {
    const currentlyHasGovernancePermission =
        current.status === "active" &&
        current.platformRole === "platform_admin" &&
        current.platformPermissions?.includes("manage_administrators");

    const retainsGovernancePermission =
        next.status === "active" &&
        next.platformRole === "platform_admin" &&
        next.platformPermissions?.includes("manage_administrators");

    if (!currentlyHasGovernancePermission || retainsGovernancePermission) {
        return;
    }

    const remaining = await User.countDocuments({
        _id: {
            $ne: userId
        },
        status: "active",
        platformRole: "platform_admin",
        platformPermissions: "manage_administrators"
    }).session(session);

    if (remaining === 0) {
        throw new AppError(
            "Retain an active administrator with administrator management permission.",
            409,
            "LAST_GOVERNANCE_ADMIN_REQUIRED"
        );
    }
};

/**
 * Retrieves platform users with safe fields, filtering, and pagination.
 *
 * @param {object} options - Listing options.
 * @param {string} [options.search] - Literal name/email search.
 * @param {string} [options.status] - Account status filter.
 * @param {string} [options.platformRole] - Platform role filter.
 * @param {number} [options.page=1] - One-based page number.
 * @param {number} [options.limit=20] - Page size.
 * @returns {Promise<object>} Users and pagination metadata.
 * @throws {AppError} When pagination parameters are invalid.
 */
export async function listPlatformUsers({
    search,
    status,
    platformRole,
    page = 1,
    limit = 20
}) {
    if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw new AppError(
            "Invalid pagination parameters.",
            400,
            "INVALID_PAGINATION"
        );
    }

    const filter = {};

    if (status !== undefined) {
        if (!VALID_PLATFORM_STATUSES.has(status)) {
            throw new AppError(
                "Invalid account status filter.",
                400,
                "INVALID_USER_STATUS"
            );
        }

        filter.status = status;
    }

    if (platformRole !== undefined) {
        if (!VALID_PLATFORM_ROLES.has(platformRole)) {
            throw new AppError(
                "Invalid platform role filter.",
                400,
                "INVALID_PLATFORM_ROLE"
            );
        }

        filter.platformRole = platformRole;
    }

    if (search !== undefined && search !== "") {
        if (typeof search !== "string" || search.length > 100) {
            throw new AppError(
                "Search must be a string of at most 100 characters.",
                400,
                "INVALID_SEARCH"
            );
        }

        const escaped = escapeRegex(search.trim());

        if (escaped) {
            filter.$or = ["firstName", "lastName", "email"].map((field) => ({
                [field]: {
                    $regex: escaped,
                    $options: "i"
                }
            }));
        }
    }

    const [items, total] = await Promise.all([
        User.find(filter)
            .select(SAFE_USER_FIELDS)
            .sort({
                createdAt: -1,
                _id: 1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        User.countDocuments(filter)
    ]);

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Administers a global user account inside a MongoDB transaction.
 *
 * The transaction:
 * 1. Acquires the global governance lock when needed.
 * 2. Acquires the target identity authorization lock.
 * 3. Re-reads the target user's current state.
 * 4. Validates administrator and tenant-identity invariants.
 * 5. Persists the account update.
 * 6. Revokes active sessions when access-affecting fields change.
 * 7. Writes the audit event and notification outbox record.
 *
 * The explicit businessEventsHandled marker prevents the User model's
 * automatic lifecycle hooks from duplicating the audit and notification
 * operations performed here.
 *
 * @param {object} context - Authenticated platform administrator context.
 * @param {string|mongoose.Types.ObjectId} id - Target user identifier.
 * @param {object} data - Validated administration update.
 * @returns {Promise<object>} Updated user using the safe projection.
 * @throws {AppError} For authorization, validation, or governance failures.
 */
export async function administerUser(context, id, data) {
    requirePlatformAdministrator(context);
    validateUserId(id);

    const { updates, reason } = validateAdministrationInput(data);

    const changingPrivileges =
        updates.platformRole !== undefined ||
        updates.platformPermissions !== undefined;

    if (changingPrivileges) {
        requireAdministratorManagementPermission(context);
    }

    preventSelfLockout(context, id, updates);

    const governanceChange = isGovernanceChange(updates);

    if (governanceChange) {
        await ensureGovernanceGuard();
    }

    const session = await mongoose.startSession();

    let result;

    try {
        await session.withTransaction(async () => {
            /*
             * Acquire the global lock before evaluating administrator
             * availability. All governance-changing transactions use
             * this same lock, including operations targeting different users.
             */
            if (governanceChange) {
                await acquireGovernanceLock(session);
            }

            /*
             * Serialize authorization changes to the target identity.
             * This also prevents a concurrent membership grant from relying
             * on stale platform-role information.
             */
            await lockIdentityAuthorization(id, session);

            const current = await User.findById(id)
                .select(SAFE_USER_FIELDS)
                .session(session)
                .lean();

            if (!current) {
                throw new AppError("User not found.", 404, "NOT_FOUND");
            }

            /*
             * Existing platform administrators are protected even when
             * the incoming request does not explicitly change their role.
             */
            if (
                current.platformRole === "platform_admin" &&
                !context.platformPermissions?.includes("manage_administrators")
            ) {
                throw new AppError(
                    "Explicit administrator management permission required.",
                    403,
                    "ADMIN_MANAGEMENT_REQUIRED"
                );
            }

            const next = {
                ...current,
                ...updates
            };

            normalizePlatformPermissions(next, updates);

            if (
                current.platformRole !== "platform_admin" &&
                next.platformRole === "platform_admin"
            ) {
                await preventTenantIdentityPromotion(id, session);
            }

            if (governanceChange) {
                await protectLastPlatformAdministrator(
                    current,
                    next,
                    id,
                    session
                );

                await protectLastGovernanceAdministrator(
                    current,
                    next,
                    id,
                    session
                );
            }

            const updateQuery = User.findOneAndUpdate(
                {
                    _id: id
                },
                {
                    $set: updates
                },
                {
                    session,
                    returnDocument: "after",
                    runValidators: true
                }
            ).select(SAFE_USER_FIELDS);

            /*
             * The User schema installs business-event hooks. This operation
             * writes its own explicit audit event and notification, so the
             * query marker prevents duplicate hook publication.
             */
            updateQuery.businessEventsHandled = true;

            result = await updateQuery.lean();

            if (!result) {
                throw new AppError("User not found.", 404, "NOT_FOUND");
            }

            const accessChanged =
                updates.status !== undefined || changingPrivileges;

            if (accessChanged) {
                await Session.updateMany(
                    {
                        user: id,
                        isActive: true
                    },
                    {
                        $set: {
                            isActive: false,
                            revokedAt: new Date(),
                            revokedReason: "admin_action"
                        }
                    },
                    {
                        session
                    }
                );
            }

            const changedFields = [
                "status",
                "platformRole",
                "platformPermissions"
            ].filter((field) => updates[field] !== undefined);

            const changes = changedFields.map((field) => ({
                field,
                before: current[field],
                after: updates[field]
            }));

            await recordAuditEvent({
                scope: "platform",

                actor: {
                    id: context.userId,
                    type: "platform_admin"
                },

                action: changingPrivileges
                    ? "user.platform_permissions.changed"
                    : "user.status.changed",

                category: "security",

                description: "Global user administration action.",

                resource: {
                    type: "user",
                    id
                },

                status: "success",
                severity: "critical",

                metadata: {
                    reason: reason ?? null
                },

                changes,

                session
            });

            await queueBusinessNotification(
                {
                    eventKey: `user:${id}:admin:${new mongoose.Types.ObjectId()}`,

                    recipient: id,
                    category: "security",

                    title: "Your account access was updated",

                    message:
                        "An authorized administrator updated your account access. Contact platform support if you need assistance.",

                    path: "/workspace/account-settings",

                    critical: true,
                    sendEmail: true
                },
                {
                    session
                }
            );
        });
    } finally {
        await session.endSession();
    }

    if (
        updates.status !== undefined ||
        updates.platformRole !== undefined ||
        updates.platformPermissions !== undefined
    ) {
        invalidateDemoCache();
    }
    return result;
}
