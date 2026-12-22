/**
 * @file courseCurriculum.controller.js
 *
 * This module handles HTTP requests for course curriculum and completion
 * operations. It builds the tenant-scoped application context, delegates
 * business operations to their respective services, and formats API responses.
 *
 * Authentication, organization membership loading, role authorization, and
 * request validation remain the responsibility of the routes layer.
 *
 * @module courses/curriculum/courseCurriculum.controller.js
 * @description Handles course curriculum and completion HTTP controllers.
 */

import asyncHandler from "../../../core/utils/asyncHandler.js";
import ApiResponse from "../../../core/responses/ApiResponse.js";

import {
    getCurriculum,
    saveCurriculum,
    publishCurriculum
} from "./courseCurriculum.service.js";

import {
    getCompletion,
    completeOwnCourse
} from "../completion/courseCompletion.service.js";

/**
 * Builds the application context from authenticated and validated request data.
 *
 * The course identifier comes from validated route parameters rather than
 * directly from unvalidated request input. Organization and user identity
 * come from the authenticated request, while the role comes from the
 * organization membership middleware.
 *
 * @param {Object} req - Express request object.
 * @returns {Object} Tenant-scoped application context.
 */
const buildContext = (req) => ({
    orgId: req.user.orgId,
    courseId: req.validated.params.id,
    userId: req.user.userId,
    role: req.organizationMembership.role
});

/**
 * Retrieves the curriculum visible to the authenticated user.
 *
 * Administrators and trainers receive the curriculum draft, while trainees
 * receive the published snapshot associated with their enrollment.
 *
 * @route GET /:id/curriculum
 * @access Admin, Trainer, Trainee
 */
export const getCurriculumController = asyncHandler(async (req, res) => {
    const result = await getCurriculum(buildContext(req));

    return ApiResponse.ok(res, "Curriculum retrieved.", result);
});

/**
 * Saves changes to a course curriculum draft.
 *
 * The service validates curriculum content, referenced resources, historical
 * lesson constraints, and the expected revision before persisting changes.
 *
 * @route PUT /:id/curriculum
 * @access Admin, Trainer
 */
export const saveCurriculumController = asyncHandler(async (req, res) => {
    const result = await saveCurriculum(buildContext(req), req.validated.body);

    return ApiResponse.ok(res, "Curriculum draft saved.", result);
});

/**
 * Publishes the current curriculum draft as an immutable versioned snapshot.
 *
 * The expected revision ensures that the published curriculum matches the
 * version the client intended to publish.
 *
 * @route POST /:id/curriculum/publish
 * @access Admin, Trainer
 */
export const publishCurriculumController = asyncHandler(async (req, res) => {
    const result = await publishCurriculum(
        buildContext(req),
        req.validated.body.expectedRevision
    );

    return ApiResponse.ok(res, "Curriculum published.", result);
});

/**
 * Retrieves course completion requirements and progress for a trainee.
 *
 * The completion service determines the learner's applicable curriculum
 * version and evaluates the associated completion requirements.
 *
 * @route GET /:id/completion
 * @access Trainee
 */
export const getCompletionController = asyncHandler(async (req, res) => {
    const result = await getCompletion(buildContext(req));

    return ApiResponse.ok(res, "Completion requirements retrieved.", result);
});

/**
 * Completes the authenticated trainee's course.
 *
 * The operation is delegated to the completion service, which owns the
 * completion eligibility checks and persistence workflow.
 *
 * @route POST /:id/complete
 * @access Trainee
 */
export const completeCourseController = asyncHandler(async (req, res) => {
    const result = await completeOwnCourse(buildContext(req));

    return ApiResponse.ok(res, "Course completed.", result);
});
