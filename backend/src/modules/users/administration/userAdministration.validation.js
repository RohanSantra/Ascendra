/**
 * @file userAdministration.validation.js
 * @description Defines validation contracts for platform user administration.
 *
 * Responsibilities:
 * - Validate platform user listing filters and pagination.
 * - Validate target user identifiers.
 * - Validate account access and platform privilege updates.
 * - Reject unknown request properties.
 *
 * Organization membership and organization-level roles are deliberately
 * excluded from this platform administration contract.
 *
 * @module users/administration/userAdministration.validation.js
 */

import { z } from "zod";

const platformPermissionSchema = z.enum([
    "manage_administrators",
    "manage_settings",
    "confidential_cases"
]);

/**
 * @name listPlatformUsersQuerySchema
 * @description Validates platform user listing filters.
 */
export const listPlatformUsersQuerySchema = z
    .object({
        search: z.string().trim().max(100).optional(),

        status: z.enum(["active", "suspended", "deactivated"]).optional(),

        platformRole: z.enum(["user", "platform_admin"]).optional(),

        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(20)
    })
    .strict();

/**
 * @name administerUserParamsSchema
 * @description Validates the target user identifier.
 */
export const administerUserParamsSchema = z
    .object({
        id: z.string().regex(/^[a-f\d]{24}$/i, {
            message: "A valid user identifier is required."
        })
    })
    .strict();

/**
 * @name administerUserBodySchema
 * @description Validates a platform account access update.
 *
 * A reason is required for administrative accountability.
 */
export const administerUserBodySchema = z
    .object({
        reason: z.string().trim().min(10).max(1000),

        status: z.enum(["active", "suspended", "deactivated"]).optional(),

        platformRole: z.enum(["user", "platform_admin"]).optional(),

        platformPermissions: z.array(platformPermissionSchema).max(3).optional()
    })
    .strict()
    .refine(
        (data) =>
            data.status !== undefined ||
            data.platformRole !== undefined ||
            data.platformPermissions !== undefined,
        {
            message: "Supply at least one account access change."
        }
    );

/**
 * @name administerUserRequestSchema
 * @description Validates the complete user administration request.
 */
export const administerUserRequestSchema = z
    .object({
        params: administerUserParamsSchema,
        body: administerUserBodySchema
    })
    .strict();

// Complete request envelopes consumed by route validation middleware.
/** Request envelope for user administration request1 schema. */
export const listPlatformUsersRequestSchema = z
    .object({
        query: listPlatformUsersQuerySchema
    })
    .strict();
