/**
 * @file certificate.model.js
 * Certificate Model
 *
 * Defines the persisted certificate document, including its ownership,
 * issuance snapshot, verification identity, and revocation information.
 *
 * Responsibilities:
 * - Store issued course-completion certificates.
 * - Preserve recipient and course details as they existed at issuance.
 * - Provide globally unique certificate numbers and verification references.
 * - Track certificate issuance and revocation.
 * - Enforce one certificate per trainee per course within an organization.
 *
 * Design decisions:
 * - Ownership and issuance snapshot fields are immutable.
 * - Recipient and course names are stored as snapshots rather than relying
 *   on populated references, preserving historical certificate details.
 * - Certificate status is mutable to support revocation.
 * - Revocation metadata records who revoked a certificate and why.
 *
 * Important:
 * Mongoose immutable fields provide application-level protection through
 * normal Mongoose operations. They do not replace authorization checks or
 * database-level controls for privileged raw database operations.
 *
 * @module certifications/certificate.model.js
 * @description Defines the Certificate Mongoose schema and indexes.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Certificate persistence schema.
 *
 * Each document represents a certificate issued to a trainee for
 * completing a particular course and curriculum version.
 *
 * The issuance snapshot fields preserve the certificate's original
 * displayed information even if the referenced user's name, course title,
 * or organization name changes later.
 *
 * @type {mongoose.Schema}
 */
const schema = new Schema(
    {
        /**
         * Organization that owns the certificate.
         *
         * Immutable tenant ownership prevents the certificate from being
         * reassigned to another organization through normal Mongoose writes.
         */
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Course for which the certificate was issued.
         */
        course: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Trainee who earned the certificate.
         */
        trainee: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Curriculum version associated with the completed course.
         *
         * Retaining the version makes the certificate traceable to the
         * curriculum requirements used when completion was established.
         */
        curriculumVersion: {
            type: Number,
            required: true,
            immutable: true
        },

        /**
         * Human-readable certificate number.
         *
         * The unique constraint prevents duplicate certificate numbers
         * across the collection.
         */
        number: {
            type: String,
            required: true,
            unique: true,
            immutable: true
        },

        /**
         * Identifier of the certificate template used at issuance.
         *
         * Keeping this value allows the rendering system to identify the
         * template associated with the issued certificate.
         */
        templateKey: {
            type: String,
            default: "ascendra-completion-v1",
            immutable: true
        },

        /**
         * Public verification reference.
         *
         * This reference identifies the certificate through the
         * certificate verification workflow.
         */
        verificationRef: {
            type: String,
            required: true,
            unique: true,
            immutable: true
        },

        /**
         * Recipient's legal or registered name at issuance.
         */
        recipientName: {
            type: String,
            required: true,
            immutable: true
        },

        /**
         * Recipient's public display name at issuance.
         *
         * Kept separately from recipientName so the certificate can
         * preserve the intended public-facing identity.
         */
        recipientPublicName: {
            type: String,
            required: true,
            immutable: true
        },

        /**
         * Course title captured at issuance.
         */
        courseTitle: {
            type: String,
            required: true,
            immutable: true
        },

        /**
         * Organization name captured at issuance.
         */
        organizationName: {
            type: String,
            required: true,
            immutable: true
        },

        /**
         * User responsible for issuing the certificate.
         *
         * The reference supports traceability to the issuing account.
         */
        issuedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        /**
         * Original certificate issuance timestamp.
         *
         * The timestamp is immutable so later updates, including revocation,
         * cannot change the original issuance date.
         */
        issuedAt: {
            type: Date,
            default: Date.now,
            immutable: true
        },

        /**
         * Certificate lifecycle status.
         *
         * Revocation changes the certificate's validity without deleting
         * the historical issuance record.
         */
        status: {
            type: String,
            enum: ["issued", "revoked"],
            default: "issued"
        },

        /**
         * Timestamp when the certificate was revoked.
         */
        revokedAt: {
            type: Date,
            default: null
        },

        /**
         * User responsible for revoking the certificate.
         */
        revokedBy: {
            type: Schema.Types.ObjectId,
            default: null
        },

        /**
         * Explanation recorded when the certificate is revoked.
         */
        revocationReason: {
            type: String,
            maxlength: 1000,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/*
 * Unique certificate ownership constraint.
 *
 * A trainee can receive only one certificate for a particular course
 * within an organization.
 *
 * The curriculum version is intentionally not part of this index:
 * issuing a new curriculum version must not automatically create a
 * second certificate for the same trainee and course.
 */
schema.index(
    {
        org: 1,
        course: 1,
        trainee: 1
    },
    {
        unique: true
    }
);

/*
 * Supports retrieving a trainee's certificates within an organization,
 * ordered by their original issuance date.
 */
schema.index({
    org: 1,
    trainee: 1,
    issuedAt: -1
});

/**
 * Certificate model.
 *
 * Reuses an existing model registration to prevent recompilation errors
 * during development reloads and test execution.
 *
 * @type {mongoose.Model}
 */
export default models.Certificate || model("Certificate", schema);
