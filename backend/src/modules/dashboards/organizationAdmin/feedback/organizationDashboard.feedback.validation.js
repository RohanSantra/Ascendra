/**
 * @file organizationDashboard.feedback.validation.js
 * @module dashboards/organizationAdmin/feedback/organizationDashboard.feedback.validation.js
 * @description Defines request shapes, limits and defaults for organization feedback reporting.
 */

import { z } from "zod";

/**
 * Validates the feedback reporting period.
 */
export const organizationFeedbackReportQuerySchema = z.object({
    query: z
        .object({
            periodMonths: z.coerce.number().int().min(1).max(24).default(12)
        })
        .strict()
});
