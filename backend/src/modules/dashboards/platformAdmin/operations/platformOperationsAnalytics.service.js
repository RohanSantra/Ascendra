/**
 * @file platformOperationsAnalytics.service.js
 *
 * Provides aggregate platform-level support operations analytics.
 *
 * This module must return aggregate metrics only. It must not expose
 * tenant-confidential case content or individual case records.
 *
 * @module dashboards/platformAdmin/operations/platformOperationsAnalytics.service.js
 * @description Provides aggregate platform-level support operations analytics. This module must return aggregate metrics only. It must not expose
 */

import mongoose from "mongoose";
import SupportCase from "../../../support/supportCase.model.js";
import User from "../../../auth/user.model.js";
import AppError from "../../../../core/errors/AppError.js";

/**
 * Validates that the requester is an active platform administrator.
 *
 * Platform permissions are reloaded from the database rather than trusted
 * from potentially stale request context.
 *
 * @param {object} context - Authenticated platform request context.
 * @returns {Promise<{user:object,permissions:string[]}>}
 * @throws {AppError} If the requester is not an active platform administrator.
 */
async function getPlatformAnalyticsActor(context) {
    if (!mongoose.isValidObjectId(context?.userId)) {
        throw new AppError(
            "Platform administrator access required.",
            403,
            "FORBIDDEN"
        );
    }

    const user = await User.findOne({
        _id: new mongoose.Types.ObjectId(String(context.userId)),
        status: "active",
        platformRole: "platform_admin"
    })
        .select("platformRole platformPermissions status")
        .lean();

    if (!user) {
        throw new AppError(
            "Platform administrator access required.",
            403,
            "FORBIDDEN"
        );
    }

    return {
        user,
        permissions: user.platformPermissions ?? []
    };
}

/**
 * Retrieves platform support-case aggregates visible to the current
 * platform administrator.
 *
 * Confidential cases are included only when the administrator has the
 * explicit confidential_cases permission and is an authorized handler.
 *
 * @param {object} context - Authenticated platform request context.
 * @returns {Promise<object>} Aggregate platform operations metrics.
 */
export async function platformOperationsAnalytics(context) {
    const { permissions } = await getPlatformAnalyticsActor(context);
    const userId = new mongoose.Types.ObjectId(String(context.userId));

    const filter = {
        scope: "platform",
        $or: [
            { confidential: false },
            ...(permissions.includes("confidential_cases")
                ? [{ authorizedHandlers: userId }]
                : [])
        ]
    };

    const rows = await SupportCase.aggregate([
        { $match: filter },
        {
            $group: {
                _id: {
                    status: "$status",
                    priority: "$priority"
                },
                count: { $sum: 1 }
            }
        }
    ]);

    return {
        generatedAt: new Date(),
        cases: rows.map((row) => ({
            ...row._id,
            count: row.count
        })),
        visibleCases: rows.reduce((sum, row) => sum + row.count, 0),
        criticalOpenCases: rows
            .filter(
                (row) =>
                    row._id.priority === "critical" &&
                    !["resolved", "closed"].includes(row._id.status)
            )
            .reduce((sum, row) => sum + row.count, 0)
    };
}
