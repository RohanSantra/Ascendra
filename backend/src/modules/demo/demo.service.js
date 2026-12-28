/**
 * @file demo.service.js
 * @module demo/demo.service.js
 * @description Provides sanitized demo discovery, recommendation scoring and session startup.
 */

import mongoose from "mongoose";
import User from "../auth/user.model.js";
import Organization from "../organizations/organization.model.js";
import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";
import TrainerProfile from "../trainerProfiles/trainerProfile.model.js";
import Course from "../courses/course.model.js";
import Enrollment from "../enrollments/enrollment.model.js";
import LearningProgress from "../learningProgress/learningProgress.model.js";
import Certificate from "../certifications/certificate.model.js";
import AssessmentAttempt from "../assessments/assessmentAttempt/assessmentAttempt.model.js";
import TrainerAssignment from "../trainerAssignments/trainerAssignment.model.js";
import { createDemoAuthenticatedSession } from "../auth/auth.service.js";
import { getDemoAccessConfiguration } from "../settings/settings.service.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";
import AppError from "../../core/errors/AppError.js";

const ORG_ROLES = Object.freeze({
    organization_admin: "admin",
    trainer: "trainer",
    trainee: "trainee"
});

const ROLE_LABELS = Object.freeze({
    platform_admin: "Platform administrator",
    organization_admin: "Organization administrator",
    trainer: "Trainer",
    trainee: "Trainee"
});

const RECOMMENDATIONS = Object.freeze({
    platform_admin:
        "Best for exploring the platform administration experience.",
    organization_admin:
        "Best for exploring organization members, courses and reporting.",
    trainer:
        "Best for exploring course delivery, assignments and trainer tools.",
    trainee:
        "Best for exploring courses, progress, assessments and certificates."
});

