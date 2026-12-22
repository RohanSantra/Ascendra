/**
 * @file accountNotification.validation.js
 * @module notifications/account/accountNotification.validation.js
 * @description
 * Defines strict request schemas for account-level notification preferences.
 */

import { z } from "zod";

/**
 * Accepted notification preference fields.
 *
 * All fields are required so a preference update replaces the complete
 * preference configuration rather than silently changing unspecified values.
 */
export const notificationPreferencesSchema = z
    .object({
        inApp: z.boolean(),
        email: z.boolean(),
        learning: z.boolean(),
        support: z.boolean(),
        announcements: z.boolean()
    })
    .strict();

/**
 * Request schema for replacing account notification preferences.
 *
 * @property {Object} body - Complete notification preference configuration.
 */
export const notificationPreferencesRequestSchema = z
    .object({
        body: notificationPreferencesSchema
    })
    .strict();
