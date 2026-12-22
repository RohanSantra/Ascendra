/**
 * @file notificationOperations.validation.js
 * @module notifications/operations/notificationOperations.validation.js
 * @description Defines strict request schemas for notification operations,
 * including delivery management, fanout management, and platform communications.
 */

import { z } from "zod";

/**
 * @name notificationOperationsScopeSchema
 * @description Restricts notification operations to an explicitly selected scope.
 */
export const notificationOperationsScopeSchema = z.enum([
    "platform",
    "organization"
]);

/**
 * @name notificationOperationsIdSchema
 * @description Validates MongoDB ObjectId route parameters.
 */
export const notificationOperationsIdSchema = z
    .string()
    .regex(/^[a-f\d]{24}$/i);

/**
 * @name notificationOperationsPaginationSchema
 * @description Defines bounded pagination shared by operations listing endpoints.
 */
const paginationSchema = {
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20)
};

/**
 * @name notificationDeliveryListQuerySchema
 * @description Validates notification delivery listing filters.
 */
export const notificationDeliveryListQuerySchema = z
    .object({
        scope: notificationOperationsScopeSchema,
        ...paginationSchema,
        status: z.enum(["pending", "sent", "failed", "skipped"]).optional()
    })
    .strict();

/**
 * @name notificationFanoutListQuerySchema
 * @description Validates audience fanout job listing pagination and scope.
 */
export const notificationFanoutListQuerySchema = z
    .object({
        scope: notificationOperationsScopeSchema,
        ...paginationSchema
    })
    .strict();

/**
 * @name notificationOperationsRetryParamsSchema
 * @description Validates the notification operation resource identifier.
 */
export const notificationOperationsRetryParamsSchema = z
    .object({
        id: notificationOperationsIdSchema
    })
    .strict();

/**
 * @name notificationOperationsScopeQuerySchema
 * @description Validates the scope for retry operations.
 */
export const notificationOperationsScopeQuerySchema = z
    .object({
        scope: notificationOperationsScopeSchema
    })
    .strict();

/**
 * @name notificationOperationsRetryBodySchema
 * @description Requires an auditable reason before an operator retries a job.
 */
export const notificationOperationsRetryBodySchema = z
    .object({
        reason: z.string().trim().min(10).max(1000)
    })
    .strict();

/**
 * @name platformCommunicationQuerySchema
 * @description Restricts platform communication creation to platform scope.
 */
export const platformCommunicationQuerySchema = z
    .object({
        scope: z.literal("platform")
    })
    .strict();

/**
 * @name platformCommunicationBodySchema
 * @description Validates the content and classification of platform communications.
 */
export const platformCommunicationBodySchema = z
    .object({
        title: z.string().trim().min(5).max(200),
        message: z.string().trim().min(20).max(1000),
        kind: z.enum(["announcement", "maintenance", "security"])
    })
    .strict();

// Complete request envelopes consumed by route validation middleware.
/** Request envelope for notification operations request1 schema. */
export const listNotificationDeliveriesRequestSchema = z
    .object({
        query: notificationDeliveryListQuerySchema
    })
    .strict();

/** Request envelope for notification operations request2 schema. */
export const retryNotificationDeliveryRequestSchema = z
    .object({
        params: notificationOperationsRetryParamsSchema,
        query: notificationOperationsScopeQuerySchema,
        body: notificationOperationsRetryBodySchema
    })
    .strict();

/** Request envelope for notification operations request3 schema. */
export const listNotificationFanoutRequestSchema = z
    .object({
        query: notificationFanoutListQuerySchema
    })
    .strict();

/** Request envelope for notification operations request4 schema. */
export const retryNotificationFanoutRequestSchema = z
    .object({
        params: notificationOperationsRetryParamsSchema,
        query: notificationOperationsScopeQuerySchema,
        body: notificationOperationsRetryBodySchema
    })
    .strict();

/** Request envelope for notification operations request5 schema. */
export const createPlatformCommunicationRequestSchema = z
    .object({
        query: platformCommunicationQuerySchema,
        body: platformCommunicationBodySchema
    })
    .strict();
