/**
 * @file learningAnalytics.trends.service.js
 *
 * Aggregates monthly learning activity trends from progress records.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.trends.service.js
 * @description Aggregates monthly learning activity trends from progress records.
 */

import LearningProgress from "../../learningProgress/learningProgress.model.js";

/**
 * Retrieves monthly active learner and progress-record counts.
 *
 * Active learners are distinct trainees with progress records updated
 * during the selected UTC activity period.
 *
 * @param {object} scope - Organization and course filter.
 * @param {object} activityRange - Updated-at date range.
 * @returns {Promise<Array<object>>}
 */
export async function getLearningAnalyticsTrends(scope, activityRange) {
    return LearningProgress.aggregate([
        {
            $match: {
                ...scope,
                updatedAt: activityRange
            }
        },
        {
            $group: {
                _id: {
                    $dateToString: {
                        format: "%Y-%m",
                        date: "$updatedAt",
                        timezone: "UTC"
                    }
                },
                learners: { $addToSet: "$trainee" },
                records: { $sum: 1 }
            }
        },
        {
            $project: {
                month: "$_id",
                activeLearners: { $size: "$learners" },
                records: 1,
                _id: 0
            }
        },
        { $sort: { month: 1 } }
    ]);
}
