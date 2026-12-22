/**
 * @file evidenceAttachment.storage.js
 * Evidence Attachment Storage
 *
 * Provides Cloudinary storage integration and secure file-handling
 * utilities for competency evidence attachments.
 *
 * Responsibilities:
 * - Define the maximum supported evidence attachment size.
 * - Validate file extensions and MIME types.
 * - Verify file signatures (magic bytes) instead of trusting client metadata.
 * - Calculate SHA-256 checksums for uploaded files.
 * - Configure the Cloudinary storage provider.
 * - Upload evidence files using authenticated Cloudinary assets.
 * - Validate Cloudinary upload responses.
 * - Delete uploaded assets when registration or upload operations fail.
 * - Generate short-lived private download URLs.
 *
 * Storage security:
 * - Files are stored as authenticated Cloudinary raw resources.
 * - Storage paths are scoped to the organization and evidence record.
 * - Random UUIDs prevent predictable asset-name collisions.
 * - Original filenames are retained only as sanitized metadata.
 * - File access is provided through short-lived authenticated download URLs.
 *
 * File validation:
 * Client-provided filenames and MIME types are not sufficient to establish
 * file validity. The actual file signature is checked against the expected
 * format before an upload is accepted.
 *
 * @module competencyEvidence/attachments/evidenceAttachment.storage.js
 * @description Provides secure storage-provider integration and upload
 * helpers for competency evidence attachments.
 */

import { v2 as cloudinary } from "cloudinary";

import { randomUUID, createHash } from "node:crypto";

import path from "node:path";

import AppError from "../../../core/errors/AppError.js";

/**
 * Maximum permitted evidence attachment size.
 *
 * The limit is 10 MiB and should remain consistent with the Multer
 * upload configuration and evidence metadata validation schema.
 *
 * @type {number}
 */
export const MAX_EVIDENCE_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Supported evidence file formats and their expected file signatures.
 *
 * Each entry defines:
 * - mime: Expected MIME type.
 * - magic: Expected leading bytes of the file.
 *
 * File extensions are used to identify the expected format, but the
 * corresponding file signature must also match.
 *
 * @type {Object<string, {mime: string, magic: Buffer}>}
 */
const formats = {
    ".pdf": {
        mime: "application/pdf",
        magic: Buffer.from("%PDF-")
    },

    ".png": {
        mime: "image/png",
        magic: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    },

    ".jpg": {
        mime: "image/jpeg",
        magic: Buffer.from([255, 216, 255])
    },

    ".jpeg": {
        mime: "image/jpeg",
        magic: Buffer.from([255, 216, 255])
    }
};

/**
 * Validate an uploaded evidence file.
 *
 * Performs the following checks:
 * 1. Extracts and normalizes the file extension.
 * 2. Checks whether the extension is supported.
 * 3. Verifies the client-provided MIME type.
 * 4. Ensures the file content is a Node.js Buffer.
 * 5. Enforces the configured file size limit.
 * 6. Verifies the file's leading signature bytes.
 *
 * A SHA-256 checksum is generated after successful validation.
 * This checksum supports duplicate-upload detection in the attachment
 * registration workflow.
 *
 * Important:
 * Magic-byte validation verifies the expected file signature, but it
 * does not establish that the entire file is structurally valid or safe.
 *
 * @param {Object} file - Multer uploaded file object.
 * @param {string} file.originalname - Original uploaded filename.
 * @param {string} file.mimetype - Client-provided MIME type.
 * @param {Buffer} file.buffer - Uploaded file contents.
 * @returns {{extension: string, checksum: string}} Validated extension
 * and SHA-256 checksum.
 * @throws {AppError} When the file format, MIME type, content, or size
 * is invalid.
 */
