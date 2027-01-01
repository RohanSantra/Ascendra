#!/usr/bin/env node

/**
 * Ascendra extended development fixture seeder.
 *
 * Complements seed-demo-data.js with high-volume records for the remaining
 * user-facing and operational models. All records are synthetic and carry
 * stable deterministic IDs so reruns are additive and idempotent.
 *
 * Safety:
 * - Dry-run is the default.
 * - Writes require --apply and an exact --confirm-db value.
 * - Production environments and production-looking database names are refused.
 * - Platform administrators are looked up, never created or promoted here.
 * - Platform administrators are explicitly checked for organization membership.
 * - Sessions contain hashes that do not correspond to usable refresh tokens and
 *   are inserted as revoked records only.
 * - TTL-managed reset tokens and upload intents are intentionally not fabricated.
 *
 * Run after:
 *   npm run bootstrap
 *   node scripts/seed-demo-data.js --apply --confirm-db <database>
 *
 * Then:
 *   node scripts/seed-extended-demo-data.js --apply --confirm-db <database>
 */

import crypto from "node:crypto";
import path from "node:path";
import { readFile } from "node:fs/promises";
import mongoose from "mongoose";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import { hashPassword } from "../src/modules/auth/auth.utils.js";

import User from "../src/modules/auth/user.model.js";
import Session from "../src/modules/sessions/session.model.js";
import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import MembershipHistory from "../src/modules/organizationMemberships/history/membershipHistory.model.js";
import ProfessionalProfile from "../src/modules/users/professionalProfile/professionalProfile.model.js";

import Course from "../src/modules/courses/course.model.js";
import CourseCurriculum, {
    CurriculumSnapshot
} from "../src/modules/courses/curriculum/courseCurriculum.model.js";
import Enrollment from "../src/modules/enrollments/enrollment.model.js";
import CourseEnrollmentRequest from "../src/modules/enrollments/courseEnrollmentRequest.model.js";
import CourseEnrollmentInvitation from "../src/modules/enrollments/courseEnrollmentInvitation.model.js";
import Assessment from "../src/modules/assessments/assessment/assessment.model.js";
import QuestionBank from "../src/modules/assessments/questionBank/questionBank.model.js";
import {
    Questionnaire,
    QuestionnaireResponse
} from "../src/modules/assessments/questionnaire/questionnaire.model.js";
import CalendarEvent from "../src/modules/calendar/calendarEvent.model.js";
import { DeadlineDispatch } from "../src/modules/calendar/reminders/deadlineDispatch.model.js";

import SupportCase, {
    CaseMessage,
    CaseAttachment
} from "../src/modules/support/supportCase.model.js";

import Notification from "../src/modules/notifications/notification.model.js";
import { NotificationPreference } from "../src/modules/notifications/account/notificationPreference.model.js";
import NotificationDelivery from "../src/modules/notifications/delivery/notificationDelivery.model.js";
import { NotificationFanout } from "../src/modules/notifications/fanout/notificationFanout.model.js";

import Announcement from "../src/modules/announcements/announcement.model.js";
import AuditLog from "../src/modules/auditLogs/auditLog.model.js";
import PlatformSettings from "../src/modules/settings/platformSettings.model.js";
import GovernanceGuard from "../src/modules/users/administration/governanceGuard.model.js";
import { SEED_ASSET_ROOT } from "./lib/seed-assets.js";
import {
    DEMO_APPLICATION_STATUS_KEYS,
    demoSeedApplicantUserId,
    isDemoSeedCourse,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const SUPPORT_STATUSES = [
    "submitted",
    "acknowledged",
    "under_review",
    "waiting_for_reporter",
    "escalated",
    "resolved",
    "closed",
    "reopened"
];
const SUPPORT_ATTACHMENT_ASSETS = [
    { filename: "Demo_Support_Attachment.pdf", mimeType: "application/pdf" },
    { filename: "Demo_Support_Screenshot.png", mimeType: "image/png" }
].map((asset) => ({
    ...asset,
    filePath: path.join(SEED_ASSET_ROOT, "support", asset.filename)
}));

function parseArgs(argv) {
    const options = {
        apply: false,
        dataset: "ascendra-demo-v1",
        confirmDb: null,
        supportCasesPerOrg: 40
    };

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") {
            options.apply = true;
        } else if (token === "--help" || token === "-h") {
            options.help = true;
        } else if (token.startsWith("--")) {
            const value = argv[index + 1];
            if (!value || value.startsWith("--")) {
                throw new Error(`Missing value for ${token}.`);
            }
            index += 1;
            const key = {
                "--dataset": "dataset",
                "--confirm-db": "confirmDb",
                "--support-cases-per-org": "supportCasesPerOrg"
            }[token];
            if (!key) throw new Error(`Unknown option: ${token}`);
            options[key] = key === "supportCasesPerOrg" ? Number(value) : value;
        } else {
            throw new Error(`Unexpected argument: ${token}`);
        }
    }

    if (options.help) return options;
    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error(
            "--dataset must be 3-51 letters, numbers, dots, underscores or hyphens."
        );
    }
    if (
        !Number.isInteger(options.supportCasesPerOrg) ||
        options.supportCasesPerOrg < 8 ||
        options.supportCasesPerOrg > 100
    ) {
        throw new Error("--support-cases-per-org must be between 8 and 100.");
    }
    if (options.apply && !options.confirmDb) {
        throw new Error("--apply requires --confirm-db <exact-database-name>.");
    }
    return options;
}

function printHelp() {
    console.log(`
Ascendra extended development fixture seeder

Options:
  --dataset NAME                 Same dataset namespace used by seed-demo-data.js
  --support-cases-per-org N      Support cases per active demo organization (8-100, default 40)
  --apply                        Write records (dry-run is the default)
  --confirm-db NAME              Exact connected database name required with --apply
  --help                         Show this help

This script must run after seed-demo-data.js and npm run bootstrap.
`);
}

