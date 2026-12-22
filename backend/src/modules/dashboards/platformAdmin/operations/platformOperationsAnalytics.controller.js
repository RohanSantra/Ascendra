/**
 * @file platformOperationsAnalytics.controller.js
 * @module dashboards/platformAdmin/operations/platformOperationsAnalytics.controller.js
 * @description Adapts aggregate platform operations analytics to the HTTP response.
 */
import ApiResponse from "../../../../core/responses/ApiResponse.js";
import { platformOperationsAnalytics } from "./platformOperationsAnalytics.service.js";

/**
 * Returns aggregate platform operations analytics.
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} Standard API response.
 */
export async function getPlatformOperationsAnalytics(req, res) {
    const result = await platformOperationsAnalytics(req.user);

    return ApiResponse.ok(
        res,
        "Platform operations analytics retrieved.",
        result
    );
}
