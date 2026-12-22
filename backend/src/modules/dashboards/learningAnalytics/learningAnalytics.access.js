/**
 * @file learningAnalytics.access.js
 *
 * Defines authorization and tenant-scoping rules for learning analytics.
 * Ensures analytics are restricted to courses visible to the requesting
 * organization administrator or trainer.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.access.js
 * @description Defines authorization and tenant-scoping rules for learning analytics. Ensures analytics are restricted to courses visible to the requesting
 */

import mongoose from "mongoose";
import Course from "../../courses/course.model.js";
import { visibleCourseFilter } from "../../calendar/calendarSources.service.js";
import AppError from "../../../core/errors/AppError.js";

/**
 * Converts a validated identifier into a MongoDB ObjectId.
 *
 * @param {string} id - MongoDB identifier.
 * @returns {mongoose.Types.ObjectId}
 * @throws {AppError} If the identifier is invalid.
 */
export function toAnalyticsObjectId(id) {
    if (!mongoose.isValidObjectId(id)) {
        throw new AppError("Invalid identifier.", 400, "VALIDATION_ERROR");
    }

    return new mongoose.Types.ObjectId(String(id));
}

/**
 * Ensures the caller has an organization role allowed to view learning
 * analytics and is not accessing the service as a platform administrator.
 *
 * @param {object} context - Authenticated request context.
 * @returns {void}
 * @throws {AppError} If the caller is not authorized.
 */
export function assertLearningAnalyticsAccess(context) {
    if (
        !context ||
        !["admin", "trainer"].includes(context.role) ||
        context.platformRole === "platform_admin"
    ) {
        throw new AppError(
            "Learning reporting permission required.",
            403,
            "FORBIDDEN"
        );
    }

    toAnalyticsObjectId(context.orgId);
}

/**
 * Resolves the course filter visible to the caller and optionally restricts
 * it to one requested course.
 *
 * @param {object} context - Authenticated request context.
 * @param {string} [courseId] - Optional course identifier.
 * @returns {Promise<object>} MongoDB course filter.
 * @throws {AppError} If the requested course is not visible.
 */
export async function resolveLearningAnalyticsCourseFilter(context, courseId) {
    assertLearningAnalyticsAccess(context);

    const filter = await visibleCourseFilter(context);

    if (!courseId) {
        return filter;
    }

    const id = toAnalyticsObjectId(courseId);
    const course = await Course.findOne({
        ...filter,
        _id: id
    })
        .select("_id")
        .lean();

    if (!course) {
        throw new AppError("Course not found.", 404, "NOT_FOUND");
    }

    return {
        ...filter,
        _id: course._id
    };
}
