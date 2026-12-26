/**
 * @file courseEnrollmentInvitation.model.js
 * @module enrollments/courseEnrollmentInvitation.model.js
 * @description Stores organization-issued invitations to invitation-only courses.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

const courseEnrollmentInvitationSchema = new Schema(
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
        invitedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        status: {
            type: String,
            enum: [
                "pending",
                "accepted",
                "declined",
                "revoked",
                "resolved",
                "cancelled"
            ],
            default: "pending",
            required: true
        },
        respondedAt: {
            type: Date,
            default: null
        },
        resolvedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        resolutionReason: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null
        }
    },
    { timestamps: true, versionKey: false }
);

courseEnrollmentInvitationSchema.index(
    { org: 1, course: 1, trainee: 1 },
    {
        unique: true,
        partialFilterExpression: { status: "pending" },
        name: "one_pending_course_enrollment_invitation"
    }
);
courseEnrollmentInvitationSchema.index({
    org: 1,
    course: 1,
    status: 1,
    createdAt: -1
});
courseEnrollmentInvitationSchema.index({
    org: 1,
    trainee: 1,
    status: 1,
    createdAt: -1
});

const CourseEnrollmentInvitation =
    models.CourseEnrollmentInvitation ||
    model("CourseEnrollmentInvitation", courseEnrollmentInvitationSchema);

export default CourseEnrollmentInvitation;
