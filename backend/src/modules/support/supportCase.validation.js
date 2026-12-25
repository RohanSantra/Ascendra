/**
 * @file supportCase.validation.js
 * @description Defines Zod schemas for support-case route parameters,
 *              query values and request bodies.
 *
 * Responsibilities:
 * - Define supported support-case categories and scope values.
 * - Validate MongoDB ObjectId route parameters.
 * - Validate inbox filters and pagination.
 * - Validate new support-case submissions.
 * - Validate conversation messages and visibility.
 * - Validate case lifecycle updates and assignment requests.
 *
 * Validation boundaries:
 * - All object schemas use strict mode to reject unexpected properties.
 * - User-provided strings are trimmed where whitespace should not affect
 *   validation.
 * - Pagination values are bounded to prevent unreasonably large queries.
 * - Route paths are restricted to safe relative application paths.
 * - Transition requests require at least one actual case update.
 *
 * These schemas validate request shape and basic input constraints.
 * Authorization, tenant isolation, status-transition rules, assignee
 * eligibility and business invariants remain the responsibility of the
 * corresponding middleware and service modules.
 *
 * @module support/supportCase.validation.js
 */

import { z } from "zod";

/**
 * Supported support-case categories.
 *
 * Sensitive categories such as security, privacy, data exposure and
 * misconduct are automatically treated as confidential by the submission
 * service. Their destination and access restrictions are enforced there,
 * rather than relying on client-provided confidentiality flags.
 *
 * @type {string[]}
 */
export const caseCategories = [
    "technical",
    "authentication",
    "upload_download",
    "video",
    "course",
    "assessment",
    "enrollment",
    "organization_access",
    "permissions",
    "security",
    "privacy",
    "data_exposure",
    "misconduct",
    "complaint",
    "suggestion",
    "other"
];

/**
 * Validates a MongoDB ObjectId represented as a 24-character hexadecimal
 * string.
 *
 * @type {z.ZodString}
 */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * Defines the supported support-case scopes.
 *
 * Organization scope is resolved through the authenticated organization
 * membership context. Platform scope is handled by platform authorization.
 *
 * @type {z.ZodEnum}
 */
export const scopeSchema = z.enum(["organization", "platform"]);

/**
 * Validates support-case inbox query parameters.
 *
 * Page and limit default to 1 and 20. The queue default is selected by the
 * query service according to the caller's support role.
 *
 * The maximum page size is 50 to bound database query work.
 *
 * @type {z.ZodObject}
 */
export const caseQuery = z
    .object({
        scope: scopeSchema,

        queue: z.enum(["mine", "inbox"]).optional(),

        status: z
            .enum([
                "submitted",
                "acknowledged",
                "under_review",
                "waiting_for_reporter",
                "escalated",
                "resolved",
                "closed",
                "reopened"
            ])
            .optional(),

        priority: z.enum(["low", "normal", "high", "critical"]).optional(),

        search: z.string().trim().max(100).optional(),

        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(50).default(20)
    })
    .strict();

/**
 * Validates a new support-case submission.
 *
 * The service layer determines the effective confidentiality classification.
 * The optional route field is restricted to a relative application path and
 * cannot contain query strings, fragments, protocols or arbitrary characters.
 *
 * @type {z.ZodObject}
 */
export const submitCaseBody = z
    .object({
        subject: z.string().trim().min(5).max(200),

        description: z.string().trim().min(20).max(6000),

        category: z.enum(caseCategories),

        priority: z
            .enum(["low", "normal", "high", "critical"])
            .default("normal"),

        confidential: z.boolean().default(false),

        route: z
            .string()
            .max(300)
            .regex(/^\/[a-zA-Z0-9/_-]*$/)
            .optional()
    })
    .strict();

/**
 * Validates support-case route parameters.
 *
 * Used by routes that identify a support case through `:id`.
 *
 * @type {z.ZodObject}
 */
export const caseParams = z
    .object({
        id: objectId
    })
    .strict();

/**
 * Validates the support scope query parameter.
 *
 * The support router uses this schema to determine whether the request
 * should enter organization membership middleware or platform handling.
 *
 * @type {z.ZodObject}
 */
export const caseContextQuery = z
    .object({
        scope: scopeSchema
    })
    .strict();

