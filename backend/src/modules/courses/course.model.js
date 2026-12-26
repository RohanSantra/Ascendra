/**
 * @file course.model.js
 * @module courses/course.model.js
 * @description
 * Defines the Mongoose schema, persisted fields, indexes, and model hooks
 * for courses within an organization.
 *
 * Courses are created from approved trainer assignments. Each course retains
 * its trainer, trainer profile, assignment, and training requirement references
 * to preserve ownership and traceability across the training lifecycle.
 */

import mongoose from "mongoose";

import { installBusinessEventHooks } from "../notifications/events/businessEventHooks.js";

const { Schema, model, models } = mongoose;

/**
 * Mongoose schema for organization-scoped training courses.
 *
 * A course represents a training delivery instance associated with an approved
 * trainer assignment and its originating training requirement.
 *
 * Enrollment policy revisions support optimistic concurrency. The internal
 * enrollmentRevision field is excluded from normal query results because it
 * is used for concurrency coordination rather than application responses.
 *
 * @name courseSchema
 */
const courseSchema = new Schema(
    {
        /**
         * Organization that owns the course.
         * All course access and queries must remain tenant-scoped.
         */
        org: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            required: true
        },

        /** Display title of the course. */
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 3,
            maxlength: 200
        },

        /**
         * Indicates whether the course curriculum feature is enabled.
         * This is separate from requiresCurriculum, which represents
         * whether a curriculum is mandatory for the course.
         */
        curriculumEnabled: {
            type: Boolean,
            default: false
        },

        /** Whether course completion requires a curriculum. */
        requiresCurriculum: {
            type: Boolean,
            default: true
        },

        /** Optional course classification. */
        category: {
            type: String,
            trim: true,
            maxlength: 100,
            default: ""
        },

        /** Intended learning objectives for the course. */
        objectives: [
            {
                type: String,
                maxlength: 500
            }
        ],

        /** Expected learning outcomes for participating trainees. */
        learningOutcomes: [
            {
                type: String,
                maxlength: 500
            }
        ],

        /**
         * Maximum number of occupied enrollment seats.
         * A null value represents unlimited capacity.
         */
        capacity: {
            type: Number,
            min: 1,
            max: 100000,
            default: null
        },

        /** Controls whether new enrollments are accepted. */
        enrollmentOpen: {
            type: Boolean,
            default: true
        },

        /** Controls whether enrollment is open, request-based, or invitation-only. */
        enrollmentMode: {
            type: String,
            enum: ["open", "approval_required", "invitation_only"],
            default: "open"
        },

        /**
         * Public enrollment policy revision.
         *
         * Clients submit the revision they last retrieved. The service compares
         * it with the persisted value to reject stale policy updates.
         */
        enrollmentPolicyRevision: {
            type: Number,
            min: 0,
            default: 0
        },

        /**
         * Internal write counter used by enrollment policy transactions
         * to coordinate concurrent updates to the same course document.
         *
         * select:false prevents this internal field from being returned by
         * ordinary queries unless explicitly requested.
         */
        enrollmentRevision: {
            type: Number,
            min: 0,
            select: false
        },

        /** Detailed course description. */
        description: {
            type: String,
            trim: true,
            maxlength: 3000
        },

        /** User responsible for delivering the course. */
        trainer: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        /** Trainer profile used during trainer approval and assignment. */
        trainerProfile: {
            type: Schema.Types.ObjectId,
            ref: "TrainerProfile",
            required: true
        },

        /**
         * Approved trainer assignment from which this course originated.
         * A unique index below ensures one course per assignment.
         */
        trainerAssignment: {
            type: Schema.Types.ObjectId,
            ref: "TrainerAssignment",
            required: true
        },

        /** Training requirement fulfilled by this course. */
        requirement: {
            type: Schema.Types.ObjectId,
            ref: "TrainingRequirement",
            required: true
        },

        /** Scheduled course start date and time. */
        startDate: {
            type: Date,
            required: true
        },

        /** Scheduled course end date and time. */
        endDate: {
            type: Date,
            required: true
        },

        /**
         * Course lifecycle state.
         *
         * draft      - Course is being prepared.
         * published  - Course is available for enrollment.
         * ongoing    - Training delivery has started.
         * completed  - Training delivery has finished.
         * cancelled  - Course was cancelled.
         * archived   - Course is retained but no longer active.
         */
        status: {
            type: String,
            enum: [
                "draft",
                "published",
                "ongoing",
                "completed",
                "cancelled",
                "archived"
            ],
            default: "draft",
            required: true
        },

        /**
         * Lifecycle state captured when the course was archived. Restoring
         * returns only to this state, so an archived course cannot silently
         * become available for enrollment again.
         */
        archivedFromStatus: {
            type: String,
            enum: ["completed", "cancelled"],
            default: null
        },

        /** User who originally created the course record. */
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        // Maintain createdAt and updatedAt automatically.
        timestamps: true,

        // Disable Mongoose's generic __v field; domain-specific revisions
        // are maintained explicitly where optimistic concurrency is required.
        versionKey: false
    }
);

/**
 * Validates the chronological order of course dates.
 *
 * This document-level validation prevents a course from being saved with
 * an end date earlier than its start date.
 *
 * @name validateCourseDates
 * @this {mongoose.Document}
 * @returns {void}
 */
courseSchema.pre("validate", function validateCourseDates() {
    if (this.startDate && this.endDate && this.endDate < this.startDate) {
        this.invalidate(
            "endDate",
            "Course end date cannot be earlier than its start date."
        );
    }
});

/**
 * Enforces one course per trainer assignment.
 *
 * This unique index provides a database-level safeguard against creating
 * multiple courses from the same approved assignment.
 */
courseSchema.index(
    { trainerAssignment: 1 },
    {
        unique: true,
        name: "course_trainer_assignment_unique"
    }
);

/**
 * Supports organization course listings filtered by lifecycle status
 * and ordered or filtered by course start date.
 */
courseSchema.index(
    { org: 1, status: 1, startDate: 1 },
    {
        name: "course_org_status_start"
    }
);

/**
 * Supports retrieving courses assigned to a particular trainer
 * within an organization and lifecycle status.
 */
courseSchema.index(
    { org: 1, trainer: 1, status: 1 },
    {
        name: "course_org_trainer_status"
    }
);

/**
 * Supports cross-organization status and start-date queries.
 * Retained as defined in the existing schema.
 */
courseSchema.index({ status: 1, startDate: 1 });

/**
 * Supports cross-organization status and end-date queries.
 * Retained as defined in the existing schema.
 */
courseSchema.index({ status: 1, endDate: 1 });

/**
 * Installs business-event notification hooks for course changes.
 *
 * The hook configuration:
 * - Identifies course events under the courses category.
 * - Targets the assigned trainer as the notification recipient.
 * - Uses the course workspace as the notification destination.
 * - Watches startDate and endDate for relevant schedule-change events.
 *
 * Keeping notification event detection at the schema level allows supported
 * course persistence operations to share the same business-event behavior.
 */
installBusinessEventHooks(courseSchema, {
    domain: "course",
    recipient: "trainer",
    category: "courses",
    title: "Course",
    path: "/workspace/courses",
    watch: ["startDate", "endDate"]
});

/**
 * Reuse the already-registered model when this module is imported more than
 * once, preventing Mongoose's OverwriteModelError during development or
 * module reloads.
 *
 * @type {mongoose.Model}
 */
const Course = models.Course || model("Course", courseSchema);

export default Course;
