/**
 * @file professionalDocument.validation.js
 * @description Defines request validation schemas for professional
 * document and profile-image upload operations.
 *
 * Responsibilities:
 * - Validate upload metadata before creating upload intents.
 * - Validate confirmation payloads against the upload-intent contract.
 * - Validate document identifiers used by personal document routes.
 *
 * Security:
 * - Upload confirmation resolves a persisted intent owned by the caller.
 * - File metadata is validated again by the upload service against
 *   the persisted intent and the Cloudinary resource.
 * - These schemas do not establish ownership or authorization.
 *
 * @module users/professionalDocuments/professionalDocument.validation.js
 */

import { z } from "zod";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
const MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024;

const documentType = z.enum(["resume", "identity", "certificate", "other"]);

const documentMimeType = z.enum([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png"
]);

const profileImageMimeType = z.enum(["image/jpeg", "image/png", "image/webp"]);

const intentId = z
    .string()
    .regex(OBJECT_ID_PATTERN, "A valid upload intent identifier is required.");

const originalName = z.string().trim().min(1).max(255);

const fileSize = (maximum) => z.number().int().positive().max(maximum);

/**
 * Validates metadata for initiating a professional-document upload.
 */
export const initiateProfessionalDocumentUploadSchema = z
    .object({
        body: z
            .object({
                type: documentType,
                title: z.string().trim().min(1).max(200),
                originalName,
                mimeType: documentMimeType,
                size: fileSize(MAX_DOCUMENT_SIZE)
            })
            .strict()
    })
    .strict();

/**
 * Validates metadata for confirming a professional-document upload.
 *
 * A supplied intentId must match the unique server-issued publicId.
 * Older clients can identify the same persisted intent by publicId alone.
 */
export const confirmProfessionalDocumentUploadSchema = z
    .object({
        body: z
            .object({
                intentId: intentId.optional(),
                publicId: z.string().trim().min(1).max(255),
                resourceType: z.enum(["raw", "image"]),
                type: documentType,
                title: z.string().trim().min(1).max(200),
                originalName,
                mimeType: documentMimeType,
                size: fileSize(MAX_DOCUMENT_SIZE)
            })
            .strict()
    })
    .strict();

/**
 * Validates metadata for initiating a profile-image upload.
 */
export const initiateProfileImageUploadSchema = z
    .object({
        body: z
            .object({
                originalName,
                mimeType: profileImageMimeType,
                size: fileSize(MAX_PROFILE_IMAGE_SIZE)
            })
            .strict()
    })
    .strict();

/**
 * Validates metadata for confirming a profile-image upload.
 */
export const confirmProfileImageUploadSchema = z
    .object({
        body: z
            .object({
                intentId: intentId.optional(),
                publicId: z.string().trim().min(1).max(255),
                originalName,
                mimeType: profileImageMimeType,
                size: fileSize(MAX_PROFILE_IMAGE_SIZE)
            })
            .strict()
    })
    .strict();

/**
 * Validates a professional document route parameter.
 */
export const professionalDocumentIdParamsSchema = z
    .object({
        params: z
            .object({
                documentId: z
                    .string()
                    .regex(
                        OBJECT_ID_PATTERN,
                        "A valid professional document identifier is required."
                    )
            })
            .strict()
    })
    .strict();
