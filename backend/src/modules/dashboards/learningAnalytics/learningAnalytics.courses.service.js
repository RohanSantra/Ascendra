/**
 * @file learningAnalytics.courses.service.js
 *
 * Retrieves paginated course records for learning analytics.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.courses.service.js
 * @description Retrieves paginated course records for learning analytics.
 */

import Course from "../../courses/course.model.js";

/**
 * Retrieves courses visible under the supplied analytics filter.
 *
 * @param {object} filter - Authorized course filter.
 * @param {number} page - One-based page number.
 * @param {number} limit - Maximum number of records.
 * @returns {Promise<Array<object>>}
 */
export async function getLearningAnalyticsCourses(filter, page, limit) {
    return Course.find(filter)
        .select("title status trainer")
        .sort({ title: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
}
