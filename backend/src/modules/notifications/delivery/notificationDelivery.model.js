/**
 * @file notificationDelivery.model.js
 * @module notifications/delivery/notificationDelivery.model.js
 * @description
 * Defines the transactional notification-delivery outbox.
 *
 * NotificationDelivery acts as a transactional outbox. Business workflows
 * create delivery records alongside their database changes; background
 * workers subsequently process in-app and email delivery.
 *
 * Delivery processing state is kept separate from notification content so
 * workers can safely claim, retry, and complete delivery attempts.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Notification delivery outbox schema.
 *
 * The eventKey/recipient unique index prevents duplicate delivery records
 * when the same business event is published more than once.
 */
const deliverySchema = new Schema(
    {
        // Immutable event identity ensures retries cannot change the event
        // represented by an existing delivery record.
        eventKey: {
            type: String,
            required: true,
            maxlength: 200,
            immutable: true
        },

        // Recipient identity is immutable so a retry cannot redirect an
        // already-created delivery record to another account.
        recipient: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        // Null represents an account-level notification outside an
        // organization. Organization notifications retain their tenant ID.
        org: {
            type: Schema.Types.ObjectId,
            default: null,
            immutable: true
        },

        category: {
            type: String,
            enum: ["learning", "support", "announcements", "security"],
            required: true
        },

        title: {
            type: String,
            required: true,
            maxlength: 200
        },

        message: {
            type: String,
            required: true,
            maxlength: 1000
        },

        // Frontend navigation destination. Producers must supply an
        // application-relative path rather than an arbitrary external URL.
        path: {
            type: String,
            required: true,
            maxlength: 300
        },

        critical: {
            type: Boolean,
            default: false
        },

        sendEmail: {
            type: Boolean,
            default: false
        },

        // Optional source metadata supports calendar and deadline reminders.
        calendarEvent: {
            type: Schema.Types.ObjectId,
            default: null
        },

        calendarRevision: {
            type: Number,
            default: null
        },

        sourceModel: {
            type: String,
            enum: ["Course", "Assessment", "Enrollment", null],
            default: null
        },

        sourceId: {
            type: Schema.Types.ObjectId,
            default: null
        },

        sourceField: {
            type: String,
            enum: [
                "startDate",
                "endDate",
                "opensAt",
                "closesAt",
                "deadlineAt",
                null
            ],
            default: null
        },

        sourceAt: {
            type: Date,
            default: null
        },

        sourceCourse: {
            type: Schema.Types.ObjectId,
            default: null
        },

        // In-app and email delivery have independent completion semantics.
        inAppDeliveredAt: {
            type: Date,
            default: null
        },

        emailStatus: {
            type: String,
            enum: ["pending", "sent", "simulated", "skipped", "failed"],
            default: "pending"
        },

        // Worker retry and lease metadata.
        attempts: {
            type: Number,
            default: 0
        },

        lastFailureCode: {
            type: String,
            maxlength: 50,
            default: null
        },

        lastFailedAt: {
            type: Date,
            default: null
        },

        nextAttemptAt: {
            type: Date,
            default: Date.now
        },

        leaseUntil: {
            type: Date,
            default: null
        },

        leaseToken: {
            type: String,
            default: null
        },

        // True when no further delivery work is required.
        finished: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Enforces one delivery record per business event and recipient.
 *
 * This index is essential for concurrent-safe upsert idempotency. The
 * application must still handle duplicate-key races when multiple workers
 * attempt to create the same record simultaneously.
 */
deliverySchema.index(
    {
        eventKey: 1,
        recipient: 1
    },
    {
        unique: true
    }
);

/**
 * Supports worker polling for unfinished records whose retry time has arrived
 * and whose existing lease is absent or expired.
 */
deliverySchema.index({
    finished: 1,
    nextAttemptAt: 1,
    leaseUntil: 1
});

/**
 * Notification delivery outbox model.
 *
 * Reuses the registered model during module reloads to avoid Mongoose
 * OverwriteModelError.
 */
const NotificationDelivery =
    models.NotificationDelivery ||
    model("NotificationDelivery", deliverySchema);

export default NotificationDelivery;