function slugify(value) {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function stableHex(dataset, collection, key) {
    return crypto
        .createHash("sha256")
        .update(`${dataset}:${collection}:${key}`)
        .digest("hex");
}

function stableObjectId(dataset, collection, key) {
    return new mongoose.Types.ObjectId(
        stableHex(dataset, collection, key).slice(0, 24)
    );
}

function stableTokenHash(dataset, key) {
    return stableHex(dataset, "non-authentic-session", key);
}

function dateDaysAgo(days) {
    return new Date(Date.now() - days * DAY_MS);
}

function deterministicIndex(key, length) {
    const value = Number.parseInt(
        crypto
            .createHash("sha256")
            .update(String(key))
            .digest("hex")
            .slice(0, 8),
        16
    );
    return value % length;
}

async function insertMissing(Model, records, label, batchSize = 500) {
    if (!records.length) return { inserted: 0, existing: 0 };

    const existingIds = new Set();
    const ids = records.map((record) => record._id);

    for (let offset = 0; offset < ids.length; offset += 800) {
        const existing = await Model.find({
            _id: { $in: ids.slice(offset, offset + 800) }
        })
            .select("_id")
            .lean();

        for (const row of existing) existingIds.add(String(row._id));
    }

    const missing = records.filter(
        (record) => !existingIds.has(String(record._id))
    );

    let inserted = 0;
    for (let offset = 0; offset < missing.length; offset += batchSize) {
        const batch = missing.slice(offset, offset + batchSize);
        const result = await Model.insertMany(batch, { ordered: true });
        inserted += result.length;
        console.log(`  ${label}: ${inserted}/${missing.length}`);
    }

    return {
        inserted,
        existing: records.length - missing.length
    };
}

function membershipSnapshot(membership) {
    return {
        role: membership.role,
        status: membership.status,
        requestedAt: membership.requestedAt ?? membership.createdAt,
        joinedAt: membership.joinedAt ?? null,
        approvedAt: membership.approvedAt ?? null,
        approvedBy: membership.approvedBy ?? null,
        rejectedAt: membership.rejectedAt ?? null,
        rejectedBy: membership.rejectedBy ?? null,
        rejectionReason: membership.rejectionReason ?? null,
        suspendedAt: membership.suspendedAt ?? null,
        suspendedBy: membership.suspendedBy ?? null,
        endedAt: membership.endedAt ?? null,
        endedBy: membership.endedBy ?? null,
        endReason: membership.endReason ?? null
    };
}

function buildCurriculumSections(courseTitle) {
    const sections = [
        "Orientation and outcomes",
        "Core knowledge",
        "Tools and techniques",
        "Guided practice",
        "Workplace application",
        "Assessment and reflection"
    ];
    const chapters = [
        "Course orientation and learning goals",
        "Baseline knowledge and expectations",
        "Key terms and shared vocabulary",
        "Foundational concepts",
        "How the concepts connect",
        "Principles and decision criteria",
        "Common tools and their purpose",
        "Selecting the right approach",
        "Reading examples and reference material",
        "Quality and safety considerations",
        "Planning a task",
        "Breaking work into manageable steps",
        "Demonstration: a worked example",
        "Guided exercise: first attempt",
        "Guided exercise: review and improve",
        "Troubleshooting common mistakes",
        "Using feedback to improve results",
        "Working through a realistic scenario",
        "Applying the method to a new context",
        "Communicating decisions clearly",
        "Collaborating with stakeholders",
        "Documenting work and outcomes",
        "Handling exceptions and risks",
        "Improving a process over time",
        "Workplace case study",
        "Independent practice",
        "Knowledge review",
        "Applied skills checkpoint",
        "Personal action plan",
        "Final reflection and next steps"
    ];

    return sections.map((sectionTitle, sectionIndex) => ({
        id: `section-${String(sectionIndex + 1).padStart(2, "0")}`,
        title: sectionTitle,
        modules: chapters
            .slice(sectionIndex * 5, sectionIndex * 5 + 5)
            .map((title, moduleIndex) => {
                const chapter = sectionIndex * 5 + moduleIndex + 1;
                const lessonTitle =
                    chapter === 1 ? `${courseTitle}: ${title}` : title;
                return {
                    id: `module-chapter-${String(chapter).padStart(2, "0")}`,
                    title: `Chapter ${String(chapter).padStart(2, "0")}: ${title}`,
                    lessons: [
                        {
                            id: `lesson-chapter-${String(chapter).padStart(2, "0")}`,
                            title: lessonTitle,
                            description: `Learn, practice, and apply this part of ${courseTitle} with a short guided activity.`,
                            required: true,
                            materials: []
                        }
                    ]
                };
            })
    }));
}

function buildQuestionnaireQuestions() {
    return [
        {
            id: "q-explanation",
            prompt: "How clearly did the trainer explain the learning concepts?",
            type: "rating",
            required: true,
            options: []
        },
        {
            id: "q-practice",
            prompt: "Which activity was most useful?",
            type: "single_choice",
            required: true,
            options: [
                "Demonstration",
                "Guided practice",
                "Group discussion",
                "Independent exercise"
            ]
        },
        {
            id: "q-improvement",
            prompt: "What should be improved in the next session?",
            type: "text",
            required: false,
            options: []
        }
    ];
}

function buildAuditRecord(
    dataset,
    {
        scope,
        organizationId = null,
        actor,
        actorRole,
        action,
        category,
        description,
        resourceType,
        resourceId,
        resourceName,
        severity = "info",
        status = "success",
        occurredAt = new Date(),
        metadata = {}
    }
) {
    return {
        _id: stableObjectId(
            dataset,
            "audit-log",
            `${scope}:${action}:${resourceId}:${occurredAt.toISOString()}`
        ),
        scope,
        organizationId,
        actorId: actor?._id ?? null,
        actorType: actor ? "user" : "system",
        actorName: actor
            ? [actor.firstName, actor.lastName].filter(Boolean).join(" ")
            : "Ascendra demo seeder",
        actorEmail: actor?.email ?? null,
        actorRole: actorRole ?? null,
        action,
        category,
        description,
        resourceType,
        resourceId: String(resourceId ?? ""),
        resourceName: resourceName ?? null,
        status,
        severity,
        occurredAt,
        metadata: { ...metadata, demoDataset: dataset, synthetic: true },
        changes: [],
        requestId: null,
        correlationId: `demo:${dataset}`,
        ipAddress: null,
        userAgent: null,
        source: "system",
        createdAt: occurredAt,
        updatedAt: occurredAt
    };
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        printHelp();
        return;
    }

    const configuredPassword = process.env.DEMO_SEED_PASSWORD;
    if (options.apply && !configuredPassword) {
        throw new Error(
            "Set DEMO_SEED_PASSWORD in the local backend environment before applying seed records."
        );
    }
    if (options.apply && configuredPassword.length < 15) {
        throw new Error("DEMO_SEED_PASSWORD must be at least 15 characters.");
    }
    if (options.apply && Buffer.byteLength(configuredPassword, "utf8") > 72) {
        throw new Error("DEMO_SEED_PASSWORD must not exceed 72 UTF-8 bytes.");
    }

    if (env.nodeEnv === "production") {
        throw new Error("Refusing to seed because NODE_ENV=production.");
    }

    const supportAttachmentBuffers = await Promise.all(
        SUPPORT_ATTACHMENT_ASSETS.map(async (asset) => ({
            ...asset,
            data: await readFile(asset.filePath)
        }))
    );

    await connectDatabase();

    try {
        const databaseName = mongoose.connection.name;
        if (/prod|production|live/i.test(databaseName)) {
            throw new Error(
                `Refusing production-looking database '${databaseName}'.`
            );
        }
        if (options.apply && options.confirmDb !== databaseName) {
            throw new Error(
                `Database confirmation mismatch. Connected to '${databaseName}'.`
            );
        }

        const datasetSlug = slugify(options.dataset);
        const organizationPrefix = `demo-${datasetSlug}-`;
        const organizationRegex = new RegExp(
            `^${organizationPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
        );

        const platformEmail = env.bootstrap.admin.email?.trim().toLowerCase();
        const platformAdmin = platformEmail
            ? await User.findOne({
                  email: platformEmail,
                  platformRole: "platform_admin",
                  status: "active"
              })
                  .select(
                      "firstName lastName email platformRole platformPermissions status"
                  )
                  .lean()
            : await User.findOne({
                  platformRole: "platform_admin",
                  status: "active"
              })
                  .select(
                      "firstName lastName email platformRole platformPermissions status"
                  )
                  .lean();

        if (!platformAdmin) {
            throw new Error(
                "No active platform administrator found. Run npm run bootstrap first."
            );
        }

        const platformMembership = await OrganizationMembership.exists({
            user: platformAdmin._id
        });

        if (platformMembership) {
            throw new Error(
                "The platform administrator has an active organization membership. Resolve this identity conflict before seeding."
            );
        }

        const organizations = await Organization.find({
            slug: organizationRegex,
            status: "active"
        })
            .lean()
            .then((rows) =>
                rows.filter((organization) =>
                    isDemoSeedOrganization(options.dataset, organization)
                )
            );

        if (!organizations.length) {
            throw new Error(
                "No active organizations found for this dataset. Run seed-demo-data.js first and use the same --dataset value."
            );
        }

        const organizationIds = organizations.map((org) => org._id);

        const [
            users,
            memberships,
            courses,
            enrollments,
            assessments,
            announcements
        ] = await Promise.all([
            User.find({
                email: new RegExp(
                    `@${options.dataset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.test$`,
                    "i"
                )
            })
                .select("firstName lastName email status platformRole")
                .lean(),
            OrganizationMembership.find({
                org: { $in: organizationIds }
            }).lean(),
            Course.find({ org: { $in: organizationIds } })
                .lean()
                .then((rows) =>
                    rows.filter((course) => {
                        const organization = organizations.find(
                            (item) => String(item._id) === String(course.org)
                        );
                        return isDemoSeedCourse(
                            options.dataset,
                            organization,
                            course._id
                        );
                    })
                ),
            Enrollment.find({ org: { $in: organizationIds } }).lean(),
            // Answer keys are hidden by default, but the bank copy requires them.
            Assessment.find({ org: { $in: organizationIds } })
                .select("+questions.correctOptionId")
                .lean(),
            Announcement.find({ org: { $in: organizationIds } }).lean()
        ]);

        if (!users.length || !memberships.length || !courses.length) {
            throw new Error(
                "The base demo dataset is incomplete. Seed users, memberships and courses first."
            );
        }

        const userById = new Map(users.map((user) => [String(user._id), user]));
        const organizationById = new Map(
            organizations.map((org) => [String(org._id), org])
        );
        const membershipByOrg = new Map();
        for (const membership of memberships) {
            const key = String(membership.org);
            if (!membershipByOrg.has(key)) membershipByOrg.set(key, []);
            membershipByOrg.get(key).push(membership);
        }

        const adminByOrg = new Map();
        for (const org of organizations) {
            const adminMembership = (
                membershipByOrg.get(String(org._id)) ?? []
            ).find(
                (membership) =>
                    membership.role === "admin" &&
                    membership.status === "approved"
            );
            if (!adminMembership) continue;
            adminByOrg.set(
                String(org._id),
                userById.get(String(adminMembership.user))
            );
        }

        const passwordHash = options.apply
            ? await hashPassword(configuredPassword)
            : "DRY_RUN_HASH";
        const records = {
            applicantUsers: [],
            applicationOrganizations: [],
            sessions: [],
            professionalProfiles: [],
            notificationPreferences: [],
            membershipHistory: [],
            curricula: [],
            curriculumSnapshots: [],
            questionBank: [],
            questionnaires: [],
            questionnaireResponses: [],
            calendarEvents: [],
            deadlineDispatches: [],
            supportCases: [],
            caseMessages: [],
            caseAttachments: [],
            notifications: [],
            notificationDeliveries: [],
            notificationFanouts: [],
            auditLogs: [],
            courseEnrollmentRequests: [],
            courseEnrollmentInvitations: []
        };

        const now = new Date();

        /*
         * Platform organization application fixtures.
         * Applicants are ordinary users with no organization membership.
         * Platform administrators remain platform operators only.
         */
        // Five application records let the private document seeder exercise
        // every application-file format from the local synthetic asset set.
        const applicationStatuses = DEMO_APPLICATION_STATUS_KEYS.map(
            (statusKey) => statusKey.replace(/-\d+$/, "")
        );
        for (const org of organizations) {
            for (
                let statusIndex = 0;
                statusIndex < applicationStatuses.length;
                statusIndex += 1
            ) {
                const status = applicationStatuses[statusIndex];
                const duplicateStatus =
                    applicationStatuses.indexOf(status) !==
                    applicationStatuses.lastIndexOf(status);
                const statusKey =
                    duplicateStatus &&
                    statusIndex === applicationStatuses.lastIndexOf(status)
                        ? `${status}-${statusIndex + 1}`
                        : status;
                const key = `${String(org._id)}:${statusKey}`;
                const applicantId = demoSeedApplicantUserId(
                    options.dataset,
                    org._id,
                    statusKey
                );
                const applicantName = `Demo Applicant ${statusIndex + 1}`;
                const applicantEmail =
                    `applicant.${datasetSlug}.${String(org._id).slice(-6)}.${statusKey}@${datasetSlug}.test`.toLowerCase();
                const applicationId = stableObjectId(
                    options.dataset,
                    "application-organization",
                    key
                );
                const applicationSlug = `application-${datasetSlug}-${String(org._id).slice(-6)}-${statusKey}`;

                records.applicantUsers.push({
                    _id: applicantId,
                    firstName: applicantName,
                    lastName: "Account",
                    email: applicantEmail,
                    passwordHash,
                    platformRole: "user",
                    status: "active",
                    createdAt: dateDaysAgo(45 + statusIndex * 10),
                    updatedAt: now
                });

                records.applicationOrganizations.push({
                    _id: applicationId,
                    name: `${org.name} ${status} application`,
                    slug: applicationSlug,
                    description: `Synthetic ${status} organization application for frontend lifecycle testing.`,
                    contactEmail: applicantEmail,
                    contactPhone: "+919999000001",
                    address: "Demo address, India",
                    status,
                    statusChangedAt:
                        status === "pending"
                            ? null
                            : dateDaysAgo(10 + statusIndex),
                    statusChangedBy:
                        status === "pending" ? null : platformAdmin._id,
                    statusChangeReason:
                        status === "pending"
                            ? null
                            : `Synthetic ${status} lifecycle fixture.`,
                    supportingDocuments: [],
                    settings: { timezone: "Asia/Kolkata" },
                    createdBy: applicantId,
                    createdAt: dateDaysAgo(50 + statusIndex * 10),
                    updatedAt: now
                });
            }
        }

        const allUserIds = [
            ...new Map(
                [...users, ...records.applicantUsers].map((user) => [
                    String(user._id),
                    user._id
                ])
            ).values()
        ];

        /*
         * One revoked, unusable session per generated user.
         * The stored hash is deterministic synthetic data and no raw refresh
         * token exists, so these records cannot authenticate a client.
         */
        for (const userId of allUserIds) {
            records.sessions.push({
                _id: stableObjectId(options.dataset, "session", String(userId)),
                user: userId,
                refreshTokenHash: stableTokenHash(
                    options.dataset,
                    String(userId)
                ),
                userAgent: "Ascendra Demo Seeder/1.0",
                ipAddress: "192.0.2.10",
                device: "Synthetic revoked demo session",
                lastUsedAt: dateDaysAgo(12),
                expiresAt: new Date(Date.now() + 180 * DAY_MS),
                isActive: false,
                revokedAt: dateDaysAgo(10),
                revokedReason: "logout",
                createdAt: dateDaysAgo(30),
                updatedAt: dateDaysAgo(10)
            });

            records.professionalProfiles.push({
                _id: stableObjectId(
                    options.dataset,
                    "professional-profile",
                    String(userId)
                ),
                user: userId,
                revision: 1,
                headline: "Professional learning and development",
                bio: "Synthetic professional profile used to test profile editing, trainer applications and member views.",
                qualifications: [
                    {
                        title: "Bachelor of Professional Studies",
                        institution: "Demo Institute of Learning",
                        year: 2021
                    }
                ],
                experience: [
                    {
                        organization: "Demo Learning Services",
                        title: "Learning Associate",
                        startDate: "2021-06-01",
                        endDate: null
                    }
                ],
                skills: [
                    "Communication",
                    "Digital Literacy",
                    "Project Coordination"
                ],
                interests: ["Professional development", "Workplace learning"],
                createdAt: dateDaysAgo(120),
                updatedAt: now
            });

            records.notificationPreferences.push({
                _id: stableObjectId(
                    options.dataset,
                    "notification-preference",
                    String(userId)
                ),
                user: userId,
                inApp: true,
                email: deterministicIndex(userId, 5) !== 0,
                learning: true,
                support: true,
                announcements:
                    deterministicIndex(String(userId) + ":ann", 4) !== 0,
                createdAt: dateDaysAgo(100),
                updatedAt: now
            });
        }

        /*
         * Append-only membership lifecycle snapshots. insertMany is used
         * intentionally because the records are seed fixtures, not live
         * membership transitions; the records are marked as synthetic in
         * the corresponding audit trail.
         */
        for (const membership of memberships) {
            const user = userById.get(String(membership.user));
            const orgAdmin = adminByOrg.get(String(membership.org));
            const state = membershipSnapshot(membership);
            const action =
                {
                    approved: "approved",
                    rejected: "rejected",
                    suspended: "suspended",
                    pending: "requested"
                }[membership.status] ?? "created";
            const actor = action === "requested" ? user : (orgAdmin ?? user);

            records.membershipHistory.push({
                _id: stableObjectId(
                    options.dataset,
                    "membership-history",
                    String(membership._id)
                ),
                org: membership.org,
                user: membership.user,
                membership: membership._id,
                action,
                actor: actor?._id ?? membership.user,
                actorName: actor
                    ? [actor.firstName, actor.lastName]
                          .filter(Boolean)
                          .join(" ")
                    : "Demo actor",
                actorRole: action === "requested" ? membership.role : "admin",
                before: null,
                after: state,
                occurredAt: membership.updatedAt ?? membership.createdAt ?? now
            });

            if (user && orgAdmin) {
                records.auditLogs.push(
                    buildAuditRecord(options.dataset, {
                        scope: "organization",
                        organizationId: membership.org,
                        actor: orgAdmin,
                        actorRole: "admin",
                        action: `membership.${action}`,
                        category: "membership",
                        description: `Synthetic membership ${action} event for frontend audit-log testing.`,
                        resourceType: "organization_membership",
                        resourceId: membership._id,
                        resourceName: `${user.firstName} ${user.lastName}`,
                        occurredAt: membership.updatedAt ?? now,
                        metadata: {
                            memberRole: membership.role,
                            memberStatus: membership.status
                        }
                    })
                );
            }
        }

        const assessmentByCourse = new Map(
            assessments.map((item) => [String(item.course), item])
        );
        const enrollmentsByCourse = new Map();
        for (const enrollment of enrollments) {
            const key = String(enrollment.course);
            if (!enrollmentsByCourse.has(key)) enrollmentsByCourse.set(key, []);
            enrollmentsByCourse.get(key).push(enrollment);
        }

        for (const course of courses) {
            const courseId = String(course._id);
            const org = organizationById.get(String(course.org));
            const admin = adminByOrg.get(String(course.org));
            if (!org || !admin) continue;

            const assessment = assessmentByCourse.get(courseId);
            const courseEnrollments = enrollmentsByCourse.get(courseId) ?? [];
            const eligibleTrainees = (
                membershipByOrg.get(String(course.org)) ?? []
            )
                .filter((membership) => {
                    const user = userById.get(String(membership.user));
                    return (
                        membership.role === "trainee" &&
                        membership.status === "approved" &&
                        !membership.endedAt &&
                        user?.status === "active"
                    );
                })
                .sort((left, right) =>
                    String(left.user).localeCompare(String(right.user))
                );
            const enrolledTraineeIds = new Set(
                courseEnrollments
                    .filter((enrollment) => enrollment.status !== "withdrawn")
                    .map((enrollment) => String(enrollment.trainee))
            );
            const nonEnrolledTrainees = eligibleTrainees.filter(
                (membership) => !enrolledTraineeIds.has(String(membership.user))
            );
            const decisionDate = dateDaysAgo(2);
            if (course.enrollmentMode === "approval_required") {
                const requestStates = [
                    ["pending", nonEnrolledTrainees[0]],
                    ["rejected", nonEnrolledTrainees[1]],
                    [
                        "approved",
                        eligibleTrainees.find((membership) =>
                            enrolledTraineeIds.has(String(membership.user))
                        )
                    ],
                    ["cancelled", nonEnrolledTrainees[2]],
                    ["resolved", nonEnrolledTrainees[3]]
                ];
                for (const [status, membership] of requestStates) {
                    if (!membership) continue;
                    records.courseEnrollmentRequests.push({
                        _id: stableObjectId(
                            options.dataset,
                            "course-enrollment-request",
                            `${courseId}:${String(membership.user)}`
                        ),
                        org: course.org,
                        course: course._id,
                        trainee: membership.user,
                        status,
                        decidedBy: status === "pending" ? null : admin?._id,
                        decidedAt: status === "pending" ? null : decisionDate,
                        decisionReason:
                            status === "rejected"
                                ? "The demonstration request was not approved."
                                : status === "cancelled"
                                  ? "The demonstration request was withdrawn."
                                  : status === "resolved"
                                    ? "The demonstration request was resolved."
                                    : null,
                        createdAt: dateDaysAgo(7),
                        updatedAt: status === "pending" ? now : decisionDate
                    });
                }
            } else if (course.enrollmentMode === "invitation_only") {
                const invitationStates = [
                    ["pending", nonEnrolledTrainees[0]],
                    ["declined", nonEnrolledTrainees[1]],
                    ["revoked", nonEnrolledTrainees[2]],
                    ["resolved", nonEnrolledTrainees[3]],
                    ["cancelled", nonEnrolledTrainees[4]],
                    [
                        "accepted",
                        eligibleTrainees.find((membership) =>
                            enrolledTraineeIds.has(String(membership.user))
                        )
                    ]
                ];
                for (const [status, membership] of invitationStates) {
                    if (!membership) continue;
                    records.courseEnrollmentInvitations.push({
                        _id: stableObjectId(
                            options.dataset,
                            "course-enrollment-invitation",
                            `${courseId}:${String(membership.user)}`
                        ),
                        org: course.org,
                        course: course._id,
                        trainee: membership.user,
                        invitedBy: admin?._id ?? course.trainer,
                        status,
                        respondedAt: status === "pending" ? null : decisionDate,
                        resolvedBy: ["revoked", "resolved"].includes(status)
                            ? admin?._id
                            : null,
                        resolutionReason:
                            status === "revoked"
                                ? "The demonstration invitation was revoked."
                                : status === "resolved"
                                  ? "The demonstration invitation was resolved."
                                  : status === "cancelled"
                                    ? "The demonstration invitation was withdrawn."
                                    : null,
                        createdAt: dateDaysAgo(7),
                        updatedAt: status === "pending" ? now : decisionDate
                    });
                }
            }
            const curriculumId = stableObjectId(
                options.dataset,
                "course-curriculum",
                courseId
            );
            const sections = buildCurriculumSections(course.title);
            const requiredAssessments = assessment ? [assessment._id] : [];

            records.curricula.push({
                _id: curriculumId,
                org: course.org,
                course: course._id,
                revision: 1,
                publishedVersion: [
                    "published",
                    "ongoing",
                    "completed"
                ].includes(course.status)
                    ? 1
                    : 0,
                sections,
                requiredAssessments,
                updatedBy: course.trainer ?? admin._id,
                createdAt: course.createdAt ?? now,
                updatedAt: now
            });

            if (["published", "ongoing", "completed"].includes(course.status)) {
                records.curriculumSnapshots.push({
                    _id: stableObjectId(
                        options.dataset,
                        "curriculum-snapshot",
                        `${courseId}:1`
                    ),
                    org: course.org,
                    course: course._id,
                    version: 1,
                    sections,
                    requiredAssessments,
                    publishedBy: course.trainer ?? admin._id,
                    publishedAt: course.startDate ?? course.createdAt ?? now
                });
            }

            if (assessment?.questions?.length) {
                assessment.questions.forEach((question, questionIndex) => {
                    records.questionBank.push({
                        _id: stableObjectId(
                            options.dataset,
                            "question-bank",
                            `${courseId}:${question.questionId}`
                        ),
                        org: course.org,
                        course: course._id,
                        createdBy: course.trainer ?? admin._id,
                        subject: course.title,
                        topic: `Module ${Math.floor(questionIndex / 2) + 1}`,
                        difficulty: ["easy", "medium", "hard"][
                            questionIndex % 3
                        ],
                        question,
                        status: ["archived", "cancelled"].includes(
                            course.status
                        )
                            ? "archived"
                            : "active",
                        revision: 1,
                        createdAt: course.createdAt ?? now,
                        updatedAt: now
                    });
                });
            }

            const questionnaireId = stableObjectId(
                options.dataset,
                "questionnaire",
                courseId
            );
            const questionnaireStatus = [
                "draft",
                "archived",
                "cancelled"
            ].includes(course.status)
                ? course.status === "draft"
                    ? "draft"
                    : "archived"
                : "published";
            const assignedTrainees = courseEnrollments
                .filter((item) => item.status !== "withdrawn")
                .map((item) => item.trainee);

            records.questionnaires.push({
                _id: questionnaireId,
                org: course.org,
                course: course._id,
                createdBy: course.trainer ?? admin._id,
                title: `${course.title} - Learner feedback`,
                description: "Synthetic end-of-course feedback questionnaire.",
                questions: buildQuestionnaireQuestions(),
                assignedTrainees,
                opensAt: course.startDate ?? null,
                closesAt: course.endDate ?? null,
                status: questionnaireStatus,
                revision: 1,
                publishedAt:
                    questionnaireStatus === "published"
                        ? (course.startDate ?? now)
                        : null,
                createdAt: course.createdAt ?? now,
                updatedAt: now
            });

            courseEnrollments.forEach((enrollment, index) => {
                const trainee = userById.get(String(enrollment.trainee));
                if (!trainee || enrollment.status === "withdrawn") return;

                const responseStatus = index % 5 === 0 ? "draft" : "submitted";
                records.questionnaireResponses.push({
                    _id: stableObjectId(
                        options.dataset,
                        "questionnaire-response",
                        `${courseId}:${String(enrollment.trainee)}`
                    ),
                    org: course.org,
                    course: course._id,
                    questionnaire: questionnaireId,
                    trainee: enrollment.trainee,
                    answers: [
                        { questionId: "q-explanation", value: 3 + (index % 3) },
                        {
                            questionId: "q-practice",
                            value: [
                                "Demonstration",
                                "Guided practice",
                                "Group discussion",
                                "Independent exercise"
                            ][index % 4]
                        },
                        {
                            questionId: "q-improvement",
                            value: "Add another practical example."
                        }
                    ],
                    revision: 1,
                    status: responseStatus,
                    submittedAt:
                        responseStatus === "submitted"
                            ? (enrollment.completedAt ??
                              dateDaysAgo(index % 45))
                            : null,
                    createdAt: enrollment.enrolledAt ?? now,
                    updatedAt: now
                });

                const notificationId = stableObjectId(
                    options.dataset,
                    "enrollment-notification",
                    `${courseId}:${String(enrollment.trainee)}`
                );
                const notificationStatus = ["read", "unread", "archived"][
                    index % 3
                ];
                const eventKey = `demo:${options.dataset}:enrollment:${courseId}:${String(enrollment.trainee)}`;
                const notificationType = "enrollment_updated";

                records.notifications.push({
                    _id: notificationId,
                    org: course.org,
                    scope: "organization",
                    eventKey,
                    recipient: enrollment.trainee,
                    actor: course.trainer ?? admin._id,
                    type: notificationType,
                    title:
                        enrollment.status === "completed"
                            ? "Course completion recorded"
                            : "Course enrollment updated",
                    message: `Your enrollment in ${course.title} is currently ${enrollment.status.replaceAll("_", " ")}.`,
                    resource: { type: "enrollment", id: enrollment._id },
                    channels: ["in_app"],
                    status: notificationStatus,
                    readAt:
                        notificationStatus === "read" ? dateDaysAgo(2) : null,
                    expiresAt: null,
                    metadata: { demoDataset: options.dataset, synthetic: true },
                    createdAt: enrollment.updatedAt ?? now,
                    updatedAt: now
                });

                records.notificationDeliveries.push({
                    _id: stableObjectId(
                        options.dataset,
                        "notification-delivery",
                        `${eventKey}:${String(enrollment.trainee)}`
                    ),
                    eventKey,
                    recipient: enrollment.trainee,
                    org: course.org,
                    category: "learning",
                    title:
                        enrollment.status === "completed"
                            ? "Course completion recorded"
                            : "Course enrollment updated",
                    message: `Synthetic notification delivery fixture for ${course.title}.`,
                    path: "/learn/courses",
                    critical: false,
                    sendEmail: false,
                    sourceModel: "Enrollment",
                    sourceId: enrollment._id,
                    sourceCourse: course._id,
                    inAppDeliveredAt: now,
                    emailStatus: "skipped",
                    attempts: 1,
                    lastFailureCode: null,
                    lastFailedAt: null,
                    nextAttemptAt: null,
                    leaseUntil: null,
                    leaseToken: null,
                    finished: true,
                    createdAt: now,
                    updatedAt: now
                });
            });

            /*
             * Two events per course create past, future, cancelled and
             * reminder-scheduled states for calendar and deadline screens.
             */
            for (let eventIndex = 0; eventIndex < 2; eventIndex += 1) {
                const isDeadline = eventIndex === 1;
                const startsAt = isDeadline
                    ? (course.endDate ?? new Date(Date.now() + 14 * DAY_MS))
                    : (course.startDate ?? new Date(Date.now() + 7 * DAY_MS));
                const cancelled =
                    course.status === "cancelled" ||
                    (eventIndex === 1 && course.status === "archived");
                const eventId = stableObjectId(
                    options.dataset,
                    "calendar-event",
                    `${courseId}:${eventIndex}`
                );
                const reminderMinutes = [15, 30, 60, 1440][eventIndex % 4];
                const reminderAt = new Date(
                    new Date(startsAt).getTime() - reminderMinutes * 60 * 1000
                );

                records.calendarEvents.push({
                    _id: eventId,
                    org: course.org,
                    course: course._id,
                    createdBy: admin._id,
                    title: isDeadline
                        ? `${course.title} - Completion deadline`
                        : `${course.title} - Live learning session`,
                    description: isDeadline
                        ? "Synthetic course deadline event."
                        : "Synthetic trainer-led learning session.",
                    category: isDeadline ? "deadline" : "session",
                    startsAt,
                    endsAt: new Date(
                        new Date(startsAt).getTime() +
                            (isDeadline ? 30 : 90) * 60 * 1000
                    ),
                    timeZone: "Asia/Kolkata",
                    location: isDeadline ? "" : "Online learning room",
                    meetingUrl: "",
                    audience: "everyone",
                    status: cancelled ? "cancelled" : "scheduled",
                    reminderMinutes,
                    reminderAt: cancelled ? null : reminderAt,
                    reminderQueuedRevision: cancelled ? null : 1,
                    revision: 1,
                    createdAt: course.createdAt ?? now,
                    updatedAt: now
                });

                if (!cancelled) {
                    records.deadlineDispatches.push({
                        _id: stableObjectId(
                            options.dataset,
                            "deadline-dispatch",
                            `${courseId}:${eventIndex}`
                        ),
                        key: `demo:${options.dataset}:${courseId}:${eventIndex}`,
                        source: eventId,
                        at: startsAt,
                        lastCheckedAt: now,
                        createdAt: now,
                        updatedAt: now
                    });
                }
            }

            records.auditLogs.push(
                buildAuditRecord(options.dataset, {
                    scope: "organization",
                    organizationId: course.org,
                    actor: admin,
                    actorRole: "admin",
                    action: "course.demo_fixture.created",
                    category: "courses",
                    description:
                        "Synthetic course lifecycle fixture created for frontend testing.",
                    resourceType: "course",
                    resourceId: course._id,
                    resourceName: course.title,
                    occurredAt: course.createdAt ?? now,
                    metadata: { courseStatus: course.status }
                })
            );
        }

        /*
         * Generate a substantial but bounded support workload per tenant.
         * Case messages and binary attachments are separate models and are
         * linked to their parent case.
         */
        for (const org of organizations) {
            const orgMemberships = membershipByOrg.get(String(org._id)) ?? [];
            const admin = adminByOrg.get(String(org._id));
            const reporters = orgMemberships
                .filter((membership) => membership.status === "approved")
                .map((membership) => ({
                    membership,
                    user: userById.get(String(membership.user))
                }))
                .filter((item) => item.user);

            if (!admin || !reporters.length) continue;

            for (
                let index = 0;
                index < options.supportCasesPerOrg;
                index += 1
            ) {
                const reporterEntry = reporters[index % reporters.length];
                const reporter = reporterEntry.user;
                const status =
                    SUPPORT_STATUSES[index % SUPPORT_STATUSES.length];
                const priority = ["low", "normal", "high", "critical"][
                    index % 4
                ];
                const confidential = index % 19 === 0;
                const caseId = stableObjectId(
                    options.dataset,
                    "support-case",
                    `${String(org._id)}:${index}`
                );
                const assigned = status === "submitted" ? null : admin._id;
                const hasAttachment = index % 10 === 0;
                const history = [
                    {
                        action: "submitted",
                        actor: reporter._id,
                        at: dateDaysAgo(30 - (index % 20)),
                        reason: "Synthetic demo case created."
                    }
                ];
                if (status !== "submitted") {
                    history.push({
                        action: status,
                        actor: admin._id,
                        at: dateDaysAgo(10 - (index % 8)),
                        reason: "Synthetic support workflow transition."
                    });
                }

                records.supportCases.push({
                    _id: caseId,
                    reference: `ASC-${datasetSlug.toUpperCase()}-${String(org._id)}-${String(index + 1).padStart(4, "0")}`,
                    scope: "organization",
                    org: org._id,
                    reporter: reporter._id,
                    reporterRole: reporterEntry.membership.role,
                    subject: [
                        "Unable to access a course resource",
                        "Assessment submission question",
                        "Membership access clarification",
                        "Video playback issue",
                        "Training schedule clarification",
                        "Certificate verification question"
                    ][index % 6],
                    description:
                        "This synthetic support case is included to exercise list filters, status transitions, priority badges, conversation history and detail views.",
                    category: [
                        "technical",
                        "course",
                        "assessment",
                        "access",
                        "video",
                        "certificate"
                    ][index % 6],
                    priority,
                    confidential,
                    authorizedHandlers: confidential ? [admin._id] : [],
                    assignedTo: assigned,
                    status,
                    resolution: ["resolved", "closed"].includes(status)
                        ? "The synthetic issue was reviewed and marked resolved for demonstration."
                        : "",
                    route: "organization-support",
                    revision: status === "submitted" ? 1 : 2,
                    attachmentCount: hasAttachment ? 1 : 0,
                    escalatedCase: null,
                    history,
                    createdAt: dateDaysAgo(30 - (index % 20)),
                    updatedAt: dateDaysAgo(1 + (index % 8))
                });

                records.caseMessages.push({
                    _id: stableObjectId(
                        options.dataset,
                        "case-message",
                        `${String(caseId)}:reporter`
                    ),
                    case: caseId,
                    author: reporter._id,
                    visibility: "public",
                    body: "I am reporting this issue for the demonstration environment. Please review the details and advise on the next step.",
                    createdAt: dateDaysAgo(29 - (index % 20)),
                    updatedAt: dateDaysAgo(29 - (index % 20))
                });

                if (assigned) {
                    records.caseMessages.push({
                        _id: stableObjectId(
                            options.dataset,
                            "case-message",
                            `${String(caseId)}:handler`
                        ),
                        case: caseId,
                        author: admin._id,
                        visibility: index % 5 === 0 ? "internal" : "public",
                        body: "The support team has reviewed this synthetic case and recorded a demonstration response.",
                        createdAt: dateDaysAgo(8 - (index % 6)),
                        updatedAt: dateDaysAgo(8 - (index % 6))
                    });
                }

                if (hasAttachment) {
                    const attachment =
                        supportAttachmentBuffers[
                            Math.floor(index / 10) %
                                supportAttachmentBuffers.length
                        ];
                    records.caseAttachments.push({
                        _id: stableObjectId(
                            options.dataset,
                            "case-attachment",
                            String(caseId)
                        ),
                        case: caseId,
                        uploadedBy: reporter._id,
                        name: attachment.filename,
                        mimeType: attachment.mimeType,
                        size: attachment.data.length,
                        data: attachment.data,
                        createdAt: dateDaysAgo(28 - (index % 20)),
                        updatedAt: dateDaysAgo(28 - (index % 20))
                    });
                }

                records.auditLogs.push(
                    buildAuditRecord(options.dataset, {
                        scope: "organization",
                        organizationId: org._id,
                        actor: reporter,
                        actorRole: reporterEntry.membership.role,
                        action: "support.case.submitted",
                        category: "support",
                        description:
                            "Synthetic support case submission for frontend audit testing.",
                        resourceType: "support_case",
                        resourceId: caseId,
                        resourceName: `ASC-${String(caseId).slice(-8)}`,
                        severity: priority === "critical" ? "critical" : "info",
                        occurredAt: dateDaysAgo(30 - (index % 20))
                    })
                );
            }
        }

        /*
         * Platform support cases exercise the platform-only operations view.
         * Confidential cases are explicitly assigned to the bootstrapped
         * administrator; no tenant case access is granted by default.
         */
        for (let index = 0; index < 20; index += 1) {
            const status = SUPPORT_STATUSES[index % SUPPORT_STATUSES.length];
            const caseId = stableObjectId(
                options.dataset,
                "platform-support-case",
                String(index)
            );
            records.supportCases.push({
                _id: caseId,
                reference: `ASC-PLATFORM-${String(index + 1).padStart(4, "0")}`,
                scope: "platform",
                org: null,
                reporter: platformAdmin._id,
                reporterRole: "platform_admin",
                subject: "Platform operations demonstration case",
                description:
                    "Synthetic platform-level support case for testing platform operations analytics.",
                category: ["technical", "security", "privacy", "suggestion"][
                    index % 4
                ],
                priority: ["low", "normal", "high", "critical"][index % 4],
                confidential: index % 5 === 0,
                authorizedHandlers: index % 5 === 0 ? [platformAdmin._id] : [],
                assignedTo: platformAdmin._id,
                status,
                resolution: ["resolved", "closed"].includes(status)
                    ? "Synthetic platform case resolution."
                    : "",
                route: "platform-support",
                revision: 2,
                attachmentCount: 0,
                escalatedCase: null,
                history: [
                    {
                        action: "submitted",
                        actor: platformAdmin._id,
                        at: dateDaysAgo(12),
                        reason: "Synthetic platform case."
                    },
                    {
                        action: status,
                        actor: platformAdmin._id,
                        at: dateDaysAgo(3),
                        reason: "Synthetic lifecycle fixture."
                    }
                ],
                createdAt: dateDaysAgo(12),
                updatedAt: dateDaysAgo(3)
            });
            records.caseMessages.push({
                _id: stableObjectId(
                    options.dataset,
                    "case-message",
                    `${String(caseId)}:platform`
                ),
                case: caseId,
                author: platformAdmin._id,
                visibility: "public",
                body: "Synthetic platform support conversation.",
                createdAt: dateDaysAgo(3),
                updatedAt: dateDaysAgo(3)
            });
            records.auditLogs.push(
                buildAuditRecord(options.dataset, {
                    scope: "platform",
                    actor: platformAdmin,
                    actorRole: "platform_admin",
                    action: "support.platform_case.created",
                    category: "support",
                    description:
                        "Synthetic platform support case created for operations dashboard testing.",
                    resourceType: "support_case",
                    resourceId: caseId,
                    resourceName: `ASC-PLATFORM-${index + 1}`,
                    occurredAt: dateDaysAgo(12)
                })
            );
        }

        /*
         * Fanout jobs are marked finished so a live worker cannot send
         * duplicate synthetic notifications to real recipients.
         */
        for (const announcement of announcements.filter(
            (item) => item.status === "published"
        )) {
            records.notificationFanouts.push({
                _id: stableObjectId(
                    options.dataset,
                    "notification-fanout",
                    String(announcement._id)
                ),
                eventKey: `demo:${options.dataset}:announcement:${String(announcement._id)}`,
                org: announcement.org,
                course: null,
                audience: announcement.audience ?? "everyone",
                kind: "announcement_published",
                title: announcement.title,
                message:
                    "Synthetic completed fanout fixture; no recipient delivery is pending.",
                path: "/workspace/announcements",
                category: "announcements",
                critical: false,
                afterId: null,
                finished: true,
                leaseUntil: null,
                leaseToken: null,
                attempts: 1,
                failed: false,
                failureCode: null,
                createdAt: announcement.createdAt ?? now,
                updatedAt: now
            });
        }

        /*
         * Create one platform audit event per application lifecycle state.
         * These are explicitly marked as synthetic and use the platform
         * administrator only as the reviewing actor, never as a tenant member.
         */
        for (const application of records.applicationOrganizations) {
            records.auditLogs.push(
                buildAuditRecord(options.dataset, {
                    scope: "platform",
                    actor: platformAdmin,
                    actorRole: "platform_admin",
                    action: `organization.application.${application.status}`,
                    category: "organizations",
                    description: `Synthetic organization application in ${application.status} state.`,
                    resourceType: "organization",
                    resourceId: application._id,
                    resourceName: application.name,
                    occurredAt:
                        application.statusChangedAt ?? application.createdAt,
                    metadata: { applicationStatus: application.status }
                })
            );
        }

        const courseIds = courses.map((course) => course._id);
        for (const [Model, key] of [
            [CourseEnrollmentRequest, "courseEnrollmentRequests"],
            [CourseEnrollmentInvitation, "courseEnrollmentInvitations"]
        ]) {
            const pendingRows = await Model.find({
                org: { $in: organizationIds },
                course: { $in: courseIds },
                status: "pending"
            })
                .select("_id course trainee")
                .lean();
            const pendingByCourseTrainee = new Map(
                pendingRows.map((row) => [
                    `${String(row.course)}:${String(row.trainee)}`,
                    String(row._id)
                ])
            );
            records[key] = records[key].filter((record) => {
                if (record.status !== "pending") return true;
                const existingId = pendingByCourseTrainee.get(
                    `${String(record.course)}:${String(record.trainee)}`
                );
                return !existingId || existingId === String(record._id);
            });
        }

        /*
         * Keep global singleton records at one document each.
         * The bootstrap script is responsible for creating the initial
         * platform administrator and governance guard.
         */
        const singletonRecords = {
            platformSettings: {
                key: "platform",
                revision: 1,
                supportEmail: "support@ascendra-demo.test",
                allowOrganizationApplications: true,
                demoAccess: {
                    enabled: true,
                    roles: {
                        platform_admin: false,
                        organization_admin: true,
                        trainer: true,
                        trainee: true
                    },
                    entryPoints: {
                        landing: true,
                        login: true,
                        registration: true,
                        workspace: true
                    }
                },
                issueCategories: [
                    "technical",
                    "authentication",
                    "upload_download",
                    "video",
                    "course",
                    "assessment",
                    "enrollment",
                    "organization_access",
                    "permissions",
                    "security",
                    "privacy",
                    "data_exposure",
                    "misconduct",
                    "complaint",
                    "suggestion",
                    "other"
                ],
                updatedBy: platformAdmin._id,
                createdAt: now,
                updatedAt: now
            },
            governanceGuard: {
                key: "platform-admins",
                revision: 1
            }
        };

        const counts = Object.fromEntries(
            Object.entries(records).map(([key, value]) => [key, value.length])
        );

        console.log("\nASCENDRA EXTENDED DEMO FIXTURES");
        console.log("--------------------------------");
        console.log(`Database: ${databaseName}`);
        console.log(`Dataset: ${options.dataset}`);
        console.log(`Mode: ${options.apply ? "APPLY" : "DRY RUN"}`);
        console.log("Planned records:");
        for (const [key, value] of Object.entries(counts)) {
            console.log(`  ${key.padEnd(28)} ${value}`);
        }
        console.log("  platformSettings             1 (singleton)");
        console.log("  governanceGuard              1 (singleton)");

        if (!options.apply) {
            console.log("\nDry run complete. No records were written.");
            return;
        }

        console.log("\nWriting applicant identities and applications...");
        await insertMissing(User, records.applicantUsers, "Applicant User");
        await insertMissing(
            Organization,
            records.applicationOrganizations,
            "Organization Application"
        );

        console.log("\nWriting linked operational and learning fixtures...");
        const insertionPlan = [
            [Session, records.sessions, "Revoked Session"],
            [
                ProfessionalProfile,
                records.professionalProfiles,
                "Professional Profile"
            ],
            [
                NotificationPreference,
                records.notificationPreferences,
                "Notification Preference"
            ],
            [
                MembershipHistory,
                records.membershipHistory,
                "Membership History"
            ],
            [CourseCurriculum, records.curricula, "Course Curriculum"],
            [
                CurriculumSnapshot,
                records.curriculumSnapshots,
                "Curriculum Snapshot"
            ],
            [QuestionBank, records.questionBank, "Question Bank"],
            [
                CourseEnrollmentRequest,
                records.courseEnrollmentRequests,
                "Course Enrollment Request"
            ],
            [
                CourseEnrollmentInvitation,
                records.courseEnrollmentInvitations,
                "Course Enrollment Invitation"
            ],
            [Questionnaire, records.questionnaires, "Questionnaire"],
            [
                QuestionnaireResponse,
                records.questionnaireResponses,
                "Questionnaire Response"
            ],
            [CalendarEvent, records.calendarEvents, "Calendar Event"],
            [DeadlineDispatch, records.deadlineDispatches, "Deadline Dispatch"],
            [SupportCase, records.supportCases, "Support Case"],
            [CaseMessage, records.caseMessages, "Case Message"],
            [CaseAttachment, records.caseAttachments, "Case Attachment"],
            [Notification, records.notifications, "Notification"],
            [
                NotificationDelivery,
                records.notificationDeliveries,
                "Notification Delivery"
            ],
            [
                NotificationFanout,
                records.notificationFanouts,
                "Notification Fanout"
            ],
            [AuditLog, records.auditLogs, "Audit Log"]
        ];

        for (const [Model, docs, label] of insertionPlan) {
            const result = await insertMissing(Model, docs, label);
            console.log(
                `  ${label.padEnd(28)} inserted ${result.inserted} | existing ${result.existing}`
            );
        }

        // Seed timestamps only on insert; automatic timestamps would conflict
        // with $setOnInsert.updatedAt and modify existing settings on reruns.
        const { demoAccess, ...platformSettingsDefaults } =
            singletonRecords.platformSettings;
        await PlatformSettings.updateOne(
            { key: "platform" },
            {
                $set: { demoAccess },
                $setOnInsert: platformSettingsDefaults
            },
            { upsert: true, runValidators: true, timestamps: false }
        );

        await GovernanceGuard.updateOne(
            { key: "platform-admins" },
            { $setOnInsert: singletonRecords.governanceGuard },
            { upsert: true, runValidators: true }
        );

        console.log("\nExtended demo seeding completed.");
        console.log(
            "All generated events and records are synthetic development fixtures."
        );
        console.log(
            "No active refresh-token sessions or password-reset tokens were created."
        );
        console.log(
            "No upload intents were created because upload intents must originate from real upload workflows."
        );
        console.log(
            "Organization application fixtures have no membership; the platform administrator remains outside all tenants."
        );
    } finally {
        await disconnectDatabase();
    }
}

main().catch((error) => {
    console.error("\nExtended demo seeding failed:", error?.stack || error);
    process.exitCode = 1;
});
