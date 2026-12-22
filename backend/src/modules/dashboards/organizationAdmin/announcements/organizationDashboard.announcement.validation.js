/**
 * @file organizationDashboard.announcement.validation.js
 * @module dashboards/organizationAdmin/announcements/organizationDashboard.announcement.validation.js
 * @description Defines request shapes, limits and defaults for organization announcement reporting.
 */

import { z } from "zod";

/**
 * Validates the announcement reporting period.
 */
export const organizationAnnouncementReportQuerySchema = z.object({
    query: z
        .object({
            periodMonths: z.coerce.number().int().min(1).max(24).default(12)
        })
        .strict()
});
