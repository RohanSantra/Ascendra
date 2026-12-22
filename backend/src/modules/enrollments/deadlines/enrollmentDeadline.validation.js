/**
 * @file enrollmentDeadline.validation.js
 * @module enrollments/deadlines/enrollmentDeadline.validation.js
 * @description
 * Defines request validation schemas for enrollment deadline operations.
 *
 * Validates enrollment identifiers, deadline values, expected previous
 * values, and the reason supplied for an administrative deadline change.
 */

import { z } from "zod";

/**
 * MongoDB ObjectId string validation.
 *
 * @type {z.ZodString}
 */
const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * Validates parameters and body for an enrollment deadline update.
 *
 * deadlineAt:
 * - An offset-aware ISO datetime string to set a deadline.
 * - null to remove the existing deadline.
 *
 * expectedDeadlineAt:
 * - The previously observed deadline.
 * - null when the client expects no existing deadline.
 *
 * The expected value is used by the service as an optimistic concurrency
 * condition so stale clients cannot silently overwrite another update.
 */
export const updateEnrollmentDeadlineSchema = z.object({
    params: z.object({
        id: objectIdSchema
    }),

    body: z
        .object({
            deadlineAt: z.string().datetime({ offset: true }).nullable(),

            expectedDeadlineAt: z
                .string()
                .datetime({ offset: true })
                .nullable(),

            reason: z.string().trim().min(10).max(1000)
        })
        .strict()
});
