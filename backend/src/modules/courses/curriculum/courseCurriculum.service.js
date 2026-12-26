/**
 * @file courseCurriculum.service.js
 *
 * This module implements the application workflows and business rules for
 * managing course curriculum drafts and publishing immutable curriculum
 * snapshots.
 *
 * It coordinates course access, curriculum validation, material and assessment
 * references, learner enrollment version pinning, persistence, and audit events.
 *
 * @module courses/curriculum/courseCurriculum.service.js
 * @description Implements tenant-scoped curriculum management and publication.
 */

import mongoose from "mongoose";
import CourseCurriculum, {
    CurriculumSnapshot
} from "./courseCurriculum.model.js";
import Course from "../course.model.js";
import CourseMaterial from "../../courseMaterials/courseMaterial.model.js";
import Assessment from "../../assessments/assessment/assessment.model.js";
import Enrollment from "../../enrollments/enrollment.model.js";
import { getCourse } from "../course.service.js";
import { curriculumContentSchema } from "./courseCurriculum.validation.js";
import AppError from "../../../core/errors/AppError.js";
import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";
import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";

/**
 * Flattens the nested curriculum structure into a single lesson collection.
 *
 * This provides a consistent way to inspect lessons regardless of their
 * section and unit positions. It is used for reference validation and
 * historical lesson-resource comparisons.
 *
 * @param {Array<Object>} sections - Curriculum sections.
 * @returns {Array<Object>} Flattened lesson collection.
 */
export const flattenLessons = (sections = []) =>
    sections.flatMap((section) =>
        section.modules.flatMap((unit) => unit.lessons)
    );

/**
 * Creates the standard optimistic-concurrency conflict error.
 *
 * This error is raised when a curriculum revision no longer matches the
 * revision supplied by the client.
 *
 * @returns {AppError} Curriculum revision conflict.
 */
const conflict = () =>
    new AppError(
        "Curriculum changed. Reload before saving or publishing.",
        409,
        "CURRICULUM_CONFLICT"
    );

/**
 * Ensures the current organization role can manage course curriculum.
 *
 * Both administrators and trainers may manage curriculum. Other roles are
 * rejected before curriculum mutations are performed.
 *
 * @param {string} role - Current organization membership role.
 * @returns {void}
 * @throws {AppError} If the role cannot manage course curriculum.
 */
const manager = (role) => {
    if (!["admin", "trainer"].includes(role)) {
        throw new AppError(
            "Course management permission required.",
            403,
            "FORBIDDEN"
        );
    }
};

/**
 * Records a curriculum-related audit event.
 *
 * The event is scoped to the current organization and identifies the acting
 * user, course, operation, and resulting curriculum version.
 *
 * @param {Object} context - Organization and authenticated user context.
 * @param {string} action - Audit action identifier.
 * @param {number} version - Curriculum revision or published version.
 * @returns {Promise<Object>} Result from the audit service.
 */
const audit = (
    context,
    action,
    version,
    session = null,
    description = "Course curriculum updated.",
    metadata = {}
) =>
    recordAuditEvent({
        scope: "organization",
        organizationId: context.orgId,
        actor: {
            id: context.userId,
            type: "user",
            role: context.role
        },
        action,
        category: "courses",
        description,
        resource: {
            type: "course",
            id: context.courseId
        },
        status: "success",
        severity: "info",
        metadata: { version, ...metadata },
        session
    });

/**
 * Validates all material and assessment references used by curriculum content.
 *
 * Every referenced course material must be active and belong to the same
 * organization and course. Required assessments must also belong to the same
 * organization and course. During publication, assessments must additionally
 * have published status.
 *
 * Publishing also requires at least one lesson, at least one required lesson,
 * and at least one material attached to every lesson.
 *
 * @param {Object} context - Organization and course context.
 * @param {Object} content - Parsed curriculum content.
 * @param {Object} [options={}] - Validation options.
 * @param {boolean} [options.publishing=false] - Whether publication rules apply.
 * @param {mongoose.ClientSession|null} [options.session=null] - Optional transaction session.
 * @returns {Promise<void>}
 * @throws {AppError} If a reference is invalid or publication requirements fail.
 */
