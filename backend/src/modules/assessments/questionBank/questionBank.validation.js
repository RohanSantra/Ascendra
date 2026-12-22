/**
 * @file questionBank.validation.js
 * @module assessments/questionBank/questionBank.validation.js
 * @description Defines request shapes, limits and defaults for reusable course question-bank entries.
 */

import { z } from "zod";

import { assessmentQuestionSchema as questionInput } from "../assessment/assessment.validation.js";

/**
 * Validates MongoDB ObjectId route parameters.
 */
const objectIdSchema = z
    .string()
    .regex(/^[a-f\d]{24}$/i, "Invalid MongoDB ObjectId.");

/**
 * Validates course route parameters.
 */
const courseParamsSchema = z
    .object({
        courseId: objectIdSchema
    })
    .strict();

/**
 * Validates question bank entry route parameters.
 */
const questionParamsSchema = courseParamsSchema.extend({
    id: objectIdSchema
});

/**
 * Validates question bank listing requests.
 *
 * Supports pagination and optional filtering by subject,
 * difficulty, and question text or topic.
 */
export const listQuestionBankSchema = z.object({
    params: courseParamsSchema,

    query: z
        .object({
            page: z.coerce.number().int().min(1).default(1),

            limit: z.coerce.number().int().min(1).max(50).default(10),

            subject: z.string().trim().max(200).optional(),

            difficulty: z.enum(["easy", "medium", "hard"]).optional(),

            search: z.string().trim().max(100).optional()
        })
        .strict()
});

/**
 * Validates question bank creation requests.
 *
 * Organization, course, and creator attribution are intentionally
 * excluded because the service derives them from authenticated context.
 */
export const createQuestionBankSchema = z.object({
    params: courseParamsSchema,

    body: z
        .object({
            subject: z.string().trim().max(200).default(""),

            topic: z.string().trim().max(200).default(""),

            difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),

            question: questionInput
        })
        .strict()
});

/**
 * Validates question bank update requests.
 *
 * expectedRevision is mandatory so concurrent updates cannot
 * silently overwrite one another.
 */
export const updateQuestionBankSchema = z.object({
    params: questionParamsSchema,

    body: z
        .object({
            expectedRevision: z.number().int().min(0),

            subject: z.string().trim().max(200),

            topic: z.string().trim().max(200),

            difficulty: z.enum(["easy", "medium", "hard"]),

            question: questionInput
        })
        .strict()
});

/**
 * Validates question bank detail and archive requests.
 */
export const questionBankIdParamsSchema = z.object({
    params: questionParamsSchema
});
