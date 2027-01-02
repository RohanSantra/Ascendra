/**
 * @file learningAnalytics.summary.service.js
 *
 * Aggregates organization-level learning, enrollment, assessment,
 * certification, and feedback statistics.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.summary.service.js
 * @description Aggregates organization-level learning, enrollment, assessment, certification, and feedback statistics.
 */

import Enrollment from "../../enrollments/enrollment.model.js";
import AssessmentAttempt from "../../assessments/assessmentAttempt/assessmentAttempt.model.js";
import LearningProgress from "../../learningProgress/learningProgress.model.js";
import Certificate from "../../certifications/certificate.model.js";
import Feedback from "../../feedback/feedback.model.js";

/**
 * @typedef {{_id: string, count: number}} StatusStatistic
 * @typedef {{_id: null, count: number, average: number | null, passed: number}} AssessmentStatistic
 * @typedef {{_id: null, learners: import("mongoose").Types.ObjectId[], completed: number, watchedSeconds: number, records: number}} ProgressStatistic
 * @typedef {{_id: null, average: number | null, count: number}} FeedbackStatistic
 */

/**
 * Calculates a percentage rounded to one decimal place.
 *
 * @param {number} part - Numerator.
 * @param {number} total - Denominator.
 * @returns {number|null} Percentage, or null when the denominator is empty.
 */
export function calculateAnalyticsRate(part, total) {
    return total ? Math.round((part / total) * 1000) / 10 : null;
}

/**
 * Loads enrollment status counts for the selected courses.
 *
 * @param {object} scope - Organization and course filter.
 * @returns {Promise<StatusStatistic[]>}
 */
export async function getEnrollmentStatistics(scope) {
    return Enrollment.aggregate([
        { $match: scope },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 }
            }
        }
    ]);
}

/**
 * Loads evaluated assessment statistics within the requested activity range.
 *
 * @param {object} scope - Organization and course filter.
 * @param {object} activityRange - Updated-at date range.
 * @returns {Promise<AssessmentStatistic[]>}
 */
export async function getAssessmentStatistics(scope, activityRange) {
    return AssessmentAttempt.aggregate([
        {
            $match: {
                ...scope,
                status: "evaluated",
                updatedAt: activityRange
            }
        },
        {
            $group: {
                _id: null,
                count: { $sum: 1 },
                average: { $avg: "$percentage" },
                passed: {
                    $sum: {
                        $cond: [
                            {
                                $gte: [
                                    "$percentage",
                                    {
                                        $ifNull: [
                                            "$assessmentSnapshot.passingPercentage",
                                            101
                                        ]
                                    }
                                ]
                            },
                            1,
                            0
                        ]
                    }
                }
            }
        }
    ]);
}

/**
 * Loads certificate counts by status.
 *
 * @param {object} scope - Organization and course filter.
 * @returns {Promise<StatusStatistic[]>}
 */
export async function getCertificateStatistics(scope) {
    return Certificate.aggregate([
        { $match: scope },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 }
            }
        }
    ]);
}

/**
 * Loads progress-record statistics for the selected activity period.
 *
 * Watched seconds sum the stored playback ranges for records updated in
 * the selected period. This is accumulated duration, not a daily time delta.
 *
 * @param {object} scope - Organization and course filter.
 * @param {object} activityRange - Updated-at date range.
 * @returns {Promise<ProgressStatistic[]>}
 */
export async function getLearningProgressStatistics(scope, activityRange) {
    return LearningProgress.aggregate([
        {
            $match: {
                ...scope,
                updatedAt: activityRange
            }
        },
        {
            $group: {
                _id: null,
                learners: { $addToSet: "$trainee" },
                completed: {
                    $sum: {
                        $cond: [{ $eq: ["$status", "completed"] }, 1, 0]
                    }
                },
                watchedSeconds: { $sum: { $ifNull: ["$watchedSeconds", 0] } },
                records: { $sum: 1 }
            }
        }
    ]);
}

/**
 * Loads feedback rating statistics within the requested period.
 *
 * @param {object} scope - Organization and course filter.
 * @param {object} activityRange - Creation date range.
 * @returns {Promise<FeedbackStatistic[]>}
 */
export async function getFeedbackStatistics(scope, activityRange) {
    return Feedback.aggregate([
        {
            $match: {
                ...scope,
                createdAt: activityRange
            }
        },
        {
            $group: {
                _id: null,
                average: { $avg: "$rating" },
                count: { $sum: 1 }
            }
        }
    ]);
}
