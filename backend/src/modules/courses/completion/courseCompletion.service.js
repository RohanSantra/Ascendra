/**
 * @file courseCompletion.service.js
 * @module courses/completion/courseCompletion.service.js
 * @description
 * Implements course learning-completion evaluation and enrollment completion.
 *
 * This service coordinates curriculum requirements, course materials,
 * learning progress, assessment attempts, enrollment records, audit events,
 * and business notifications.
 *
 * Completion is evaluated from persisted learning evidence:
 * - Required lessons must have all their associated materials completed.
 * - Video materials require verified playback before they count as completed.
 * - Required assessments must have evaluated attempts meeting their
 *   assessment-specific passing percentage.
 * - At least one required lesson must exist.
 *
 * A trainee can complete their enrollment only when the completion
 * requirements are satisfied and the course has curriculum-based
 * certification enabled.
 */

import mongoose from "mongoose";

import { getCourse } from "../course.service.js";
import {
    getCurriculum,
    flattenLessons
} from "../curriculum/courseCurriculum.service.js";

import CourseMaterial from "../../courseMaterials/courseMaterial.model.js";
import LearningProgress from "../../learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../assessments/assessmentAttempt/assessmentAttempt.model.js";
import Enrollment from "../../enrollments/enrollment.model.js";

import AppError from "../../../core/errors/AppError.js";

import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";
import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";

/**
 * Evaluates lesson and assessment completion requirements.
 *
 * A lesson is complete only when it contains at least one material and
 * every associated material has a completed progress record.
 *
 * An assessment is considered passed only when it has an evaluated attempt
 * whose percentage meets the passing percentage captured in the attempt's
 * assessment snapshot.
 *
 * Optional lessons contribute to the displayed completion percentage but
 * are not required for eligibility.
 *
 * @name evaluateCompletion
 * @param {Object} params - Completion evaluation inputs.
 * @param {Object[]} params.lessons - Curriculum lessons to evaluate.
 * @param {Object[]} params.progress - Trainee learning-progress records.
 * @param {string[]|ObjectId[]} params.assessmentIds - Required assessment IDs.
 * @param {Object[]} params.attempts - Evaluated assessment attempts.
 * @returns {Object} Completion evaluation result.
 * @returns {Object[]} returns.lessons - Per-lesson completion states.
 * @returns {number} returns.totalLessons - Total number of lessons.
 * @returns {number} returns.completedLessons - Number of completed lessons.
 * @returns {number} returns.completionPercentage - Overall lesson completion percentage.
 * @returns {string[]} returns.pendingAssessments - Assessment IDs not yet passed.
 * @returns {boolean} returns.eligible - Whether completion requirements are satisfied.
 */
export function evaluateCompletion({
    lessons,
    progress,
    assessmentIds,
    attempts
}) {
    /*
     * A Set provides constant-time membership checks when evaluating
     * the materials associated with each lesson.
     *
     * Only completed progress records count. Video playback verification
     * is applied by getCompletion before this function is called.
     */
    const completedMaterials = new Set(
        progress
            .filter((item) => item.status === "completed")
            .map((item) => String(item.material))
    );

    /*
     * An assessment attempt must be evaluated and meet the passing
     * percentage stored in its historical assessment snapshot.
     *
     * The fallback of 101 deliberately prevents an attempt with a missing
     * passing percentage from being treated as a passing attempt.
     */
    const passed = new Set(
        attempts
            .filter(
                (attempt) =>
                    attempt.status === "evaluated" &&
                    Number.isFinite(attempt.percentage) &&
                    attempt.percentage >=
                        (attempt.assessmentSnapshot?.passingPercentage ?? 101)
            )
            .map((attempt) => String(attempt.assessment))
    );

    // Evaluate each lesson independently of its position in the curriculum.
    const lessonStates = lessons.map((lesson) => ({
        id: lesson.id,
        required: lesson.required !== false,
        complete:
            lesson.materials.length > 0 &&
            lesson.materials.every((id) => completedMaterials.has(String(id)))
    }));

    // Optional lessons affect the displayed percentage, not eligibility.
    const required = lessonStates.filter((lesson) => lesson.required);

    // Every configured required assessment must have a passing attempt.
    const pendingAssessments = assessmentIds
        .filter((id) => !passed.has(String(id)))
        .map(String);

    const completedLessons = lessonStates.filter(
        (lesson) => lesson.complete
    ).length;

    const completionPercentage = lessonStates.length
        ? Math.round((completedLessons / lessonStates.length) * 100)
        : 0;

    return {
        lessons: lessonStates,
        totalLessons: lessonStates.length,
        completedLessons,
        completionPercentage,
        pendingAssessments,

        /*
         * An empty required-lesson collection must not make a course
         * automatically eligible for completion.
         */
        eligible:
            required.length > 0 &&
            required.every((lesson) => lesson.complete) &&
            pendingAssessments.length === 0
    };
}

