/**
 * @file questionBank.model.js
 * @module assessments/questionBank/questionBank.model.js
 * @description Defines persistence schemas and indexes for reusable course question-bank entries.
 */

import mongoose from "mongoose";

import assessmentQuestionSchema from "../shared/assessmentQuestion.schema.js";

const { Schema, model, models } = mongoose;

/**
 * Question Bank Schema
 *
 * Stores reusable assessment questions associated with an organization
 * and one of its courses.
 *
 * Question bank entries are independent source records. Assessment
 * questions copied from the bank remain independent of future changes
 * to their original question bank entries.
 *
 * The revision field supports optimistic concurrency during updates.
 *
 * @name questionBankQuestionSchema
 */
const questionBankQuestionSchema = new Schema(
    {
        /**
         * Organization that owns this question bank entry.
         *
         * @type {mongoose.Types.ObjectId}
         */
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Course associated with this question bank entry.
         *
         * @type {mongoose.Types.ObjectId}
         */
        course: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * User who originally created the question bank entry.
         *
         * @type {mongoose.Types.ObjectId}
         */
        createdBy: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Subject associated with the reusable question.
         *
         * @type {string}
         */
        subject: {
            type: String,
            maxlength: 200,
            default: ""
        },

        /**
         * Topic associated with the reusable question.
         *
         * @type {string}
         */
        topic: {
            type: String,
            maxlength: 200,
            default: ""
        },

        /**
         * Difficulty classification of the question.
         *
         * @type {string}
         */
        difficulty: {
            type: String,
            enum: ["easy", "medium", "hard"],
            default: "medium"
        },

        /**
         * Reusable assessment question content.
         *
         * The shared assessment question schema maintains consistent
         * question structure and validation across the assessment module.
         *
         * @type {mongoose.Schema}
         */
        question: {
            type: assessmentQuestionSchema,
            required: true
        },

        /**
         * Lifecycle status of the question bank entry.
         *
         * Archived questions remain stored for historical reference
         * but are excluded from active question bank operations.
         *
         * @type {string}
         */
        status: {
            type: String,
            enum: ["active", "archived"],
            default: "active"
        },

        /**
         * Revision number used for optimistic concurrency control.
         *
         * Incremented atomically whenever the entry is updated.
         *
         * @type {number}
         */
        revision: {
            type: Number,
            min: 0,
            default: 0
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Supports organization- and course-scoped question bank filtering.
 *
 * Also supports filtering by active status and subject.
 */
questionBankQuestionSchema.index({
    org: 1,
    course: 1,
    status: 1,
    subject: 1
});

/**
 * Reuses the registered model when it already exists.
 *
 * Prevents model recompilation errors during module reloads
 * and repeated imports.
 *
 * @type {mongoose.Model}
 */
const QuestionBankQuestion =
    models.QuestionBankQuestion ||
    model("QuestionBankQuestion", questionBankQuestionSchema);

/**
 * Defines the exported question bank question used by this module.
 */
export default QuestionBankQuestion;
