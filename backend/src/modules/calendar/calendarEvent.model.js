/**
 * @file calendarEvent.model.js
 * Calendar Event Model
 *
 * Defines the MongoDB document structure for organization calendar events.
 *
 * Responsibilities:
 * - Store organization-owned calendar events.
 * - Maintain event scheduling, categorization, and audience information.
 * - Store location and online meeting details.
 * - Maintain reminder scheduling state.
 * - Track event revisions for reminder-processing coordination.
 *
 * Data ownership:
 * - Every event belongs to an organization through `org`.
 * - The organization, associated course, and creator references are
 *   immutable after document creation.
 *
 * Scheduling:
 * - `startsAt` and `endsAt` represent the event's scheduled time range.
 * - `timeZone` stores the intended IANA time-zone identifier.
 * - Reminder fields store the reminder schedule and processing revision.
 *
 * This model defines persistence structure and indexes. Request validation,
 * authorization, scheduling rules, and reminder delivery belong to the
 * corresponding application layers.
 *
 * @module calendar/calendarEvent.model.js
 * @description Mongoose model for organization calendar events.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Calendar event schema.
 *
 * The schema uses timestamps for creation and modification tracking.
 * The default Mongoose version key is disabled because the module maintains
 * its own explicit `revision` field.
 */
const schema = new Schema(
    {
        /**
         * Organization that owns this calendar event.
         *
         * Required and immutable to prevent an event from being reassigned
         * to another organization after creation.
         */
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Optional course associated with this event.
         *
         * When provided, the reference cannot be changed after creation.
         */
        course: {
            type: Schema.Types.ObjectId,
            ref: "Course",
            default: null,
            immutable: true
        },

        /**
         * User who created the event.
         *
         * The creator reference is required and immutable so the original
         * ownership history remains attached to the event.
         */
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        /** Event title displayed in calendar views and event details. */
        title: {
            type: String,
            required: true,
            maxlength: 200
        },

        /** Optional event description. */
        description: {
            type: String,
            maxlength: 3000,
            default: ""
        },

        /**
         * Event classification used for categorization and filtering.
         *
         * Supported categories:
         * - session
         * - workshop
         * - deadline
         * - training
         * - other
         */
        category: {
            type: String,
            enum: ["session", "workshop", "deadline", "training", "other"],
            default: "session"
        },

        /** Scheduled event start timestamp. */
        startsAt: {
            type: Date,
            required: true
        },

        /** Scheduled event end timestamp. */
        endsAt: {
            type: Date,
            required: true
        },

        /**
         * IANA time-zone identifier associated with the event.
         *
         * Application-level validation should verify that the supplied
         * identifier is a supported time zone.
         */
        timeZone: {
            type: String,
            required: true
        },

        /** Optional physical event location. */
        location: {
            type: String,
            maxlength: 300,
            default: ""
        },

        /** Optional online meeting URL. */
        meetingUrl: {
            type: String,
            maxlength: 500,
            default: ""
        },

        /**
         * Defines which organization audience can see the event.
         *
         * Supported audiences:
         * - everyone
         * - trainers
         * - trainees
         */
        audience: {
            type: String,
            enum: ["everyone", "trainers", "trainees"],
            default: "everyone"
        },

        /**
         * Event lifecycle status.
         *
         * Cancellation is represented as a status change rather than
         * deleting the event record.
         */
        status: {
            type: String,
            enum: ["scheduled", "cancelled"],
            default: "scheduled"
        },

        /**
         * Reminder lead time in minutes.
         *
         * A value of zero represents no lead time. The application layer
         * remains responsible for interpreting zero as disabled or
         * immediate according to the reminder-processing contract.
         */
        reminderMinutes: {
            type: Number,
            enum: [0, 15, 30, 60, 1440],
            default: 30
        },

        /**
         * Calculated timestamp at which the reminder should be delivered.
         *
         * Null indicates that no reminder timestamp is currently scheduled.
         */
        reminderAt: {
            type: Date,
            default: null
        },

        /**
         * Revision associated with the reminder currently queued for
         * processing.
         *
         * This allows reminder workers to identify queued work that no
         * longer corresponds to the latest event revision.
         */
        reminderQueuedRevision: {
            type: Number,
            default: null
        },

        /**
         * Explicit event revision maintained by the application.
         *
         * This is separate from Mongoose's version key, which is disabled
         * for this schema.
         */
        revision: {
            type: Number,
            default: 1
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/*
 * Index: organization calendar queries.
 *
 * Supports retrieving an organization's events ordered or filtered
 * by their scheduled start and end timestamps.
 */
schema.index({ org: 1, startsAt: 1, endsAt: 1 });

/*
 * Index: organization course calendar queries.
 *
 * Supports retrieving events associated with a particular course
 * within an organization, ordered by start time.
 */
schema.index({ org: 1, course: 1, startsAt: 1 });

/*
 * Index: reminder worker queries.
 *
 * Supports finding events by lifecycle status and scheduled reminder time.
 * This index is intended to support reminder-processing workloads.
 */
schema.index({ status: 1, reminderAt: 1 });

/*
 * Reuse the registered model during development reloads and module
 * re-imports to avoid Mongoose's OverwriteModelError.
 */
export default models.CalendarEvent || model("CalendarEvent", schema);
