/**
 * @file demo.service.js
 * @module demo/demo.service.js
 * @description Provides seed-verified demo discovery, recommendations and sessions.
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
import { comparePassword } from "../auth/auth.utils.js";
import { getDemoAccessConfiguration } from "../settings/settings.service.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";
import AppError from "../../core/errors/AppError.js";
import {
    getDemoCache,
    setDemoCache,
    invalidateDemoCache
} from "./demo.cache.js";
import {
    demoPlatformAccountId,
    getDeterministicDemoMemberIds,
    isDemoSeedOrganization
} from "./demoIdentity.js";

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
        "See the safely limited platform workspace; production controls and records are not available.",
    organization_admin:
        "Explore seeded organization members, courses, settings and reporting.",
    trainer:
        "Explore course delivery, assignments, learner progress and trainer tools.",
    trainee:
        "Explore courses, learning activities, assessments and certificates."
});
const CONFIGURATION_TTL = 60_000;
const CATALOGUE_TTL = 120_000;
const RECOMMENDATION_TTL = 5 * 60_000;
const ORGANIZATION_CHOICES_TTL = 5 * 60_000;

function demoError(message, statusCode, code) {
    return new AppError(message, statusCode, code);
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

async function getCachedDemoConfiguration() {
    const cached = getDemoCache("settings-configuration");
    if (cached) return cached;
    return setDemoCache(
        "settings-configuration",
        await getDemoAccessConfiguration(),
        CONFIGURATION_TTL
    );
}

function createUserMap(users) {
    return new Map(users.map((user) => [String(user._id), user]));
}

function organizationIsolated(
    organization,
    memberships,
    usersById,
    identities
) {
    const organizationId = String(organization._id);
    const orgMemberships = memberships.filter(
        (membership) => String(membership.org) === organizationId
    );
    if (!orgMemberships.length) return false;

    return orgMemberships.every((membership) => {
        const userId = String(membership.user);
        const identity = identities.get(userId);
        const member = usersById.get(userId);
        if (!identity || !member || member.platformRole !== "user")
            return false;
        if (identity.kind === "applicant") return membership.role !== "admin";
        const demoRole = {
            admin: "organization_admin",
            trainer: "trainer",
            trainee: "trainee"
        }[membership.role];
        return (
            identity.role === membership.role &&
            member.demoAccess?.enabled === true &&
            member.demoAccess.role === demoRole &&
            String(member.demoAccess.organization) === organizationId
        );
    });
}

async function passwordMatches(user, password, verifiedHashes, passwordSource) {
    if (!user.passwordHash || !password) return false;
    const cacheKey = `${passwordSource}:${user.passwordHash}`;
    let verification = verifiedHashes.get(cacheKey);
    if (!verification) {
        verification = comparePassword(password, user.passwordHash);
        verifiedHashes.set(cacheKey, verification);
    }
    return verification;
}

async function platformPasswordMatches(user, verifiedHashes) {
    return (
        (await passwordMatches(
            user,
            process.env.INITIAL_ADMIN_PASSWORD,
            verifiedHashes,
            "initial-admin"
        )) ||
        passwordMatches(
            user,
            process.env.DEMO_SEED_PASSWORD,
            verifiedHashes,
            "demo-seed"
        )
    );
}

async function buildEligibleCatalogue(configuration) {
    const cached = getDemoCache("eligible-catalogue");
    if (cached) return cached;
    if (
        !configuration.enabled ||
        (!process.env.DEMO_SEED_PASSWORD && !process.env.INITIAL_ADMIN_PASSWORD)
    ) {
        return setDemoCache("eligible-catalogue", [], CATALOGUE_TTL);
    }

    const organizations = await Organization.find({
        status: "active",
        "demoAccess.enabled": true,
        "demoAccess.dataset": { $type: "string", $ne: "" }
    })
        .select("_id name slug demoAccess.dataset")
        .lean();
    const demoOrganizations = organizations.filter((organization) =>
        isDemoSeedOrganization(organization.demoAccess.dataset, organization)
    );

    const identitiesByOrganization = new Map();
    const identitiesByUser = new Map();
    const candidateIds = new Set([demoPlatformAccountId()]);
    for (const organization of demoOrganizations) {
        const identities = getDeterministicDemoMemberIds(
            organization.demoAccess.dataset,
            organization
        );
        identitiesByOrganization.set(String(organization._id), identities);
        for (const [userId, identity] of identities) {
            if (identity.kind !== "core") continue;
            identitiesByUser.set(userId, {
                ...identity,
                organizationId: String(organization._id),
                organization
            });
            candidateIds.add(userId);
        }
    }

    const organizationIds = demoOrganizations.map((organization) =>
        String(organization._id)
    );
    const memberships = organizationIds.length
        ? await OrganizationMembership.find({
              org: { $in: organizationIds }
          })
              .select("org user role status endedAt")
              .lean()
        : [];
    for (const membership of memberships) {
        candidateIds.add(String(membership.user));
    }

    const users = await User.find({ _id: { $in: [...candidateIds] } })
        .select(
            "_id firstName lastName email status platformRole platformPermissions demoAccess +passwordHash +googleSubject"
        )
        .lean();
    const usersById = createUserMap(users);
    const trainerIds = [...identitiesByUser]
        .filter(([, identity]) => identity.role === "trainer")
        .map(([userId]) => userId);
    const approvedTrainerProfiles = trainerIds.length
        ? await TrainerProfile.find({
              org: { $in: organizationIds },
              user: { $in: trainerIds },
              "approval.status": "approved"
          })
              .select("org user")
              .lean()
        : [];
    const approvedTrainerIdentities = new Set(
        approvedTrainerProfiles.map(
            (profile) => `${String(profile.org)}:${String(profile.user)}`
        )
    );
    const verifiedHashes = new Map();
    const eligible = [];

    for (const organization of demoOrganizations) {
        const organizationId = String(organization._id);
        const identities = identitiesByOrganization.get(organizationId);
        if (
            !organizationIsolated(
                organization,
                memberships,
                usersById,
                identities
            )
        ) {
            continue;
        }

        const orgMemberships = memberships.filter(
            (membership) => String(membership.org) === organizationId
        );
        const membershipsByUser = new Map(
            orgMemberships.map((membership) => [
                String(membership.user),
                membership
            ])
        );

        for (const [userId, identity] of identitiesByUser) {
            if (identity.organizationId !== organizationId) continue;
            const user = usersById.get(userId);
            const membership = membershipsByUser.get(userId);
            const role = {
                admin: "organization_admin",
                trainer: "trainer",
                trainee: "trainee"
            }[identity.role];
            if (
                !user ||
                !membership ||
                user.status !== "active" ||
                user.platformRole !== "user" ||
                user.demoAccess?.enabled !== true ||
                user.demoAccess.role !== role ||
                String(user.demoAccess.organization) !== organizationId ||
                membership.role !== identity.role ||
                membership.status !== "approved" ||
                membership.endedAt ||
                !configuration.roles[role] ||
                (role === "trainer" &&
                    !approvedTrainerIdentities.has(
                        `${organizationId}:${userId}`
                    )) ||
                user.googleSubject ||
                !(await passwordMatches(
                    user,
                    process.env.DEMO_SEED_PASSWORD,
                    verifiedHashes,
                    "demo-seed"
                ))
            ) {
                continue;
            }
            eligible.push({
                _id: userId,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                demoAccess: { role, organization: organizationId },
                organization: {
                    _id: organizationId,
                    name: organization.name,
                    slug: organization.slug
                }
            });
        }
    }

    const platformUser = usersById.get(demoPlatformAccountId());
    if (
        configuration.roles.platform_admin &&
        platformUser?.status === "active" &&
        platformUser.platformRole === "platform_admin" &&
        platformUser.demoAccess?.enabled === true &&
        platformUser.demoAccess.role === "platform_admin" &&
        !platformUser.demoAccess.organization &&
        !platformUser.platformPermissions?.length &&
        !platformUser.googleSubject &&
        (await platformPasswordMatches(platformUser, verifiedHashes))
    ) {
        eligible.push({
            _id: String(platformUser._id),
            firstName: platformUser.firstName,
            lastName: platformUser.lastName,
            email: platformUser.email,
            demoAccess: { role: "platform_admin", organization: null },
            organization: null
        });
    }

    eligible.sort(
        (left, right) =>
            left.demoAccess.role.localeCompare(right.demoAccess.role) ||
            (left.organization?.name ?? "").localeCompare(
                right.organization?.name ?? ""
            ) ||
            left.lastName?.localeCompare(right.lastName ?? "") ||
            left.firstName?.localeCompare(right.firstName ?? "") ||
            String(left._id).localeCompare(String(right._id))
    );
    return setDemoCache("eligible-catalogue", eligible, CATALOGUE_TTL);
}

async function getEligibleDemoAccount(accountId, configuration) {
    const unavailable = () =>
        demoError(
            "This demo account is unavailable.",
            403,
            "DEMO_ACCOUNT_UNAVAILABLE"
        );
    if (!mongoose.isValidObjectId(accountId)) throw unavailable();
    const user = await User.findOne({
        _id: accountId,
        status: "active",
        "demoAccess.enabled": true
    }).select(
        "_id firstName lastName email status platformRole platformPermissions demoAccess +passwordHash +googleSubject"
    );
    if (!user || !user.passwordHash || user.googleSubject) {
        throw unavailable();
    }

    const role = user.demoAccess.role;
    if (!configuration.roles[role]) {
        throw demoError(
            "Demo access for this role is currently unavailable.",
            403,
            "DEMO_ROLE_DISABLED"
        );
    }

    const verifiedHashes = new Map();
    const passwordIsEligible =
        role === "platform_admin"
            ? await platformPasswordMatches(user, verifiedHashes)
            : await passwordMatches(
                  user,
                  process.env.DEMO_SEED_PASSWORD,
                  verifiedHashes,
                  "demo-seed"
              );
    if (!passwordIsEligible) throw unavailable();

    if (role === "platform_admin") {
        if (
            String(user._id) !== demoPlatformAccountId() ||
            user.platformRole !== "platform_admin" ||
            user.platformPermissions?.length ||
            user.demoAccess.organization
        ) {
            throw unavailable();
        }
        return { user, organizationId: null };
    }

    const organizationId = String(user.demoAccess.organization ?? "");
    if (!mongoose.isValidObjectId(organizationId)) throw unavailable();
    const organization = await Organization.findOne({
        _id: organizationId,
        status: "active",
        "demoAccess.enabled": true,
        "demoAccess.dataset": { $type: "string", $ne: "" }
    })
        .select("_id name slug demoAccess.dataset")
        .lean();
    if (
        !organization ||
        !isDemoSeedOrganization(organization.demoAccess.dataset, organization)
    ) {
        throw unavailable();
    }

    const identities = getDeterministicDemoMemberIds(
        organization.demoAccess.dataset,
        organization
    );
    const identity = identities.get(String(user._id));
    const expectedRole = ORG_ROLES[role];
    if (
        !identity ||
        identity.kind !== "core" ||
        identity.role !== expectedRole ||
        user.platformRole !== "user"
    ) {
        throw unavailable();
    }

    const [memberships, memberUsers] = await Promise.all([
        OrganizationMembership.find({ org: organizationId })
            .select("org user role status endedAt")
            .lean(),
        OrganizationMembership.find({ org: organizationId })
            .distinct("user")
            .then((memberIds) =>
                User.find({ _id: { $in: memberIds } })
                    .select("_id platformRole status demoAccess")
                    .lean()
            )
    ]);
    const usersById = createUserMap(memberUsers);
    const membership = memberships.find(
        (item) => String(item.user) === String(user._id)
    );
    if (
        !organizationIsolated(
            organization,
            memberships,
            usersById,
            identities
        ) ||
        !membership ||
        membership.role !== expectedRole ||
        membership.status !== "approved" ||
        membership.endedAt
    ) {
        throw unavailable();
    }

    if (role === "trainer") {
        const approvedProfile = await TrainerProfile.exists({
            org: organizationId,
            user: user._id,
            "approval.status": "approved"
        });
        if (!approvedProfile) throw unavailable();
    }
    return { user, organizationId };
}

/** Returns sanitized demo settings and organizations with eligible accounts. */
export async function getPublicDemoConfiguration() {
    const configuration = await getCachedDemoConfiguration();
    const cached = getDemoCache("public-configuration");
    if (
        cached &&
        JSON.stringify({
            enabled: cached.enabled,
            roles: cached.roles,
            entryPoints: cached.entryPoints
        }) ===
            JSON.stringify({
                enabled: configuration.enabled,
                roles: configuration.roles,
                entryPoints: configuration.entryPoints
            })
    ) {
        return cached;
    }

    let organizations = getDemoCache("organization-choices");
    if (!organizations) {
        const eligible = await buildEligibleCatalogue(configuration);
        organizations = [
            ...new Map(
                eligible
                    .filter((account) => account.organization?._id)
                    .map((account) => [
                        String(account.organization._id),
                        {
                            id: String(account.organization._id),
                            name: account.organization.name,
                            slug: account.organization.slug
                        }
                    ])
            ).values()
        ].sort(
            (left, right) =>
                left.name.localeCompare(right.name) ||
                left.id.localeCompare(right.id)
        );
        setDemoCache(
            "organization-choices",
            organizations,
            ORGANIZATION_CHOICES_TTL
        );
    }
    const result = {
        enabled: configuration.enabled,
        roles: configuration.roles,
        entryPoints: configuration.entryPoints,
        organizations: configuration.enabled ? organizations : []
    };
    return setDemoCache("public-configuration", result, CONFIGURATION_TTL);
}

