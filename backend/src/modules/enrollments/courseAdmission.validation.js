/**
 * @file courseAdmission.validation.js
 * @module enrollments/courseAdmission.validation.js
 * @description Validates course admission request and invitation API payloads.
 */

import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

/** Validates a course ID parameter. */
export const courseAdmissionCourseParamsSchema = z.object({
    params: z.object({ id: objectId }).strict()
});

/** Validates an enrollment request ID parameter. */
export const courseAdmissionRequestParamsSchema = z.object({
    params: z.object({ requestId: objectId }).strict()
});

/** Validates a course invitation ID parameter. */
export const courseAdmissionInvitationParamsSchema = z.object({
    params: z.object({ invitationId: objectId }).strict()
});

/** Validates invitation creation for an approved trainee. */
export const createCourseInvitationSchema =
    courseAdmissionCourseParamsSchema.extend({
        body: z.object({ traineeId: objectId }).strict()
    });

/** Validates an approval or rejection decision. */
export const decideCourseEnrollmentRequestSchema =
    courseAdmissionRequestParamsSchema.extend({
        body: z
            .object({
                decision: z.enum(["approve", "reject"]),
                reason: z.string().trim().max(500).optional()
            })
            .strict()
    });

/** Validates an invitation acceptance or decline. */
export const respondToCourseInvitationSchema =
    courseAdmissionInvitationParamsSchema.extend({
        body: z.object({ response: z.enum(["accept", "decline"]) }).strict()
    });

/** Validates the optional reason for revoking an invitation. */
export const revokeCourseInvitationSchema =
    courseAdmissionInvitationParamsSchema.extend({
        body: z
            .object({ reason: z.string().trim().max(500).optional() })
            .strict()
    });
