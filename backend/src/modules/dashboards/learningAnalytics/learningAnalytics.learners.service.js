/**
 * @file learningAnalytics.learners.service.js
 *
 * Provides paginated learner analytics for courses visible to the
 * requesting organization administrator or trainer.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.learners.service.js
 * @description Provides paginated learner analytics for courses visible to the requesting organization administrator or trainer.
 */

import Enrollment from "../../enrollments/enrollment.model.js";
import Course from "../../courses/course.model.js";
import LearningProgress from "../../learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../assessments/assessmentAttempt/assessmentAttempt.model.js";
import { toAnalyticsObjectId } from "./learningAnalytics.access.js";

/**
 * Returns learner enrollment records with course, progress, and assessment
 * summaries.
 *
 * @param {object} options - Query options.
 * @param {object} options.scope - Organization and course filter.
 * @param {string} options.orgId - Organization identifier.
 * @param {string} [options.traineeId] - Optional learner filter.
 * @param {number} options.page - One-based page number.
 * @param {number} options.limit - Page size.
 * @returns {Promise<{items:Array<object>,pagination:object}>}
 */
export async function getLearningAnalyticsLearners({
    scope,
    orgId,
    traineeId,
    page,
    limit
}) {
    const match = {
        ...scope,
        ...(traineeId && {
            trainee: toAnalyticsObjectId(traineeId)
        })
    };

    const rows = await Enrollment.aggregate([
        { $match: match },
        { $sort: { enrolledAt: -1, _id: 1 } },
        {
            $facet: {
                total: [{ $count: "value" }],
                items: [
                    { $skip: (page - 1) * limit },
                    { $limit: limit },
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
                                        org: toAnalyticsObjectId(orgId),
                                        $expr: {
                                            $and: [
                                                {
                                                    $eq: [
                                                        "$trainee",
                                                        "$$learner"
                                                    ]
                                                },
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
                                                    {
                                                        $eq: [
                                                            "$status",
                                                            "completed"
                                                        ]
                                                    },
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
                                        org: toAnalyticsObjectId(orgId),
                                        status: "evaluated",
                                        $expr: {
                                            $and: [
                                                {
                                                    $eq: [
                                                        "$trainee",
                                                        "$$learner"
                                                    ]
                                                },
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
                            person: { $arrayElemAt: ["$person", 0] },
                            courseInfo: { $arrayElemAt: ["$courseInfo", 0] },
                            progress: { $arrayElemAt: ["$progress", 0] },
                            assessment: { $arrayElemAt: ["$assessment", 0] }
                        }
                    }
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
