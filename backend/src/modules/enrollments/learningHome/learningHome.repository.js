/**
 * @file learningHome.repository.js
 * @module enrollments/learningHome/learningHome.repository.js
 * @description
 * Provides tenant-scoped database operations for the trainee learning home.
 *
 * Repository functions own MongoDB queries and aggregation pipelines.
 * They do not make authorization decisions or construct HTTP responses.
 */

import Enrollment from "../enrollment.model.js";
import Course from "../../courses/course.model.js";
import CourseCurriculum, {
    CurriculumSnapshot
} from "../../courses/curriculum/courseCurriculum.model.js";
import CourseMaterial from "../../courseMaterials/courseMaterial.model.js";
import LearningProgress from "../../learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../assessments/assessmentAttempt/assessmentAttempt.model.js";
import Certificate from "../../certifications/certificate.model.js";

/**
 * Retrieves a paginated enrollment list and summary for one trainee.
 *
 * The course lookup enforces organization scope and excludes courses
 * that are no longer visible to learners.
 *
 * The facet calculates the overall summary independently of the selected
 * view, while the items and count pipelines apply the requested filter.
 *
 * @name findLearningHomeEnrollmentPage
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {import("mongoose").Types.ObjectId} params.trainee - Trainee ID.
 * @param {number} params.page - Requested page.
 * @param {number} params.limit - Page size.
 * @param {"all"|"active"|"completed"} params.view - Enrollment filter.
 * @returns {Promise<Object|null>} Aggregated enrollment page.
 */
