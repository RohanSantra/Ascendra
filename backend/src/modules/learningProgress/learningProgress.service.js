/**
 * @file learningProgress.service.js
 * @module learningProgress/learningProgress.service.js
 * @description Coordinates business workflows for learner material progress and playback state.
 */

import mongoose from "mongoose";
import LearningProgress from "./learningProgress.model.js";
import { calculatePlaybackProgress } from "./playbackProgress.js";

import {
    getOrCreateLearningProgress,
    getLearningProgressByMaterial,
    getLearningProgressRecords,
    getLearningProgressSummary,
    updateLearningProgress
} from "./learningProgress.repository.js";

import { getCourseMaterialById } from "../courseMaterials/courseMaterial.repository.js";

import { getCourse } from "../courses/course.service.js";

import { getEnrollmentByCourseAndTrainee } from "../enrollments/enrollment.repository.js";

import { HTTP_STATUS, ERROR_CODES } from "../../core/constants/index.js";

import AppError from "../../core/errors/AppError.js";

/**
 * Creates a standard learning progress application error.
 *
 * @param {string} message - Error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError} Application error.
 */
const createProgressError = (message, statusCode, code) =>
    new AppError(message, statusCode, code);

/**
 * Validates a MongoDB ObjectId.
 *
 * @param {string} id - ObjectId value.
 * @returns {boolean} Whether the value is valid.
 */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Ensures that the requesting role is supported.
 *
 * @param {string} role - Organisation membership role.
 * @returns {void}
 */
