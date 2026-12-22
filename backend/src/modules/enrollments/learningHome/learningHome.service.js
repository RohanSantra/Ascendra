/**
 * @file learningHome.service.js
 * @module enrollments/learningHome/learningHome.service.js
 * @description
 * Implements the trainee learning-home application workflow.
 *
 * The service enforces learner access, coordinates repository operations,
 * resolves the curriculum versions used for completion calculations,
 * and delegates response projection to the serializer.
 *
 * Database queries are implemented in learningHome.repository.js.
 * Response transformation is implemented in learningHome.serializer.js.
 */

import mongoose from "mongoose";

import {
    findLearningHomeEnrollmentPage,
    findLearningHomeCurriculumDrafts,
    findLearningHomeSnapshots,
    findLearningHomeMaterials,
    findLearningHomeProgress,
    findLearningHomeCertificates,
    findLearningHomeDiscoverableCourses,
    findLearningHomePassedAssessments
} from "./learningHome.repository.js";

import { serializeLearningHome } from "./learningHome.serializer.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Retrieves the authenticated trainee's learning home.
 *
 * The workflow:
 * 1. Enforces trainee-only access.
 * 2. Retrieves the paginated enrollment list and overall summary.
 * 3. Resolves the curriculum version applicable to each enrollment.
 * 4. Retrieves materials, progress, certificates, and discoverable courses.
 * 5. Retrieves passed required assessments.
 * 6. Builds the learner-safe response.
 *
 * All data retrieval is scoped to the active organization and authenticated
 * trainee. The page size is bounded by request validation.
 *
 * @name learningHome
 * @param {Object} context - Authenticated user context.
 * @param {string} context.orgId - Active organization ID.
 * @param {string} context.userId - Authenticated user ID.
 * @param {string} context.role - User role.
 * @param {string} context.platformRole - Platform-level role.
 * @param {Object} options - Learning-home query options.
 * @param {number} [options.page=1] - Requested page.
 * @param {number} [options.limit=6] - Page size.
 * @param {"all"|"active"|"completed"} [options.view="all"] - Enrollment filter.
 * @returns {Promise<Object>} Learning-home response.
 * @throws {AppError} If the requester is not an eligible trainee.
 */
export async function learningHome(
    context,
    { page = 1, limit = 6, view = "all" } = {}
) {
    // Platform administrators must not use tenant learner experiences.
    if (
        context.role !== "trainee" ||
        context.platformRole === "platform_admin"
    ) {
        throw new AppError(
            "Learner access required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    const org = new mongoose.Types.ObjectId(context.orgId);
    const trainee = new mongoose.Types.ObjectId(context.userId);

    // Retrieve the page and the overall enrollment summary in one aggregation.
    const result = await findLearningHomeEnrollmentPage({
        org,
        trainee,
        page,
        limit,
        view
    });

    const items = result?.items ?? [];
    const courseIds = items.map((item) => item.course._id);

    // Resolve curriculum metadata only for courses on the current page.
    const drafts = await findLearningHomeCurriculumDrafts({
        org,
        courseIds
    });

    const draftVersions = new Map(
        drafts.map((draft) => [String(draft.course), draft.publishedVersion])
    );

    /**
     * Use the enrollment's pinned curriculum version whenever present.
     * Otherwise, fall back to the course's published curriculum version.
     *
     * Version zero preserves the original lookup behavior for courses
     * without a published curriculum version.
     */
    const versions = items.map((item) => ({
        course: item.course._id,
        version:
            item.curriculumVersion ??
            draftVersions.get(String(item.course._id)) ??
            0
    }));

    const snapshots = await findLearningHomeSnapshots({
        org,
        versions
    });

    // Retrieve supporting data concurrently; each repository query remains
    // independently tenant- and learner-scoped.
    const [materials, progress, certificates, discoverable] = await Promise.all(
        [
            findLearningHomeMaterials({
                org,
                courseIds
            }),

            findLearningHomeProgress({
                org,
                trainee,
                courseIds
            }),

            findLearningHomeCertificates({
                org,
                trainee
            }),

            findLearningHomeDiscoverableCourses({
                org,
                trainee
            })
        ]
    );

    // Only assessments required by the selected curriculum snapshots
    // participate in the learner's completion calculation.
    const assessmentIds = [
        ...new Set(
            snapshots
                .flatMap((snapshot) => snapshot.requiredAssessments ?? [])
                .map(String)
        )
    ].map((assessmentId) => new mongoose.Types.ObjectId(assessmentId));

    const passed = await findLearningHomePassedAssessments({
        org,
        trainee,
        courseIds,
        assessmentIds
    });

    return serializeLearningHome({
        result,
        drafts,
        snapshots,
        materials,
        progress,
        certificates,
        discoverable,
        passed,
        page,
        limit
    });
}
