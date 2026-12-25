/**
 * @file questionBank.service.js
 * @module assessments/questionBank/questionBank.service.js
 * @description Coordinates business workflows for reusable course question-bank entries.
 */

import { getCourse } from "../../courses/course.service.js";

import {
    createQuestionBankQuestion as insertQuestion,
    getQuestionBankQuestions,
    updateQuestionBankQuestion,
    archiveQuestionBankQuestion,
    getQuestionBankQuestion
} from "./questionBank.repository.js";

import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Ensures question-bank data is only available to course managers.
 *
 * The routes apply the same role restriction, but keeping it at the service
 * boundary prevents other trusted callers from exposing reusable answer keys
 * to learners.
 *
 * @param {Object} context - Authenticated organization context.
 * @throws {AppError} When the role cannot manage course questions.
 */
const requireQuestionBankManager = ({ role }) => {
    if (!["admin", "trainer"].includes(role)) {
        throw new AppError(
            "Only trainers and organisation administrators can manage the question bank.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }
};

/**
 * Question Bank Service
 *
 * Implements the business rules for reusable assessment questions.
 *
 * Responsibilities include:
 * - Verifying course access.
 * - Enforcing organization-scoped operations.
 * - Managing question bank lifecycle operations.
 * - Enforcing optimistic concurrency during updates.
 * - Recording organization audit events.
 *
 * Assessment copies and attempt snapshots remain independent
 * of subsequent question bank modifications.
 */

/**
 * Verifies that the authenticated user can access the requested course.
 *
 * Uses the existing course service to preserve course ownership,
 * organization isolation, and role-specific access rules.
 *
 * @param {Object} context - Authenticated request context.
 * @param {string} context.orgId - Organization ID.
 * @param {string} context.courseId - Course ID.
 * @param {string} context.userId - Authenticated user ID.
 * @param {string} context.role - Organization membership role.
 * @returns {Promise<Object>} Accessible course.
 */
const ensureCourseAccess = async ({ orgId, courseId, userId, role }) => {
    return getCourse({
        orgId,
        courseId,
        userId,
        role
    });
};

/**
 * Records an organization-scoped question bank audit event.
 *
 * Audit attribution is derived from authenticated request context.
 *
 * @param {Object} params - Audit parameters.
 * @param {Object} params.context - Authenticated request context.
 * @param {string} params.action - Audit action identifier.
 * @param {string} params.description - Human-readable event description.
 * @param {string} params.questionId - Question bank entry ID.
 * @param {Object} [params.metadata] - Additional audit metadata.
 * @returns {Promise<void>}
 */
const recordQuestionBankAudit = async ({
    context,
    action,
    description,
    questionId,
    metadata
}) => {
    await recordAuditEvent({
        scope: "organization",
        organizationId: context.orgId,
        actor: {
            id: context.userId,
            type: "user",
            role: context.role
        },
        action,
        category: "assessments",
        description,
        resource: {
            type: "question_bank",
            id: String(questionId)
        },
        status: "success",
        severity: "info",
        ...(metadata && { metadata })
    });
};

/**
 * Retrieves reusable questions belonging to a course.
 *
 * Search input is escaped before being used in a regular expression.
 * This ensures user input is interpreted as literal text rather than
 * an arbitrary regular-expression pattern.
 *
 * @param {Object} params - Listing parameters.
 * @param {Object} params.context - Authenticated request context.
 * @param {string} params.courseId - Course ID.
 * @param {Object} params.filters - Optional question filters.
 * @param {number} params.page - Requested page.
 * @param {number} params.limit - Page size.
 * @returns {Promise<Object>} Question entries and pagination metadata.
 */
export const listQuestionBank = async ({
    context,
    courseId,
    filters = {},
    page,
    limit
}) => {
    requireQuestionBankManager(context);

    await ensureCourseAccess({
        ...context,
        courseId
    });

    const { subject, difficulty, search } = filters;

    const filter = {
        org: context.orgId,
        course: courseId,
        status: "active",
        ...(subject && { subject }),
        ...(difficulty && { difficulty })
    };

    if (search) {
        const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.$or = ["question.questionText", "topic"].map((field) => ({
            [field]: {
                $regex: escapedSearch,
                $options: "i"
            }
        }));
    }

    const { items, total } = await getQuestionBankQuestions({
        filter,
        page,
        limit
    });

    return {
        items,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * Creates a reusable question bank entry.
 *
 * Organization, course, and creator attribution are supplied by
 * authenticated context rather than client-controlled request fields.
 *
 * @param {Object} params - Creation parameters.
 * @param {Object} params.context - Authenticated request context.
 * @param {string} params.courseId - Course ID.
 * @param {Object} params.questionData - Validated question data.
 * @returns {Promise<Object>} Created question bank entry.
 */
export const createQuestionBankEntry = async ({
    context,
    courseId,
    questionData
}) => {
    requireQuestionBankManager(context);

    await ensureCourseAccess({
        ...context,
        courseId
    });

    const item = await insertQuestion({
        ...questionData,
        org: context.orgId,
        course: courseId,
        createdBy: context.userId
    });

    await recordQuestionBankAudit({
        context,
        action: "assessment.question_bank.created",
        description: "Reusable question saved.",
        questionId: item._id
    });

    return item;
};

/**
 * Updates an active question bank entry at its expected revision.
 *
 * A stale revision produces a conflict response instead of silently
 * overwriting another user's changes.
 *
 * Assessment copies and attempt snapshots are not modified.
 *
 * @param {Object} params - Update parameters.
 * @param {Object} params.context - Authenticated request context.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.questionId - Question bank entry ID.
 * @param {number} params.expectedRevision - Expected current revision.
 * @param {Object} params.updates - Validated update fields.
 * @returns {Promise<Object>} Updated question bank entry.
 * @throws {AppError} When the entry is unavailable or its revision changed.
 */
export const editQuestionBankEntry = async ({
    context,
    courseId,
    questionId,
    expectedRevision,
    updates
}) => {
    requireQuestionBankManager(context);

    await ensureCourseAccess({
        ...context,
        courseId
    });

    const item = await updateQuestionBankQuestion({
        questionId,
        orgId: context.orgId,
        courseId,
        expectedRevision,
        updates
    });

    if (!item) {
        throw new AppError(
            "This question changed or is no longer available. Reload before editing.",
            409,
            "QUESTION_BANK_CONFLICT"
        );
    }

    await recordQuestionBankAudit({
        context,
        action: "assessment.question_bank.updated",
        description:
            "Reusable question updated; assessment copies and attempt snapshots retained.",
        questionId: item._id,
        metadata: {
            revision: item.revision
        }
    });

    return item;
};

/**
 * Archives an active question bank entry.
 *
 * Archiving preserves the original record for historical reference
 * while preventing it from appearing in active question bank operations.
 *
 * @param {Object} params - Archive parameters.
 * @param {Object} params.context - Authenticated request context.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.questionId - Question bank entry ID.
 * @returns {Promise<Object>} Archived question bank entry.
 * @throws {AppError} When the entry is unavailable.
 */
export const archiveQuestionBankEntry = async ({
    context,
    courseId,
    questionId
}) => {
    requireQuestionBankManager(context);

    await ensureCourseAccess({
        ...context,
        courseId
    });

    const item = await archiveQuestionBankQuestion({
        questionId,
        orgId: context.orgId,
        courseId
    });

    if (!item) {
        throw new AppError("Question not found.", 404, "NOT_FOUND");
    }

    await recordQuestionBankAudit({
        context,
        action: "assessment.question_bank.archived",
        description:
            "Reusable question archived; existing assessment snapshots retained.",
        questionId: item._id
    });

    return item;
};

/**
 * Retrieves one active question bank entry.
 *
 * The repository restricts retrieval to the authenticated organization
 * and requested course.
 *
 * @param {Object} params - Retrieval parameters.
 * @param {Object} params.context - Authenticated request context.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.questionId - Question bank entry ID.
 * @returns {Promise<Object>} Retrieved question bank entry.
 * @throws {AppError} When the entry is unavailable.
 */
export const getQuestionBankEntry = async ({
    context,
    courseId,
    questionId
}) => {
    requireQuestionBankManager(context);

    await ensureCourseAccess({
        ...context,
        courseId
    });

    const item = await getQuestionBankQuestion({
        questionId,
        orgId: context.orgId,
        courseId
    });

    if (!item) {
        throw new AppError(
            "Reusable question not found.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    return item;
};
