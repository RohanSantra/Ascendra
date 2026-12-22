/**
 * @file questionBank.repository.js
 * @module assessments/questionBank/questionBank.repository.js
 * @description Encapsulates database reads and writes for reusable course question-bank entries.
 */

import QuestionBankQuestion from "./questionBank.model.js";

/**
 * Question Bank Repository
 *
 * Centralizes persistence operations for reusable assessment questions.
 *
 * Repository functions handle database access only. Authorization,
 * business rules, and audit-event recording belong to the service layer.
 */

/**
 * Creates a reusable question bank entry.
 *
 * @param {Object} questionData - Question bank document data.
 * @returns {Promise<Object>} Created question bank entry.
 */
export const createQuestionBankQuestion = async (questionData) => {
    return QuestionBankQuestion.create(questionData);
};

/**
 * Retrieves active question bank entries using filters and pagination.
 *
 * Correct answers are explicitly selected because these operations
 * are restricted to authorized organization administrators and trainers.
 *
 * @param {Object} params - Query parameters.
 * @param {Object} params.filter - Organization-scoped MongoDB filter.
 * @param {number} params.page - Requested page number.
 * @param {number} params.limit - Maximum records per page.
 * @returns {Promise<Object>} Question entries and total matching count.
 */
export const getQuestionBankQuestions = async ({ filter, page, limit }) => {
    const [items, total] = await Promise.all([
        QuestionBankQuestion.find(filter)
            .select("+question.correctOptionId")
            .sort({
                createdAt: -1,
                _id: 1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        QuestionBankQuestion.countDocuments(filter)
    ]);

    return {
        items,
        total
    };
};

/**
 * Updates an active question bank entry at its expected revision.
 *
 * The revision check and increment occur in the same atomic database
 * operation to prevent concurrent updates from overwriting one another.
 *
 * Legacy entries without a persisted revision field are treated as revision 0.
 *
 * @param {Object} params - Update parameters.
 * @param {string} params.questionId - Question bank entry ID.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.courseId - Course ID.
 * @param {number} params.expectedRevision - Expected current revision.
 * @param {Object} params.updates - Validated update fields.
 * @returns {Promise<Object|null>} Updated entry or null on conflict.
 */
export const updateQuestionBankQuestion = async ({
    questionId,
    orgId,
    courseId,
    expectedRevision,
    updates
}) => {
    const revisionFilter =
        expectedRevision === 0
            ? {
                  $or: [{ revision: 0 }, { revision: { $exists: false } }]
              }
            : {
                  revision: expectedRevision
              };

    return QuestionBankQuestion.findOneAndUpdate(
        {
            _id: questionId,
            org: orgId,
            course: courseId,
            status: "active",
            ...revisionFilter
        },
        {
            $set: updates,
            $inc: {
                revision: 1
            }
        },
        {
            returnDocument: "after",
            runValidators: true
        }
    )
        .select("+question.correctOptionId")
        .lean();
};

/**
 * Archives an active question bank entry.
 *
 * The operation is restricted to the specified organization and course.
 *
 * @param {Object} params - Archive parameters.
 * @param {string} params.questionId - Question bank entry ID.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.courseId - Course ID.
 * @returns {Promise<Object|null>} Archived entry or null if unavailable.
 */
export const archiveQuestionBankQuestion = async ({
    questionId,
    orgId,
    courseId
}) => {
    return QuestionBankQuestion.findOneAndUpdate(
        {
            _id: questionId,
            org: orgId,
            course: courseId,
            status: "active"
        },
        {
            $set: {
                status: "archived"
            }
        },
        {
            returnDocument: "after"
        }
    ).lean();
};

/**
 * Retrieves one active question bank entry.
 *
 * The query is restricted to the organization and course so that
 * identifiers from another tenant cannot expose question content.
 *
 * @param {Object} params - Retrieval parameters.
 * @param {string} params.questionId - Question bank entry ID.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.courseId - Course ID.
 * @returns {Promise<Object|null>} Question entry or null.
 */
export const getQuestionBankQuestion = async ({
    questionId,
    orgId,
    courseId
}) => {
    return QuestionBankQuestion.findOne({
        _id: questionId,
        org: orgId,
        course: courseId,
        status: "active"
    })
        .select("+question.correctOptionId")
        .lean();
};
