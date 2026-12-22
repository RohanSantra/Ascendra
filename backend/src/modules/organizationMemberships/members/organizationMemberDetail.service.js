/**
 * @file organizationMemberDetail.service.js
 * @module organizationMemberships/members/organizationMemberDetail.service.js
 * @description Aggregates organization membership, professional profile,
 * learning activity, trainer activity, and lifecycle history into a
 * tenant-scoped member detail response.
 *
 * This service provides an independently paginated member detail view.
 * It retrieves the target membership, calculates summary statistics,
 * loads role-specific profile information, and retrieves records for
 * the requested detail section.
 *
 * Supported detail sections include:
 * - courses
 * - enrollments
 * - evidence
 * - questionnaires
 * - lessons
 * - assessments
 * - certificates
 * - assignments
 * - activity
 * - membership
 *
 * The service coordinates multiple domain models but does not perform
 * membership lifecycle mutations.
 *
 * @security All organization-owned records are queried using the supplied
 * organization identifier. Populated references are additionally constrained
 * by organization where supported.
 *
 * @authorization Callers must authorize access to the target member before
 * invoking this service.
 */

import mongoose from "mongoose";

import TrainerProfile from "../../trainerProfiles/trainerProfile.model.js";
import CompetencyEvidence from "../../competencyEvidence/submissions/competencyEvidence.model.js";
import { Questionnaire } from "../../assessments/questionnaire/questionnaire.model.js";

import OrganizationMembership from "../organizationMembership.model.js";
import { listMembershipHistory } from "../history/membershipHistory.service.js";

import Course from "../../courses/course.model.js";
import Enrollment from "../../enrollments/enrollment.model.js";
import LearningProgress from "../../learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../assessments/assessmentAttempt/assessmentAttempt.model.js";
import TrainerAssignment from "../../trainerAssignments/trainerAssignment.model.js";
import Certificate from "../../certifications/certificate.model.js";
import AuditLog from "../../auditLogs/auditLog.model.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * @name formatMemberName
 * @description Builds a display name from the available user name fields.
 *
 * Historical or deleted user accounts may not have accessible profile
 * information. A fallback label is returned instead of exposing an
 * undefined or empty display name.
 *
 * @param {object|null} user - User document or populated user record.
 * @returns {string} Formatted member display name.
 */
const name = (user) =>
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "Member unavailable";

/**
 * @name serializeReference
 * @description Converts a populated Mongoose reference into a minimal
 * identifier and display-title representation.
 *
 * Null is returned when the reference is missing or its populated document
 * was excluded by a tenant-scoped populate match.
 *
 * @param {object|null} value - Populated reference.
 * @param {string} [label="title"] - Field used as the display title.
 * @returns {{id: string, title: string}|null} Serialized reference.
 */
const reference = (value, label = "title") =>
    value?._id
        ? {
              id: String(value._id),
              title: value[label] || "Record unavailable"
          }
        : null;

/**
 * @name serializeLifecycleActor
 * @description Converts a populated lifecycle actor into a minimal
 * identifier and display-name representation.
 *
 * @param {object|null} user - Populated actor document.
 * @returns {{id: string, name: string}|null} Serialized actor or null.
 */
const actor = (user) =>
    user?._id
        ? {
              id: String(user._id),
              name: name(user)
          }
        : null;

/**
 * @name getOrganizationMemberDetail
 * @description Retrieves a complete organization member detail response,
 * including membership information, summary statistics, profile data,
 * and a paginated detail section.
 *
 * The target membership is retrieved independently of directory pagination.
 * Summary statistics are calculated separately from the selected detail
 * section so that the member overview remains consistent when navigating
 * between sections.
 *
 * The requested section determines which additional records are retrieved
 * and serialized.
 *
 * @param {object} options - Member detail query options.
 * @param {string|import("mongoose").Types.ObjectId} options.orgId
 * - Organization identifier.
 * @param {string|import("mongoose").Types.ObjectId} options.userId
 * - Target member's user identifier.
 * @param {string} [options.section="courses"] - Requested detail section.
 * @param {number} [options.page=1] - One-based pagination page.
 * @param {number} [options.limit=10] - Maximum number of detail records.
 *
 * @returns {Promise<object>} Tenant-scoped member detail response.
 *
 * @throws {AppError} MEMBER_NOT_FOUND when the requested user does not
 * have a membership record in the specified organization.
 */
