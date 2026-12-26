/**
 * @file course.service.js
 * @module courses/course.service.js
 * @description Coordinates business workflows for course authoring, publication and lifecycle transitions.
 */

import mongoose from "mongoose";

import {
    createCourse as insertCourse,
    getCourseById,
    getCourseByTrainerAssignment,
    getCourses,
    updateCourse,
    updateCourseStatus
} from "./course.repository.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";

import { getTrainerAssignmentById } from "../trainerAssignments/trainerAssignment.repository.js";

import Enrollment from "../enrollments/enrollment.model.js";
import CourseEnrollmentRequest from "../enrollments/courseEnrollmentRequest.model.js";
import CourseEnrollmentInvitation from "../enrollments/courseEnrollmentInvitation.model.js";

import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";
import TrainerProfile from "../trainerProfiles/trainerProfile.model.js";

import { HTTP_STATUS, ERROR_CODES } from "../../core/constants/index.js";

import AppError from "../../core/errors/AppError.js";
import CourseCurriculum, {
    CurriculumSnapshot
} from "./curriculum/courseCurriculum.model.js";
import {
    describeEnrollmentAvailability,
    occupiedCourseSeats
} from "./enrollmentPolicy/enrollmentAvailability.js";
import User from "../auth/user.model.js";
import { queueBusinessNotification } from "../notifications/delivery/notificationDelivery.service.js";

/**
 * Retrieves a published course preview for an approved trainee.
 *
 * This function exposes published course metadata and a deliberately
 * restricted curriculum projection. It does not reuse private study,
 * assessment, or course-material projections.
 *
 * Access is restricted to approved trainee memberships within the
 * requested organization. Only published courses and their currently
 * published curriculum snapshot are exposed.
 *
 * @name getCoursePreview
 * @param {Object} params - Course preview lookup parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.courseId - Published course ID.
 * @param {string} params.userId - Authenticated trainee user ID.
 * @returns {Promise<Object>} Published course preview.
 * @throws {AppError} If an identifier is invalid.
 * @throws {AppError} If the trainee membership is not approved.
 * @throws {AppError} If the published course does not exist.
 */