function demoError(message, statusCode, code) {
    return new AppError(message, statusCode, code);
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function publicAccount(account) {
    const role = account.demoAccess.role;
    return {
        id: String(account._id),
        name: `${account.firstName} ${account.lastName}`.trim(),
        email: account.email,
        role,
        roleLabel: ROLE_LABELS[role],
        recommendation: RECOMMENDATIONS[role],
        organization: account.organization?._id
            ? {
                  id: String(account.organization._id),
                  name: account.organization.name,
                  slug: account.organization.slug
              }
            : null
    };
}

function accountPipeline({ role, organizationId, search }) {
    const match = { status: "active", "demoAccess.enabled": true };
    match.$or = [
        { "demoAccess.role": { $ne: "platform_admin" } },
        {
            "demoAccess.role": "platform_admin",
            platformRole: "platform_admin",
            platformPermissions: { $size: 0 },
            passwordHash: { $exists: false },
            googleSubject: { $exists: false }
        }
    ];
    if (role) match["demoAccess.role"] = role;
    if (organizationId) {
        match["demoAccess.organization"] = new mongoose.Types.ObjectId(
            organizationId
        );
    }
    return [
        { $match: match },
        {
            $lookup: {
                from: Organization.collection.name,
                localField: "demoAccess.organization",
                foreignField: "_id",
                as: "organization"
            }
        },
        {
            $unwind: {
                path: "$organization",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $match: {
                $or: [
                    { "demoAccess.role": "platform_admin" },
                    {
                        "organization.status": "active",
                        "organization.demoAccess.enabled": true
                    }
                ]
            }
        },
        ...(search
            ? [
                  {
                      $match: {
                          $or: [
                              {
                                  firstName: new RegExp(
                                      escapeRegExp(search),
                                      "i"
                                  )
                              },
                              {
                                  lastName: new RegExp(
                                      escapeRegExp(search),
                                      "i"
                                  )
                              },
                              { email: new RegExp(escapeRegExp(search), "i") },
                              {
                                  "organization.name": new RegExp(
                                      escapeRegExp(search),
                                      "i"
                                  )
                              }
                          ]
                      }
                  }
              ]
            : []),
        {
            $lookup: {
                from: OrganizationMembership.collection.name,
                let: {
                    accountId: "$_id",
                    organizationId: "$demoAccess.organization",
                    demoRole: "$demoAccess.role"
                },
                pipeline: [
                    {
                        $match: {
                            status: "approved",
                            endedAt: null,
                            $expr: {
                                $and: [
                                    { $eq: ["$user", "$$accountId"] },
                                    { $eq: ["$org", "$$organizationId"] },
                                    {
                                        $eq: [
                                            "$role",
                                            {
                                                $switch: {
                                                    branches: [
                                                        {
                                                            case: {
                                                                $eq: [
                                                                    "$$demoRole",
                                                                    "organization_admin"
                                                                ]
                                                            },
                                                            then: "admin"
                                                        },
                                                        {
                                                            case: {
                                                                $eq: [
                                                                    "$$demoRole",
                                                                    "trainer"
                                                                ]
                                                            },
                                                            then: "trainer"
                                                        }
                                                    ],
                                                    default: "trainee"
                                                }
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    },
                    { $limit: 1 }
                ],
                as: "membership"
            }
        },
        {
            $match: {
                $or: [
                    { "demoAccess.role": "platform_admin" },
                    { "membership.0": { $exists: true } }
                ]
            }
        },
        {
            $lookup: {
                from: TrainerProfile.collection.name,
                let: {
                    accountId: "$_id",
                    organizationId: "$demoAccess.organization"
                },
                pipeline: [
                    {
                        $match: {
                            "approval.status": "approved",
                            $expr: {
                                $and: [
                                    { $eq: ["$user", "$$accountId"] },
                                    { $eq: ["$org", "$$organizationId"] }
                                ]
                            }
                        }
                    },
                    { $limit: 1 }
                ],
                as: "approvedTrainerProfile"
            }
        },
        {
            $match: {
                $or: [
                    { "demoAccess.role": { $ne: "trainer" } },
                    { "approvedTrainerProfile.0": { $exists: true } }
                ]
            }
        },
        {
            $project: {
                _id: 1,
                firstName: 1,
                lastName: 1,
                email: 1,
                demoAccess: 1,
                organization: {
                    _id: "$organization._id",
                    name: "$organization.name",
                    slug: "$organization.slug"
                }
            }
        },
        {
            $sort: {
                "demoAccess.role": 1,
                "organization.name": 1,
                lastName: 1,
                firstName: 1,
                _id: 1
            }
        }
    ];
}

/** Returns the public demo flags and demo-designated organization choices. */
export async function getPublicDemoConfiguration() {
    const configuration = await getDemoAccessConfiguration();
    const organizations = configuration.enabled
        ? await User.aggregate([
              {
                  $match: {
                      status: "active",
                      "demoAccess.enabled": true,
                      "demoAccess.role": { $ne: "platform_admin" }
                  }
              },
              { $group: { _id: "$demoAccess.organization" } },
              {
                  $lookup: {
                      from: Organization.collection.name,
                      localField: "_id",
                      foreignField: "_id",
                      as: "organization"
                  }
              },
              { $unwind: "$organization" },
              {
                  $match: {
                      "organization.status": "active",
                      "organization.demoAccess.enabled": true
                  }
              },
              {
                  $project: {
                      _id: "$organization._id",
                      name: "$organization.name",
                      slug: "$organization.slug"
                  }
              },
              { $sort: { name: 1, _id: 1 } }
          ])
        : [];
    return {
        enabled: configuration.enabled,
        roles: configuration.roles,
        entryPoints: configuration.entryPoints,
        organizations: organizations.map((organization) => ({
            id: String(organization._id),
            name: organization.name,
            slug: organization.slug
        }))
    };
}

/** Searches and pages through explicitly designated, currently usable demo accounts. */
export async function listDemoAccounts({
    search = "",
    role = null,
    organizationId = null,
    page = 1,
    limit = 12
}) {
    const configuration = await getDemoAccessConfiguration();
    if (!configuration.enabled) {
        return {
            items: [],
            page,
            limit,
            total: 0,
            totalPages: 0,
            enabled: false
        };
    }
    if (role && !configuration.roles[role]) {
        return {
            items: [],
            page,
            limit,
            total: 0,
            totalPages: 0,
            enabled: true
        };
    }

    const pipeline = accountPipeline({ role, organizationId, search });
    const [result] = await User.aggregate([
        ...pipeline,
        {
            $facet: {
                items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
                count: [{ $count: "total" }]
            }
        }
    ]);
    const total = result?.count?.[0]?.total ?? 0;
    return {
        items: (result?.items ?? []).map(publicAccount),
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        enabled: true
    };
}

async function groupedCounts(Model, field, ids, match = {}) {
    if (!ids.length) return new Map();
    const rows = await Model.aggregate([
        { $match: { ...match, [field]: { $in: ids } } },
        { $group: { _id: `$${field}`, count: { $sum: 1 } } }
    ]);
    return new Map(rows.map((row) => [String(row._id), row.count]));
}

async function groupedOrganizationCounts(Model, organizationIds, match = {}) {
    if (!organizationIds.length) return new Map();
    const rows = await Model.aggregate([
        { $match: { ...match, org: { $in: organizationIds } } },
        { $group: { _id: "$org", count: { $sum: 1 } } }
    ]);
    return new Map(rows.map((row) => [String(row._id), row.count]));
}

/** Scores an eligible account using bounded, role-specific sample-data counts. */
export function scoreAccount(account, metrics) {
    const key = String(account._id);
    const organizationKey = String(account.demoAccess.organization ?? "");
    if (account.demoAccess.role === "platform_admin") return 100;
    if (account.demoAccess.role === "organization_admin") {
        return (
            Math.min(metrics.coursesByOrg.get(organizationKey) ?? 0, 20) * 4 +
            Math.min(metrics.membersByOrg.get(organizationKey) ?? 0, 40) * 2 +
            Math.min(metrics.enrollmentsByOrg.get(organizationKey) ?? 0, 40)
        );
    }
    if (account.demoAccess.role === "trainer") {
        return (
            20 +
            Math.min(metrics.coursesByTrainer.get(key) ?? 0, 8) * 8 +
            Math.min(metrics.assignmentsByTrainer.get(key) ?? 0, 8) * 4
        );
    }
    return (
        Math.min(metrics.enrollmentsByTrainee.get(key) ?? 0, 8) * 5 +
        Math.min(metrics.progressByTrainee.get(key) ?? 0, 10) * 3 +
        Math.min(metrics.attemptsByTrainee.get(key) ?? 0, 5) * 4 +
        Math.min(metrics.certificatesByTrainee.get(key) ?? 0, 3) * 8
    );
}

/** Selects one score-maximizing account per enabled role with stable tie-breaking. */
export function rankRecommendedAccounts(candidates, enabledRoles, metrics) {
    return enabledRoles
        .map(
            (role) =>
                candidates
                    .filter((candidate) => candidate.demoAccess.role === role)
                    .map((candidate) => ({
                        ...publicAccount(candidate),
                        score: scoreAccount(candidate, metrics)
                    }))
                    .sort(
                        (left, right) =>
                            right.score - left.score ||
                            left.id.localeCompare(right.id)
                    )[0]
        )
        .filter(Boolean)
        .map(({ score: _score, ...account }) => ({
            ...account,
            recommended: true
        }));
}

/** Returns the highest-scoring usable account for each globally enabled role. */
export async function getRecommendedDemoAccounts() {
    const configuration = await getDemoAccessConfiguration();
    const enabledRoles = Object.keys(configuration.roles).filter(
        (role) => configuration.enabled && configuration.roles[role]
    );
    if (!enabledRoles.length)
        return { items: [], enabled: configuration.enabled };

    const candidates = await User.aggregate(
        accountPipeline({ role: null, organizationId: null, search: "" })
    );
    const orgIds = candidates
        .map((candidate) => candidate.demoAccess.organization)
        .filter(Boolean);
    const userIds = candidates.map((candidate) => candidate._id);
    const [
        coursesByOrg,
        membersByOrg,
        enrollmentsByOrg,
        coursesByTrainer,
        assignmentsByTrainer,
        enrollmentsByTrainee,
        progressByTrainee,
        attemptsByTrainee,
        certificatesByTrainee
    ] = await Promise.all([
        groupedOrganizationCounts(Course, orgIds, {
            status: { $in: ["published", "ongoing", "completed"] }
        }),
        groupedOrganizationCounts(OrganizationMembership, orgIds, {
            status: "approved",
            endedAt: null
        }),
        groupedOrganizationCounts(Enrollment, orgIds, {
            status: { $nin: ["withdrawn", "cancelled"] }
        }),
        groupedCounts(Course, "trainer", userIds, {
            status: { $in: ["published", "ongoing", "completed"] }
        }),
        groupedCounts(TrainerAssignment, "trainer", userIds, {
            status: { $ne: "cancelled" }
        }),
        groupedCounts(Enrollment, "trainee", userIds, {
            status: { $nin: ["withdrawn", "cancelled"] }
        }),
        groupedCounts(LearningProgress, "trainee", userIds),
        groupedCounts(AssessmentAttempt, "trainee", userIds),
        groupedCounts(Certificate, "trainee", userIds)
    ]);
    const metrics = {
        coursesByOrg,
        membersByOrg,
        enrollmentsByOrg,
        coursesByTrainer,
        assignmentsByTrainer,
        enrollmentsByTrainee,
        progressByTrainee,
        attemptsByTrainee,
        certificatesByTrainee
    };
    const items = rankRecommendedAccounts(candidates, enabledRoles, metrics);

    return { items, enabled: configuration.enabled };
}

/** Validates eligibility and starts a normal, server-marked read-only session. */
export async function startDemoLogin(
    accountId,
    currentRefreshToken,
    requestMetadata
) {
    if (!mongoose.isValidObjectId(accountId)) {
        throw demoError(
            "This demo account is unavailable.",
            404,
            "DEMO_ACCOUNT_UNAVAILABLE"
        );
    }
    const user = await User.findOne({
        _id: accountId,
        status: "active",
        "demoAccess.enabled": true
    }).select("+passwordHash +googleSubject");
    if (!user) {
        throw demoError(
            "This demo account is unavailable.",
            404,
            "DEMO_ACCOUNT_UNAVAILABLE"
        );
    }

    const role = user.demoAccess.role;
    const configuration = await getDemoAccessConfiguration();
    if (!configuration.enabled) {
        throw demoError(
            "Demo access is currently disabled.",
            403,
            "DEMO_DISABLED"
        );
    }
    if (!configuration.roles[role]) {
        throw demoError(
            "Demo access for this role is currently disabled.",
            403,
            "DEMO_ROLE_DISABLED"
        );
    }

    let organizationId = null;
    if (role === "platform_admin") {
        if (
            user.platformRole !== "platform_admin" ||
            user.platformPermissions?.length ||
            user.passwordHash ||
            user.googleSubject ||
            user.demoAccess.organization
        ) {
            throw demoError(
                "This platform demo account is unavailable.",
                403,
                "DEMO_ACCOUNT_UNAVAILABLE"
            );
        }
    } else {
        organizationId = String(user.demoAccess.organization ?? "");
        if (!mongoose.isValidObjectId(organizationId)) {
            throw demoError(
                "This demo account has no valid organization.",
                403,
                "DEMO_ACCOUNT_UNAVAILABLE"
            );
        }
        const expectedRole = ORG_ROLES[role];
        const [organization, membership] = await Promise.all([
            Organization.findOne({
                _id: organizationId,
                status: "active",
                "demoAccess.enabled": true
            }).lean(),
            OrganizationMembership.findOne({
                org: organizationId,
                user: user._id,
                role: expectedRole,
                status: "approved",
                endedAt: null
            }).lean()
        ]);
        if (!organization || !membership) {
            throw demoError(
                "This demo account or its organization is unavailable.",
                403,
                "DEMO_ACCOUNT_UNAVAILABLE"
            );
        }
        if (role === "trainer") {
            const approvedProfile = await TrainerProfile.exists({
                org: organizationId,
                user: user._id,
                "approval.status": "approved"
            });
            if (!approvedProfile) {
                throw demoError(
                    "This trainer demo account is not approved.",
                    403,
                    "DEMO_ACCOUNT_UNAVAILABLE"
                );
            }
        }

        const memberIds = await OrganizationMembership.find({
            org: organizationId
        }).distinct("user");
        const designatedCount = await User.countDocuments({
            _id: { $in: memberIds },
            "demoAccess.enabled": true,
            "demoAccess.organization": organizationId
        });
        if (designatedCount !== memberIds.length) {
            throw demoError(
                "This demo organization is not safely isolated.",
                403,
                "DEMO_ORGANIZATION_NOT_ISOLATED"
            );
        }
    }

    const session = await createDemoAuthenticatedSession(user, {
        role,
        organizationId,
        currentRefreshToken,
        ...requestMetadata
    });
    await recordAuditEvent({
        scope: role === "platform_admin" ? "platform" : "organization",
        organizationId,
        actor: {
            id: user._id,
            type: role === "platform_admin" ? "platform_admin" : "user",
            role: ORG_ROLES[role] ?? null
        },
        action: "demo.session.started",
        category: "security",
        description: "A read-only demo session was started.",
        resource: { type: "demo_account", id: user._id },
        status: "success",
        severity: "info",
        metadata: { role }
    });
    return session;
}