export async function validateCurriculumReferences(
    context,
    content,
    { publishing = false, session = null } = {}
) {
    // Flatten the curriculum so reference validation does not depend on nesting.
    const lessons = flattenLessons(content.sections);

    // Deduplicate material IDs before querying. The final count comparison
    // ensures every distinct referenced material exists in the correct scope.
    const ids = [
        ...new Set(lessons.flatMap((lesson) => lesson.materials.map(String)))
    ];

    // Only active materials belonging to this organization and course qualify.
    const materialCount = await CourseMaterial.countDocuments({
        _id: { $in: ids },
        org: context.orgId,
        course: context.courseId,
        status: "active"
    }).session(session);

    // During publication, only published assessments may be required.
    const assessmentCount = await Assessment.countDocuments({
        _id: { $in: content.requiredAssessments },
        org: context.orgId,
        course: context.courseId,
        ...(publishing && { status: "published" })
    }).session(session);

    // Count equality ensures that every submitted reference resolves within
    // the expected tenant and course boundary.
    if (
        materialCount !== ids.length ||
        assessmentCount !== content.requiredAssessments.length
    ) {
        throw new AppError(
            "Every resource and assessment must belong to this course and be available.",
            422,
            "CURRICULUM_REFERENCE_INVALID"
        );
    }

    // A published curriculum must contain meaningful learning content.
    // Every lesson must have a material, and at least one lesson must be required.
    if (
        publishing &&
        (!lessons.length ||
            !lessons.some((lesson) => lesson.required !== false) ||
            lessons.some((lesson) => !lesson.materials.length))
    ) {
        throw new AppError(
            "Publish at least one lesson and add a resource to every lesson.",
            422,
            "CURRICULUM_EMPTY"
        );
    }
}

/**
 * Retrieves the curriculum visible to the current user.
 *
 * Administrators and trainers receive the mutable curriculum draft.
 * Trainees receive only the immutable published snapshot associated with their
 * enrollment.
 *
 * For eligible legacy enrollments without a pinned curriculum version, the
 * current published version is assigned before retrieving the snapshot.
 * The conditional update prevents a later publication from replacing a
 * version already pinned by another request.
 *
 * @param {Object} context - Organization, course, user, and role context.
 * @returns {Promise<Object|null>} Draft curriculum, published snapshot, or null.
 */
export async function getCurriculum(context) {
    // Confirm that the requested course is accessible in the current context.
    await getCourse(context);

    // Retrieve the tenant-scoped curriculum draft.
    const draft = await CourseCurriculum.findOne({
        org: context.orgId,
        course: context.courseId
    }).lean();

    // Organization administrators and trainers work with the mutable draft.
    if (context.role !== "trainee") {
        return draft;
    }

    // A trainee cannot access a curriculum snapshot before the first publication.
    if (!draft?.publishedVersion) {
        return null;
    }

    /*
     * Pin the first studied version, including existing legacy enrollments.
     *
     * Concurrent reads may only set a null pointer. Once an enrollment has
     * a curriculum version, later publications cannot replace that version.
     */
    await Enrollment.updateOne(
        {
            org: context.orgId,
            course: context.courseId,
            trainee: context.userId,
            curriculumVersion: null,
            status: {
                $in: ["enrolled", "in_progress", "completed"]
            }
        },
        {
            $set: {
                curriculumVersion: draft.publishedVersion
            }
        }
    );

    // Read the enrollment after attempting to pin its curriculum version.
    const enrollment = await Enrollment.findOne({
        org: context.orgId,
        course: context.courseId,
        trainee: context.userId
    }).lean();

    // Resolve the exact immutable snapshot assigned to this enrollment.
    return CurriculumSnapshot.findOne({
        org: context.orgId,
        course: context.courseId,
        version: enrollment.curriculumVersion
    }).lean();
}

