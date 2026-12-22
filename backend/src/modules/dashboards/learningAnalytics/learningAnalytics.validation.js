/**
 * @file learningAnalytics.validation.js
 *
 * Defines request validation contracts for organization learning analytics.
 * Validates date ranges, optional resource identifiers, and pagination.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.validation.js
 * @description Defines request validation contracts for organization learning analytics. Validates date ranges, optional resource identifiers, and pagination.
 */

import { z } from "zod";

/**
 * Validates the learning analytics query parameters.
 *
 * The default reporting period covers the preceding 90 days.
 * The maximum permitted reporting period is 366 days.
 */
const analyticsQueryParameters = z
    .object({
        from: z
            .string()
            .datetime({ offset: true })
            .default(() => new Date(Date.now() - 90 * 86400000).toISOString()),

        to: z
            .string()
            .datetime({ offset: true })
            .default(() => new Date().toISOString()),

        courseId: z
            .string()
            .regex(/^[a-f\d]{24}$/i)
            .optional(),

        traineeId: z
            .string()
            .regex(/^[a-f\d]{24}$/i)
            .optional(),

        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(20)
    })
    .strict()
    .refine(
        (value) => {
            const from = new Date(value.from);
            const to = new Date(value.to);
            const duration = to.getTime() - from.getTime();

            return duration > 0 && duration <= 366 * 86400000;
        },
        {
            message: "Select a range of at most 366 days.",
            path: ["to"]
        }
    );

/** Matches validateRequest's request-section contract and req.validated.query. */
export const analyticsQuery = z
    .object({ query: analyticsQueryParameters })
    .strict();
