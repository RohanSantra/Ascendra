/**
 * @file evidenceUploadIntent.model.js
 * @module competencyEvidence/attachments/uploads/evidenceUploadIntent.model.js
 * @description Binds expiring evidence uploads to their organization, owner and expected asset.
 */

import mongoose from "mongoose";

/**
 * Upload intent persistence model.
 *
 * An upload intent represents temporary authorization for one specific
 * evidence attachment upload.
 *
 * The intent binds:
 * - The organization that owns the evidence.
 * - The user authorized to upload the attachment.
 * - The target competency evidence record.
 * - The exact Cloudinary public identifier.
 * - The expected filename, MIME type, and file size.
 * - The upload authorization expiration time.
 *
 * Lifecycle:
 * - pending: Upload authorization has been issued but not consumed.
 * - consumed: The corresponding attachment has been registered.
 *
 * Expiration:
 * MongoDB automatically removes expired documents through a TTL index.
 * TTL deletion is asynchronous, so every authorization lookup must also
 * explicitly check expiresAt.
 *
 * @type {mongoose.Model}
 */
export const EvidenceUploadIntent =
    mongoose.models.EvidenceUploadIntent ||
    mongoose.model(
        "EvidenceUploadIntent",
        new mongoose.Schema(
            {
                org: {
                    type: mongoose.Schema.Types.ObjectId,
                    required: true
                },

                user: {
                    type: mongoose.Schema.Types.ObjectId,
                    required: true
                },

                evidence: {
                    type: mongoose.Schema.Types.ObjectId,
                    required: true
                },

                /*
                 * A unique Cloudinary public identifier prevents two
                 * persisted intents from authorizing the same asset key.
                 */
                publicId: {
                    type: String,
                    required: true,
                    unique: true
                },

                originalName: String,
                mimeType: String,
                size: Number,

                status: {
                    type: String,
                    enum: ["pending", "consumed"],
                    default: "pending"
                },

                expiresAt: {
                    type: Date,
                    required: true
                }
            },
            {
                timestamps: true
            }
        ).index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    );