/**
 * Saves changes to a course curriculum draft.
 *
 * The operation validates the requesting role, course editability, curriculum
 * structure, and referenced materials and assessments.
 *
 * It also protects published lesson history: an existing published lesson ID
 * cannot be reused with a different set of material references.
 *
 * The draft update uses the expected revision to prevent stale clients from
 * overwriting newer changes. An initial draft may be created through the
 * revision-zero upsert path.
 *
 * @param {Object} context - Organization, course, user, and role context.
 * @param {Object} data - Curriculum save payload.
 * @param {number} data.expectedRevision - Revision expected by the client.
 * @param {Object} data.content - Proposed curriculum content.
 * @returns {Promise<Object>} Updated curriculum draft.
 * @throws {AppError} If authorization, validation, history, or concurrency checks fail.
 */
export async function saveCurriculum(context, { expectedRevision, content }) {
    // Only organization administrators and trainers may modify curriculum.
    manager(context.role);

    // Resolve the course within the current organization and verify access.
    const course = await getCourse(context);

    // Curriculum changes are not permitted after the course leaves editable states.
    if (!["draft", "published", "ongoing"].includes(course.status)) {
        throw new AppError(
            "This course is no longer editable.",
            409,
            "COURSE_NOT_EDITABLE"
        );
    }

    // Parse the payload so all subsequent operations use validated content
    // with the defaults and normalization defined by the validation contract.
    content = curriculumContentSchema.parse(content);

    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            // Validate referenced resources in the same transaction as the draft.
            await validateCurriculumReferences(context, content, { session });

            /*
             * Protect published lesson history.
             *
             * A published lesson ID represents a historical lesson identity.
             * Reusing it with different material references would make the
             * lesson's historical meaning ambiguous. Reordering remains possible.
             */
            const history = await CurriculumSnapshot.find({
                org: context.orgId,
                course: context.courseId
            })
                .select("sections")
                .session(session)
                .lean();

            const incoming = new Map(
                flattenLessons(content.sections).map((lesson) => [
                    lesson.id,
                    lesson.materials.map(String).sort().join(",")
                ])
            );

            for (const snapshot of history) {
                for (const lesson of flattenLessons(snapshot.sections)) {
                    if (
                        incoming.has(lesson.id) &&
                        incoming.get(lesson.id) !==
                            lesson.materials.map(String).sort().join(",")
                    ) {
                        throw new AppError(
                            "Create a new lesson when changing published resources; retain existing lesson IDs for reordering.",
                            409,
                            "LESSON_HISTORY_PROTECTED"
                        );
                    }
                }
            }

            // Update only the draft matching the client's expected revision.
            // Revision zero allows creation of the initial curriculum document.
            result = await CourseCurriculum.findOneAndUpdate(
                {
                    org: context.orgId,
                    course: context.courseId,
                    revision: expectedRevision
                },
                {
                    $set: {
                        ...content,
                        updatedBy: context.userId
                    },
                    $inc: {
                        revision: 1
                    },
                    $setOnInsert: {
                        org: context.orgId,
                        course: context.courseId,
                        publishedVersion: 0
                    }
                },
                {
                    upsert: expectedRevision === 0,
                    returnDocument: "after",
                    runValidators: true,
                    session
                }
            ).lean();

            if (!result) {
                throw conflict();
            }

            await audit(
                context,
                "course.curriculum.saved",
                result.revision,
                session
            );
        });
    } catch (error) {
        // A concurrent initial-draft creation can violate the unique
        // organization-course index. Expose it as a revision conflict.
        if (error.code === 11000) {
            throw conflict();
        }

        throw error;
    } finally {
        await session.endSession();
    }

    return result;
}

