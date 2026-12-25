/**
 * @file organizationMembership.validation.js
 * @module organizationMemberships/organizationMembership.validation.js
 * @description Defines Zod validation schemas for organization membership
 * route parameters, query values, and request bodies.
 *
 * These schemas represent the public input contracts for the organization
 * membership HTTP endpoints. They validate request structure and primitive
 * values before controllers invoke application services.
 *
 * @security Object identifiers are validated before they are passed to
 * tenant-scoped application operations. Authorization and tenant ownership
 * checks remain the responsibility of middleware and services.
 */

import mongoose from "mongoose";
import { z } from "zod";

/**
 * @name objectIdSchema
 * @description Validates a MongoDB ObjectId represented as a string.
 *
 * @returns {import("zod").ZodType<string>} ObjectId validation schema.
 */
const objectIdSchema = z
    .string()
    .refine(
        (value) => mongoose.isValidObjectId(value),
        "Invalid resource identifier."
    );

/**
 * @name createMembershipRequestSchema
 * @description Validates a user's request to join an organization.
 *
 * Only trainer and trainee roles can be requested through this endpoint.
 * Administrative roles are assigned through authorized membership
 * administration workflows.
 */
export const createMembershipRequestSchema = z.object({
    body: z
        .object({
            orgId: objectIdSchema,
            role: z.enum(["trainer", "trainee"])
        })
        .strict()
});

/**
 * @name membershipIdParamsSchema
 * @description Validates routes that identify a membership by its ID.
 */
export const membershipIdParamsSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict()
});

/**
 * @name pendingMembershipQuerySchema
 * @description Validates pagination for pending membership requests.
 */
export const pendingMembershipQuerySchema = z.object({
    query: z
        .object({
            page: z.coerce.number().int().min(1).default(1),
            limit: z.coerce.number().int().min(1).max(100).default(20)
        })
        .strict()
});

/**
 * @name organizationMembersQuerySchema
 * @description Validates organization member directory filters and pagination.
 *
 * The status defaults to approved so that the directory does not implicitly
 * include pending, rejected, suspended, or ended membership records.
 */
export const organizationMembersQuerySchema = z.object({
    query: z
        .object({
            page: z.coerce.number().int().min(1).default(1),
            limit: z.coerce.number().int().min(1).max(100).default(20),
            status: z
                .enum(["pending", "approved", "rejected", "suspended", "ended"])
                .default("approved"),
            role: z.enum(["admin", "trainer", "trainee"]).optional(),
            search: z.string().trim().max(100).optional()
        })
        .strict()
});

/**
 * @name organizationMemberParamsSchema
 * @description Validates routes that identify a member by user ID.
 */
export const organizationMemberParamsSchema = z.object({
    params: z
        .object({
            userId: objectIdSchema
        })
        .strict()
});

/**
 * @name organizationMemberDetailQuerySchema
 * @description Validates the selected member detail section and pagination.
 *
 * The section enum deliberately lists every supported detail section.
 * Unknown sections are rejected instead of silently falling through to
 * another section's data.
 */
export const organizationMemberDetailQuerySchema = z.object({
    query: z
        .object({
            section: z
                .enum([
                    "courses",
                    "lessons",
                    "assessments",
                    "certificates",
                    "assignments",
                    "activity",
                    "evidence",
                    "questionnaires",
                    "enrollments",
                    "membership"
                ])
                .default("courses"),
            page: z.coerce.number().int().min(1).default(1),
            limit: z.coerce.number().int().min(1).max(50).default(10)
        })
        .strict()
});

/**
 * @name organizationMemberDocumentAccessParamsSchema
 * @description Validates the member and document identifiers used to
 * retrieve temporary access to an organization member's professional
 * document.
 *
 * Both identifiers are required because the document must be resolved
 * in the context of the specified member and organization.
 */
export const organizationMemberDocumentAccessParamsSchema = z.object({
    params: z
        .object({
            userId: objectIdSchema,
            documentId: objectIdSchema
        })
        .strict()
});

/**
 * @name rejectMembershipSchema
 * @description Validates the reason for rejecting a membership request.
 */
export const rejectMembershipSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),
    body: z
        .object({
            reason: z.string().trim().min(3).max(1000)
        })
        .strict()
});

/**
 * @name requestMembershipCorrectionSchema
 * @description Validates applicant-facing correction feedback.
 */
export const requestMembershipCorrectionSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),
    body: z
        .object({
            feedback: z.string().trim().min(3).max(1000)
        })
        .strict()
});

/**
 * @name endMembershipSchema
 * @description Validates the reason for formally ending a membership.
 *
 * A longer minimum reason is required because ending a membership is a
 * formal lifecycle action and should retain meaningful audit context.
 */
export const endMembershipSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),
    body: z
        .object({
            reason: z.string().trim().min(10).max(1000)
        })
        .strict()
});
