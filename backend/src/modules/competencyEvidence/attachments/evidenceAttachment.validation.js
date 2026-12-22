/**
 * @file evidenceAttachment.validation.js
 * Evidence Attachment Validation
 *
 * Defines request validation schemas for competency evidence attachments.
 *
 * Responsibilities:
 * - Validate evidence identifiers.
 * - Validate uploaded file metadata.
 * - Validate direct-upload confirmation details.
 * - Restrict accepted MIME types and upload resource types.
 *
 * File content validation remains the responsibility of the storage
 * layer. These schemas validate client-supplied metadata only.
 *
 * @module competencyEvidence/attachments/evidenceAttachment.validation.js
 * @description Evidence Attachment Validation Defines request validation schemas for competency evidence attachments.
 */

import { z } from "zod";

import { MAX_EVIDENCE_FILE_SIZE } from "./evidenceAttachment.storage.js";

import { evidenceIdParamsSchema } from "../submissions/competencyEvidence.validation.js";

/**
 * Shared evidence file metadata schema.
 *
 * The accepted MIME types match the supported evidence attachment formats.
 *
 * @type {z.ZodObject}
 */
export const evidenceFileMetadataSchema = z
    .object({
        originalName: z.string().trim().min(1).max(255),

        mimeType: z.enum(["application/pdf", "image/png", "image/jpeg"]),

        size: z.number().int().min(1).max(MAX_EVIDENCE_FILE_SIZE)
    })
    .strict();

/**
 * Direct-upload initiation request schema.
 *
 * Combines the evidence identifier with the metadata required to
 * authorize a direct upload.
 *
 * @type {z.ZodObject}
 */
export const initiateEvidenceUploadSchema = evidenceIdParamsSchema.extend({
    body: evidenceFileMetadataSchema
});

/**
 * Direct-upload confirmation request schema.
 *
 * Requires the Cloudinary public identifier and raw resource type
 * alongside the original file metadata.
 *
 * The server independently verifies the uploaded asset against the
 * previously created upload intent.
 *
 * @type {z.ZodObject}
 */
export const confirmEvidenceUploadSchema = evidenceIdParamsSchema.extend({
    body: evidenceFileMetadataSchema
        .extend({
            publicId: z.string().min(1).max(500),

            resourceType: z.literal("raw")
        })
        .strict()
});

/**
 * Evidence attachment route parameter schema.
 *
 * Reuses the canonical evidence identifier validation schema.
 *
 * @type {z.ZodObject}
 */
export const evidenceAttachmentParamsSchema = evidenceIdParamsSchema;
