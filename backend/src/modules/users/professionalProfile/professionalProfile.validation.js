/**
 * @file professionalProfile.validation.js
 * @description Defines request validation for professional profile updates.
 *
 * Responsibilities:
 * - Validate professional profile update requests.
 * - Validate date-only values without timezone conversion.
 * - Restrict nested qualification and experience objects.
 *
 * Unknown input keys are rejected before the profile service runs.
 *
 * @module users/professionalProfile/professionalProfile.validation.js
 */

import { z } from "zod";

/**
 * Reusable trimmed text validation for qualification, experience,
 * skill, and interest entries.
 */
const requiredText = z.string().trim().min(1).max(200);

/**
 * Validates a real calendar date in YYYY-MM-DD format.
 *
 * A round-trip comparison prevents JavaScript Date from silently
 * normalizing invalid dates such as February 30.
 *
 * @param {string} value - Date-only string.
 * @returns {boolean} Whether the value represents a real calendar date.
 */
const isValidDateOnly = (value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);

    return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
    );
};

/**
 * Validates a date-only string.
 */
const dateOnly = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDateOnly, {
        message: "Enter a valid date in YYYY-MM-DD format."
    });

/**
 * Qualification entry validation.
 *
 * @name qualificationSchema
 */
const qualificationSchema = z
    .object({
        title: requiredText,
        institution: requiredText,
        year: z
            .number()
            .int()
            .min(1900)
            .max(new Date().getUTCFullYear() + 10)
    })
    .strict();

/**
 * Professional experience entry validation.
 *
 * The end date is nullable to represent current employment.
 * When supplied, it cannot precede the start date.
 *
 * @name experienceSchema
 */
const experienceSchema = z
    .object({
        organization: requiredText,
        title: requiredText,
        startDate: dateOnly,
        endDate: dateOnly.nullable()
    })
    .strict()
    .refine(
        (experience) =>
            !experience.endDate || experience.endDate >= experience.startDate,
        {
            message: "End date must follow start date.",
            path: ["endDate"]
        }
    );

/**
 * Validates a complete professional profile update request.
 *
 * expectedRevision is required for optimistic concurrency control.
 * Unknown fields are rejected to prevent accidental mass assignment.
 *
 * @name professionalProfileUpdateSchema
 */
const professionalProfileBodySchema = z
    .object({
        expectedRevision: z.number().int().min(0),

        headline: z.string().trim().max(200),

        bio: z.string().trim().max(3000),

        qualifications: z.array(qualificationSchema).max(30),

        experience: z.array(experienceSchema).max(30),

        skills: z.array(requiredText).max(50),

        interests: z.array(requiredText).max(50)
    })
    .strict();

/** Request envelope consumed by validateRequest({ body: true }). */
export const professionalProfileUpdateSchema = z
    .object({
        body: professionalProfileBodySchema
    })
    .strict();
