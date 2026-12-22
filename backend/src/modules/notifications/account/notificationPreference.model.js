/**
 * @file notificationPreference.model.js
 * @module notifications/account/notificationPreference.model.js
 * @description Stores one account-level notification preference record per user.
 */

import mongoose from "mongoose";
const { Schema, model, models } = mongoose;

/**
 * Account notification preference schema.
 *
 * A single document stores both channel preferences and category preferences.
 * Missing documents are interpreted by the service as all preferences enabled.
 */
const preferenceSchema = new Schema(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            unique: true
        },

        inApp: {
            type: Boolean,
            default: true
        },

        email: {
            type: Boolean,
            default: true
        },

        learning: {
            type: Boolean,
            default: true
        },

        support: {
            type: Boolean,
            default: true
        },

        announcements: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Notification preference model.
 *
 * Reuses the registered model during module reloads to avoid Mongoose
 * OverwriteModelError.
 */
export const NotificationPreference =
    models.NotificationPreference ||
    model("NotificationPreference", preferenceSchema);
