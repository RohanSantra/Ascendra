/**
 * @file organizationMembership.service.js
 * @module organizationMemberships/organizationMembership.service.js
 * @description Coordinates business workflows for organization applications and membership lifecycle.
 */

import { lockMembershipAdministrator } from "./administration/membershipAdministrationLock.js";
import User from "../auth/user.model.js";

import mongoose from "mongoose";

import OrganizationMembership from "./organizationMembership.model.js";
import MembershipHistory from "./history/membershipHistory.model.js";
import TrainerProfile from "../trainerProfiles/trainerProfile.model.js";
import Organization from "../organizations/organization.model.js";
import { serializeOrganizationLogo } from "../organizations/organizationLogo.utils.js";
import { requireProfessionalDocuments } from "../users/professionalProfile/professionalRequirements.js";
import { invalidateDemoCache } from "../demo/demo.cache.js";
import {
    getDeterministicDemoMemberIds,
    isDemoSeedOrganization
} from "../demo/demoIdentity.js";

import { HTTP_STATUS } from "../../core/constants/index.js";
import AppError from "../../core/errors/AppError.js";
import {
    lockIdentityAuthorization,
    requireTenantIdentityForWrite
} from "../auth/identityAuthorization.service.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";

/**
 * @name createMembershipError
 * @description Creates a standardized membership operation error.
 * @param {string} message - Error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError} Membership error.
 */
const createMembershipError = (message, statusCode, code) => {
    return new AppError(message, statusCode, code);
};

/**
 * @name serializeMembership
 * @description Returns safe membership information for administrative responses.
 * @param {Object} membership - Membership document.
 * @returns {Object} Serialized membership.
 */
const serializeMembership = (membership) => ({
    id: membership._id.toString(),
    orgId: membership.org.toString(),
    userId: membership.user.toString(),
    role: membership.role,
    status: membership.status,
    joinedAt: membership.joinedAt,
    approvedBy: membership.approvedBy?.toString() ?? null,
    approvedAt: membership.approvedAt,
    rejectedBy: membership.rejectedBy?.toString() ?? null,
    rejectedAt: membership.rejectedAt,
    rejectionReason: membership.rejectionReason,
    suspendedBy: membership.suspendedBy?.toString() ?? null,
    suspendedAt: membership.suspendedAt,
    endedBy: membership.endedBy?.toString() ?? null,
    endedAt: membership.endedAt ?? null,
    endReason: membership.endReason ?? null,
    createdAt: membership.createdAt,
    updatedAt: membership.updatedAt
});

const assertNoActiveMembershipElsewhere = async (
    userId,
    targetOrgId,
    session
) => {
    const activeMembership = await OrganizationMembership.findOne({
        user: userId,
        org: { $ne: targetOrgId },
        status: "approved",
        endedAt: null
    })
        .select("_id org")
        .session(session)
        .lean();

    if (
        activeMembership &&
        activeMembership.org &&
        String(activeMembership.org) !== String(targetOrgId)
    ) {
        throw createMembershipError(
            "You already have an active approved membership in another organization.",
            HTTP_STATUS.CONFLICT,
            "ACTIVE_MEMBERSHIP_EXISTS"
        );
    }
};

const assertDemoSeedMembership = async ({
    organization,
    userId,
    role,
    session
}) => {
    if (!organization?.demoAccess?.enabled) return;
    const dataset = organization.demoAccess.dataset;
    const identity = getDeterministicDemoMemberIds(dataset, organization).get(
        String(userId)
    );
    const user = await User.findById(userId)
        .select("_id platformRole demoAccess status")
        .session(session)
        .lean();
    const expectedDemoRole = {
        admin: "organization_admin",
        trainer: "trainer",
        trainee: "trainee"
    }[role];
    if (
        !isDemoSeedOrganization(dataset, organization) ||
        identity?.kind !== "core" ||
        identity.role !== role ||
        !user ||
        user.platformRole !== "user" ||
        user.status !== "active" ||
        user.demoAccess?.enabled !== true ||
        user.demoAccess.role !== expectedDemoRole ||
        String(user.demoAccess.organization) !== String(organization._id)
    ) {
        throw createMembershipError(
            "Only designated accounts from this seeded demonstration dataset can join it.",
            HTTP_STATUS.FORBIDDEN,
            "DEMO_SEED_MEMBERSHIP_REQUIRED"
        );
    }
};