/**
 * Validates a public reply or internal case note.
 *
 * Visibility defaults to public. The service layer independently verifies
 * that only authorized handlers can create internal notes.
 *
 * @type {z.ZodObject}
 */
export const messageBody = z
    .object({
        body: z.string().trim().min(1).max(6000),

        visibility: z.enum(["public", "internal"]).default("public")
    })
    .strict();

/**
 * Validates a support-case lifecycle or assignment update.
 *
 * `expectedRevision` enables optimistic concurrency control in the service.
 * `assignedTo` accepts null to support unassignment.
 *
 * The refinement requires at least one actual update field. A resolution
 * value alone is not considered an update because it must accompany a
 * status, priority or assignment change.
 *
 * This schema does not determine whether a requested transition is valid,
 * whether the caller is a handler, or whether an assignee is eligible.
 * Those checks belong to supportCase.workflow.service.js.
 *
 * @type {z.ZodEffects}
 */
export const transitionBody = z
    .object({
        expectedRevision: z.number().int().min(1),

        status: z
            .enum([
                "acknowledged",
                "under_review",
                "waiting_for_reporter",
                "resolved",
                "closed",
                "reopened"
            ])
            .optional(),

        priority: z.enum(["low", "normal", "high", "critical"]).optional(),

        assignedTo: objectId.nullable().optional(),

        reason: z.string().trim().min(5).max(3000),

        resolution: z.string().trim().max(3000).optional()
    })
    .strict()
    .refine(
        (body) =>
            body.status !== undefined ||
            body.priority !== undefined ||
            body.assignedTo !== undefined,
        {
            message: "Provide a case update."
        }
    );

// Complete request envelopes consumed by route validation middleware.
/**
 * Shared pagination contract for handler-routing queries.
 */
export const routingQuery = caseContextQuery.extend({
    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(50).default(20)
});

/**
 * Validation contract for case-detail requests.
 */
export const detailSchema = z.object({
    params: caseParams,

    query: caseContextQuery.extend({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(50).default(30)
    })
});

/**
 * Validation contract for confidential handler routing.
 */
export const confidentialHandlerQuery = routingQuery.extend({
    caseId: objectId.optional(),

    search: z.string().trim().max(100).default(""),

    confidential: z
        .enum(["true", "false"])
        .default("false")
        .transform((value) => value === "true")
});

/**
 * Validation contract for confidential handler updates.
 */
export const confidentialHandlerBody = z
    .object({
        expectedRevision: z.number().int().min(1),

        handlerIds: z.array(objectId).min(1).max(20),

        reason: z.string().trim().min(10).max(1000)
    })
    .strict();

/**
 * Validation contract for case escalation.
 */
export const escalationBody = z
    .object({
        expectedRevision: z.number().int().min(1),

        reason: z.string().trim().min(20).max(6000),

        destination: z
            .enum(["platform", "platform_confidential"])
            .default("platform")
    })
    .strict();

/** Request envelope for eligible handlers. */
export const eligibleHandlersRequestSchema = z.object({
    query: confidentialHandlerQuery
});

/** Request envelope for confidential routing. */
export const confidentialRoutingRequestSchema = z.object({
    query: routingQuery
});

/** Request envelope for update confidential handlers. */
export const updateConfidentialHandlersRequestSchema = z.object({
    params: caseParams,
    body: confidentialHandlerBody
});

/** Request envelope for list cases. */
export const listCasesRequestSchema = z.object({
    query: caseQuery
});

/** Request envelope for submit case. */
export const submitCaseRequestSchema = z.object({
    body: submitCaseBody
});

/** Request envelope for create case message. */
export const createCaseMessageRequestSchema = z.object({
    params: caseParams,
    body: messageBody
});

/** Request envelope for update case. */
export const updateCaseRequestSchema = z.object({
    params: caseParams,
    body: transitionBody
});

/** Request envelope for escalate case. */
export const escalateCaseRequestSchema = z.object({
    params: caseParams,
    body: escalationBody
});

/** Request envelope for upload case attachment. */
export const uploadCaseAttachmentRequestSchema = z.object({
    params: caseParams
});

/** Request envelope for download case attachment. */
export const downloadCaseAttachmentRequestSchema = z.object({
    params: caseParams.extend({
        attachmentId: objectId
    })
});
