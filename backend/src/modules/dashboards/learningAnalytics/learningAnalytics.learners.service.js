/**
 * @file learningAnalytics.learners.service.js
 *
 * Provides date- and course-scoped learner analytics for courses visible to
 * the requesting organization administrator or trainer.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.learners.service.js
 * @description Provides paginated learner analytics and a bounded-memory export cursor.
 */

import Enrollment from "../../enrollments/enrollment.model.js";
import Course from "../../courses/course.model.js";
import LearningProgress from "../../learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../assessments/assessmentAttempt/assessmentAttempt.model.js";
import { toAnalyticsObjectId } from "./learningAnalytics.access.js";

function buildLearnerMatch({ scope, traineeId, activityRange }) {
    return {
        ...scope,
        enrolledAt: activityRange,
        ...(traineeId && {
            trainee: toAnalyticsObjectId(traineeId)
        })
    };
}

function buildLearnerDetailStages(orgId, activityRange) {
    const organizationId = toAnalyticsObjectId(orgId);

    return [
        {
            $lookup: {
                from: "users",
                localField: "trainee",
                foreignField: "_id",
                pipeline: [
                    {
                        $project: {
                            firstName: 1,
                            lastName: 1
                        }
                    }
                ],
                as: "person"
            }
        },
        {
            $lookup: {
                from: Course.collection.name,
                localField: "course",
                foreignField: "_id",
                pipeline: [{ $project: { title: 1 } }],
                as: "courseInfo"
            }
        },
        {
            $lookup: {
                from: LearningProgress.collection.name,
                let: {
                    learner: "$trainee",
                    course: "$course"
                },
                pipeline: [
                    {
                        $match: {
                            org: organizationId,
                            updatedAt: activityRange,
                            $expr: {
                                $and: [
                                    { $eq: ["$trainee", "$$learner"] },
                                    { $eq: ["$course", "$$course"] }
                                ]
                            }
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            lastActivityAt: { $max: "$updatedAt" },
                            watchedSeconds: {
                                $sum: {
                                    $ifNull: ["$watchedSeconds", 0]
                                }
                            },
                            completedMaterials: {
                                $sum: {
                                    $cond: [
                                        { $eq: ["$status", "completed"] },
                                        1,
                                        0
                                    ]
                                }
                            }
                        }
                    }
                ],
                as: "progress"
            }
        },
        {
            $lookup: {
                from: AssessmentAttempt.collection.name,
                let: {
                    learner: "$trainee",
                    course: "$course"
                },
                pipeline: [
                    {
                        $match: {
                            org: organizationId,
                            status: "evaluated",
                            updatedAt: activityRange,
                            $expr: {
                                $and: [
                                    { $eq: ["$trainee", "$$learner"] },
                                    { $eq: ["$course", "$$course"] }
                                ]
                            }
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            attempts: { $sum: 1 },
                            bestScore: { $max: "$percentage" }
                        }
                    }
                ],
                as: "assessment"
            }
        },
        {
            $project: {
                trainee: 1,
                course: 1,
                status: 1,
                enrolledAt: 1,
                completedAt: 1,
                deadlineAt: 1,
                person: { $arrayElemAt: ["$person", 0] },
                courseInfo: { $arrayElemAt: ["$courseInfo", 0] },
                progress: { $arrayElemAt: ["$progress", 0] },
                assessment: { $arrayElemAt: ["$assessment", 0] }
            }
        }
    ];
}

/**
 * Returns learner enrollment records created during the requested period,
 * including progress and evaluated attempts updated during that period.
 *
 * @param {object} options - Query options.
 * @param {object} options.scope - Organization and course filter.
 * @param {string} options.orgId - Organization identifier.
 * @param {string} [options.traineeId] - Optional learner filter.
 * @param {object} options.activityRange - Inclusive start/exclusive end dates.
 * @param {number} options.page - One-based page number.
 * @param {number} options.limit - Page size.
 * @returns {Promise<{items:Array<object>,pagination:object}>}
 */
export async function getLearningAnalyticsLearners({
    scope,
    orgId,
    traineeId,
    activityRange,
    page,
    limit
}) {
    const match = buildLearnerMatch({ scope, traineeId, activityRange });
    const rows = await Enrollment.aggregate([
        { $match: match },
        { $sort: { enrolledAt: -1, _id: 1 } },
        {
            $facet: {
                total: [{ $count: "value" }],
                items: [
                    { $skip: (page - 1) * limit },
                    { $limit: limit },
                    ...buildLearnerDetailStages(orgId, activityRange)
                ]
            }
        }
    ]);

    const result = rows[0] ?? {};
    const total = result.total?.[0]?.value ?? 0;

    return {
        items: result.items ?? [],
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Opens a server-side cursor for a complete learner export without
 * materializing the full result in application memory.
 *
 * @param {object} options - Query options.
 * @param {object} options.scope - Organization and course filter.
 * @param {string} options.orgId - Organization identifier.
 * @param {string} [options.traineeId] - Optional learner filter.
 * @param {object} options.activityRange - Inclusive start/exclusive end dates.
 * @returns {Promise<{cursor: import("mongoose").Cursor<object>, total: number}>}
 */
export async function openLearningAnalyticsLearnerExport({
    scope,
    orgId,
    traineeId,
    activityRange
}) {
    const match = buildLearnerMatch({ scope, traineeId, activityRange });
    const total = await Enrollment.countDocuments(match);
    const cursor = Enrollment.aggregate([
        { $match: match },
        { $sort: { enrolledAt: -1, _id: 1 } },
        ...buildLearnerDetailStages(orgId, activityRange)
    ]).cursor({ batchSize: 100 });

    return { cursor, total };
}