export async function findLearningHomeEnrollmentPage({
    org,
    trainee,
    page,
    limit,
    view
}) {
    const viewMatch =
        view === "all"
            ? []
            : [
                  {
                      $match: {
                          status:
                              view === "completed"
                                  ? "completed"
                                  : { $ne: "completed" }
                      }
                  }
              ];

    const [result] = await Enrollment.aggregate([
        {
            $match: {
                org,
                trainee,
                status: {
                    $in: ["enrolled", "in_progress", "completed"]
                }
            }
        },
        {
            $lookup: {
                from: "courses",
                let: { course: "$course" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $eq: ["$_id", "$$course"]
                            },
                            org,
                            status: {
                                $in: ["published", "ongoing", "completed"]
                            }
                        }
                    },
                    {
                        $project: {
                            title: 1,
                            description: 1,
                            category: 1,
                            curriculumEnabled: 1
                        }
                    }
                ],
                as: "course"
            }
        },
        { $unwind: "$course" },
        {
            $lookup: {
                from: "learningprogresses",
                let: { course: "$course._id" },
                pipeline: [
                    {
                        $match: {
                            org,
                            trainee,
                            $expr: {
                                $eq: ["$course", "$$course"]
                            }
                        }
                    },
                    {
                        $sort: {
                            lastAccessedAt: -1,
                            _id: -1
                        }
                    },
                    { $limit: 1 },
                    {
                        $project: {
                            lastAccessedAt: 1
                        }
                    }
                ],
                as: "recent"
            }
        },
        {
            $set: {
                lastStudiedAt: {
                    $ifNull: [{ $first: "$recent.lastAccessedAt" }, null]
                }
            }
        },
        {
            $facet: {
                summary: [
                    {
                        $group: {
                            _id: null,
                            total: { $sum: 1 },
                            completed: {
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
                items: [
                    ...viewMatch,
                    {
                        $sort: {
                            lastStudiedAt: -1,
                            enrolledAt: -1,
                            _id: 1
                        }
                    },
                    { $skip: (page - 1) * limit },
                    { $limit: limit },
                    { $project: { recent: 0 } }
                ],
                count: [...viewMatch, { $count: "total" }]
            }
        }
    ]);

    return result ?? null;
}

/**
 * Retrieves curriculum draft metadata needed to resolve each enrollment's
 * curriculum version when the enrollment has no pinned version.
 *
 * @name findLearningHomeCurriculumDrafts
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {Array} params.courseIds - Course IDs on the current page.
 * @returns {Promise<Array<Object>>} Course curriculum metadata.
 */
export function findLearningHomeCurriculumDrafts({ org, courseIds }) {
    if (!courseIds.length) {
        return Promise.resolve([]);
    }

    return CourseCurriculum.find({
        org,
        course: { $in: courseIds }
    })
        .select("course publishedVersion")
        .lean();
}

/**
 * Retrieves immutable curriculum snapshots for the requested course versions.
 *
 * The query is constrained by organization and exact course/version pairs.
 * This prevents using another course's curriculum or a different published
 * version when calculating a learner's completion.
 *
 * @name findLearningHomeSnapshots
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {Array<Object>} params.versions - Course/version pairs.
 * @returns {Promise<Array<Object>>} Matching curriculum snapshots.
 */
export function findLearningHomeSnapshots({ org, versions }) {
    if (!versions.length) {
        return Promise.resolve([]);
    }

    return CurriculumSnapshot.find({
        org,
        $or: versions
    })
        .select("course version sections requiredAssessments")
        .lean();
}

/**
 * Retrieves course materials for the learner's current enrollment page.
 *
 * @name findLearningHomeMaterials
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {Array} params.courseIds - Course IDs on the current page.
 * @returns {Promise<Array<Object>>} Material metadata.
 */
export function findLearningHomeMaterials({ org, courseIds }) {
    if (!courseIds.length) {
        return Promise.resolve([]);
    }

    return CourseMaterial.find({
        org,
        course: { $in: courseIds }
    })
        .select("course materialType status")
        .lean();
}

/**
 * Retrieves progress records for the learner's current enrollment page.
 *
 * Records are sorted newest-first so the serializer can select the
 * most recent relevant material for each course.
 *
 * @name findLearningHomeProgress
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {import("mongoose").Types.ObjectId} params.trainee - Trainee ID.
 * @param {Array} params.courseIds - Course IDs on the current page.
 * @returns {Promise<Array<Object>>} Learning progress records.
 */
export function findLearningHomeProgress({ org, trainee, courseIds }) {
    if (!courseIds.length) {
        return Promise.resolve([]);
    }

    return LearningProgress.find({
        org,
        trainee,
        course: { $in: courseIds }
    })
        .select(
            "course material status playbackVerified positionSeconds lastAccessedAt"
        )
        .sort({
            lastAccessedAt: -1,
            _id: -1
        })
        .lean();
}

/**
 * Retrieves the learner's issued certificate summary.
 *
 * The aggregation returns the total issued certificate count and only
 * the three most recently issued certificate summaries.
 *
 * @name findLearningHomeCertificates
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {import("mongoose").Types.ObjectId} params.trainee - Trainee ID.
 * @returns {Promise<Array<Object>>} Certificate aggregation result.
 */
export function findLearningHomeCertificates({ org, trainee }) {
    return Certificate.aggregate([
        {
            $match: {
                org,
                trainee,
                status: "issued"
            }
        },
        {
            $facet: {
                items: [
                    {
                        $sort: {
                            issuedAt: -1,
                            _id: -1
                        }
                    },
                    { $limit: 3 },
                    {
                        $project: {
                            number: 1,
                            courseTitle: 1,
                            issuedAt: 1
                        }
                    }
                ],
                count: [{ $count: "total" }]
            }
        }
    ]);
}

/**
 * Finds published courses that the learner has not enrolled in.
 *
 * This query supplies a small discovery section for the learning home.
 *
 * @name findLearningHomeDiscoverableCourses
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {import("mongoose").Types.ObjectId} params.trainee - Trainee ID.
 * @returns {Promise<Array<Object>>} Discoverable course summaries.
 */
export function findLearningHomeDiscoverableCourses({ org, trainee }) {
    return Course.aggregate([
        {
            $match: {
                org,
                status: "published"
            }
        },
        {
            $lookup: {
                from: "enrollments",
                let: { course: "$_id" },
                pipeline: [
                    {
                        $match: {
                            org,
                            trainee,
                            $expr: {
                                $eq: ["$course", "$$course"]
                            }
                        }
                    },
                    { $limit: 1 }
                ],
                as: "enrollment"
            }
        },
        {
            $match: {
                "enrollment.0": { $exists: false }
            }
        },
        {
            $sort: {
                createdAt: -1,
                _id: -1
            }
        },
        { $limit: 3 },
        {
            $project: {
                title: 1,
                category: 1
            }
        }
    ]);
}

/**
 * Retrieves passed required-assessment attempts for the selected courses.
 *
 * An attempt is considered passed against the passing percentage captured
 * in its assessment snapshot, rather than a potentially changed live
 * assessment configuration.
 *
 * @name findLearningHomePassedAssessments
 * @param {Object} params - Query parameters.
 * @param {import("mongoose").Types.ObjectId} params.org - Organization ID.
 * @param {import("mongoose").Types.ObjectId} params.trainee - Trainee ID.
 * @param {Array} params.courseIds - Course IDs on the current page.
 * @param {Array} params.assessmentIds - Required assessment IDs.
 * @returns {Promise<Array<Object>>} Passed course/assessment pairs.
 */
export function findLearningHomePassedAssessments({
    org,
    trainee,
    courseIds,
    assessmentIds
}) {
    if (!courseIds.length || !assessmentIds.length) {
        return Promise.resolve([]);
    }

    return AssessmentAttempt.aggregate([
        {
            $match: {
                org,
                trainee,
                course: { $in: courseIds },
                assessment: { $in: assessmentIds },
                status: "evaluated",
                percentage: {
                    $gte: 0,
                    $lte: 100
                }
            }
        },
        {
            $match: {
                $expr: {
                    $gte: [
                        "$percentage",
                        {
                            $ifNull: [
                                "$assessmentSnapshot.passingPercentage",
                                101
                            ]
                        }
                    ]
                }
            }
        },
        {
            $group: {
                _id: {
                    course: "$course",
                    assessment: "$assessment"
                }
            }
        }
    ]);
}
