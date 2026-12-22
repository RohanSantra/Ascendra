/**
 * @file calendarEvent.validation.js
 * Calendar Event Validation
 *
 * Defines Zod schemas for calendar event request data.
 *
 * Responsibilities:
 * - Validate MongoDB ObjectId values.
 * - Validate ISO 8601 date-time values with explicit offsets.
 * - Validate IANA time-zone identifiers.
 * - Validate calendar event creation and update payloads.
 * - Validate bounded calendar listing queries.
 *
 * Security and data-integrity boundaries:
 * - Strict object schemas reject unexpected client-supplied properties.
 * - Meeting URLs must use HTTPS.
 * - Event end times must occur after start times.
 * - Calendar range queries are limited to 93 days.
 *
 * Authentication, authorization, organization ownership, and database
 * existence checks belong to their respective middleware and service layers.
 *
 * @module calendar/calendarEvent.validation.js
 * @description Zod validation schemas for calendar event requests.
 */

import { z } from "zod";

/**
 * MongoDB ObjectId validator.
 *
 * Accepts a 24-character hexadecimal string, case-insensitively.
 *
 * This validates the identifier's format only. It does not establish
 * whether the referenced document exists or belongs to an organization.
 */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * ISO 8601 date-time validator requiring an explicit UTC offset.
 *
 * Requiring an offset avoids accepting ambiguous local date-time strings.
 */
const isoDate = z.string().datetime({ offset: true });

/**
 * IANA time-zone validator.
 *
 * Uses the server's Intl implementation to verify that the supplied
 * identifier is accepted as a time zone.
 *
 * @returns {boolean} Whether the supplied time-zone identifier is valid.
 */
const timeZone = z
    .string()
    .max(100)
    .refine((value) => {
        try {
            new Intl.DateTimeFormat("en", {
                timeZone: value
            }).format();

            return true;
        } catch {
            return false;
        }
    }, "Use a valid IANA timezone.");

/**
 * Calendar event creation and update payload schema.
 *
 * Validates:
 * - Event title and description.
 * - Optional course association.
 * - Event category.
 * - Start and end date-time values.
 * - IANA time-zone identifier.
 * - Physical location and online meeting URL.
 * - Intended event audience.
 * - Reminder lead time.
 *
 * Meeting URLs are restricted to HTTPS. Empty strings are permitted
 * to represent events without an online meeting link.
 *
 * The end date-time must occur after the start date-time.
 *
 * Defaults are applied for optional fields so downstream service logic
 * receives a predictable event payload.
 *
 * Unknown properties are rejected through strict object validation.
 */
export const eventBody = z
    .object({
        title: z.string().trim().min(3).max(200),

        description: z.string().trim().max(3000).default(""),

        courseId: objectId.nullable().optional(),

        category: z
            .enum(["session", "workshop", "deadline", "training", "other"])
            .default("session"),

        startsAt: isoDate,

        endsAt: isoDate,

        timeZone,

        location: z.string().trim().max(300).default(""),

        meetingUrl: z
            .union([
                z.literal(""),
                z
                    .string()
                    .url()
                    .max(500)
                    .refine(
                        (value) => new URL(value).protocol === "https:",
                        "Meeting links must use HTTPS."
                    )
            ])
            .default(""),

        audience: z
            .enum(["everyone", "trainers", "trainees"])
            .default("everyone"),

        reminderMinutes: z
            .union([
                z.literal(0),
                z.literal(15),
                z.literal(30),
                z.literal(60),
                z.literal(1440)
            ])
            .default(30)
    })
    .strict()
    .refine(
        (value) => new Date(value.endsAt) > new Date(value.startsAt),
        "The end must be after the start."
    );

/**
 * Calendar event listing query schema.
 *
 * Requires an explicit date range and supports pagination and an optional
 * course filter.
 *
 * Pagination defaults:
 * - page: 1
 * - limit: 50
 *
 * The maximum page size is 100.
 *
 * The requested date range must be greater than zero and cannot exceed
 * 93 days. This bounds calendar scans and helps prevent excessively
 * expensive listing requests.
 *
 * Unknown query properties are rejected.
 */
export const listEventQuery = z
    .object({
        from: isoDate,

        to: isoDate,

        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(50),

        courseId: objectId.optional()
    })
    .strict()
    .refine((value) => {
        const difference = new Date(value.to) - new Date(value.from);

        return difference > 0 && difference <= 93 * 86400000;
    }, "Request a date range of at most 93 days.");

// Complete request envelopes consumed by route validation middleware.
/** Request envelope for list calendar events. */
export const listCalendarEventsRequestSchema = z.object({
    query: listEventQuery
});

/** Request envelope for create calendar event. */
export const createCalendarEventRequestSchema = z.object({
    body: eventBody
});

/** Request envelope for update calendar event. */
export const updateCalendarEventRequestSchema = z.object({
    params: z.object({
        id: objectId
    }),
    body: z
        .object({
            expectedRevision: z.number().int().min(1),
            event: eventBody
        })
        .strict()
});

/** Request envelope for cancel calendar event. */
export const cancelCalendarEventRequestSchema = z.object({
    params: z.object({
        id: objectId
    }),
    body: z
        .object({
            expectedRevision: z.number().int().min(1)
        })
        .strict()
});
