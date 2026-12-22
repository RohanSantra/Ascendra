/**
 * @file courseEnrollmentPolicy.controller.js
 *
 * This module handles HTTP requests for course enrollment policy operations.
 *
 * It builds the application context from authenticated request data,
 * delegates policy retrieval and updates to the enrollment policy service,
 * and formats standardized API responses.
 *
 * Authentication, organization membership loading, role authorization,
 * and request validation are handled by the routes layer.
 *
 * @module courses/enrollmentPolicy/courseEnrollmentPolicy.controller.js
 * @description Handles course enrollment policy HTTP controllers.
 */

import asyncHandler from "../../../core/utils/asyncHandler.js";
import ApiResponse from "../../../core/responses/ApiResponse.js";

import {
    getEnrollmentPolicy,
    updateEnrollmentPolicy
} from "./courseEnrollmentPolicy.service.js";

/**
 * Builds the enrollment policy service context from the authenticated request.
 *
 * The course identifier comes from validated route parameters. Organization
 * and user identifiers are obtained from the authenticated user.
 *
 * @param {Object} req - Express request object.
 * @returns {Object} Enrollment policy application context.
 */
const buildContext = (req) => ({
    orgId: req.user.orgId,
    courseId: req.validated.params.id,
    userId: req.user.userId,
    role: req.user.role
});

/**
 * Retrieves the enrollment policy for a course.
 *
 * @route GET /:id/enrollment-policy
 * @access Admin, Trainer
 */
export const getEnrollmentPolicyController = asyncHandler(async (req, res) => {
    const result = await getEnrollmentPolicy(buildContext(req));

    return ApiResponse.ok(res, "Enrollment policy retrieved.", result);
});

/**
 * Updates a course's enrollment policy.
 *
 * The service is responsible for applying business rules, checking the
 * expected revision, persisting the policy, and recording the update.
 *
 * @route PUT /:id/enrollment-policy
 * @access Admin, Trainer
 */
export const updateEnrollmentPolicyController = asyncHandler(
    async (req, res) => {
        const result = await updateEnrollmentPolicy(
            buildContext(req),
            req.validated.body
        );

        return ApiResponse.ok(res, "Enrollment policy updated.", result);
    }
);
