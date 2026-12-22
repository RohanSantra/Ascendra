/**
 * @file deadlineDispatch.model.js
 * @module calendar/reminders/deadlineDispatch.model.js
 * @description Tracks reminder claims by source deadline without changing source records.
 */

import mongoose from "mongoose";

/**
 * Deadline dispatch schema.
 *
 * Each record tracks the last reminder-processing attempt for a particular
 * source record, date field, and date value.
 *
 * The generated key provides a stable identity for a deadline even when
 * the same source document contains multiple date fields.
 *
 * `lastCheckedAt` controls when a deadline can be reconsidered.
 * `source` and `at` retain the original source identity and date value.
 *
 * The unique key prevents multiple dispatch tracking records from being
 * created for the same deadline.
 *
 * @type {mongoose.Schema}
 */
const schema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true
        },
        source: mongoose.Schema.Types.ObjectId,
        at: Date,
        lastCheckedAt: Date
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Deadline dispatch model.
 *
 * Reuses the existing model registration to avoid model recompilation
 * errors during module reloads and test execution.
 *
 * @type {mongoose.Model}
 */
export const DeadlineDispatch =
    mongoose.models.DeadlineDispatch ||
    mongoose.model("DeadlineDispatch", schema);
