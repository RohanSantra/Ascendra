/**
 * @file assessment.model.js
 * @module assessments/assessment/assessment.model.js
 * @description Defines persistence schemas and indexes for course assessments and immutable question snapshots.
 */

import mongoose from "mongoose";

import { installBusinessEventHooks } from "../../notifications/events/businessEventHooks.js";
import assessmentQuestionSchema from "../shared/assessmentQuestion.schema.js";

const { Schema, model, models } = mongoose;

/**
 * Assessment Schema
 *
 * Defines versioned MCQ assessments associated with organization courses.
 *
 * Each independently created assessment receives a unique assessmentKey.
 * All subsequent versions of that assessment retain the same key.
 *
 * Published assessment changes must create a new version. Existing
 * attempts retain the assessment version and snapshot they started with.
 *
 * Assessment totals are derived from question marks rather than
 * independently maintained by application services.
 *
 * @name assessmentSchema
 */
const assessmentSchema = new Schema(
    {
        /**
         * Organization that owns this assessment.
         *
         * @type {mongoose.Types.ObjectId}
         */
        org: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            required: true
        },

        /**
         * Course associated with this assessment.
         *
         * @type {mongoose.Types.ObjectId}
         */
        course: {
            type: Schema.Types.ObjectId,
            ref: "Course",
            required: true
        },

        /**
         * Stable identifier shared by every version of one assessment.
         *
         * Different assessments within the same course have different keys.
         *
         * Immutable to prevent an existing assessment version from
         * being reassigned to another assessment series.
         *
         * @type {mongoose.Types.ObjectId}
         */
        assessmentKey: {
            type: Schema.Types.ObjectId,
            default: () => new mongoose.Types.ObjectId(),
            required: true,
            immutable: true
        },

        /**
         * Assessment title.
         *
         * @type {string}
         */
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 200
        },

        /**
         * Identifies the learning scope or purpose of the assessment.
         *
         * @type {string}
         */
        kind: {
            type: String,
            enum: [
                "course",
                "subject",
                "module",
                "lesson",
                "final",
                "questionnaire"
            ],
            default: "course"
        },

        /**
         * Optional subject associated with the assessment.
         *
         * @type {string}
         */
        subject: {
            type: String,
            trim: true,
            maxlength: 200,
            default: ""
        },

        /**
         * Date and time when the assessment becomes available.
         *
         * @type {Date | null}
         */
        opensAt: {
            type: Date,
            default: null
        },

        /**
         * Date and time after which the assessment is no longer available.
         *
         * @type {Date | null}
         */
        closesAt: {
            type: Date,
            default: null
        },

        /**
         * Optional assessment description.
         *
         * @type {string}
         */
        description: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: ""
        },

        /**
         * Questions belonging to this assessment version.
         *
         * Uses the assessment question subdocument schema to enforce
         * question-level validation and structure.
         *
         * @type {Array}
         */
        questions: {
            type: [assessmentQuestionSchema],
            default: []
        },

        /**
         * Total marks calculated from the assessment questions.
         *
         * Recalculated during document validation.
         *
         * @type {number}
         */
        totalMarks: {
            type: Number,
            required: true,
            min: 0,
            default: 0
        },

        /**
         * Minimum percentage required to pass the assessment.
         *
         * @type {number}
         */
        passingPercentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
            default: 40
        },

        /**
         * Maximum time allowed for an attempt, in minutes.
         *
         * @type {number}
         */
        durationMinutes: {
            type: Number,
            required: true,
            min: 1,
            max: 600
        },

        /**
         * Maximum number of attempts permitted per trainee.
         *
         * @type {number}
         */
        maxAttempts: {
            type: Number,
            required: true,
            min: 1,
            default: 1
        },

        /**
         * Version number within this assessment series.
         *
         * Each new assessment starts at version 1.
         * Subsequent versions increment this number.
         *
         * @type {number}
         */
        version: {
            type: Number,
            required: true,
            min: 1,
            default: 1
        },

        /**
         * Current lifecycle status of this assessment version.
         *
         * Draft assessments can be modified before publication.
         * Published assessments are available according to their
         * configured availability window.
         * Archived assessments are retained for historical reference.
         *
         * @type {string}
         */
        status: {
            type: String,
            enum: ["draft", "published", "archived"],
            default: "draft",
            required: true
        },

        /**
         * User who created this assessment version.
         *
         * Also used by business-event hooks for creator notification routing.
         *
         * @type {mongoose.Types.ObjectId}
         */
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        /**
         * Date and time when this assessment version was published.
         *
         * @type {Date | null}
         */
        publishedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: "__v",
        optimisticConcurrency: true
    }
);

/**
 * Validates question identifier uniqueness within an assessment version.
 *
 * Prevents multiple questions in the same assessment from sharing
 * the same questionId.
 *
 * @param {Array} questions - Assessment question subdocuments.
 * @returns {boolean} Whether all question identifiers are unique.
 */
assessmentSchema.path("questions").validate(function (questions) {
    const questionIds = questions.map((question) => question.questionId);

    return questionIds.length === new Set(questionIds).size;
}, "Question identifiers must be unique within an assessment.");

/**
 * Calculates total marks from the assessment questions.
 *
 * The stored total is derived from individual question marks
 * whenever the assessment document is validated.
 *
 * @returns {void}
 */
assessmentSchema.pre("validate", function () {
    this.totalMarks = this.questions.reduce(
        (total, question) => total + question.marks,
        0
    );
});

/**
 * Prevents duplicate version numbers within an assessment series.
 *
 * A separate assessment in the same course can independently
 * have its own version 1.
 */
assessmentSchema.index(
    {
        org: 1,
        course: 1,
        assessmentKey: 1,
        version: 1
    },
    {
        unique: true,
        name: "assessment_org_course_series_version_unique"
    }
);

/**
 * Allows only one published version within an assessment series.
 *
 * A new version must replace the previously published version
 * rather than creating multiple simultaneously published versions.
 */
assessmentSchema.index(
    {
        org: 1,
        course: 1,
        assessmentKey: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: "published"
        },
        name: "assessment_one_published_version_per_series_unique"
    }
);

/**
 * Supports organization-scoped assessment listing by course and status.
 */
assessmentSchema.index(
    {
        org: 1,
        course: 1,
        status: 1
    },
    {
        name: "assessment_org_course_status"
    }
);

/**
 * Supports queries for published assessments by their opening time.
 */
assessmentSchema.index({
    status: 1,
    opensAt: 1
});

/**
 * Supports queries for published assessments by their closing time.
 */
assessmentSchema.index({
    status: 1,
    closesAt: 1
});

/**
 * Installs assessment-related business-event hooks.
 *
 * Routes relevant assessment events to the creator and configured
 * course trainers. Availability-window changes are also monitored.
 *
 * @see installBusinessEventHooks
 */
installBusinessEventHooks(assessmentSchema, {
    domain: "assessment",
    recipient: "createdBy",
    category: "assessments",
    title: "Assessment",
    path: "/workspace/assessments",
    courseTrainer: true,
    watch: ["opensAt", "closesAt"]
});

/**
 * Reuses the registered model when it already exists.
 *
 * Prevents model recompilation errors during module reloads
 * and repeated imports.
 *
 * @type {mongoose.Model}
 */
const Assessment = models.Assessment || model("Assessment", assessmentSchema);

/**
 * Defines the exported assessment used by this module.
 */
export default Assessment;
