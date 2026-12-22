/**
 * @file enrollmentDeadline.controller.js
 * @module enrollments/deadlines/enrollmentDeadline.controller.js
 * @description
 * Handles HTTP requests for enrollment deadline management.
 *
 * Controllers extract validated request data, construct the authenticated
 * organization context, invoke the appropriate service, and return
 * standardized API responses.
 */

import { updateEnrollmentDeadline } from "./enrollmentDeadline.service.js";

import ApiResponse from "../../../core/responses/ApiResponse.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

/**
 * Updates the deadline of an active enrollment.
 *
 * The controller delegates all business rules, authorization checks,
 * concurrency handling, and audit logging to the enrollment deadline service.
 *
 * @name updateEnrollmentDeadlineController
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Standardized API response.
 */
export const updateEnrollmentDeadlineController = asyncHandler(
    async (req, res) => {
        const { id } = req.validated.params;
        const { deadlineAt, expectedDeadlineAt, reason } = req.validated.body;

        // Build the tenant context from authenticated identity and membership.
        const context = {
            orgId: req.user.orgId,
            userId: req.user.userId,
            role: req.organizationMembership.role
        };

        const result = await updateEnrollmentDeadline(context, {
            enrollmentId: id,
            deadlineAt,
            expectedDeadlineAt,
            reason
        });

        return ApiResponse.ok(res, "Enrollment deadline updated.", result);
    }
);
