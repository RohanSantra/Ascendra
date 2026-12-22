/**
 * @file learningHome.validation.js
 * @module enrollments/learningHome/learningHome.validation.js
 * @description
 * Defines request validation schemas for the learning home endpoints.
 *
 * Query parameters are normalized and validated before reaching the
 * controller, ensuring the service receives predictable pagination
 * and filtering values.
 */

import { z } from "zod";

/**
 * Validates learning-home query parameters.
 *
 * page:
 * - Positive integer.
 * - Defaults to 1.
 * - Maximum value is 100000.
 *
 * limit:
 * - Integer between 1 and 12.
 * - Defaults to 6.
 *
 * view:
 * - all: Include all enrollment categories.
 * - active: Include active enrollments.
 * - completed: Include completed enrollments.
 *
 * Strict validation rejects unexpected query parameters.
 *
 * @name learningHomeQuerySchema
 */
export const learningHomeQuerySchema = z
    .object({
        page: z.coerce.number().int().min(1).max(100000).default(1),

        limit: z.coerce.number().int().min(1).max(12).default(6),

        view: z.enum(["all", "active", "completed"]).default("all")
    })
    .strict();

/**
 * Validates the learning-home request query.
 *
 * @name learningHomeRequestSchema
 */
export const learningHomeRequestSchema = z.object({
    query: learningHomeQuerySchema
});