export function validateEvidenceFile(file) {
    const extension = path.extname(file?.originalname || "").toLowerCase();

    const format = formats[extension];

    /*
     * Reject files when their extension, MIME type, buffer, size,
     * or leading file signature does not match an allowed format.
     */
    if (
        !format ||
        file.mimetype !== format.mime ||
        !Buffer.isBuffer(file.buffer) ||
        file.buffer.length < format.magic.length ||
        file.buffer.length > MAX_EVIDENCE_FILE_SIZE ||
        !file.buffer.subarray(0, format.magic.length).equals(format.magic)
    ) {
        throw new AppError(
            "Choose a valid PDF, PNG or JPEG file up to 10 MB.",
            400,
            "INVALID_EVIDENCE_FILE"
        );
    }

    /*
     * The checksum identifies the uploaded content independently
     * of the original filename.
     */
    return {
        extension,
        checksum: createHash("sha256").update(file.buffer).digest("hex")
    };
}

/**
 * Configure the Cloudinary storage provider.
 *
 * Reads Cloudinary credentials from environment variables and configures
 * the SDK to use secure HTTPS delivery.
 *
 * Configuration is applied when a storage operation is requested,
 * rather than during module initialization.
 *
 * Required environment variables:
 * - CLOUDINARY_CLOUD_NAME
 * - CLOUDINARY_API_KEY
 * - CLOUDINARY_API_SECRET
 *
 * @returns {void}
 * @throws {AppError} When required Cloudinary credentials are missing.
 */
export function configureEvidenceStorage() {
    const {
        CLOUDINARY_CLOUD_NAME: cloud_name,
        CLOUDINARY_API_KEY: api_key,
        CLOUDINARY_API_SECRET: api_secret
    } = process.env;

    if (!cloud_name || !api_key || !api_secret) {
        throw new AppError(
            "Evidence storage is not configured.",
            503,
            "EVIDENCE_STORAGE_UNAVAILABLE"
        );
    }

    cloudinary.config({
        cloud_name,
        api_key,
        api_secret,
        secure: true
    });
}

/**
 * Upload a competency evidence file to Cloudinary.
 *
 * Upload workflow:
 * 1. Validate the uploaded file.
 * 2. Configure Cloudinary.
 * 3. Generate a tenant-scoped random storage identifier.
 * 4. Upload the file as an authenticated raw resource.
 * 5. Verify the Cloudinary response against the expected upload.
 * 6. Remove the uploaded asset if the provider response is invalid.
 * 7. Return normalized attachment metadata for database registration.
 *
 * The storage path follows:
 *
 * ascendra/evidence/{orgId}/{evidenceId}/{randomUUID}.{extension}
 *
 * The asset is uploaded as an authenticated resource so it cannot
 * be retrieved through an ordinary public Cloudinary delivery URL.
 *
 * The original filename is sanitized and stored as metadata only.
 *
 * @param {Object} options - Upload options.
 * @param {Object} options.file - Validated Multer file object.
 * @param {string} options.orgId - Owning organization identifier.
 * @param {string} options.evidenceId - Evidence record identifier.
 * @returns {Promise<Object>} Normalized attachment metadata.
 * @throws {AppError} When validation, storage configuration, upload,
 * or provider response verification fails.
 */
