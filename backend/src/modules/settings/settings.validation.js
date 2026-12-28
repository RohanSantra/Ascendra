/**
 * @file settings.validation.js
 * @description Defines request-validation schemas for platform-wide and
 * organization-specific settings.
 *
 * @module settings/settings.validation.js
 */

import { z } from "zod";
import { caseCategories } from "../support/supportCase.validation.js";

/**
 * Validates IANA timezone identifiers using the runtime's timezone database.
 *
 * @param {string} value Timezone identifier.
 * @returns {boolean} Whether the timezone is recognized.
 */
const isValidTimeZone = (value) => {
    try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
    } catch {
        return false;
    }
};

/** Validates a supported timezone identifier. */
const timeZoneSchema = z
    .string()
    .max(100)
    .refine(isValidTimeZone, "Invalid timezone.");

/**
 * Validates the platform settings update payload.
 *
 * Critical reporting categories cannot be removed because they represent
 * channels for security, privacy, data exposure, and misconduct reports.
 */
export const updatePlatformSettingsSchema = z
    .object({
        body: z
            .object({
                expectedRevision: z.number().int().min(0),
                supportEmail: z.union([
                    z.literal(""),
                    z.string().email().max(254)
                ]),
                issueCategories: z
                    .array(z.enum(caseCategories))
                    .min(1)
                    .max(caseCategories.length)
                    .refine(
                        (items) =>
                            [
                                "security",
                                "privacy",
                                "data_exposure",
                                "misconduct"
                            ].every((category) => items.includes(category)),
                        "Critical reporting channels must remain enabled."
                    ),
                allowOrganizationApplications: z.boolean(),
                demoAccess: z
                    .object({
                        enabled: z.boolean(),
                        roles: z
                            .object({
                                platform_admin: z.boolean(),
                                organization_admin: z.boolean(),
                                trainer: z.boolean(),
                                trainee: z.boolean()
                            })
                            .strict(),
                        entryPoints: z
                            .object({
                                landing: z.boolean(),
                                login: z.boolean(),
                                registration: z.boolean(),
                                workspace: z.boolean()
                            })
                            .strict()
                    })
                    .strict()
                    .optional()
            })
            .strict()
    })
    .strict();

/**
 * Validates organization settings update payloads.
 *
 * expectedRevision is required to prevent one administrator from
 * silently overwriting another administrator's more recent changes.
 */
export const updateOrganizationSettingsSchema = z
    .object({
        body: z
            .object({
                expectedRevision: z.number().int().min(0),
                name: z.string().trim().min(2).max(150),
                description: z.string().trim().max(2000),
                contactEmail: z.union([
                    z.literal(""),
                    z.string().email().max(254)
                ]),
                contactPhone: z.string().trim().max(20),
                timezone: timeZoneSchema
            })
            .strict()
    })
    .strict();