/**
 * Retrieves the authenticated trainee's course-completion information.
 *
 * For curriculum-enabled courses, requirements come from the curriculum
 * version assigned to the trainee.
 *
 * For legacy courses without curriculum support, active course materials
 * are treated as individual required lessons. Legacy courses do not receive
 * certification eligibility through this fallback.
 *
 * Video progress is adjusted before completion evaluation: a video marked
 * completed without verified playback is treated as in progress.
 *
 * @name getCompletion
 * @param {Object} context - Authenticated organization-scoped request context.
 * @param {string} context.orgId - Active organization ID.
 * @param {string} context.courseId - Course ID.
 * @param {string} context.userId - Trainee user ID.
 * @returns {Promise<Object>} Completion information, curriculum version,
 * resume position, and certification eligibility.
 * @throws {AppError} If the course cannot be accessed.
 * @throws {AppError} If a required published curriculum is unavailable.
 */
export async function getCompletion(context) {
    // Reuse the course service to enforce existing course access rules.
    const course = await getCourse(context);

    let lessons;
    let assessmentIds;
    let version = null;

    if (course.curriculumEnabled) {
        /*
         * Curriculum-enabled courses must use the curriculum assigned to
         * this trainee. getCurriculum handles the published snapshot and
         * enrollment curriculum-version relationship.
         */
        const curriculum = await getCurriculum(context);

        if (!curriculum) {
            throw new AppError(
                "A published curriculum is required.",
                409,
                "CURRICULUM_REQUIRED"
            );
        }

        lessons = flattenLessons(curriculum.sections);
        assessmentIds = curriculum.requiredAssessments;
        version = curriculum.version;
    } else {
        /*
         * Legacy fallback:
         * Treat every active course material as a required lesson.
         *
         * This maintains progress visibility for older courses without
         * silently granting curriculum-based certification eligibility.
         */
        const materials = await CourseMaterial.find({
            org: context.orgId,
            course: context.courseId,
            status: "active"
        })
            .select("_id")
            .lean();

        lessons = materials.map((material) => ({
            id: String(material._id),
            required: true,
            materials: [material._id]
        }));

        /*
         * Legacy courses have no configured required assessments.
         * They cannot issue a certificate until an explicit curriculum
         * and completion policy has been published.
         */
        assessmentIds = [];
    }

    /*
     * Fetch learning progress and relevant evaluated attempts concurrently.
     * Both queries are restricted to the current organization, course,
     * and trainee so another learner's records cannot affect this result.
     */
    const [progress, attempts] = await Promise.all([
        LearningProgress.find({
            org: context.orgId,
            course: context.courseId,
            trainee: context.userId
        })
            .select("material status playbackVerified lastAccessedAt")
            .lean(),

        AssessmentAttempt.find({
            org: context.orgId,
            course: context.courseId,
            trainee: context.userId,
            assessment: { $in: assessmentIds },
            status: "evaluated"
        })
            .select("assessment status percentage +assessmentSnapshot")
            .lean()
    ]);

    /*
     * Identify video materials referenced by the applicable lessons.
     * Only these materials require the additional playback verification
     * check; other material types use their persisted progress status.
     */
    const videoMaterials = await CourseMaterial.find({
        org: context.orgId,
        course: context.courseId,
        _id: {
            $in: lessons.flatMap((lesson) => lesson.materials)
        },
        materialType: "video"
    })
        .select("_id")
        .lean();

    const videoIds = new Set(videoMaterials.map((item) => String(item._id)));

    /*
     * A completed video progress record is not sufficient by itself.
     * Without playback verification, downgrade its effective status so
     * evaluateCompletion cannot count it as completed.
     *
     * This changes only the in-memory projection, not the persisted
     * LearningProgress record.
     */
    const verifiedProgress = progress.map((item) =>
        videoIds.has(String(item.material)) && !item.playbackVerified
            ? { ...item, status: "in_progress" }
            : item
    );

    /*
     * Determine the most recently accessed material that belongs to
     * the trainee's applicable curriculum.
     *
     * Progress for materials outside the current lesson set is ignored
     * when calculating the resume position.
     */
    const recent = [...progress]
        .sort(
            (left, right) =>
                new Date(right.lastAccessedAt ?? 0) -
                new Date(left.lastAccessedAt ?? 0)
        )
        .find(
            (record) =>
                record.lastAccessedAt &&
                lessons.some((lesson) =>
                    lesson.materials.some(
                        (material) =>
                            String(material) === String(record.material)
                    )
                )
        );

    const recentLesson =
        recent &&
        lessons.find((lesson) =>
            lesson.materials.some(
                (material) => String(material) === String(recent.material)
            )
        );

    return {
        ...evaluateCompletion({
            lessons,
            progress: verifiedProgress,
            assessmentIds,
            attempts
        }),

        curriculumVersion: version,

        resume: recentLesson
            ? {
                  lessonId: recentLesson.id,
                  materialId: String(recent.material)
              }
            : null,

        // Certification is currently restricted to curriculum-enabled courses.
        certificationEnabled: Boolean(course.curriculumEnabled)
    };
}