export async function getOrganizationMemberDetail({
    orgId,
    userId,
    section = "courses",
    page = 1,
    limit = 10
}) {
    /**
     * Retrieve the membership using both organization and user identifiers.
     *
     * The populated user and lifecycle actor fields provide the information
     * required for the member overview and membership lifecycle timeline.
     */
    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: userId
    })
        .populate("user", "firstName lastName email phone status createdAt")
        .populate(
            "approvedBy rejectedBy suspendedBy endedBy",
            "firstName lastName"
        )
        .lean();

    if (!membership) {
        throw new AppError(
            "Member was not found in this organization.",
            404,
            "MEMBER_NOT_FOUND"
        );
    }

    /**
     * Build reusable tenant-scoped filters for learning and trainer records.
     *
     * These filters are shared by summary counts and the corresponding
     * detail section queries.
     */
    const filter = {
        org: orgId,
        trainee: userId
    };

    const trainerFilter = {
        org: orgId,
        trainer: userId
    };

    /**
     * Audit activity is restricted to organization-scoped records created
     * by the target member.
     */
    const activityFilter = {
        scope: "organization",
        organizationId: orgId,
        actorId: userId
    };

    /**
     * Retrieve summary statistics and the professional profile concurrently.
     *
     * These counts are independent of the selected detail section and
     * therefore provide a consistent overview across section navigation.
     */
    const [
        enrollments,
        completed,
        lessons,
        attempts,
        certificates,
        courses,
        assignments,
        activity,
        professionalProfile
    ] = await Promise.all([
        Enrollment.countDocuments(filter),

        Enrollment.countDocuments({
            ...filter,
            status: "completed"
        }),

        LearningProgress.countDocuments({
            ...filter,
            status: "completed"
        }),

        AssessmentAttempt.countDocuments(filter),

        Certificate.countDocuments(filter),

        Course.countDocuments(trainerFilter),

        TrainerAssignment.countDocuments(trainerFilter),

        AuditLog.countDocuments(activityFilter),

        /**
         * Professional profiles are user-level records rather than
         * organization-specific trainer approval records.
         *
         * Only the profile fields required for the member detail view
         * are selected.
         */
        mongoose
            .model("ProfessionalProfile")
            .findOne({
                user: userId
            })
            .select(
                "-_id headline bio qualifications experience skills interests updatedAt"
            )
            .lean()
    ]);

    /**
     * Load trainer-specific information only when the current membership
     * role identifies the member as a trainer.
     *
     * The trainer profile is organization-scoped because trainer approval
     * and professional eligibility are organization-specific.
     */
    const trainer = membership.role === "trainer";

    const trainerProfile = trainer
        ? await TrainerProfile.findOne({
              org: orgId,
              user: userId
          })
              .select(
                  "-_id professionalDetails approval.status approval.approvedAt approval.rejectedAt approval.suspendedAt evidenceStats availability experience completion"
              )
              .lean()
        : null;

    /**
     * Section-specific query state.
     *
     * Each supported section supplies:
     * - A Mongoose query for its records.
     * - A total count for pagination.
     * - A serializer that exposes only the required response fields.
     *
     * Membership history uses its dedicated service because it has
     * a separate immutable historical record model.
     */
    let query;
    let total;
    let map;

    let membershipHistory;

    /**
     * Membership lifecycle history.
     *
     * The dedicated history service applies organization and user filters
     * and returns its own paginated historical representation.
     */
    if (section === "membership") {
        membershipHistory = await listMembershipHistory({
            orgId,
            userId,
            page,
            limit
        });
    }

    /**
     * Courses and enrollments.
     *
     * Trainer course sections display authored courses.
     * Other membership roles receive their enrollment records.
     */
    else if (section === "courses" || section === "enrollments") {
        const authored = trainer && section === "courses";

        total = authored ? courses : enrollments;

        query = authored
            ? Course.find(trainerFilter).select(
                  "title description status startDate endDate createdAt updatedAt"
              )
            : Enrollment.find(filter)
                  .select(
                      "course status enrolledAt completedAt deadlineAt curriculumVersion"
                  )
                  .populate({
                      path: "course",
                      match: {
                          org: orgId
                      },
                      select: "title status"
                  });

        /**
         * Authored course records and enrollment records have different
         * response shapes, so they use separate serializers.
         */
        map = authored
            ? (row) => ({
                  id: String(row._id),
                  course: {
                      id: String(row._id),
                      title: row.title
                  },
                  ...row,
                  _id: undefined
              })
            : (row) => ({
                  id: String(row._id),
                  course: reference(row.course),
                  status: row.status,
                  enrolledAt: row.enrolledAt,
                  completedAt: row.completedAt,
                  deadlineAt: row.deadlineAt,
                  curriculumVersion: row.curriculumVersion
              });
    }

    /**
     * Competency evidence.
     *
     * Deleted evidence is excluded from the member detail view.
     * Verification status is exposed without returning the full evidence
     * document or its potentially sensitive attachment information.
     */
    else if (section === "evidence") {
        const evidenceFilter = {
            org: orgId,
            user: userId,
            isDeleted: false
        };

        total = await CompetencyEvidence.countDocuments(evidenceFilter);

        query = CompetencyEvidence.find(evidenceFilter).select(
            "title type verification.status createdAt updatedAt supersededBy"
        );

        map = (row) => ({
            id: String(row._id),
            title: row.title,
            type: row.type,
            status: row.verification?.status,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            superseded: Boolean(row.supersededBy)
        });
    }

    /**
     * Questionnaires.
     *
     * The creator filter identifies questionnaires created by the target
     * member. Populated courses are restricted to the same organization.
     */
    else if (section === "questionnaires") {
        const questionnaireFilter = {
            org: orgId,
            createdBy: userId
        };

        total = await Questionnaire.countDocuments(questionnaireFilter);

        query = Questionnaire.find(questionnaireFilter)
            .select(
                "title course status createdAt publishedAt opensAt closesAt"
            )
            .populate({
                path: "course",
                model: "Course",
                match: {
                    org: orgId
                },
                select: "title"
            });

        map = (row) => ({
            id: String(row._id),
            title: row.title,
            course: reference(row.course),
            status: row.status,
            createdAt: row.createdAt,
            publishedAt: row.publishedAt,
            opensAt: row.opensAt,
            closesAt: row.closesAt
        });
    }

    /**
     * Learning progress and lesson activity.
     *
     * Course and material references are populated only when they belong
     * to the requested organization.
     *
     * Playback verification and position information are included so that
     * the detail view can distinguish verified video progress from
     * ordinary progress records.
     */
    else if (section === "lessons") {
        total = await LearningProgress.countDocuments(filter);

        query = LearningProgress.find(filter)
            .select(
                "course material status watchedSeconds positionSeconds completedAt lastAccessedAt playbackVerified"
            )
            .populate({
                path: "course",
                match: {
                    org: orgId
                },
                select: "title"
            })
            .populate({
                path: "material",
                match: {
                    org: orgId
                },
                select: "title type"
            });

        map = (row) => ({
            id: String(row._id),
            course: reference(row.course),
            material: reference(row.material),
            status: row.status,
            watchedSeconds: row.watchedSeconds,
            positionSeconds: row.positionSeconds,
            playbackVerified: row.playbackVerified,
            completedAt: row.completedAt,
            lastAccessedAt: row.lastAccessedAt
        });
    }

    /**
     * Assessment attempts.
     *
     * Course and assessment references are constrained to the selected
     * organization to avoid exposing cross-tenant related records.
     */
    else if (section === "assessments") {
        total = attempts;

        query = AssessmentAttempt.find(filter)
            .select(
                "course assessment status percentage score totalMarks startedAt submittedAt"
            )
            .populate({
                path: "course",
                match: {
                    org: orgId
                },
                select: "title"
            })
            .populate({
                path: "assessment",
                match: {
                    org: orgId
                },
                select: "title"
            });

        map = (row) => ({
            id: String(row._id),
            course: reference(row.course),
            assessment: reference(row.assessment),
            status: row.status,
            percentage: row.percentage,
            score: row.score,
            totalMarks: row.totalMarks,
            startedAt: row.startedAt,
            submittedAt: row.submittedAt
        });
    }

    /**
     * Certificates.
     *
     * Certificate records are queried within the organization and expose
     * the certificate number, course snapshot, issuance status, and
     * revocation information.
     *
     * The course title is taken from the immutable certificate snapshot
     * rather than loading the current course record.
     */
    else if (section === "certificates") {
        total = certificates;

        query = Certificate.find(filter).select(
            "number course courseTitle status issuedAt revokedAt revocationReason"
        );

        map = (row) => ({
            id: String(row._id),
            number: row.number,
            course: {
                id: String(row.course),
                title: row.courseTitle
            },
            status: row.status,
            issuedAt: row.issuedAt,
            revokedAt: row.revokedAt,
            revocationReason: row.revocationReason
        });
    }

    /**
     * Trainer assignments.
     *
     * Assignment records are restricted to the target trainer and
     * organization. The populated requirement is also tenant-scoped.
     */
    else if (section === "assignments") {
        total = assignments;

        query = TrainerAssignment.find(trainerFilter)
            .select(
                "requirement status assignedAt startDate endDate completedAt createdAt"
            )
            .populate({
                path: "requirement",
                match: {
                    org: orgId
                },
                select: "title description"
            });

        map = (row) => ({
            id: String(row._id),
            requirement: reference(row.requirement),
            status: row.status,
            assignedAt: row.assignedAt || row.createdAt,
            startDate: row.startDate,
            endDate: row.endDate,
            completedAt: row.completedAt
        });
    }

    /**
     * Member audit activity.
     *
     * Activity is restricted to audit records associated with the target
     * actor within the selected organization.
     *
     * The occurrence timestamp falls back to createdAt for records that
     * do not contain an explicit occurredAt value.
     */
    else if (section !== "membership") {
        total = activity;

        query = AuditLog.find(activityFilter).select(
            "action description status severity resourceType resourceName occurredAt createdAt"
        );

        map = (row) => ({
            id: String(row._id),
            action: row.action,
            description: row.description,
            status: row.status,
            severity: row.severity,
            resourceType: row.resourceType,
            resourceName: row.resourceName,
            occurredAt: row.occurredAt || row.createdAt
        });
    }

    /**
     * Execute the selected section query.
     *
     * Sorting by creation time and identifier provides deterministic
     * ordering for records with matching timestamps.
     *
     * Membership history is handled separately and does not execute
     * a query through this section pipeline.
     */
    const rows = query
        ? await query
              .sort({
                  createdAt: -1,
                  _id: -1
              })
              .skip((page - 1) * limit)
              .limit(limit)
              .lean()
        : [];

    /**
     * Build the current membership lifecycle timeline.
     *
     * Each lifecycle entry is included only when its corresponding
     * timestamp exists. Actor information comes from the populated
     * membership lifecycle references.
     */
    const lifecycle = [
        [
            "Requested",
            membership.requestedAt || membership.createdAt,
            null,
            null
        ],
        ["Approved", membership.approvedAt, membership.approvedBy, null],
        [
            "Rejected",
            membership.rejectedAt,
            membership.rejectedBy,
            membership.rejectionReason
        ],
        ["Suspended", membership.suspendedAt, membership.suspendedBy, null],
        ["Ended", membership.endedAt, membership.endedBy, membership.endReason]
    ]
        .filter(([, at]) => at)
        .map(([label, at, by, reason]) => ({
            label,
            at,
            by: actor(by),
            reason
        }));

    /**
     * Construct the final member detail response.
     *
     * The professional profile is hidden for ended memberships and
     * memberships outside the supported current lifecycle states.
     *
     * Trainer profile information is returned separately and is only
     * loaded when the membership role is trainer.
     */
    return {
        member: {
            id: String(membership._id),

            user: {
                id: String(userId),
                name: name(membership.user),
                email: membership.user?.email,
                phone: membership.user?.phone,
                status: membership.user?.status
            },

            role: membership.role,
            status: membership.status,
            joinedAt: membership.joinedAt,
            endedAt: membership.endedAt,
            lifecycle
        },

        professionalProfile:
            !membership.endedAt &&
            ["pending", "approved", "suspended"].includes(membership.status)
                ? professionalProfile || null
                : null,

        trainerProfile,

        summary: {
            enrollments,
            completedEnrollments: completed,
            completedLessons: lessons,
            assessmentAttempts: attempts,
            certificates,
            courses,
            assignments,
            activity
        },

        history: membershipHistory
            ? {
                  section,
                  ...membershipHistory
              }
            : {
                  section,
                  items: rows.map(map),
                  pagination: {
                      page,
                      limit,
                      total,
                      totalPages: Math.ceil(total / limit)
                  }
              }
    };
}