const ensureSupportedRole = (role) => {
    if (!["admin", "trainer", "trainee"].includes(role)) {
        throw createProgressError(
            "You are not authorised to access learning progress.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }
};

/**
 * Ensures that a course is accessible to the requesting user.
 *
 * @param {Object} params - Course access parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @returns {Promise<Object>} Accessible course.
 */
const ensureCourseAccess = async ({ orgId, courseId, userId, role }) => {
    const course = await getCourse({
        orgId,
        courseId,
        userId,
        role
    });

    if (!course) {
        throw createProgressError(
            "Course not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    return course;
};

/**
 * Ensures that the trainee has an eligible enrolment.
 *
 * @param {Object} params - Enrolment lookup parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.traineeId - Trainee user ID.
 * @returns {Promise<Object>} Verified enrolment.
 */
const ensureEligibleEnrollment = async ({ orgId, courseId, traineeId }) => {
    const enrollment = await getEnrollmentByCourseAndTrainee({
        orgId,
        courseId,
        traineeId
    });

    if (
        !enrollment ||
        !["enrolled", "in_progress", "completed"].includes(enrollment.status)
    ) {
        throw createProgressError(
            "An active course enrolment is required to access learning progress.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    return enrollment;
};

/**
 * Retrieves and verifies an active course material.
 *
 * @param {Object} params - Material lookup parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.materialId - Material ID.
 * @returns {Promise<Object>} Verified course material.
 */
const ensureActiveMaterial = async ({ orgId, courseId, materialId }) => {
    const material = await getCourseMaterialById({
        orgId,
        courseId,
        materialId
    });

    if (!material || material.status !== "active") {
        throw createProgressError(
            "Course material not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    return material;
};

/**
 * Ensures that a trainee can access learning progress.
 *
 * @param {Object} params - Access parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.materialId - Material ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @returns {Promise<Object>} Verified course, material and enrolment.
 */
const ensureTraineeProgressAccess = async ({
    orgId,
    courseId,
    materialId,
    userId,
    role
}) => {
    const course = await ensureCourseAccess({
        orgId,
        courseId,
        userId,
        role
    });

    const material = await ensureActiveMaterial({
        orgId,
        courseId,
        materialId
    });

    const enrollment = await ensureEligibleEnrollment({
        orgId,
        courseId,
        traineeId: userId
    });

    return {
        course,
        material,
        enrollment
    };
};

/**
 * Retrieves learning progress for a specific material.
 *
 * A progress record is created automatically when a trainee
 * first accesses the material.
 *
 * @param {Object} params - Progress retrieval parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.materialId - Material ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @returns {Promise<Object>} Learning progress record.
 */
export const getLearningProgress = async ({
    orgId,
    courseId,
    materialId,
    userId,
    role
}) => {
    ensureSupportedRole(role);

    if (role !== "trainee") {
        throw createProgressError(
            "Individual learning progress can only be retrieved by the enrolled trainee.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    if (
        !isValidObjectId(orgId) ||
        !isValidObjectId(courseId) ||
        !isValidObjectId(materialId) ||
        !isValidObjectId(userId)
    ) {
        throw createProgressError(
            "Invalid organisation, course, material or user identifier.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    const { enrollment, material } = await ensureTraineeProgressAccess({
        orgId,
        courseId,
        materialId,
        userId,
        role
    });

    const now = new Date();

    const progress = await getOrCreateLearningProgress(
        {
            progressData: {
                org: orgId,
                course: courseId,
                enrollment: enrollment._id,
                trainee: userId,
                material: materialId,
                status: "not_started",
                startedAt: null,
                lastAccessedAt: now,
                completedAt: null
            }
        },
        { touchAccess: true }
    );

    return material.materialType === "video" &&
        progress.status === "completed" &&
        !progress.playbackVerified
        ? { ...progress, status: "in_progress" }
        : progress;
};

/**
 * Updates a trainee's learning progress for a course material.
 *
 * The operation:
 * 1. Validates the organization membership role and identifiers.
 * 2. Verifies that the trainee can access the enrollment and material.
 * 3. Prevents ordinary progress updates from downgrading completed work.
 * 4. Applies playback verification and optimistic concurrency for videos.
 * 5. Records the appropriate start, access, and completion timestamps.
 *
 * Video materials require at least 90% verified playback before completion.
 * Playback updates use playbackRevision to prevent concurrent sessions
 * from silently overwriting each other's progress.
 *
 * @name updateMaterialProgress
 * @param {Object} params - Progress update parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.materialId - Material ID.
 * @param {string} params.userId - Authenticated trainee ID.
 * @param {string} params.role - Organization membership role.
 * @param {"in_progress"|"completed"} params.status - Requested progress status.
 * @param {number} [params.positionSeconds] - Reported video playback position.
 * @param {number} [params.playbackRevision] - Expected playback revision.
 * @returns {Promise<Object>} Updated learning progress.
 * @throws {AppError} If the role, identifiers, or requested status is invalid.
 * @throws {AppError} If the trainee cannot access the material.
 * @throws {AppError} If playback or progress has changed concurrently.
 * @throws {AppError} If video completion requirements are not satisfied.
 */
export const updateMaterialProgress = async ({
    orgId,
    courseId,
    materialId,
    userId,
    role,
    status,
    positionSeconds,
    playbackRevision
}) => {
    // Progress updates are exclusively available to organization trainees.
    ensureSupportedRole(role);

    if (role !== "trainee") {
        throw createProgressError(
            "Only trainees can update their own learning progress.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    // Validate identifiers before performing database operations.
    if (
        !isValidObjectId(orgId) ||
        !isValidObjectId(courseId) ||
        !isValidObjectId(materialId) ||
        !isValidObjectId(userId)
    ) {
        throw createProgressError(
            "Invalid organisation, course, material or user identifier.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    // Only forward progress transitions are accepted from the client.
    if (!["in_progress", "completed"].includes(status)) {
        throw createProgressError(
            "Invalid learning progress status.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    /**
     * Verify enrollment, material ownership, and trainee access before
     * allowing any progress record to be created or modified.
     */
    const { enrollment, material } = await ensureTraineeProgressAccess({
        orgId,
        courseId,
        materialId,
        userId,
        role
    });

    const now = new Date();

    // Load the current record to determine the next permitted transition.
    const existingProgress = await getLearningProgressByMaterial({
        orgId,
        courseId,
        traineeId: userId,
        materialId
    });

    /**
     * Completed non-video materials are immutable through this operation.
     *
     * Videos are handled separately because playback verification may still
     * be required even when an earlier record has a completed status.
     */
    if (
        existingProgress?.status === "completed" &&
        (material.materialType !== "video" || existingProgress.playbackVerified)
    ) {
        return existingProgress;
    }

    /**
     * VIDEO PROGRESS
     *
     * Video progress is handled separately because completion depends on
     * verified playback rather than the learner's requested status alone.
     *
     * A playback update is required when the caller supplies a playback
     * position or requests completion.
     */
    if (
        material.materialType === "video" &&
        (positionSeconds !== undefined || status === "completed")
    ) {
        // Ensure a progress record exists before applying playback changes.
        const current =
            existingProgress ??
            (await getOrCreateLearningProgress({
                progressData: {
                    org: orgId,
                    course: courseId,
                    enrollment: enrollment._id,
                    trainee: userId,
                    material: materialId,
                    status: "not_started"
                }
            }));

        /**
         * Optimistic concurrency check.
         *
         * A client must submit the playback revision it last observed.
         * This prevents an older browser session from overwriting newer
         * playback progress recorded by another session.
         */
        if (playbackRevision !== (current.playbackRevision ?? 0)) {
            throw createProgressError(
                "Playback changed in another session. Reload progress.",
                409,
                "PLAYBACK_CONFLICT"
            );
        }

        // Calculate verified playback using the material's stored duration.
        const playback = calculatePlaybackProgress({
            existing: current,
            durationSeconds: material.file?.durationSeconds,
            positionSeconds: positionSeconds ?? current.positionSeconds ?? 0,
            now
        });

        // Reject completion requests that have not satisfied the watch threshold.
        if (status === "completed" && !playback.complete) {
            throw createProgressError(
                "Watch at least 90% of the video before completing it.",
                409,
                "VIDEO_INCOMPLETE"
            );
        }

        const { complete, ...fields } = playback;

        /**
         * Update only if the observed playback revision and progress state
         * still match the database record.
         *
         * The special completed-but-unverified condition supports existing
         * records that have a completed status without verified playback.
         */
        const progress = await LearningProgress.findOneAndUpdate(
            {
                org: orgId,
                course: courseId,
                trainee: userId,
                material: materialId,

                ...(current.status === "completed"
                    ? {
                          status: "completed",
                          playbackVerified: { $ne: true }
                      }
                    : {
                          status: { $ne: "completed" }
                      }),

                ...(current.playbackRevision === undefined
                    ? {
                          playbackRevision: { $in: [null, 0] }
                      }
                    : {
                          playbackRevision: current.playbackRevision
                      })
            },
            {
                $set: {
                    ...fields,

                    status:
                        complete || current.status === "completed"
                            ? "completed"
                            : "in_progress",

                    playbackVerified: complete,
                    startedAt: current.startedAt ?? now,
                    lastAccessedAt: now,

                    ...(complete && {
                        completedAt: now
                    })
                },

                // Increment the revision so subsequent clients must refresh.
                $inc: {
                    playbackRevision: 1
                }
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        ).lean();

        if (!progress) {
            throw createProgressError(
                "Playback changed. Reload progress.",
                409,
                "PLAYBACK_CONFLICT"
            );
        }

        /**
         * Preserve the existing response behavior for a previously completed
         * but unverified video when the latest playback calculation is not
         * yet complete.
         */
        return !complete && current.status === "completed"
            ? {
                  ...progress,
                  status: "in_progress"
              }
            : progress;
    }

    /**
     * NON-VIDEO PROGRESS
     *
     * Create the initial progress record if one does not exist.
     * The helper is expected to handle concurrent creation safely.
     */
    const progressData = {
        org: orgId,
        course: courseId,
        enrollment: enrollment._id,
        trainee: userId,
        material: materialId,
        status: "not_started",
        startedAt: null,
        lastAccessedAt: now,
        completedAt: null
    };

    await getOrCreateLearningProgress({
        progressData
    });

    const updates = {
        status,
        lastAccessedAt: now
    };

    // Record the first transition into active learning.
    if (status === "in_progress" && !existingProgress?.startedAt) {
        updates.startedAt = now;
    }

    // Preserve the original start time when completing existing progress.
    if (status === "completed") {
        updates.startedAt = existingProgress?.startedAt || now;
        updates.completedAt = now;
    }

    const updatedProgress = await updateLearningProgress({
        orgId,
        courseId,
        traineeId: userId,
        materialId,
        updates
    });

    if (!updatedProgress) {
        /**
         * Re-read after a failed update.
         *
         * Another request may have completed the material between the
         * initial read and this update. In that case, return the completed
         * record rather than reporting a false conflict.
         */
        const latestProgress = await getLearningProgressByMaterial({
            orgId,
            courseId,
            traineeId: userId,
            materialId
        });

        if (latestProgress?.status === "completed") {
            return latestProgress;
        }

        throw createProgressError(
            "Learning progress could not be updated.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    return updatedProgress;
};

/**
 * Lists learning progress records for a course.
 *
 * Trainees can only view their own progress.
 * Trainers and administrators can view progress for their
 * authorised courses.
 *
 * @param {Object} params - Progress listing parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Requesting user ID.
 * @param {string} params.role - Organisation membership role.
 * @param {Object} [params.filters={}] - Progress filters.
 * @param {Object} [params.pagination={}] - Pagination configuration.
 * @param {Object} [params.sort={}] - Sorting configuration.
 * @returns {Promise<Object>} Progress records and pagination metadata.
 */
export const listLearningProgress = async ({
    orgId,
    courseId,
    userId,
    role,
    filters = {},
    pagination = {},
    sort = {}
}) => {
    ensureSupportedRole(role);

    if (
        !isValidObjectId(orgId) ||
        !isValidObjectId(courseId) ||
        !isValidObjectId(userId)
    ) {
        throw createProgressError(
            "Invalid organisation, course or user identifier.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    await ensureCourseAccess({
        orgId,
        courseId,
        userId,
        role
    });

    const safeFilters = {
        ...filters
    };

    if (role === "trainee") {
        safeFilters.traineeId = userId;
    } else if (
        safeFilters.traineeId &&
        !isValidObjectId(safeFilters.traineeId)
    ) {
        throw createProgressError(
            "Invalid trainee identifier.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    return getLearningProgressRecords({
        orgId,
        courseId,
        filters: safeFilters,
        pagination,
        sort
    });
};

/**
 * Retrieves a trainee's course-level learning progress summary.
 *
 * The summary includes active course materials only.
 * Materials without a progress record are counted as not started.
 *
 * @param {Object} params - Progress summary parameters.
 * @param {string} params.orgId - Organisation ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.userId - Requesting trainee ID.
 * @param {string} params.role - Organisation membership role.
 * @returns {Promise<Object>} Course-level progress summary.
 */
export const getCourseLearningProgressSummary = async ({
    orgId,
    courseId,
    userId,
    role
}) => {
    ensureSupportedRole(role);

    if (role !== "trainee") {
        throw createProgressError(
            "Individual course progress summaries are only available to enrolled trainees.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    if (
        !isValidObjectId(orgId) ||
        !isValidObjectId(courseId) ||
        !isValidObjectId(userId)
    ) {
        throw createProgressError(
            "Invalid organisation, course or user identifier.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    // Verify course access and the trainee's enrolment.
    await ensureCourseAccess({
        orgId,
        courseId,
        userId,
        role
    });

    await ensureEligibleEnrollment({
        orgId,
        courseId,
        traineeId: userId
    });

    return getLearningProgressSummary({
        orgId,
        courseId,
        traineeId: userId
    });
};
