/**
 * @file learningHome.serializer.js
 * @module enrollments/learningHome/learningHome.serializer.js
 * @description
 * Converts learning-home repository data into a learner-safe response.
 *
 * This module contains response projection and completion calculations.
 * It does not perform database queries or make authorization decisions.
 */

import { evaluateCompletion } from "../../courses/completion/courseCompletion.service.js";
import { flattenLessons } from "../../courses/curriculum/courseCurriculum.service.js";

/**
 * Converts an identifier into a stable string representation.
 *
 * @param {*} value - Identifier value.
 * @returns {string} String identifier.
 */
const toId = (value) => String(value);

/**
 * Filters records belonging to one course.
 *
 * @param {Array<Object>} items - Records from multiple courses.
 * @param {*} courseId - Course identifier.
 * @returns {Array<Object>} Records belonging to the requested course.
 */
const forCourse = (items, courseId) =>
    items.filter((item) => toId(item.course) === toId(courseId));

/**
 * Builds a map of curriculum snapshots indexed by course ID.
 *
 * Only the exact version selected for each enrollment is used.
 *
 * @param {Array<Object>} items - Enrollment page items.
 * @param {Array<Object>} drafts - Curriculum draft metadata.
 * @param {Array<Object>} snapshots - Retrieved curriculum snapshots.
 * @returns {Map<string, Object|undefined>} Course-to-snapshot map.
 */
function buildCurriculumDefinitions(items, drafts, snapshots) {
    const draftByCourse = new Map(
        drafts.map((draft) => [toId(draft.course), draft.publishedVersion])
    );

    return new Map(
        items.map((item) => {
            const courseId = item.course._id;

            const version =
                item.curriculumVersion ?? draftByCourse.get(toId(courseId));

            const snapshot = snapshots.find(
                (entry) =>
                    toId(entry.course) === toId(courseId) &&
                    entry.version === version
            );

            return [toId(courseId), snapshot];
        })
    );
}

/**
 * Builds the learner-facing completion projection for one enrollment.
 *
 * Video progress is counted as complete only when playback verification
 * is present. Legacy courses without curriculum use active course materials
 * as required learning units.
 *
 * @param {Object} params - Projection inputs.
 * @param {Object} params.item - Enrollment and course aggregation result.
 * @param {Object|undefined} params.definition - Pinned curriculum snapshot.
 * @param {Array<Object>} params.materials - Course materials.
 * @param {Array<Object>} params.progress - Course progress records.
 * @param {Array<Object>} params.passed - Passed assessment pairs.
 * @returns {Object} Learner-safe enrollment summary.
 */
function serializeEnrollment({
    item,
    definition,
    materials,
    progress,
    passed
}) {
    const courseId = item.course._id;

    const ownMaterials = forCourse(materials, courseId);
    const ownProgress = forCourse(progress, courseId);

    const lessons = item.course.curriculumEnabled
        ? flattenLessons(definition?.sections)
        : ownMaterials
              .filter((material) => material.status === "active")
              .map((material) => ({
                  id: toId(material._id),
                  materials: [material._id],
                  required: true
              }));

    const videos = new Set(
        ownMaterials
            .filter((material) => material.materialType === "video")
            .map((material) => toId(material._id))
    );

    const completion = evaluateCompletion({
        lessons,
        progress: ownProgress.map((record) =>
            videos.has(toId(record.material)) && !record.playbackVerified
                ? {
                      ...record,
                      status: "in_progress"
                  }
                : record
        ),
        assessmentIds: definition?.requiredAssessments ?? [],
        attempts: passed
            .filter((entry) => toId(entry._id.course) === toId(courseId))
            .map((entry) => ({
                assessment: entry._id.assessment,
                status: "evaluated",
                percentage: 100,
                assessmentSnapshot: {
                    passingPercentage: 100
                }
            }))
    });

    // Progress records are already sorted newest-first by the repository.
    // Select the most recent record that belongs to a lesson in this course.
    const recent = ownProgress.find((record) =>
        lessons.some((lesson) =>
            lesson.materials.some(
                (material) => toId(material) === toId(record.material)
            )
        )
    );

    const lesson =
        recent &&
        lessons.find((entry) =>
            entry.materials.some(
                (material) => toId(material) === toId(recent.material)
            )
        );

    const basePath = `/workspace/study/${courseId}`;

    return {
        id: toId(item._id),
        course: {
            id: toId(courseId),
            title: item.course.title,
            category: item.course.category
        },
        status: item.status,
        deadlineAt: item.deadlineAt ?? null,
        lastStudiedAt: item.lastStudiedAt,
        curriculumVersion: definition?.version ?? null,
        progressAvailable:
            !item.course.curriculumEnabled || Boolean(definition),
        completionPercentage: completion.completionPercentage,
        completedLessons: completion.completedLessons,
        totalLessons: completion.totalLessons,
        resumePath: lesson
            ? `${basePath}?${new URLSearchParams({
                  lesson: lesson.id,
                  resource: toId(recent.material)
              })}`
            : basePath
    };
}

/**
 * Serializes all learning-home repository data into the final response.
 *
 * @name serializeLearningHome
 * @param {Object} data - Retrieved learning-home data.
 * @param {Object} data.result - Enrollment aggregation result.
 * @param {Array<Object>} data.drafts - Curriculum draft metadata.
 * @param {Array<Object>} data.snapshots - Curriculum snapshots.
 * @param {Array<Object>} data.materials - Course materials.
 * @param {Array<Object>} data.progress - Learning progress.
 * @param {Array<Object>} data.certificates - Certificate aggregation.
 * @param {Array<Object>} data.discoverable - Discoverable courses.
 * @param {Array<Object>} data.passed - Passed assessment pairs.
 * @param {number} data.page - Current page.
 * @param {number} data.limit - Page size.
 * @returns {Object} Learning-home response.
 */
export function serializeLearningHome({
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
}) {
    const items = result?.items ?? [];

    const definitions = buildCurriculumDefinitions(items, drafts, snapshots);

    const projected = items.map((item) =>
        serializeEnrollment({
            item,
            definition: definitions.get(toId(item.course._id)),
            materials,
            progress,
            passed
        })
    );

    const summary = result?.summary?.[0] ?? {
        total: 0,
        completed: 0
    };

    const total = result?.count?.[0]?.total ?? 0;
    const certificateResult = certificates[0];

    return {
        summary: {
            total: summary.total,
            active: summary.total - summary.completed,
            completed: summary.completed,
            certificates: certificateResult?.count?.[0]?.total ?? 0
        },
        items: projected,
        certificates: certificateResult?.items ?? [],
        discoverable,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}
