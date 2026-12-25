/**
 * @file professionalDocument.model.js
 * @description Defines persistence models for user professional documents
 *              and their Cloudinary upload intents.
 *
 * Responsibilities:
 * - Store user-owned professional document metadata.
 * - Track Cloudinary asset identifiers and resource types.
 * - Prevent duplicate storage assets for the same user.
 * - Represent pending document and profile-image upload operations.
 * - Automatically expire old upload intents through a MongoDB TTL index.
 *
 * Security and data boundaries:
 * - Documents belong to a specific user and cannot be reassigned.
 * - Binary files are stored externally in Cloudinary, not in MongoDB.
 * - Only storage metadata and asset identifiers are persisted here.
 * - Upload intents are temporary authorization records, not proof that an
 *   upload has successfully completed.
 * - Intent expiry and one-time consumption must also be enforced by the
 *   corresponding upload service.
 *
 * Index strategy:
 * - User/type/creation-time index supports document listing by category.
 * - User/storage-key unique index prevents duplicate asset records.
 * - Unique public ID prevents duplicate upload-intent identifiers.
 * - TTL index removes expired upload intents asynchronously.
 *
 * @module users/professionalDocuments/professionalDocument.model.js
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Schema for a persisted user professional document.
 *
 * The document record stores metadata and Cloudinary references only.
 * Actual file bytes are maintained by the external storage provider.
 *
 * @type {mongoose.Schema}
 */
const professionalDocumentSchema = new Schema(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
            index: true
        },

        type: {
            type: String,
            enum: ["resume", "identity", "certificate", "other"],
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

        storageProvider: {
            type: String,
            enum: ["cloudinary"],
            required: true,
            default: "cloudinary"
        },

        storageKey: {
            type: String,
            required: true,
            trim: true
        },

        resourceType: {
            type: String,
            enum: ["raw", "image"],
            required: true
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
            min: 1,
            max: 20 * 1024 * 1024
        },

        assetId: {
            type: String,
            trim: true,
            default: null
        },

        uploadedAt: {
            type: Date,
            required: true,
            default: Date.now
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Supports user document listing filtered by document type and sorted by
 * creation date, newest first.
 */
professionalDocumentSchema.index(
    {
        user: 1,
        type: 1,
        createdAt: -1
    },
    {
        name: "professional_document_user_type"
    }
);

/**
 * Prevents the same Cloudinary storage key from being registered more than
 * once for the same user.
 *
 * This is a compound unique index rather than a globally unique storage-key
 * constraint because the ownership boundary is the user.
 */
professionalDocumentSchema.index(
    {
        user: 1,
        storageKey: 1
    },
    {
        unique: true,
        name: "professional_document_asset_unique"
    }
);

/**
 * Schema for temporary Cloudinary upload authorization records.
 *
 * An intent is created before the browser uploads a file directly to
 * Cloudinary. After successful upload verification, the service consumes
 * the intent and creates the corresponding persistent document record.
 *
 * `kind` distinguishes professional documents, profile images, and
 * organization logos.
 *
 * @type {mongoose.Schema}
 */
const professionalDocumentUploadIntentSchema = new Schema(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        publicId: {
            type: String,
            required: true,
            unique: true
        },

        resourceType: {
            type: String,
            enum: ["raw", "image"],
            required: true
        },

        type: {
            type: String,
            enum: ["resume", "identity", "certificate", "other"],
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

        kind: {
            type: String,
            enum: ["document", "profile_image", "organization_logo"],
            required: true
        },

        status: {
            type: String,
            enum: ["pending", "consumed"],
            default: "pending"
        },

        verifiedAt: {
            type: Date,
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

/**
 * Removes expired upload-intent records asynchronously.
 *
 * TTL cleanup is a storage-maintenance mechanism, not an authorization
 * check. Upload confirmation must independently reject intents whose
 * expiresAt timestamp has passed.
 */
professionalDocumentUploadIntentSchema.index(
    {
        expiresAt: 1
    },
    {
        expireAfterSeconds: 0,
        name: "professional_upload_intent_expiry"
    }
);

/**
 * Persistent professional document model.
 *
 * Reuses an existing compiled model during development reloads to avoid
 * Mongoose OverwriteModelError.
 */
const ProfessionalDocument =
    models.ProfessionalDocument ||
    model("ProfessionalDocument", professionalDocumentSchema);

/**
 * Temporary professional document upload-intent model.
 *
 * The model is exported separately because upload-intent creation and
 * consumption are managed independently from persisted document records.
 */
export const ProfessionalDocumentUploadIntent =
    models.ProfessionalDocumentUploadIntent ||
    model(
        "ProfessionalDocumentUploadIntent",
        professionalDocumentUploadIntentSchema
    );

export default ProfessionalDocument;
