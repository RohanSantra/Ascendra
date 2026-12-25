/**
 * @file notificationFanout.model.js
 * @module notifications/fanout/notificationFanout.model.js
 * @description Stores recipient-expansion cursors, worker leases and idempotent event keys.
 */

import mongoose from "mongoose";

/**
 * Notification fanout job schema.
 *
 * A job stores the event payload and a pagination cursor. The cursor allows
 * the worker to process large recipient populations without loading every
 * eligible account into memory.
 */
const notificationFanoutSchema = new mongoose.Schema(
    {
        eventKey: {
            type: String,
            required: true,
            unique: true,
            maxlength: 200
        },

        org: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        course: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        audience: {
            type: String,
            default: null
        },

        excludeRecipient: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        kind: {
            type: String,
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

        path: {
            type: String,
            required: true,
            maxlength: 300
        },

        category: {
            type: String,
            default: "learning",
            enum: ["learning", "support", "announcements", "security"]
        },

        critical: {
            type: Boolean,
            default: false
        },

        // Last recipient ID successfully considered by the worker.
        afterId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        finished: {
            type: Boolean,
            default: false
        },

        // Worker ownership and retry metadata.
        leaseUntil: {
            type: Date,
            default: null
        },

        leaseToken: {
            type: String,
            default: null
        },

        attempts: {
            type: Number,
            default: 0,
            min: 0
        },

        failed: {
            type: Boolean,
            default: false
        },

        failureCode: {
            type: String,
            default: null,
            maxlength: 50
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Supports worker polling and stable processing order.
 */
notificationFanoutSchema.index({
    finished: 1,
    leaseUntil: 1,
    createdAt: 1
});

/**
 * Registered fanout job model.
 *
 * Reuses an existing model during module reloads to prevent Mongoose
 * OverwriteModelError.
 */
export const NotificationFanout =
    mongoose.models.NotificationFanout ||
    mongoose.model("NotificationFanout", notificationFanoutSchema);
