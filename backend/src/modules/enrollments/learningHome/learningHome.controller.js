/**
 * @file learningHome.controller.js
 * @module enrollments/learningHome/learningHome.controller.js
 * @description
 * Handles HTTP requests for the trainee learning home.
 *
 * Controllers extract validated query parameters, construct the
 * authenticated organization context, invoke the learning-home service,
 * and return standardized API responses.
 */

import { learningHome } from "./learningHome.service.js";

import ApiResponse from "../../../core/responses/ApiResponse.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

/**
 * Retrieves the authenticated trainee's learning home.
 *
 * The organization and user identity are taken from the authenticated
 * request rather than accepted from client-controlled query parameters.
 *
 * @name getLearningHomeController
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Standardized API response.
 */
export const getLearningHomeController = asyncHandler(async (req, res) => {
    // Construct the context from the authenticated identity.
    const context = {
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.user.role,
        platformRole: req.user.platformRole
    };

    // Only validated and normalized query values reach the service.
    const result = await learningHome(context, req.validated.query);

    return ApiResponse.ok(res, "Learning home retrieved.", result);
});