/**
 * Publishes the current curriculum draft as an immutable versioned snapshot.
 *
 * The operation runs inside a MongoDB transaction to ensure that snapshot
 * creation, draft publication-version advancement, and course curriculum
 * activation succeed or fail together.
 *
 * The expected draft revision protects against publishing stale curriculum
 * content. Material and assessment references are revalidated inside the
 * transaction before the snapshot is created.
 *
 * @param {Object} context - Organization, course, user, and role context.
 * @param {number} expectedRevision - Draft revision expected by the client.
 * @returns {Promise<Object>} Newly published curriculum snapshot.
 * @throws {AppError} If authorization, course status, references, or revision checks fail.
 */
export async function publishCurriculum(context, expectedRevision) {
    // Only administrators and trainers may publish curriculum.
    manager(context.role);

    // Verify access to the course before beginning the publication transaction.
    await getCourse(context);

    // A transaction keeps the snapshot and draft publication state consistent.
    const session = await mongoose.startSession();

    let result;

    try {
        await session.withTransaction(async () => {
            // Load exactly the draft revision the client intends to publish.
            const draft = await CourseCurriculum.findOne({
                org: context.orgId,
                course: context.courseId,
                revision: expectedRevision
            })
                .session(session)
                .lean();

            if (!draft) {
                throw conflict();
            }

            // Revalidate all references within the same transaction so the
            // published snapshot is based on currently valid course resources.
            await validateCurriculumReferences(context, draft, {
                publishing: true,
                session
            });

            // Recheck course state inside the transaction before publication.
            const course = await Course.findOne({
                _id: context.courseId,
                org: context.orgId
            })
                .session(session)
                .lean();

            if (
                !course ||
                !["draft", "published", "ongoing"].includes(course.status)
            ) {
                throw new AppError(
                    "This course cannot publish changes.",
                    409,
                    "COURSE_NOT_EDITABLE"
                );
            }

            // Published versions increase monotonically for each course.
            const version = draft.publishedVersion + 1;

            // Create a separate immutable snapshot of the validated draft.
            [result] = await CurriculumSnapshot.create(
                [
                    {
                        org: context.orgId,
                        course: context.courseId,
                        version,
                        sections: draft.sections,
                        requiredAssessments: draft.requiredAssessments,
                        publishedBy: context.userId
                    }
                ],
                { session }
            );

            // Advance the draft's published version and revision only if the
            // revision still matches the one originally loaded.
            const changed = await CourseCurriculum.updateOne(
                {
                    _id: draft._id,
                    revision: expectedRevision
                },
                {
                    $set: {
                        publishedVersion: version
                    },
                    $inc: {
                        revision: 1
                    }
                },
                { session }
            );

            if (changed.modifiedCount !== 1) {
                throw conflict();
            }

            // Mark the course as curriculum-enabled in the same transaction.
            await Course.updateOne(
                {
                    _id: context.courseId,
                    org: context.orgId
                },
                {
                    $set: {
                        curriculumEnabled: true
                    }
                },
                { session }
            );

            const lessonCount = flattenLessons(draft.sections).length;
            const requiredAssessmentCount = draft.requiredAssessments.length;
            const changeSummary = `Curriculum version ${result.version} published with ${lessonCount} lessons and ${requiredAssessmentCount} required assessments.`;
            await audit(
                context,
                "course.curriculum.published",
                result.version,
                session,
                changeSummary,
                { lessonCount, requiredAssessmentCount }
            );

            if (
                course.trainer &&
                String(course.trainer) !== String(context.userId)
            ) {
                await queueBusinessNotification(
                    {
                        eventKey: `course.curriculum.published:${course._id}:${result.version}`,
                        recipient: course.trainer,
                        org: context.orgId,
                        category: "learning",
                        title: `Course content updated: ${course.title}`,
                        message: `${changeSummary} Open the course workspace to review the published content. Existing enrollment snapshots and assessment attempts remain pinned to their original versions.`,
                        path: `/workspace/courses/${course._id}`,
                        sendEmail: true
                    },
                    { session }
                );
            }
        });
    } finally {
        // Release the transaction session whether publication succeeds or fails.
        await session.endSession();
    }

    return result.toObject();
}
