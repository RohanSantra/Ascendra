/**
 * @file auditLog.validation.js
 * Audit Log Validation
 *
 * Defines Zod validation schemas for audit-log listing and detail endpoints.
 *
 * Responsibilities:
 * - Validate pagination and search query parameters.
 * - Restrict supported audit filters and sorting options.
 * - Validate MongoDB ObjectId parameters.
 * - Apply defaults for optional query parameters.
 * - Reject unexpected query and parameter properties.
 *
 * Security considerations:
 * - Pagination limits prevent requests for excessively large result sets.
 * - Search and filter lengths are bounded to constrain query input.
 * - Sort fields and directions are explicitly allowlisted.
 * - ObjectId validation prevents malformed identifiers from reaching
 *   database queries.
 *
 * This module validates request data only. Authorization, tenant scoping,
 * and business rules belong to the middleware and service layers.
 * @module auditLogs/auditLog.validation.js
 * @description Defines request shapes, limits and defaults for append-only audit events and scoped audit browsing.
 */

import mongoose from "mongoose";

import { z } from "zod";

/**
 * Validate a MongoDB ObjectId supplied as a string.
 *
 * ObjectIds are received through HTTP parameters and query strings as
 * strings. This schema ensures the value can safely be used as a MongoDB
 * document identifier.
 *
 * @param {string} value - Identifier supplied by the request.
 * @returns {boolean} Whether the identifier is valid.
 */
const objectIdSchema = z
    .string()
    .refine(
        (value) => mongoose.isValidObjectId(value),
        "Invalid audit log identifier."
    );

/**
 * Validate and normalize audit-log listing query parameters.
 *
 * Pagination, filtering, searching, and sorting are shared between
 * organization and platform audit listing endpoints.
 *
 * Defaults:
 * - page: 1
 * - limit: 20
 * - sort: occurredAt
 * - order: desc
 *
 * Explicit limits and allowlists prevent unbounded pagination and
 * unsupported database sorting fields.
 */
const auditLogListingQuerySchema = z
    .object({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(20),

        search: z.string().trim().max(200).optional(),

        category: z.string().trim().max(80).optional(),

        action: z.string().trim().max(120).optional(),

        status: z.enum(["success", "failure", "denied"]).optional(),

        severity: z.enum(["info", "warning", "critical"]).optional(),

        resourceType: z.string().trim().max(80).optional(),

        actorId: z
            .string()
            .refine(
                (value) => mongoose.isValidObjectId(value),
                "Invalid actor identifier."
            )
            .optional(),

        sort: z
            .enum([
                "occurredAt",
                "action",
                "category",
                "resourceType",
                "status"
            ])
            .default("occurredAt"),

        order: z.enum(["asc", "desc"]).default("desc")
    })
    .strict();

/**
 * Validate organization audit-log listing requests.
 *
 * The query schema is intentionally shared with platform audit listing.
 * Organization ownership and tenant authorization are enforced separately
 * by the relevant authentication, authorization, and service layers.
 *
 * @type {import("zod").ZodObject}
 */
export const auditLogListQuerySchema = z.object({
    query: auditLogListingQuerySchema
});

/**
 * Validate platform audit-log listing requests.
 *
 * Reuses the common listing schema to keep pagination, filtering, and
 * sorting behavior consistent across audit-log listing endpoints.
 *
 * Platform-specific authorization and data-scope restrictions must
 * be enforced outside this validation module.
 *
 * @type {import("zod").ZodObject}
 */
export const platformAuditLogListQuerySchema = z.object({
    query: auditLogListingQuerySchema
});

/**
 * Validate audit-log detail route parameters.
 *
 * The ID is checked before the service performs a database lookup.
 * Strict validation prevents unexpected route parameter properties.
 *
 * @type {import("zod").ZodObject}
 */
export const auditLogIdParamsSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict()
});
