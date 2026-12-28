/**
 * @file demo.validation.js
 * @module demo/demo.validation.js
 * @description Validates public demo listing filters and one-click login requests.
 */

import { z } from "zod";

/** Validates sanitized demo account search, filters and pagination. */
export const demoAccountsQuerySchema = z
    .object({
        query: z
            .object({
                search: z.string().trim().max(100).default(""),
                role: z
                    .enum([
                        "platform_admin",
                        "organization_admin",
                        "trainer",
                        "trainee"
                    ])
                    .optional(),
                organizationId: z
                    .string()
                    .regex(/^[a-f\d]{24}$/i)
                    .optional(),
                page: z.coerce.number().int().min(1).max(100000).default(1),
                limit: z.coerce.number().int().min(1).max(48).default(12)
            })
            .strict()
    })
    .strict();

/** Accepts only a valid demo account identifier for session startup. */
export const demoLoginSchema = z
    .object({
        body: z
            .object({ accountId: z.string().regex(/^[a-f\d]{24}$/i) })
            .strict()
    })
    .strict();