/**
 * Marks the authenticated trainee's own enrollment as completed.
 *
 * Completion requirements are evaluated before the transaction. The
 * transaction then verifies the enrollment state, updates the enrollment,
 * and records the corresponding audit event and business notification.
 *
 * Already-completed enrollments are treated idempotently: no duplicate
 * completion audit event or notification is generated.
 *
 * @name completeOwnCourse
 * @param {Object} context - Authenticated organization-scoped request context.
 * @param {string} context.orgId - Active organization ID.
 * @param {string} context.courseId - Course ID.
 * @param {string} context.userId - Authenticated trainee user ID.
 * @param {string} context.role - Active organization membership role.
 * @returns {Promise<Object>} Completion evaluation performed for the trainee.
 * @throws {AppError} If the caller is not a trainee.
 * @throws {AppError} If course completion requirements are not satisfied.
 * @throws {AppError} If an active enrollment does not exist.
 */
export async function completeOwnCourse(context, actorContext = context) {
    // A trainee may complete only their own enrollment through this workflow.
    if (context.role !== "trainee") {
        throw new AppError(
            "Only enrolled learners can complete their own course.",
            403,
            "FORBIDDEN"
        );
    }

    /*
     * Evaluate learning evidence before changing enrollment state.
     * The transaction below rechecks the enrollment relationship, but this
     * completion evaluation is currently performed outside that transaction.
     */
    const completion = await getCompletion(context);

    if (!completion.eligible || !completion.certificationEnabled) {
        throw new AppError(
            "Complete required lessons and pass required assessments first.",
            409,
            "COURSE_INCOMPLETE"
        );
    }

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            const filter = {
                org: context.orgId,
                course: context.courseId,
                trainee: context.userId
            };

            // Load the enrollment inside the transaction before changing status.
            const enrollment = await Enrollment.findOne(filter)
                .session(session)
                .lean();

            if (
                !enrollment ||
                !["enrolled", "in_progress", "completed"].includes(
                    enrollment.status
                )
            ) {
                throw new AppError(
                    "Active enrollment required.",
                    403,
                    "ENROLLMENT_REQUIRED"
                );
            }

            // Do not repeat side effects for an already-completed enrollment.
            if (enrollment.status === "completed") {
                return;
            }

            const completedAt = new Date();

            /*
             * Transition the enrollment to completed.
             * startedAt is populated if the enrollment had not previously
             * entered the in-progress state.
             */
            await Enrollment.updateOne(
                {
                    _id: enrollment._id,
                    status: enrollment.status
                },
                {
                    $set: {
                        status: "completed",
                        startedAt: enrollment.startedAt ?? completedAt,
                        completedAt
                    }
                },
                { session }
            );

            /*
             * Record the completion audit event in the same transaction.
             * A failure in this write should abort the enrollment transition.
             */
            await recordAuditEvent({
                scope: "organization",
                organizationId: context.orgId,
                actor: {
                    id: actorContext.userId,
                    type: "user",
                    role: actorContext.role
                },
                action: "learning.course.completed",
                category: "courses",
                description: "Required learning and assessments completed.",
                resource: {
                    type: "course",
                    id: context.courseId
                },
                status: "success",
                severity: "info",
                session
            });

            /*
             * Queue the completion notification transactionally.
             * The event key provides an idempotency identity for this
             * course-completion notification.
             */
            const completedCourseDoc = await mongoose
                .model("Course")
                .findOne({ _id: context.courseId, org: context.orgId })
                .select("title")
                .session(session)
                .lean();
            const completedCourseTitle =
                completedCourseDoc?.title || "your enrolled course";
            const completedOn = new Intl.DateTimeFormat("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Kolkata"
            }).format(new Date());

            await queueBusinessNotification(
                {
                    eventKey: `course:${context.courseId}:completed`,
                    recipient: context.userId,
                    org: context.orgId,
                    category: "learning",
                    title: `Course completed: ${completedCourseTitle}`.slice(
                        0,
                        190
                    ),
                    message: [
                        `Congratulations! You have completed all required items for ${completedCourseTitle}.`,
                        `Course: ${completedCourseTitle}`,
                        `Completed On: ${completedOn} IST`,
                        `Status: Completed`
                    ]
                        .join("\n")
                        .slice(0, 980),
                    path: "/workspace/my-learning",
                    sendEmail: true
                },
                { session }
            );
        });
    } finally {
        // Release the session regardless of transaction outcome.
        await session.endSession();
    }

    return completion;
}
