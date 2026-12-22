/**
 * @file questionnaire.validation.js
 * @module assessments/questionnaire/questionnaire.validation.js
 * @description Defines request shapes, limits and defaults for questionnaires and private learner responses.
 *
 * Zod validation contracts for trainer questionnaires.

These schemas validate ungraded feedback content and trainee responses.
They intentionally do not define assessment scoring or answer keys.
 */

import { z } from "zod";

/**
 * Validates MongoDB ObjectId route and assignment identifiers.
 */
export const questionnaireId = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * Validates one ungraded questionnaire question.
 */
const questionSchema = z
    .object({
        id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
        prompt: z.string().trim().min(2).max(1000),
        type: z.enum(["text", "single_choice", "rating"]),
        required: z.boolean().default(true),
        options: z.array(z.string().trim().min(1).max(200)).max(10).default([])
    })
    .strict()
    .superRefine((item, ctx) => {
        const invalidOptions =
            item.type === "single_choice"
                ? item.options.length < 2 ||
                  new Set(item.options).size !== item.options.length
                : item.options.length > 0;

        if (invalidOptions) {
            ctx.addIssue({
                code: "custom",
                message:
                    "Choice questions need 2–10 unique options; other question types must not have options."
            });
        }
    });

/**
 * Validates questionnaire creation and draft-update content.
 *
 * Ungraded content; correct answers, marks and pass rules are deliberately
 * absent.
 */
export const questionnaireContent = z
    .object({
        title: z.string().trim().min(3).max(200),
        description: z.string().trim().max(2000).default(""),
        opensAt: z.string().datetime({ offset: true }).nullable().default(null),
        closesAt: z
            .string()
            .datetime({ offset: true })
            .nullable()
            .default(null),
        questions: z.array(questionSchema).min(1).max(50),
        assignedTrainees: z.array(questionnaireId).max(200).default([])
    })
    .strict()
    .superRefine((value, ctx) => {
        const uniqueQuestionIds = new Set(
            value.questions.map((question) => question.id)
        );

        const uniqueTraineeIds = new Set(
            value.assignedTrainees.map((id) => id.toLowerCase())
        );

        if (
            uniqueQuestionIds.size !== value.questions.length ||
            uniqueTraineeIds.size !== value.assignedTrainees.length
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Question and assignment identifiers must be unique."
            });
        }

        if (
            value.opensAt &&
            value.closesAt &&
            new Date(value.opensAt) >= new Date(value.closesAt)
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["closesAt"],
                message: "The deadline must follow the opening time."
            });
        }
    });

/**
 * Validates a complete trainee response replacement.
 *
 * The expected revision is required for optimistic concurrency control.
 */
export const questionnaireResponseInput = z
    .object({
        expectedRevision: z.number().int().min(0),
        answers: z
            .array(
                z
                    .object({
                        questionId: z.string().min(1).max(64),
                        value: z.union([
                            z.string().max(4000),
                            z.number().int().min(1).max(5),
                            z.null()
                        ])
                    })
                    .strict()
            )
            .max(50)
            .refine(
                (answers) =>
                    new Set(answers.map((answer) => answer.questionId)).size ===
                    answers.length,
                "Answers must have unique question IDs."
            )
    })
    .strict();

// Complete request envelopes consumed by route validation middleware.
/**
 * Route parameter schemas.
 */
export const courseParams = z
    .object({
        courseId: questionnaireId
    })
    .strict();

/**
 * Bounded pagination contract shared by questionnaire and response lists.
 */
export const paginationSchema = z
    .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(10)
    })
    .strict();

/**
 * Revision contract for publish and archive operations.
 */
export const revisionSchema = z
    .object({
        expectedRevision: z.number().int().min(0)
    })
    .strict();

/** Course and questionnaire identifiers for a single questionnaire. */
const questionnaireParams = courseParams.extend({
    questionnaireId
});

/** Request envelope for list questionnaires. */
export const listQuestionnairesRequestSchema = z.object({
    params: courseParams,
    query: paginationSchema
});

/** Request envelope for create questionnaire. */
export const createQuestionnaireRequestSchema = z.object({
    params: courseParams,
    body: questionnaireContent
});

/** Request envelope for get questionnaire request. */
export const getQuestionnaireRequestSchema = z.object({
    params: questionnaireParams
});

/** Request envelope for update questionnaire request. */
export const updateQuestionnaireRequestSchema = z.object({
    params: questionnaireParams,
    body: questionnaireContent.safeExtend({
        expectedRevision: z.number().int().min(0)
    })
});

/** Request envelope for publish questionnaire request. */
export const publishQuestionnaireRequestSchema = z.object({
    params: questionnaireParams,
    body: revisionSchema
});

/** Request envelope for archive questionnaire request. */
export const archiveQuestionnaireRequestSchema = z.object({
    params: questionnaireParams,
    body: revisionSchema
});

/** Request envelope for get own questionnaire response request. */
export const getOwnQuestionnaireResponseRequestSchema = z.object({
    params: questionnaireParams
});

/** Request envelope for save questionnaire response request. */
export const saveQuestionnaireResponseRequestSchema = z.object({
    params: questionnaireParams,
    body: questionnaireResponseInput
});

/** Request envelope for submit questionnaire response request. */
export const submitQuestionnaireResponseRequestSchema = z.object({
    params: questionnaireParams,
    body: questionnaireResponseInput
});

/** Request envelope for list questionnaire responses request. */
export const listQuestionnaireResponsesRequestSchema = z.object({
    params: questionnaireParams,
    query: paginationSchema
});