/**
 * @name createMembershipRequest
 * @description Creates or reopens a user's membership request for an active organization.
 * @param {Object} options - Request information.
 * @param {string} options.orgId - Target organization identifier.
 * @param {string} options.userId - Requesting user's identifier.
 * @param {string} options.role - Requested organization role.
 * @returns {Promise<Object>} Created or updated membership.
 */
export const createMembershipRequest = async ({ orgId, userId, role }) => {
    const mongoSession = await mongoose.startSession();

    try {
        let result;

        await mongoSession.withTransaction(async () => {
            await requireTenantIdentityForWrite(userId, mongoSession);
            const applicationDocuments = await requireProfessionalDocuments(
                userId,
                role,
                mongoSession
            );
            const organization = await Organization.findOne({
                _id: orgId,
                status: "active"
            })
                .select("_id slug demoAccess")
                .session(mongoSession)
                .lean();

            if (!organization) {
                throw createMembershipError(
                    "The selected organization does not exist or is not active.",
                    HTTP_STATUS.NOT_FOUND,
                    "ORGANIZATION_NOT_AVAILABLE"
                );
            }
            await assertDemoSeedMembership({
                organization,
                userId,
                role,
                session: mongoSession
            });

            await assertNoActiveMembershipElsewhere(
                userId,
                orgId,
                mongoSession
            );

            let membership = await OrganizationMembership.findOne({
                org: orgId,
                user: userId
            }).session(mongoSession);

            const rejoining = Boolean(membership?.endedAt);
            if (membership) {
                if (membership.status === "approved" && !membership.endedAt) {
                    throw createMembershipError(
                        "You already have an approved membership in this organization.",
                        HTTP_STATUS.CONFLICT,
                        "MEMBERSHIP_ALREADY_APPROVED"
                    );
                }

                if (membership.status === "pending") {
                    throw createMembershipError(
                        "Your membership request is already pending.",
                        HTTP_STATUS.CONFLICT,
                        "MEMBERSHIP_REQUEST_ALREADY_PENDING"
                    );
                }

                if (membership.status === "suspended") {
                    if (!membership.endedAt) {
                        throw createMembershipError(
                            "Your membership is suspended. Contact the organization administrator.",
                            HTTP_STATUS.FORBIDDEN,
                            "MEMBERSHIP_SUSPENDED"
                        );
                    }
                }

                // Rejected and formally ended records can be submitted again.
                membership.applicationDocuments = applicationDocuments;
                membership.role = role;
                membership.status = "pending";

                membership.joinedAt = null;
                membership.approvedBy = null;
                membership.approvedAt = null;

                membership.rejectedBy = null;
                membership.rejectedAt = null;
                membership.rejectionReason = null;

                membership.suspendedBy = null;
                membership.suspendedAt = null;
                membership.endedBy = null;
                membership.endedAt = null;
                membership.endReason = null;

                await membership.save({ session: mongoSession });
            } else {
                [membership] = await OrganizationMembership.create(
                    [
                        {
                            org: orgId,
                            user: userId,
                            role,
                            status: "pending",
                            applicationDocuments
                        }
                    ],
                    { session: mongoSession }
                );
            }

            // A trainer profile is organization-specific.
            // Trainer eligibility approval remains a separate workflow.
            if (role === "trainer") {
                if (rejoining)
                    await TrainerProfile.updateOne(
                        { org: orgId, user: userId },
                        {
                            $set: {
                                "approval.status": "pending",
                                "approval.reviewedAt": null,
                                "approval.reviewedBy": null,
                                "approval.rejectionReason": null,
                                "approval.suspendedAt": null,
                                "approval.suspendedBy": null,
                                "approval.suspensionReason": null
                            }
                        },
                        { session: mongoSession }
                    );
                await TrainerProfile.updateOne(
                    {
                        org: orgId,
                        user: userId
                    },
                    {
                        $setOnInsert: {
                            org: orgId,
                            user: userId
                        }
                    },
                    {
                        upsert: true,
                        session: mongoSession,
                        setDefaultsOnInsert: true
                    }
                );
            }

            result = serializeMembership(membership);
        });

        invalidateDemoCache();
        return result;
    } catch (error) {
        if (error.code === 11000) {
            if (error.keyPattern?.user === 1) {
                throw createMembershipError(
                    "The user already has an active approved membership.",
                    HTTP_STATUS.CONFLICT,
                    "ACTIVE_MEMBERSHIP_EXISTS"
                );
            }
            throw createMembershipError(
                "A membership request already exists for this organization.",
                HTTP_STATUS.CONFLICT,
                "MEMBERSHIP_REQUEST_ALREADY_EXISTS"
            );
        }

        throw error;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * @name listMyMemberships
 * @description Lists all organization memberships belonging to a user.
 * @param {string} userId - Authenticated global user identifier.
 * @returns {Promise<Array>} Organization membership summaries.
 */
export const listMyMemberships = async (userId) => {
    const memberships = await OrganizationMembership.find({
        user: userId
    })
        .populate({
            path: "org",
            select: "name slug description logo status"
        })
        .sort({ createdAt: -1, _id: -1 })
        .lean();

    const membershipIds = memberships.map((membership) => membership._id);
    const correctionRecords = membershipIds.length
        ? await MembershipHistory.find({
              user: userId,
              membership: { $in: membershipIds },
              action: "correction_requested"
          })
              .select("membership feedback occurredAt")
              .sort({ occurredAt: -1, _id: -1 })
              .limit(100)
              .lean()
        : [];
    const correctionsByMembership = new Map();
    for (const record of correctionRecords) {
        const membershipId = String(record.membership);
        const entries = correctionsByMembership.get(membershipId) ?? [];
        entries.push({
            id: String(record._id),
            feedback: record.feedback,
            occurredAt: record.occurredAt
        });
        correctionsByMembership.set(membershipId, entries);
    }

    return memberships.map((membership) => ({
        id: membership._id.toString(),
        role: membership.role,
        status: membership.status,
        joinedAt: membership.joinedAt ?? null,
        requestedAt: membership.requestedAt || membership.createdAt,
        rejectionReason: membership.rejectionReason ?? null,
        reviewFeedback:
            correctionsByMembership.get(String(membership._id)) ?? [],
        endedAt: membership.endedAt ?? null,
        endedBy: membership.endedBy?.toString() ?? null,
        endReason: membership.endReason ?? null,
        organization: membership.org
            ? {
                  id: membership.org._id.toString(),
                  name: membership.org.name,
                  slug: membership.org.slug,
                  description: membership.org.description ?? null,
                  logo: serializeOrganizationLogo(membership.org.logo),
                  status: membership.org.status
              }
            : null
    }));
};

/**
 * @name listPendingMemberships
 * @description Retrieves pending membership requests for one organization.
 * @param {Object} options - Listing options.
 * @param {string} options.orgId - Organization identifier.
 * @param {number} options.page - Page number.
 * @param {number} options.limit - Page size.
 * @returns {Promise<Object>} Paginated membership requests.
 */
export const listPendingMemberships = async ({ orgId, page, limit }) => {
    const filter = {
        org: orgId,
        status: "pending"
    };

    const skip = (page - 1) * limit;

    const [memberships, total] = await Promise.all([
        OrganizationMembership.find(filter)
            .sort({ createdAt: 1, _id: 1 })
            .skip(skip)
            .limit(limit)
            .populate({
                path: "user",
                select: "firstName lastName email phone"
            })
            .lean(),

        OrganizationMembership.countDocuments(filter)
    ]);

    return {
        items: memberships.map((membership) => ({
            id: membership._id.toString(),
            role: membership.role,
            status: membership.status,
            createdAt: membership.createdAt,
            user: membership.user
                ? {
                      id: membership.user._id.toString(),
                      firstName: membership.user.firstName,
                      lastName: membership.user.lastName,
                      email: membership.user.email,
                      phone: membership.user.phone ?? null
                  }
                : null
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * Retrieves organization members.
 */
export const listOrganizationMembers = async ({
    orgId,
    page,
    limit,
    status,
    role,
    search
}) => {
    const filter = {
        org: orgId,
        status: status === "ended" ? "suspended" : status,
        ...(status === "ended" ? { endedAt: { $ne: null } } : {}),
        ...(role ? { role } : {})
    };
    if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const candidateIds = await OrganizationMembership.distinct(
            "user",
            filter
        );
        const users = await User.find({
            _id: { $in: candidateIds },
            $or: ["firstName", "lastName", "email"].map((field) => ({
                [field]: { $regex: escaped, $options: "i" }
            }))
        })
            .select("_id")
            .lean();
        filter.user = { $in: users.map((user) => user._id) };
    }
    const skip = (page - 1) * limit;

    const [memberships, total] = await Promise.all([
        OrganizationMembership.find(filter)
            .sort({ joinedAt: -1, createdAt: -1, _id: 1 })
            .skip(skip)
            .limit(limit)
            .populate({
                path: "user",
                select: "firstName lastName email phone"
            })
            .lean(),
        OrganizationMembership.countDocuments(filter)
    ]);

    return {
        items: memberships.map((membership) => ({
            id: membership._id.toString(),
            role: membership.role,
            status: membership.status,
            joinedAt: membership.joinedAt ?? null,
            endedAt: membership.endedAt ?? null,
            createdAt: membership.createdAt,
            user: membership.user
                ? {
                      id: membership.user._id.toString(),
                      firstName: membership.user.firstName,
                      lastName: membership.user.lastName,
                      email: membership.user.email,
                      phone: membership.user.phone ?? null
                  }
                : null
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * @name approveMembership
 * @description Approves a pending organization membership.
 * @param {Object} options - Approval information.
 * @param {string} options.membershipId - Membership identifier.
 * @param {string} options.orgId - Admin's organization identifier.
 * @param {string} options.adminId - Approving admin's user identifier.
 * @returns {Promise<Object>} Updated membership.
 */
export const approveMembership = async ({ membershipId, orgId, adminId }) => {
    const mongoSession = await mongoose.startSession();

    try {
        let result;

        await mongoSession.withTransaction(async () => {
            await lockMembershipAdministrator({
                orgId,
                actorId: adminId,
                session: mongoSession
            });
            const membership = await OrganizationMembership.findOne({
                _id: membershipId,
                org: orgId
            }).session(mongoSession);

            if (!membership) {
                throw createMembershipError(
                    "Membership request was not found.",
                    HTTP_STATUS.NOT_FOUND,
                    "MEMBERSHIP_NOT_FOUND"
                );
            }
            const organization = await Organization.findById(orgId)
                .select("_id slug demoAccess")
                .session(mongoSession)
                .lean();
            await assertDemoSeedMembership({
                organization,
                userId: membership.user,
                role: membership.role,
                session: mongoSession
            });

            if (membership.status !== "pending") {
                throw createMembershipError(
                    "Only pending memberships can be approved.",
                    HTTP_STATUS.CONFLICT,
                    "MEMBERSHIP_INVALID_STATUS"
                );
            }

            await requireTenantIdentityForWrite(membership.user, mongoSession);
            if (!membership.user) {
                throw createMembershipError(
                    "Membership request is missing its user.",
                    HTTP_STATUS.CONFLICT,
                    "MEMBERSHIP_INVALID_USER"
                );
            }

            await assertNoActiveMembershipElsewhere(
                membership.user,
                orgId,
                mongoSession
            );

            const now = new Date();

            membership.status = "approved";
            membership.joinedAt = now;
            membership.approvedBy = adminId;
            membership.approvedAt = now;

            membership.rejectedBy = null;
            membership.rejectedAt = null;
            membership.rejectionReason = null;

            await membership.save({ session: mongoSession });

            result = serializeMembership(membership);
        });

        invalidateDemoCache();
        return result;
    } catch (error) {
        if (error?.code === 11000) {
            throw createMembershipError(
                "The user already has an active approved membership.",
                HTTP_STATUS.CONFLICT,
                "ACTIVE_MEMBERSHIP_EXISTS"
            );
        }
        throw error;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * @name rejectMembership
 * @description Rejects a pending organization membership.
 * @param {Object} options - Rejection information.
 * @param {string} options.membershipId - Membership identifier.
 * @param {string} options.orgId - Admin's organization identifier.
 * @param {string} options.adminId - Rejecting admin's user identifier.
 * @param {string} options.reason - Rejection reason.
 * @returns {Promise<Object>} Updated membership.
 */
export const rejectMembership = async ({
    membershipId,
    orgId,
    adminId,
    reason
}) => {
    const mongoSession = await mongoose.startSession();

    try {
        let result;

        await mongoSession.withTransaction(async () => {
            await lockMembershipAdministrator({
                orgId,
                actorId: adminId,
                session: mongoSession
            });
            const membership = await OrganizationMembership.findOne({
                _id: membershipId,
                org: orgId
            }).session(mongoSession);

            if (!membership) {
                throw createMembershipError(
                    "Membership request was not found.",
                    HTTP_STATUS.NOT_FOUND,
                    "MEMBERSHIP_NOT_FOUND"
                );
            }

            if (membership.status !== "pending") {
                throw createMembershipError(
                    "Only pending memberships can be rejected.",
                    HTTP_STATUS.CONFLICT,
                    "MEMBERSHIP_INVALID_STATUS"
                );
            }

            membership.status = "rejected";
            membership.rejectedBy = adminId;
            membership.rejectedAt = new Date();
            membership.rejectionReason = reason;

            membership.approvedBy = null;
            membership.approvedAt = null;
            membership.joinedAt = null;

            await membership.save({ session: mongoSession });

            result = serializeMembership(membership);
        });

        invalidateDemoCache();
        return result;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * @name suspendMembership
 * @description Suspends an approved membership. Trainer membership suspension
 * also suspends the associated trainer profile in the same transaction.
 * @param {Object} options - Suspension information.
 * @param {string} options.membershipId - Membership identifier.
 * @param {string} options.orgId - Admin's organization identifier.
 * @param {string} options.adminId - Suspending admin's user identifier.
 * @returns {Promise<Object>} Updated membership.
 */
export const suspendMembership = async ({ membershipId, orgId, adminId }) => {
    const mongoSession = await mongoose.startSession();

    try {
        let result;

        await mongoSession.withTransaction(async () => {
            await lockMembershipAdministrator({
                orgId,
                actorId: adminId,
                session: mongoSession
            });
            const membership = await OrganizationMembership.findOne({
                _id: membershipId,
                org: orgId
            }).session(mongoSession);

            if (!membership) {
                throw createMembershipError(
                    "Membership was not found.",
                    HTTP_STATUS.NOT_FOUND,
                    "MEMBERSHIP_NOT_FOUND"
                );
            }

            if (String(membership.user) === String(adminId))
                throw createMembershipError(
                    "Administrators cannot suspend their own membership.",
                    HTTP_STATUS.CONFLICT,
                    "SELF_MEMBERSHIP_SUSPEND_NOT_ALLOWED"
                );

            if (membership.status !== "approved") {
                throw createMembershipError(
                    "Only approved memberships can be suspended.",
                    HTTP_STATUS.CONFLICT,
                    "MEMBERSHIP_INVALID_STATUS"
                );
            }

            await lockIdentityAuthorization(membership.user, mongoSession);

            const now = new Date();

            if (membership.role === "trainer") {
                const trainerProfile = await TrainerProfile.findOne({
                    org: orgId,
                    user: membership.user
                }).session(mongoSession);

                if (!trainerProfile) {
                    throw createMembershipError(
                        "The trainer profile associated with this membership was not found.",
                        HTTP_STATUS.CONFLICT,
                        "TRAINER_PROFILE_NOT_FOUND"
                    );
                }

                trainerProfile.approval.status = "suspended";
                trainerProfile.approval.reviewedBy = adminId;
                trainerProfile.approval.reviewedAt = now;
                trainerProfile.approval.suspendedAt = now;
                trainerProfile.approval.suspensionReason =
                    "Organization membership suspended.";

                await trainerProfile.save({ session: mongoSession });
            }

            membership.status = "suspended";
            membership.suspendedAt = now;
            membership.suspendedBy = adminId;

            await membership.save({ session: mongoSession });

            result = serializeMembership(membership);
        });

        invalidateDemoCache();
        return result;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * @name endMembership
 * @description Formally ends an approved membership using the existing
 * suspended lifecycle state while preserving the historical record.
 *
 * Ending an approved membership releases organization-scoped access and
 * clears the active-approved unique-index state. It does not delete
 * historical memberships or unrelated enrollment/course records.
 *
 * @param {Object} options - Membership-ending information.
 * @param {string} options.membershipId - Membership identifier.
 * @param {string} options.orgId - Organization identifier.
 * @param {string} options.actorId - Authorized administrator identifier.
 * @param {string} options.reason - Audit reason.
 * @returns {Promise<Object>} Updated membership.
 */
export const endMembership = async ({
    membershipId,
    orgId,
    actorId,
    reason
}) => {
    const mongoSession = await mongoose.startSession();

    try {
        let result;

        await mongoSession.withTransaction(async () => {
            await lockMembershipAdministrator({
                orgId,
                actorId,
                session: mongoSession
            });
            const membership = await OrganizationMembership.findOne({
                _id: membershipId,
                org: orgId
            }).session(mongoSession);

            if (!membership) {
                throw createMembershipError(
                    "Membership was not found.",
                    HTTP_STATUS.NOT_FOUND,
                    "MEMBERSHIP_NOT_FOUND"
                );
            }

            if (String(membership.user) === String(actorId)) {
                throw createMembershipError(
                    "Administrators cannot end their own membership. Ask another organization administrator to review the request.",
                    HTTP_STATUS.CONFLICT,
                    "SELF_MEMBERSHIP_END_NOT_ALLOWED"
                );
            }

            if (membership.status !== "approved") {
                throw createMembershipError(
                    "Only approved memberships can be formally ended.",
                    HTTP_STATUS.CONFLICT,
                    "MEMBERSHIP_INVALID_STATUS"
                );
            }

            await lockIdentityAuthorization(membership.user, mongoSession);

            const now = new Date();

            if (membership.role === "trainer") {
                await TrainerProfile.updateOne(
                    {
                        org: orgId,
                        user: membership.user
                    },
                    {
                        $set: {
                            "approval.status": "suspended",
                            "approval.reviewedBy": actorId,
                            "approval.reviewedAt": now,
                            "approval.suspendedAt": now,
                            "approval.suspensionReason":
                                "Organization membership ended."
                        }
                    },
                    {
                        session: mongoSession
                    }
                );
            }

            membership.status = "suspended";
            membership.suspendedAt = now;
            membership.suspendedBy = actorId;
            membership.endedAt = now;
            membership.endedBy = actorId;
            membership.endReason = reason;

            await membership.save({ session: mongoSession });

            await recordAuditEvent({
                scope: "organization",
                organizationId: orgId,
                actor: {
                    id: actorId,
                    type: "user",
                    role: "admin"
                },
                action: "membership.ended",
                category: "membership",
                description: "Organization membership was formally ended.",
                resource: {
                    type: "organization_membership",
                    id: membershipId,
                    name: "Organization membership"
                },
                status: "success",
                severity: "warning",
                source: "api",
                metadata: {
                    membershipId,
                    userId: membership.user.toString(),
                    role: membership.role,
                    reason,
                    joinedAt: membership.joinedAt,
                    approvedAt: membership.approvedAt,
                    endedAt: now
                },
                changes: [
                    {
                        field: "status",
                        before: "approved",
                        after: "suspended"
                    }
                ],
                session: mongoSession
            });

            result = serializeMembership(membership);
        });

        invalidateDemoCache();
        return result;
    } finally {
        await mongoSession.endSession();
    }
};

/**
 * @name getOrganizationMemberIdentity
 * @description Retrieves the minimal identity and membership information
 * required to identify a member within an organization.
 *
 * The membership lookup is scoped by both organization and user. This
 * prevents an administrator from resolving a user's organization identity
 * through a membership belonging to another tenant.
 *
 * @param {object} options - Member identity lookup options.
 * @param {string} options.orgId - Organization identifier.
 * @param {string} options.userId - Target user identifier.
 * @returns {Promise<object>} Minimal member identity information.
 * @throws {AppError} MEMBER_NOT_FOUND when no matching membership exists.
 */
export const getOrganizationMemberIdentity = async ({ orgId, userId }) => {
    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: userId
    })
        .select("role status user")
        .populate("user", "firstName lastName email")
        .lean();

    if (!membership) {
        throw createMembershipError(
            "Member was not found in this organization.",
            HTTP_STATUS.NOT_FOUND,
            "MEMBER_NOT_FOUND"
        );
    }

    return {
        id: String(userId),
        name:
            [membership.user?.firstName, membership.user?.lastName]
                .filter(Boolean)
                .join(" ") || "Member unavailable",
        email: membership.user?.email,
        role: membership.role,
        status: membership.status
    };
};
