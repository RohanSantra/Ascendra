/**
 * @file learningAnalytics.service.js
 *
 * Orchestrates organization learning analytics by coordinating access
 * control, summary aggregations, learner analytics, course listings,
 * and activity trends.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.service.js
 * @description Orchestrates organization learning analytics by coordinating access control, summary aggregations, learner analytics, course listings,
 */

import mongoose from "mongoose";
import SupportCase from "../../support/supportCase.model.js";
import {
    assertLearningAnalyticsAccess,
    resolveLearningAnalyticsCourseFilter
} from "./learningAnalytics.access.js";
import {
    calculateAnalyticsRate,
    getEnrollmentStatistics,
    getAssessmentStatistics,
    getCertificateStatistics,
    getLearningProgressStatistics,
    getFeedbackStatistics
} from "./learningAnalytics.summary.service.js";
import {
    getLearningAnalyticsLearners,
    openLearningAnalyticsLearnerExport
} from "./learningAnalytics.learners.service.js";
import { getLearningAnalyticsCourses } from "./learningAnalytics.courses.service.js";
import { getLearningAnalyticsTrends } from "./learningAnalytics.trends.service.js";
export { platformOperationsAnalytics } from "../platformAdmin/operations/platformOperationsAnalytics.service.js";

/**
 * @typedef {{orgId: string, userId: string, role: string, courseId?: string, platformRole?: string}} LearningAnalyticsContext
 * @typedef {{from: string, to: string, page: number, limit: number, courseId?: string, traineeId?: string}} LearningAnalyticsQuery
 * @typedef {{org: import("mongoose").Types.ObjectId, course: {_id?: import("mongoose").Types.ObjectId, $in: import("mongoose").Types.ObjectId[]}}} LearningAnalyticsScope
 */

/**
 * @param {LearningAnalyticsContext} context - Authorized organization context.
 * @param {LearningAnalyticsQuery} query - Validated analytics filters.
 * @returns {Promise<{org: import("mongoose").Types.ObjectId, ids: import("mongoose").Types.ObjectId[], filter: object, scope: LearningAnalyticsScope, activityRange: {$gte: Date, $lt: Date}}>}
 */
async function resolveAnalyticsScope(context, query) {
    assertLearningAnalyticsAccess(context);

    const filter = await resolveLearningAnalyticsCourseFilter(
        context,
        query.courseId
    );
    const org = new mongoose.Types.ObjectId(String(context.orgId));
    const ids = await (
        await import("../../courses/course.model.js")
    ).default.distinct("_id", filter);
    const activityRange = {
        $gte: new Date(query.from),
        $lt: new Date(query.to)
    };

    return {
        org,
        ids,
        filter,
        scope: {
            org,
            course: { $in: ids }
        },
        activityRange
    };
}

/**
 * Builds organization-level learning analytics for an authorized caller.
 *
 * @param {LearningAnalyticsContext} context - Authenticated organization context.
 * @param {LearningAnalyticsQuery} query - Validated analytics query.
 * @returns {Promise<object>} Dashboard analytics response.
 * @throws {AppError} If access or requested course validation fails.
 */
export async function learningAnalytics(context, query) {
    const { org, ids, filter, scope, activityRange } =
        await resolveAnalyticsScope(context, query);

    const [
        enrollmentStats,
        attempts,
        certificateStats,
        progress,
        feedback,
        issues,
        learnerResult,
        trends,
        courses
    ] = await Promise.all([
        getEnrollmentStatistics(scope),
        getAssessmentStatistics(scope, activityRange),
        getCertificateStatistics(scope),
        getLearningProgressStatistics(scope, activityRange),
        getFeedbackStatistics(scope, activityRange),
        context.role === "admin"
            ? SupportCase.aggregate([
                  {
                      $match: {
                          scope: "organization",
                          org
                      }
                  },
                  {
                      $group: {
                          _id: "$status",
                          count: { $sum: 1 }
                      }
                  }
              ])
            : Promise.resolve([]),
        getLearningAnalyticsLearners({
            scope,
            orgId: context.orgId,
            traineeId: query.traineeId,
            activityRange,
            page: query.page,
            limit: query.limit
        }),
        getLearningAnalyticsTrends(scope, activityRange),
        getLearningAnalyticsCourses(filter, query.page, query.limit)
    ]);

    const statuses = Object.fromEntries(
        enrollmentStats.map((row) => [row._id, row.count])
    );

    const certificates = Object.fromEntries(
        certificateStats.map((row) => [row._id, row.count])
    );

    const currentEnrollments = ["enrolled", "in_progress", "completed"].reduce(
        (sum, key) => sum + (statuses[key] ?? 0),
        0
    );

    const assessment = attempts[0] ?? {};
    const progressSummary = progress[0] ?? {};
    const feedbackSummary = feedback[0] ?? {};

    return {
        generatedAt: new Date(),
        range: {
            from: query.from,
            to: query.to
        },
        definitions: {
            totals: "Enrollment and certificate counts represent current stored states, including historical enrollments.",
            activity:
                "Learner rows are enrollments created within the selected UTC range. Progress records and evaluated attempts are included when updated in that range. Watched seconds are accumulated playback duration for those updated progress records, not time spent solely within the range. A percentage is unavailable when its denominator is zero."
        },
        summary: {
            courses: ids.length,
            enrollments: currentEnrollments,
            completedEnrollments: statuses.completed ?? 0,
            completionRate: calculateAnalyticsRate(
                statuses.completed ?? 0,
                currentEnrollments
            ),
            activeLearners: progressSummary.learners?.length ?? 0,
            watchedSeconds: progressSummary.watchedSeconds ?? 0,
            completedMaterials: progressSummary.completed ?? 0,
            assessmentAttempts: assessment.count ?? 0,
            averageScore: assessment.average ?? null,
            passRate: calculateAnalyticsRate(
                assessment.passed ?? 0,
                assessment.count ?? 0
            ),
            certificatesIssued: certificates.issued ?? 0,
            revokedCertificates: certificates.revoked ?? 0,
            feedbackAverage: feedbackSummary.average ?? null,
            feedbackCount: feedbackSummary.count ?? 0,
            ...(context.role === "admin" && {
                openSupportCases: issues
                    .filter((row) => !["resolved", "closed"].includes(row._id))
                    .reduce((sum, row) => sum + row.count, 0)
            })
        },
        enrollmentStatuses: statuses,
        courses,
        activity: trends,
        learners: learnerResult.items,
        pagination: learnerResult.pagination
    };
}

/**
 * Opens a date- and course-scoped learner export cursor for an authorized caller.
 *
 * @param {LearningAnalyticsContext} context - Authenticated organization context.
 * @param {LearningAnalyticsQuery} query - Validated analytics filters.
 * @returns {Promise<{cursor: import("mongoose").Cursor<object>, total: number}>}
 */
export async function openLearningAnalyticsExport(context, query) {
    const { scope, activityRange } = await resolveAnalyticsScope(
        context,
        query
    );

    return openLearningAnalyticsLearnerExport({
        scope,
        orgId: context.orgId,
        traineeId: query.traineeId,
        activityRange
    });
}