/** Searches eligible seed accounts. Catalog filtering never authorizes login. */
export async function listDemoAccounts({
    search = "",
    role = null,
    organizationId = null,
    page = 1,
    limit = 12
}) {
    const configuration = await getCachedDemoConfiguration();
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

    const normalizedSearch = search.trim().toLowerCase();
    const cacheKey = `accounts:${JSON.stringify({
        search: normalizedSearch,
        role,
        organizationId,
        page,
        limit
    })}`;
    const cached = getDemoCache(cacheKey);
    if (cached) return cached;

    const eligible = await buildEligibleCatalogue(configuration);
    const filtered = eligible.filter((account) => {
        if (role && account.demoAccess.role !== role) return false;
        if (
            organizationId &&
            String(account.organization?._id) !== organizationId
        )
            return false;
        if (
            !configuration.roles[account.demoAccess.role] ||
            (normalizedSearch &&
                ![
                    account.firstName,
                    account.lastName,
                    account.email,
                    account.organization?.name
                ]
                    .join(" ")
                    .toLowerCase()
                    .includes(normalizedSearch))
        ) {
            return false;
        }
        return true;
    });
    const total = filtered.length;
    return setDemoCache(
        cacheKey,
        {
            items: filtered
                .slice((page - 1) * limit, page * limit)
                .map(publicAccount),
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            enabled: true
        },
        CATALOGUE_TTL
    );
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

/** Returns a cached, highest-scoring eligible account for each enabled role. */
export async function getRecommendedDemoAccounts() {
    const configuration = await getCachedDemoConfiguration();
    if (!configuration.enabled)
        return { items: [], enabled: configuration.enabled };
    const cached = getDemoCache("recommended-accounts");
    if (cached) return cached;
    const enabledRoles = Object.keys(configuration.roles).filter(
        (role) => configuration.roles[role]
    );
    if (!enabledRoles.length)
        return { items: [], enabled: configuration.enabled };

    const candidates = (await buildEligibleCatalogue(configuration)).filter(
        (candidate) => enabledRoles.includes(candidate.demoAccess.role)
    );
    const orgIds = [
        ...new Set(
            candidates
                .map((candidate) => candidate.demoAccess.organization)
                .filter(Boolean)
                .map(String)
        )
    ];
    const organizationObjectIds = orgIds.map(
        (organizationId) => new mongoose.Types.ObjectId(organizationId)
    );
    const userIds = candidates.map(
        (candidate) => new mongoose.Types.ObjectId(candidate._id)
    );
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
        groupedOrganizationCounts(Course, organizationObjectIds, {
            status: { $in: ["published", "ongoing", "completed"] }
        }),
        groupedOrganizationCounts(
            OrganizationMembership,
            organizationObjectIds,
            {
                status: "approved",
                endedAt: null
            }
        ),
        groupedOrganizationCounts(Enrollment, organizationObjectIds, {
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
    const recommended = rankRecommendedAccounts(
        candidates,
        enabledRoles,
        metrics
    ).filter((account) => {
        if (account.role === "platform_admin") return true;
        if (account.role === "trainer")
            return (
                (metrics.coursesByTrainer.get(account.id) ?? 0) > 0 ||
                (metrics.assignmentsByTrainer.get(account.id) ?? 0) > 0
            );
        if (account.role === "organization_admin") {
            const orgId = account.organization?.id;
            return (
                (metrics.coursesByOrg.get(orgId) ?? 0) > 0 ||
                (metrics.enrollmentsByOrg.get(orgId) ?? 0) > 0
            );
        }
        return (
            (metrics.enrollmentsByTrainee.get(account.id) ?? 0) > 0 ||
            (metrics.progressByTrainee.get(account.id) ?? 0) > 0 ||
            (metrics.attemptsByTrainee.get(account.id) ?? 0) > 0 ||
            (metrics.certificatesByTrainee.get(account.id) ?? 0) > 0
        );
    });
    return setDemoCache(
        "recommended-accounts",
        { items: recommended, enabled: configuration.enabled },
        RECOMMENDATION_TTL
    );
}

/** Validates current seed-password and tenant eligibility before session creation. */
export async function startDemoLogin(
    accountId,
    currentRefreshToken,
    requestMetadata
) {
    const configuration = await getDemoAccessConfiguration();
    if (!configuration.enabled) {
        throw demoError(
            "Demo access is currently disabled.",
            403,
            "DEMO_DISABLED"
        );
    }
    const { user, organizationId } = await getEligibleDemoAccount(
        accountId,
        configuration
    );
    const role = user.demoAccess.role;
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
        description: "A seeded demonstration session was started.",
        resource: { type: "demo_account", id: user._id },
        status: "success",
        severity: "info",
        metadata: { role, classification: "seeded_demo" }
    });
    return session;
}

export { invalidateDemoCache };
