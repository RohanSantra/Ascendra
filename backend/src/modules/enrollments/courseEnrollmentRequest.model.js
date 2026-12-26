/**
 * @file courseEnrollmentRequest.model.js
 * @module enrollments/courseEnrollmentRequest.model.js
 * @description Stores auditable learner requests for approval-required courses.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

const courseEnrollmentRequestSchema = new Schema(
    {
        org: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
            immutable: true
        },
        course: {
            type: Schema.Types.ObjectId,
            ref: "Course",
            required: true,
            immutable: true
        },
        trainee: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        status: {
            type: String,
            enum: ["pending", "approved", "rejected", "resolved", "cancelled"],
            default: "pending",
            required: true
        },
        decidedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        decidedAt: {
            type: Date,
            default: null
        },
        decisionReason: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null
        }
    },
    { timestamps: true, versionKey: false }
);

courseEnrollmentRequestSchema.index(
    { org: 1, course: 1, trainee: 1 },
    {
        unique: true,
        partialFilterExpression: { status: "pending" },
        name: "one_pending_course_enrollment_request"
    }
);
courseEnrollmentRequestSchema.index({
    org: 1,
    course: 1,
    status: 1,
    createdAt: -1
});
courseEnrollmentRequestSchema.index({
    org: 1,
    trainee: 1,
    status: 1,
    createdAt: -1
});

const CourseEnrollmentRequest =
    models.CourseEnrollmentRequest ||
    model("CourseEnrollmentRequest", courseEnrollmentRequestSchema);

export default CourseEnrollmentRequest;