export async function uploadEvidenceFile({ file, orgId, evidenceId }) {
    const { extension, checksum } = validateEvidenceFile(file);

    configureEvidenceStorage();

    /*
     * The organization and evidence identifiers establish a predictable
     * tenant-scoped prefix, while the random UUID prevents collisions
     * between different attachment uploads.
     */
    const publicId = `ascendra/evidence/${orgId}/${evidenceId}/${randomUUID()}${extension}`;

    let result;

    try {
        /*
         * Stream the in-memory Multer buffer directly to Cloudinary.
         *
         * The application does not create a temporary local file.
         */
        result = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    public_id: publicId,
                    resource_type: "raw",
                    type: "authenticated",

                    overwrite: false,
                    unique_filename: false,
                    use_filename: false,

                    timeout: 60000
                },
                (error, response) => (error ? reject(error) : resolve(response))
            );

            stream.end(file.buffer);
        });
    } catch {
        /*
         * Attempt cleanup in case the provider created an asset before
         * the upload request failed or timed out.
         *
         * Cleanup errors are logged without replacing the original
         * upload failure.
         */
        await deleteEvidenceFile(publicId).catch(() => {
            console.warn("Evidence upload cleanup required:", publicId);
        });

        throw new AppError(
            "Evidence upload failed. Your evidence record is saved; retry the attachment.",
            502,
            "EVIDENCE_STORAGE_UNAVAILABLE"
        );
    }

    /*
     * Verify the provider response before persisting any reference
     * to the uploaded object in the evidence record.
     *
     * The returned asset must match the expected storage identifier,
     * resource type, delivery type, byte count, and contain an asset ID.
     */
    if (
        result?.public_id !== publicId ||
        result.resource_type !== "raw" ||
        result.type !== "authenticated" ||
        result.bytes !== file.buffer.length ||
        !result.asset_id
    ) {
        await deleteEvidenceFile(publicId).catch(() => {
            console.warn("Evidence upload cleanup required:", publicId);
        });

        throw new AppError(
            "Evidence storage returned an invalid asset.",
            502,
            "EVIDENCE_STORAGE_UNAVAILABLE"
        );
    }

    /*
     * Store only normalized metadata required by the application.
     *
     * The actual binary content remains in Cloudinary.
     */
    return {
        /*
         * Strip path components and filename control characters.
         * Attachments are always delivered as downloads rather than
         * being embedded using their original filenames.
         */
        originalName: path
            .basename(file.originalname.replaceAll("\\", "/"))
            // eslint-disable-next-line no-control-regex
            .replace(/[\x00-\x1f\x7f]/g, "")
            .slice(0, 255),

        storageProvider: "cloudinary",
        storageKey: publicId,

        mimeType: file.mimetype,
        size: file.buffer.length,
        checksum,

        uploadedAt: new Date(),
        verifiedUpload: true
    };
}

/**
 * Delete an authenticated evidence asset from Cloudinary.
 *
 * Used for failed-upload cleanup and other attachment lifecycle
 * operations that require removing a stored object.
 *
 * The resource type and delivery type must match the configuration
 * used when the asset was uploaded.
 *
 * @param {string} publicId - Cloudinary public identifier.
 * @returns {Promise<Object>} Cloudinary deletion response.
 * @throws {AppError} When Cloudinary storage is not configured.
 */
export async function deleteEvidenceFile(publicId) {
    configureEvidenceStorage();

    return cloudinary.uploader.destroy(publicId, {
        resource_type: "raw",
        type: "authenticated",
        invalidate: true
    });
}

/**
 * Generate temporary private access information for an evidence file.
 *
 * Before generating a download URL, the stored attachment metadata
 * is checked against the expected organization/evidence storage prefix.
 *
 * The filename must also contain a valid UUID and supported extension.
 * This prevents legacy or malformed storage keys from being used with
 * the current authenticated download contract.
 *
 * Generated URLs expire after five minutes and instruct Cloudinary
 * to deliver the asset as an attachment.
 *
 * @param {Object} file - Stored evidence attachment metadata.
 * @param {string} orgId - Owning organization identifier.
 * @param {string} evidenceId - Evidence record identifier.
 * @returns {{url: string, expiresAt: Date}} Temporary download URL
 * and expiration timestamp.
 * @throws {AppError} When the attachment does not satisfy the current
 * validated storage contract.
 */
export function getEvidenceFileAccess(file, orgId, evidenceId) {
    /*
     * Ensure the stored asset belongs to the expected organization
     * and evidence record before creating a private access URL.
     */
    const prefix = `ascendra/evidence/${orgId}/${evidenceId}/`;

    if (
        !file?.verifiedUpload ||
        file.storageProvider !== "cloudinary" ||
        !file.storageKey?.startsWith(prefix) ||
        !/^[a-f0-9-]{36}\.(pdf|png|jpe?g)$/.test(
            file.storageKey.slice(prefix.length)
        )
    ) {
        throw new AppError(
            "This legacy attachment has no validated access contract.",
            409,
            "EVIDENCE_ATTACHMENT_UNAVAILABLE"
        );
    }

    configureEvidenceStorage();

    /*
     * Use a short-lived URL to reduce the exposure window for
     * private competency evidence documents.
     */
    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    return {
        url: cloudinary.utils.private_download_url(file.storageKey, undefined, {
            resource_type: "raw",
            type: "authenticated",
            expires_at: expiresAt,
            attachment: true
        }),

        expiresAt: new Date(expiresAt * 1000)
    };
}
