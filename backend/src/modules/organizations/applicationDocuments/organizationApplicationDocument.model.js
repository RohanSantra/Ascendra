/**
 * @file organizationApplicationDocument.model.js
 * @description Defines the Mongoose schema and model for supporting
 * documents submitted with organization applications.
 *
 * Document ownership is maintained through the
 * Organization.supportingDocuments reference. This model intentionally
 * does not duplicate organization or applicant ownership fields.
 *
 * @module organizations/applicationDocuments/organizationApplicationDocument.model.js
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Defines the persisted structure and validation rules for an
 * organization application supporting document.
 *
 * The document stores metadata and a private storage reference.
 * Actual file delivery is handled by the shared private-file service.
 */
const documentSchema = new Schema(
    {
        /** Original filename supplied for the uploaded document. */
        originalName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255
        },

        /** User-facing title displayed in the application document list. */
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120
        },

        /**
         * Internal storage reference used by the private-file delivery
         * service. This is not intended to be exposed directly to clients.
         */
        storageKey: {
            type: String,
            required: true,
            trim: true
        },

        /** Cloudinary resource type used for private file retrieval. */
        resourceType: {
            type: String,
            enum: ["raw", "image"],
            required: true
        },

        /** Declared MIME type retained for document metadata and validation. */
        mimeType: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },

        /** Uploaded file size in bytes, limited to 20 MB. */
        size: {
            type: Number,
            required: true,
            min: 1,
            max: 20 * 1024 * 1024
        },

        /** Timestamp indicating when the document was uploaded. */
        uploadedAt: {
            type: Date,
            required: true,
            default: Date.now
        }
    },
    {
        // Each supporting document has its own identifier so the
        // organization application can reference it independently.
        _id: true,

        // Document metadata does not require Mongoose version tracking.
        versionKey: false
    }
);

/**
 * Reuses the registered model during development reloads and prevents
 * OverwriteModelError when the module is evaluated more than once.
 */
const OrganizationApplicationDocument =
    models.OrganizationApplicationDocument ||
    model("OrganizationApplicationDocument", documentSchema);

export default OrganizationApplicationDocument;

/**
 * Backward-compatible named export.
 *
 * Existing services importing OrganizationApplicationUploadIntent from
 * this module continue to work after the upload intent model is separated.
 */
export { default as OrganizationApplicationUploadIntent } from "./organizationApplicationUploadIntent.model.js";
