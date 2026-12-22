/**
 * @file organizationApplicationUploadIntent.model.js
 * Organization application upload intent model.
 *
 * Stores a short-lived server-authorized Cloudinary upload intent for
 * supporting documents attached to an organization application.
 *
 * @module organizations/applicationDocuments/organizationApplicationUploadIntent.model.js
 * @description Organization application upload intent model. Stores a short-lived server-authorized Cloudinary upload intent for
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Binds a browser upload to an organization application, applicant,
 * Cloudinary public ID, and declared file metadata.
 */
const organizationApplicationUploadIntentSchema = new Schema(
    {
        organization: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
            index: true
        },
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        publicId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        resourceType: {
            type: String,
            enum: ["raw", "image"],
            required: true
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120
        },
        originalName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255
        },
        mimeType: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },
        size: {
            type: Number,
            required: true,
            min: 1
        },
        status: {
            type: String,
            enum: ["pending", "consumed"],
            default: "pending",
            required: true
        },
        document: {
            type: Schema.Types.ObjectId,
            ref: "OrganizationApplicationDocument",
            default: null
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

organizationApplicationUploadIntentSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

const OrganizationApplicationUploadIntent =
    models.OrganizationApplicationUploadIntent ||
    model(
        "OrganizationApplicationUploadIntent",
        organizationApplicationUploadIntentSchema
    );

export default OrganizationApplicationUploadIntent;
