/**
 * @file learningAnalytics.controller.js
 *
 * Handles HTTP requests for organization learning analytics and platform
 * operations analytics. Delegates reporting logic to the analytics services.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.controller.js
 * @description Handles HTTP requests for organization learning analytics and platform operations analytics. Delegates reporting logic to the analytics services.
 */

import ApiResponse from "../../../core/responses/ApiResponse.js";
import { learningAnalytics } from "./learningAnalytics.service.js";
/**
 * Returns organization-level learning analytics.
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} Standard API response.
 */
export async function getLearningAnalytics(req, res) {
    const context = {
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.organizationMembership.role,
        platformRole: req.user.platformRole
    };

    const result = await learningAnalytics(context, req.validated.query);

    return ApiResponse.ok(res, "Learning analytics retrieved.", result);
}