export async function getCoursePreview({ orgId, courseId, userId }) {
    // Validate identifiers before using them in tenant-scoped queries.
    validateObjectId(orgId, "organisation ID");
    validateObjectId(courseId, "course ID");

    // Discovery previews are available only to approved trainee members.
    await ensureApprovedTraineeMembership({ orgId, userId });

    // Retrieve the course using the organization-scoped course lookup.
    const course = await getCourseById({
        orgId,
        courseId
    });

    // Draft, ongoing, completed, cancelled, and archived courses are not
    // exposed through the published-course discovery preview.
    if (!course || course.status !== "published") {
        throw new AppError(
            "Published course not found.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    /*
     * Resolve the latest published curriculum version.
     *
     * The mutable curriculum document contains the current publishedVersion,
     * while the immutable snapshot contains the curriculum content that
     * should be visible in the preview.
     */
    const draft = await CourseCurriculum.findOne({
        org: orgId,
        course: courseId
    })
        .select("publishedVersion")
        .lean();

    const snapshot =
        draft?.publishedVersion &&
        (await CurriculumSnapshot.findOne({
            org: orgId,
            course: courseId,
            version: draft.publishedVersion
        })
            .select("sections version publishedAt requiredAssessments")
            .lean());

    /*
     * Retrieve the requesting trainee's enrollment status.
     * This is a minimal projection: private enrollment and learning-progress
     * information is not included in the discovery response.
     */
    const [enrollment, pendingRequest, pendingInvitation] = await Promise.all([
        Enrollment.findOne({
            org: orgId,
            course: courseId,
            trainee: userId
        })
            .select("status curriculumVersion")
            .lean(),
        CourseEnrollmentRequest.findOne({
            org: orgId,
            course: courseId,
            trainee: userId,
            status: "pending"
        })
            .select("status")
            .lean(),
        CourseEnrollmentInvitation.findOne({
            org: orgId,
            course: courseId,
            trainee: userId,
            status: "pending"
        })
            .select("_id status")
            .lean()
    ]);

    const hasActiveEnrollment = [
        "enrolled",
        "in_progress",
        "completed"
    ].includes(enrollment?.status);
    if (
        (course.enrollmentMode ?? "open") === "invitation_only" &&
        !hasActiveEnrollment &&
        !pendingInvitation
    ) {
        throw new AppError(
            "Published course not found.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    // Aggregate occupied seats for this course using the shared policy rules.
    const seats = await occupiedCourseSeats(orgId, [course]);

    /*
     * Return an explicit public-facing projection rather than serializing
     * the complete course or curriculum documents.
     *
     * Lesson summaries and aggregate counts describe the published plan.
     * Material references, assessment identifiers, internal IDs, and other
     * private curriculum properties are intentionally excluded.
     */
    return {
        id: String(course._id),
        title: course.title,
        description: course.description,
        category: course.category,
        trainerName:
            [course.trainer?.firstName, course.trainer?.lastName]
                .filter(Boolean)
                .join(" ") || null,
        curriculumVersion: snapshot?.version ?? null,
        curriculumPublishedAt: snapshot?.publishedAt ?? null,
        resourceCount: snapshot
            ? new Set(
                  (snapshot.sections ?? []).flatMap((section) =>
                      (section.modules ?? []).flatMap((unit) =>
                          (unit.lessons ?? []).flatMap((lesson) =>
                              (lesson.materials ?? []).map(String)
                          )
                      )
                  )
              ).size
            : null,
        requiredAssessmentCount: snapshot
            ? (snapshot.requiredAssessments?.length ?? 0)
            : null,

        enrollmentAvailability: describeEnrollmentAvailability(
            course,
            seats.get(String(course._id)) ?? 0
        ),

        objectives: course.objectives ?? [],
        learningOutcomes: course.learningOutcomes ?? [],

        startDate: course.startDate,
        endDate: course.endDate,

        enrollmentStatus: enrollment?.status ?? null,
        enrollmentCurriculumVersion: enrollment?.curriculumVersion ?? null,
        enrollmentMode: course.enrollmentMode ?? "open",
        enrollmentRequestStatus: pendingRequest?.status ?? null,
        enrollmentInvitationStatus: pendingInvitation?.status ?? null,
        enrollmentInvitationId: pendingInvitation
            ? String(pendingInvitation._id)
            : null,

        sections: (snapshot?.sections ?? []).map((section) => ({
            title: section.title,

            modules: section.modules.map((unit) => ({
                title: unit.title,

                lessons: unit.lessons.map((lesson) => ({
                    title: lesson.title,
                    description: lesson.description ?? "",
                    required: lesson.required !== false,
                    resourceCount: new Set((lesson.materials ?? []).map(String))
                        .size
                }))
            }))
        }))
    };
}

/**
 * Creates a standardized course error.
 *
 * @param {string} message - Error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError} Standardized application error.
 */
const createCourseError = (message, statusCode, code) => {
    return new AppError(message, statusCode, code);
};

/**
 * Converts an ObjectId or populated document into a string ID.
 *
 * @param {Object|string} value - Reference value.
 * @returns {string|null} Normalized identifier.
 */
const getReferenceId = (value) => {
    if (!value) {
        return null;
    }

    return String(value._id || value);
};

/**
 * Validates a MongoDB ObjectId.
 *
 * @param {string} value - Identifier to validate.
 * @param {string} fieldName - Name of the identifier.
 * @returns {string} Validated identifier.
 * @throws {AppError} When the identifier is invalid.
 */
const validateObjectId = (value, fieldName) => {
    if (!mongoose.isValidObjectId(value)) {
        throw createCourseError(
            `Invalid ${fieldName}.`,
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    return String(value);
};

/**
 * Checks whether a user is allowed to manage a course.
 *
 * Trainers may manage only their own courses.
 * Organisation administrators may manage all courses
 * belonging to their organisation.
 *
 * Trainees cannot manage course information or lifecycle status.
 *
 * @param {Object} params - Authorization parameters.
 * @param {Object} params.course - Course document.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @throws {AppError} When the user cannot manage the course.
 */
const ensureCourseOwnership = ({ course, userId, role }) => {
    if (role === "admin") {
        return;
    }

    if (
        role !== "trainer" ||
        getReferenceId(course.trainer) !== String(userId)
    ) {
        throw createCourseError(
            "You are not authorized to manage this course.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }
};

/**
 * Revalidates a trainer before creating a course from an assignment.
 *
 * @param {Object} params
 * @param {string} params.orgId
 * @param {string} params.userId
 * @param {string} params.trainerProfileId
 * @returns {Promise<void>}
 */
const ensureApprovedTrainerContext = async ({
    orgId,
    userId,
    trainerProfileId
}) => {
    const [user, membership, trainerProfile] = await Promise.all([
        User.findOne({
            _id: userId,
            status: "active",
            platformRole: "user"
        })
            .select("_id")
            .lean(),
        OrganizationMembership.findOne({
            org: orgId,
            user: userId,
            role: "trainer",
            status: "approved",
            endedAt: null
        })
            .select("_id")
            .lean(),
        TrainerProfile.findOne({
            _id: trainerProfileId,
            org: orgId,
            user: userId,
            "approval.status": "approved"
        })
            .select("_id")
            .lean()
    ]);

    if (!user || !membership || !trainerProfile) {
        throw createCourseError(
            "An active trainer with an approved organization membership and trainer profile is required.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }
};

const ensureApprovedTrainerProfile = async ({
    orgId,
    userId,
    trainerProfileId
}) => {
    const trainerProfile = await TrainerProfile.findOne({
        _id: trainerProfileId,
        org: orgId,
        user: userId,
        "approval.status": "approved"
    })
        .select("_id")
        .lean();

    if (!trainerProfile) {
        throw createCourseError(
            "An approved trainer profile is required to manage this course.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }
};

/**
 * Verifies that a trainee has an approved membership
 * in the requested organisation.
 *
 * @param {Object} params - Membership lookup parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.userId - Trainee user ID.
 * @returns {Promise<Object>} Approved membership.
 * @throws {AppError} When the trainee membership is unavailable.
 */
const ensureApprovedTraineeMembership = async ({ orgId, userId }) => {
    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: userId,
        role: "trainee",
        status: "approved",
        endedAt: null
    }).lean();

    if (!membership) {
        throw createCourseError(
            "An approved trainee membership is required to access this course.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    return membership;
};

/**
 * Verifies that a trainee has an eligible enrollment
 * for the requested course.
 *
 * Enrolled, in-progress and completed enrollments retain
 * course access.
 *
 * Withdrawn and cancelled enrollments do not grant access.
 *
 * @param {Object} params - Enrollment lookup parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Trainee user ID.
 * @returns {Promise<Object>} Eligible enrollment.
 * @throws {AppError} When the trainee has no eligible enrollment.
 */
const ensureTraineeEnrollment = async ({ orgId, courseId, userId }) => {
    const enrollment = await Enrollment.findOne({
        org: orgId,
        course: courseId,
        trainee: userId,
        status: {
            $in: ["enrolled", "in_progress", "completed"]
        }
    }).lean();

    if (!enrollment) {
        throw createCourseError(
            "An active course enrollment is required to access this course.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    return enrollment;
};

/**
 * Checks whether a trainee is allowed to access a course.
 *
 * Trainees must have an approved organisation membership,
 * an eligible enrollment and a course that is available
 * for learning.
 *
 * @param {Object} params - Course access parameters.
 * @param {Object} params.course - Course document.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.userId - Trainee user ID.
 * @returns {Promise<void>}
 * @throws {AppError} When trainee access is not permitted.
 */
const ensureTraineeCourseAccess = async ({ course, orgId, userId }) => {
    await ensureApprovedTraineeMembership({
        orgId,
        userId
    });

    await ensureTraineeEnrollment({
        orgId,
        courseId: course._id,
        userId
    });

    if (!["published", "ongoing", "completed"].includes(course.status)) {
        throw createCourseError(
            "This course is not currently available for learning.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }
};

/**
 * Retrieves a trainer assignment and verifies its organisation.
 *
 * @param {Object} params - Assignment lookup parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.assignmentId - Trainer assignment ID.
 * @returns {Promise<Object>} Verified trainer assignment.
 * @throws {AppError} When the assignment does not exist.
 */
const getVerifiedTrainerAssignment = async ({ orgId, assignmentId }) => {
    if (!mongoose.isValidObjectId(assignmentId)) {
        throw createCourseError(
            "Invalid trainer assignment ID.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    const assignment = await getTrainerAssignmentById({
        orgId,
        assignmentId
    });

    if (!assignment) {
        throw createCourseError(
            "Trainer assignment not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    return assignment;
};

/**
 * Creates a course from an existing trainer assignment.
 *
 * The trainer, trainer profile and requirement references
 * are derived from the verified assignment.
 *
 * A trainer can create a course only from their own
 * active assignment.
 *
 * @param {Object} params - Course creation parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.trainerAssignmentId - Assignment ID.
 * @param {string} params.title - Course title.
 * @param {string} [params.description] - Course description.
 * @param {Date|string} params.startDate - Course start date.
 * @param {Date|string} params.endDate - Course end date.
 * @param {string} params.createdBy - Creator user ID.
 * @returns {Promise<Object>} Created course.
 */
export const createCourse = async ({
    orgId,
    trainerAssignmentId,
    title,
    description,
    category,
    objectives,
    learningOutcomes,
    startDate,
    endDate,
    createdBy,
    role = "trainer"
}) => {
    const assignment = await getVerifiedTrainerAssignment({
        orgId,
        assignmentId: trainerAssignmentId
    });

    if (!["assigned", "in_progress"].includes(assignment.status)) {
        throw createCourseError(
            "A course can only be created from an active trainer assignment.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    if (
        !["admin", "trainer"].includes(role) ||
        (role === "trainer" &&
            getReferenceId(assignment.trainer) !== getReferenceId(createdBy))
    ) {
        throw createCourseError(
            "You can only create courses from your own trainer assignments.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    const trainerId = getReferenceId(assignment.trainer);
    const trainerProfileId = getReferenceId(assignment.trainerProfile);
    if (role === "admin") {
        const [trainer, membership] = await Promise.all([
            User.findOne({
                _id: trainerId,
                status: "active",
                platformRole: "user"
            })
                .select("_id")
                .lean(),
            OrganizationMembership.exists({
                org: orgId,
                user: trainerId,
                role: "trainer",
                status: "approved",
                endedAt: null
            })
        ]);

        if (!trainer || !membership) {
            throw createCourseError(
                "The assignment must have an active approved trainer in this organization.",
                409,
                "ASSIGNED_TRAINER_UNAVAILABLE"
            );
        }

        await ensureApprovedTrainerProfile({
            orgId,
            userId: trainerId,
            trainerProfileId
        });
    } else {
        await ensureApprovedTrainerContext({
            orgId,
            userId: trainerId,
            trainerProfileId
        });
    }

    const existingCourse = await getCourseByTrainerAssignment({
        orgId,
        trainerAssignmentId
    });

    if (existingCourse) {
        throw createCourseError(
            "A course already exists for this trainer assignment.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    const parsedStartDate = new Date(startDate);
    const parsedEndDate = new Date(endDate);

    if (
        Number.isNaN(parsedStartDate.getTime()) ||
        Number.isNaN(parsedEndDate.getTime()) ||
        parsedEndDate < parsedStartDate
    ) {
        throw createCourseError(
            "Course end date cannot be earlier than its start date.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    try {
        return await insertCourse({
            org: orgId,
            title,
            description,
            category,
            objectives,
            learningOutcomes,
            trainer: assignment.trainer?._id ?? assignment.trainer,
            trainerProfile:
                assignment.trainerProfile?._id ?? assignment.trainerProfile,
            trainerAssignment: assignment._id,
            requirement: assignment.requirement?._id ?? assignment.requirement,
            startDate: parsedStartDate,
            endDate: parsedEndDate,
            status: "draft",
            requiresCurriculum: true,
            createdBy
        });
    } catch (error) {
        if (error?.code === 11000) {
            throw createCourseError(
                "A course already exists for this trainer assignment.",
                HTTP_STATUS.CONFLICT,
                ERROR_CODES.RESOURCE_CONFLICT
            );
        }

        throw error;
    }
};

/**
 * Retrieves a course by ID.
 *
 * Administrators can access all courses in their organisation.
 * Trainers can access only their own courses.
 * Trainees must have an approved membership and eligible enrollment.
 *
 * @param {Object} params - Course lookup parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @returns {Promise<Object>} Course document.
 * @throws {AppError} When the course is unavailable or inaccessible.
 */
export const getCourse = async ({ orgId, courseId, userId, role }) => {
    orgId = validateObjectId(orgId, "organisation ID");
    courseId = validateObjectId(courseId, "course ID");
    userId = validateObjectId(userId, "user ID");

    const course = await getCourseById({
        orgId,
        courseId
    });

    if (!course) {
        throw createCourseError(
            "Course not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    if (role === "trainee") {
        await ensureTraineeCourseAccess({
            course,
            orgId,
            userId
        });

        return course;
    }

    ensureCourseOwnership({
        course,
        userId,
        role
    });
    return course;
};

/**
 * Retrieves courses with pagination and filters.
 *
 * Trainer queries are automatically restricted to the
 * authenticated trainer's own courses.
 *
 * Trainee queries are restricted to published courses
 * within their approved organisation.
 *
 * Administrators can list courses within their organisation.
 *
 * @param {Object} params - Course listing parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @param {Object} [params.filters] - Course filters.
 * @param {Object} [params.pagination] - Pagination settings.
 * @param {Object} [params.sort] - Sorting settings.
 * @returns {Promise<Object>} Course records and pagination metadata.
 */
export const listCourses = async ({
    orgId,
    userId,
    role,
    filters = {},
    pagination = {},
    sort = {}
}) => {
    orgId = validateObjectId(orgId, "organisation ID");
    userId = validateObjectId(userId, "user ID");

    const safeFilters = {
        status: filters.status,
        ...(filters.search && { search: filters.search }),
        ...(filters.category && { category: filters.category })
    };

    if (role === "trainer") {
        safeFilters.trainerId = userId;
    } else if (role === "trainee") {
        await ensureApprovedTraineeMembership({
            orgId,
            userId
        });

        safeFilters.status = "published";
        const [pendingInvitations, ownEnrollments] = await Promise.all([
            CourseEnrollmentInvitation.find({
                org: orgId,
                trainee: userId,
                status: "pending"
            })
                .select("course")
                .lean(),
            Enrollment.find({
                org: orgId,
                trainee: userId,
                status: { $in: ["enrolled", "in_progress", "completed"] }
            })
                .select("course")
                .lean()
        ]);
        safeFilters.eligibleCourseIds = [
            ...new Set(
                [...pendingInvitations, ...ownEnrollments].map((record) =>
                    String(record.course)
                )
            )
        ];
    } else if (role !== "admin") {
        throw createCourseError(
            "You are not authorized to list courses.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    const result = await getCourses({
        orgId,
        filters: safeFilters,
        pagination,
        sort
    });
    if (role === "trainee") {
        const courses = result.courses ?? [];
        if (!courses.length) return result;
        const [seats, own, requests, invitations] = await Promise.all([
            occupiedCourseSeats(orgId, courses),
            Enrollment.find({
                org: orgId,
                trainee: userId,
                course: { $in: courses.map((course) => course._id) }
            })
                .select("course status")
                .lean(),
            CourseEnrollmentRequest.find({
                org: orgId,
                trainee: userId,
                course: { $in: courses.map((course) => course._id) },
                status: "pending"
            })
                .select("course status")
                .lean(),
            CourseEnrollmentInvitation.find({
                org: orgId,
                trainee: userId,
                course: { $in: courses.map((course) => course._id) },
                status: "pending"
            })
                .select("course status _id")
                .lean()
        ]);
        result.courses = courses.map((course) => ({
            ...course,
            enrollmentMode: course.enrollmentMode ?? "open",
            enrollmentAvailability: describeEnrollmentAvailability(
                course,
                seats.get(String(course._id)) ?? 0
            ),
            enrollmentStatus:
                own.find(
                    (record) => String(record.course) === String(course._id)
                )?.status ?? null,
            enrollmentRequestStatus:
                requests.find(
                    (record) => String(record.course) === String(course._id)
                )?.status ?? null,
            enrollmentInvitationStatus:
                invitations.find(
                    (record) => String(record.course) === String(course._id)
                )?.status ?? null,
            enrollmentInvitationId:
                invitations
                    .find(
                        (record) => String(record.course) === String(course._id)
                    )
                    ?._id?.toString() ?? null
        }));
    }
    return result;
};

/**
 * Updates course information.
 *
 * Only the owning trainer or an organisation administrator
 * can update a course.
 *
 * General course information can only be changed while
 * the course is in draft status.
 *
 * @param {Object} params - Course update parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @param {Object} params.updates - Fields to update.
 * @returns {Promise<Object>} Updated course.
 */
export const editCourse = async ({
    orgId,
    courseId,
    userId,
    role,
    updates
}) => {
    const course = await getCourseById({
        orgId,
        courseId
    });

    if (!course) {
        throw createCourseError(
            "Course not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    ensureCourseOwnership({
        course,
        userId,
        role
    });
    if (course.status !== "draft") {
        throw createCourseError(
            "Only draft courses can be edited.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    const nextStartDate = updates.startDate
        ? new Date(updates.startDate)
        : new Date(course.startDate);

    const nextEndDate = updates.endDate
        ? new Date(updates.endDate)
        : new Date(course.endDate);

    if (
        Number.isNaN(nextStartDate.getTime()) ||
        Number.isNaN(nextEndDate.getTime()) ||
        nextEndDate < nextStartDate
    ) {
        throw createCourseError(
            "Course end date cannot be earlier than its start date.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    const safeUpdates = {
        ...(updates.category !== undefined && { category: updates.category }),
        ...(updates.objectives !== undefined && {
            objectives: updates.objectives
        }),
        ...(updates.learningOutcomes !== undefined && {
            learningOutcomes: updates.learningOutcomes
        }),
        ...(updates.title !== undefined && {
            title: updates.title
        }),
        ...(updates.description !== undefined && {
            description: updates.description
        }),
        ...(updates.startDate !== undefined && {
            startDate: nextStartDate
        }),
        ...(updates.endDate !== undefined && {
            endDate: nextEndDate
        })
    };

    const updatedCourse = await updateCourse({
        orgId,
        courseId,
        updates: safeUpdates
    });

    if (!updatedCourse) {
        throw createCourseError(
            "Course could not be updated.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    return updatedCourse;
};

/**
 * Defines permitted course lifecycle transitions.
 *
 * draft      -> published, cancelled
 * published  -> ongoing, cancelled
 * ongoing    -> completed, cancelled
 * completed  -> archived -> completed
 * cancelled  -> archived -> cancelled
 *
 * @name COURSE_TRANSITIONS
 */
const COURSE_TRANSITIONS = {
    draft: ["published", "cancelled"],
    published: ["ongoing", "cancelled"],
    ongoing: ["completed", "cancelled"],
    completed: ["archived"],
    cancelled: ["archived"],
    archived: []
};

/**
 * Changes a course lifecycle status.
 *
 * Only the owning trainer or an organisation administrator
 * can perform a lifecycle transition.
 *
 * @param {Object} params - Course status parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @param {string} params.status - Requested status.
 * @returns {Promise<Object>} Updated course.
 */
export const transitionCourseStatus = async ({
    orgId,
    courseId,
    userId,
    role,
    status
}) => {
    const session = await mongoose.startSession();

    try {
        let updatedCourse;
        await session.withTransaction(async () => {
            const course = await getCourseById({ orgId, courseId, session });
            if (!course) {
                throw createCourseError(
                    "Course not found.",
                    HTTP_STATUS.NOT_FOUND,
                    ERROR_CODES.RESOURCE_NOT_FOUND
                );
            }

            ensureCourseOwnership({ course, userId, role });
            const allowedTransitions = COURSE_TRANSITIONS[course.status] || [];
            const restoring =
                course.status === "archived" &&
                course.archivedFromStatus &&
                status === course.archivedFromStatus;

            if (
                status === "published" &&
                course.requiresCurriculum &&
                !course.curriculumEnabled
            ) {
                throw createCourseError(
                    "Build and publish a curriculum before publishing this course.",
                    409,
                    "CURRICULUM_REQUIRED"
                );
            }

            if (
                !restoring &&
                (course.status === "archived" ||
                    !allowedTransitions.includes(status))
            ) {
                throw createCourseError(
                    `Cannot change course status from '${course.status}' to '${status}'.`,
                    HTTP_STATUS.CONFLICT,
                    ERROR_CODES.RESOURCE_CONFLICT
                );
            }

            updatedCourse = await updateCourseStatus({
                orgId,
                courseId,
                status,
                expectedStatus: course.status,
                archivedFromStatus:
                    status === "archived"
                        ? course.status
                        : restoring
                          ? null
                          : (course.archivedFromStatus ?? null),
                session
            });

            if (!updatedCourse) {
                throw createCourseError(
                    "Course status changed before this update could be saved. Reload and try again.",
                    HTTP_STATUS.CONFLICT,
                    ERROR_CODES.RESOURCE_CONFLICT
                );
            }

            if (course.status === "published" && status !== "published") {
                const pendingRequests = await CourseEnrollmentRequest.find({
                    org: orgId,
                    course: courseId,
                    status: "pending"
                })
                    .select("_id trainee")
                    .session(session)
                    .lean();
                for (const request of pendingRequests) {
                    await CourseEnrollmentRequest.updateOne(
                        { _id: request._id, status: "pending" },
                        {
                            $set: {
                                status: "cancelled",
                                decidedBy: userId,
                                decidedAt: new Date(),
                                decisionReason: `Course status changed to ${status}.`
                            }
                        },
                        { session }
                    );
                    await queueBusinessNotification(
                        {
                            eventKey: `course-enrollment-request:${request._id}:course-${status}`,
                            recipient: request.trainee,
                            org: orgId,
                            category: "learning",
                            title: "Enrollment request closed",
                            message: `The course is no longer accepting enrollment requests because its status changed to ${status}.`,
                            path: `/workspace/courses/${courseId}`,
                            sendEmail: true
                        },
                        { session }
                    );
                }

                const pendingInvitations =
                    await CourseEnrollmentInvitation.find({
                        org: orgId,
                        course: courseId,
                        status: "pending"
                    })
                        .select("_id trainee")
                        .session(session)
                        .lean();
                for (const invitation of pendingInvitations) {
                    await CourseEnrollmentInvitation.updateOne(
                        { _id: invitation._id, status: "pending" },
                        {
                            $set: {
                                status: "cancelled",
                                resolvedBy: userId,
                                resolutionReason: `Course status changed to ${status}.`
                            }
                        },
                        { session }
                    );
                    await queueBusinessNotification(
                        {
                            eventKey: `course-enrollment-invitation:${invitation._id}:course-${status}`,
                            recipient: invitation.trainee,
                            org: orgId,
                            category: "learning",
                            title: "Course invitation closed",
                            message: `The course invitation was closed because the course status changed to ${status}.`,
                            path: `/workspace/courses/${courseId}`,
                            sendEmail: true
                        },
                        { session }
                    );
                }
            }

            await recordAuditEvent({
                scope: "organization",
                organizationId: orgId,
                actor: { id: userId, type: "user", role },
                action: restoring ? "course.restored" : `course.${status}`,
                category: "courses",
                description: restoring
                    ? `Course restored to ${status} status.`
                    : `Course status changed to ${status}.`,
                resource: {
                    type: "course",
                    id: courseId,
                    name: course.title
                },
                status: "success",
                severity:
                    status === "cancelled" || status === "archived"
                        ? "warning"
                        : "info",
                changes: [
                    {
                        field: "status",
                        before: course.status,
                        after: status
                    }
                ],
                metadata: {
                    archivedFromStatus:
                        status === "archived"
                            ? course.status
                            : restoring
                              ? course.archivedFromStatus
                              : null
                },
                session
            });
        });

        return updatedCourse;
    } finally {
        await session.endSession();
    }
};
