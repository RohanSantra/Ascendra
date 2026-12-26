/**
 * @file courseEnrollmentPolicy.validation.js
 * @module courses/enrollmentPolicy/courseEnrollmentPolicy.validation.js
 * @description Defines request shapes, limits and defaults for course enrollment rules and admission decisions.
 */

import { z } from "zod";

/**
 * Validates MongoDB ObjectId route parameters.
 *
 * @type {z.ZodString}
 */
const objectId = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * Defines the validation contract for enrollment policy route parameters.
 *
 * @type {z.ZodObject}
 */
export const enrollmentPolicyParamsSchema = z.object({
    params: z
        .object({
            id: objectId
        })
        .strict()
});

/**
 * Defines the validation contract for enrollment policy updates.
 *
 * Capacity may be null to represent an unlimited enrollment capacity.
 * The expected revision supports optimistic concurrency control, while
 * the reason provides an auditable explanation for the policy change.
 *
 * @type {z.ZodObject}
 */
export const updateEnrollmentPolicySchema = enrollmentPolicyParamsSchema.extend(
    {
        body: z
            .object({
                capacity: z.number().int().min(1).max(100000).nullable(),
                enrollmentOpen: z.boolean(),
                enrollmentMode: z
                    .enum(["open", "approval_required", "invitation_only"])
                    .optional(),
                expectedRevision: z.number().int().min(0),
                reason: z.string().trim().min(10).max(1000)
            })
            .strict()
    }
);
