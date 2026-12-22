/**
 * @file questionnaire.model.js
 * @module assessments/questionnaire/questionnaire.model.js
 * @description Defines persistence schemas and indexes for questionnaires and private learner responses.
 *
 * Questionnaire and questionnaire-response persistence models.
 *
 * Questionnaires are ungraded trainer feedback instruments. They deliberately
 * contain no correct answers, marks, scoring rules or pass thresholds.
 *
 * Response identity is tenant-scoped and unique per questionnaire/trainee.
 * Submitted responses are treated as immutable by the service layer.
 */

import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * Embedded questionnaire question.
 *
 * @type {import("mongoose").Schema}
 */
const questionSchema = new Schema(
    {
        id: {
            type: String,
            required: true
        },
        prompt: {
            type: String,
            required: true,
            maxlength: 1000
        },
        type: {
            type: String,
            enum: ["text", "single_choice", "rating"],
            required: true
        },
        required: {
            type: Boolean,
            default: true
        },
        options: {
            type: [String],
            default: []
        }
    },
    { _id: false }
);

/**
 * Main questionnaire schema.
 *
 * Content and assignments are editable only while the questionnaire is a
 * draft. The revision field supports optimistic concurrency control.
 */
const questionnaireSchema = new Schema(
    {
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        course: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        title: {
            type: String,
            required: true,
            minlength: 3,
            maxlength: 200
        },
        description: {
            type: String,
            maxlength: 2000,
            default: ""
        },
        questions: {
            type: [questionSchema],
            required: true
        },
        assignedTrainees: [
            {
                type: Schema.Types.ObjectId,
                ref: "User"
            }
        ],
        opensAt: {
            type: Date,
            default: null
        },
        closesAt: {
            type: Date,
            default: null
        },
        status: {
            type: String,
            enum: ["draft", "published", "archived"],
            default: "draft"
        },
        revision: {
            type: Number,
            min: 0,
            default: 0
        },
        publishedAt: {
            type: Date,
            default: null
        },
        /*
         * Hidden write counter serializes concurrent response writes against
         * the questionnaire document without changing its public revision.
         */
        responseWriteRevision: {
            type: Number,
            select: false
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

questionnaireSchema.index({
    org: 1,
    course: 1,
    status: 1,
    createdAt: -1
});

questionnaireSchema.index({
    org: 1,
    course: 1,
    assignedTrainees: 1,
    status: 1
});

/**
 * Questionnaire response schema.
 *
 * The compound unique index prevents duplicate responses for the same
 * trainee/questionnaire within an organization.
 */
const questionnaireResponseSchema = new Schema(
    {
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        course: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        questionnaire: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        trainee: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        answers: {
            type: [
                new Schema(
                    {
                        questionId: {
                            type: String,
                            required: true
                        },
                        value: {
                            type: Schema.Types.Mixed,
                            default: null
                        }
                    },
                    { _id: false }
                )
            ],
            default: []
        },
        revision: {
            type: Number,
            min: 0,
            default: 0
        },
        status: {
            type: String,
            enum: ["draft", "submitted"],
            default: "draft"
        },
        submittedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

questionnaireResponseSchema.index(
    {
        org: 1,
        questionnaire: 1,
        trainee: 1
    },
    { unique: true }
);

questionnaireResponseSchema.index({
    org: 1,
    course: 1,
    questionnaire: 1,
    status: 1,
    submittedAt: -1
});

/**
 * Reuse registered models during development reloads and test execution.
 */
export const Questionnaire =
    mongoose.models.Questionnaire ||
    mongoose.model("Questionnaire", questionnaireSchema);

/**
 * Defines the exported questionnaire response used by this module.
 */
export const QuestionnaireResponse =
    mongoose.models.QuestionnaireResponse ||
    mongoose.model("QuestionnaireResponse", questionnaireResponseSchema);
