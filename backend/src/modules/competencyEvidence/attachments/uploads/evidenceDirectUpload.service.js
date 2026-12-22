/**
 * @file evidenceDirectUpload.service.js
 * Evidence Attachment Direct Upload
 *
 * Implements the direct-to-Cloudinary upload workflow for competency
 * evidence attachments.
 *
 * Responsibilities:
 * - Persist short-lived evidence upload intents using the dedicated model.
 * - Validate requested file metadata before issuing upload authorization.
 * - Generate signed Cloudinary upload parameters.
 * - Bind each upload intent to its organization, user, and evidence record.
 * - Verify the uploaded asset's ownership and provider metadata.
 * - Download the uploaded bytes temporarily for server-side validation.
 * - Verify file signatures and calculate SHA-256 checksums.
 * - Return normalized attachment metadata for evidence registration.
 *
 * Upload architecture:
 *
 * Browser
 *   |
 *   | 1. Request upload authorization
 *   v
 * Backend
 *   |
 *   | 2. Validate metadata and persist upload intent
 *   | 3. Generate signed Cloudinary parameters
 *   v
 * Browser
 *   |
 *   | 4. Upload directly to Cloudinary
 *   v
 * Cloudinary
 *   |
 *   | 5. Return uploaded asset identifier
 *   v
 * Browser
 *   |
 *   | 6. Request upload confirmation
 *   v
 * Backend
 *   |
 *   | 7. Verify intent and Cloudinary asset
 *   | 8. Download and validate actual file bytes
 *   | 9. Return trusted attachment metadata
 *   v
 * Evidence registration workflow
 *
 * Security boundaries:
 * - Upload authorization is scoped to organization, user, and evidence.
 * - Upload signatures are generated server-side.
 * - The Cloudinary API secret is never returned to the browser.
 * - Upload intents expire after 15 minutes.
 * - Provider metadata alone is not considered sufficient file validation.
 * - Actual uploaded bytes are checked using the shared evidence validator.
 *
 * @module competencyEvidence/attachments/uploads/evidenceDirectUpload.service.js
 * @description Implements signed direct uploads and server-side verification
 * for competency evidence attachments.
 */

import path from "node:path";

import { randomUUID } from "node:crypto";

import { v2 as cloudinary } from "cloudinary";

import AppError from "../../../../core/errors/AppError.js";

import {
    configureEvidenceStorage,
    validateEvidenceFile,
    MAX_EVIDENCE_FILE_SIZE
} from "../evidenceAttachment.storage.js";

import { EvidenceUploadIntent } from "./evidenceUploadIntent.model.js";

/**
 * Create a standardized upload-intent error.
 *
 * Centralizes error construction so all upload authorization and
 * verification failures use consistent application error responses.
 *
 * @param {string} message - User-facing error message.
 * @param {string} [code="UPLOAD_INTENT_INVALID"] - Application error code.
 * @param {number} [status=409] - HTTP response status.
 * @returns {AppError} Configured application error.
 */
const fail = (message, code = "UPLOAD_INTENT_INVALID", status = 409) =>
    new AppError(message, status, code);

/**
 * Supported direct-upload extensions and their expected MIME types.
 *
 * This mapping is used during upload-intent creation to reject unsupported
 * file metadata before issuing a Cloudinary upload signature.
 *
 * Actual file content is validated separately during confirmation.
 *
 * @type {Object<string, string>}
 */
const extensions = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg"
};

/**
 * Initiate a signed direct upload for a competency evidence attachment.
 *
 * Workflow:
 * 1. Extract and validate the requested file extension.
 * 2. Match the extension against the expected MIME type.
 * 3. Validate the requested file size.
 * 4. Configure Cloudinary.
 * 5. Generate a tenant-scoped storage path and random asset identifier.
 * 6. Persist a short-lived upload intent.
 * 7. Generate a Cloudinary API signature.
 * 8. Return the upload configuration required by the browser.
 *
 * The browser receives the Cloudinary cloud name, API key, signature,
 * timestamp, and upload parameters. It never receives the API secret.
 *
 * The backend does not receive the binary file during this operation.
 *
 * @param {Object} options - Upload authorization options.
 * @param {string} options.orgId - Owning organization identifier.
 * @param {string} options.userId - User authorized to upload.
 * @param {string} options.evidenceId - Target competency evidence identifier.
 * @param {string} options.originalName - Original filename.
 * @param {string} options.mimeType - Expected MIME type.
 * @param {number} options.size - Expected file size in bytes.
 * @returns {Promise<Object>} Signed Cloudinary upload configuration.
 * @throws {AppError} When file metadata or storage configuration is invalid.
 */
export async function initiateEvidenceDirectUpload({
    orgId,
    userId,
    evidenceId,
    originalName,
    mimeType,
    size
}) {
    const extension = path.extname(originalName).toLowerCase();

    /*
     * Validate metadata before creating an upload intent.
     *
     * This is an early rejection check, not proof that the actual
     * uploaded file contains valid content.
     */
    if (
        extensions[extension] !== mimeType ||
        !Number.isInteger(size) ||
        size < 1 ||
        size > MAX_EVIDENCE_FILE_SIZE
    ) {
        throw fail(
            "Choose a PDF, PNG or JPEG file up to 10 MB.",
            "INVALID_EVIDENCE_FILE",
            400
        );
    }

    configureEvidenceStorage();

    /*
     * Scope the Cloudinary asset path to the owning organization
     * and evidence record.
     */
    const assetFolder = `ascendra/evidence/${orgId}/${evidenceId}`;

    /*
     * Generate a unique asset identifier so upload intents cannot
     * accidentally overwrite an existing attachment.
     */
    const publicId = `${assetFolder}/${randomUUID()}${extension}`;

    const timestamp = Math.floor(Date.now() / 1000);

    /*
     * These parameters are included in the Cloudinary signature.
     *
     * The browser must submit matching values when performing the
     * signed upload.
     */
    const signed = {
        asset_folder: assetFolder,
        public_id: publicId,
        timestamp,
        type: "authenticated",
        overwrite: false,
        unique_filename: false
    };

    /*
     * Persist authorization before returning the signature.
     *
     * The 15-minute expiration is checked during confirmation.
     * The TTL index later removes expired intent documents.
     */
    await EvidenceUploadIntent.create({
        org: orgId,
        user: userId,
        evidence: evidenceId,
        publicId,
        originalName,
        mimeType,
        size,
        expiresAt: new Date(Date.now() + 900000)
    });

    return {
        cloudName: process.env.CLOUDINARY_CLOUD_NAME,
        apiKey: process.env.CLOUDINARY_API_KEY,

        /*
         * Only the signature is returned.
         * CLOUDINARY_API_SECRET remains exclusively on the backend.
         */
        signature: cloudinary.utils.api_sign_request(
            signed,
            process.env.CLOUDINARY_API_SECRET
        ),

        timestamp,
        assetFolder,
        publicId,

        resourceType: "raw",
        deliveryType: "authenticated",

        maxFileSize: MAX_EVIDENCE_FILE_SIZE
    };
}

/**
 * Verify a completed direct upload and construct trusted attachment metadata.
 *
 * The browser supplies the upload intent's identifying information and
 * the Cloudinary asset identifier after completing the direct upload.
 *
 * Verification stages:
 *
 * 1. Locate the unexpired upload intent using its organization, user,
 *    evidence, and public identifier.
 * 2. Compare the submitted metadata against the persisted intent.
 * 3. Handle an already-consumed intent idempotently when the corresponding
 *    attachment is already registered.
 * 4. Retrieve the asset from Cloudinary using authenticated access.
 * 5. Verify its public identifier, resource type, delivery type,
 *    byte count, asset folder, and provider asset identifier.
 * 6. Generate a short-lived private download URL.
 * 7. Download the actual file bytes with a timeout.
 * 8. Enforce the configured maximum size while reading the response.
 * 9. Verify the downloaded byte count.
 * 10. Validate the file signature and calculate its SHA-256 checksum.
 *
 * This function does not consume the upload intent.
 * Consumption and attachment registration are performed by the calling
 * route inside its database transaction.
 *
 * @param {Object} options - Upload confirmation information.
 * @param {string} options.orgId - Owning organization identifier.
 * @param {string} options.userId - User who initiated the upload.
 * @param {string} options.evidenceId - Target evidence identifier.
 * @param {string} options.publicId - Cloudinary asset identifier.
 * @param {string} options.resourceType - Expected Cloudinary resource type.
 * @param {string} options.originalName - Original filename.
 * @param {string} options.mimeType - Expected MIME type.
 * @param {number} options.size - Expected file size.
 * @param {Object|null} existingFile - Currently registered attachment, if any.
 * @returns {Promise<{intent: Object, file: Object}>} Verified upload intent
 * and normalized attachment metadata.
 * @throws {AppError} When the intent, provider asset, or actual file bytes
 * fail verification.
 */
export async function verifyEvidenceDirectUpload(
    {
        orgId,
        userId,
        evidenceId,
        publicId,
        resourceType,
        originalName,
        mimeType,
        size
    },
    existingFile
) {
    /*
     * The complete ownership tuple is used when locating an upload intent.
     *
     * Knowing a public identifier alone must not authorize access to
     * another user's or another organization's upload.
     */
    const intent = await EvidenceUploadIntent.findOne({
        org: orgId,
        user: userId,
        evidence: evidenceId,
        publicId,
        expiresAt: {
            $gt: new Date()
        }
    }).lean();

    /*
     * Ensure the confirmation request matches the exact metadata
     * that was authorized when the upload intent was created.
     */
    if (
        !intent ||
        resourceType !== "raw" ||
        intent.originalName !== originalName ||
        intent.mimeType !== mimeType ||
        intent.size !== size
    ) {
        throw fail(
            "The upload is expired or does not match this evidence document."
        );
    }

    /*
     * A consumed intent can be safely confirmed again only when the
     * exact same attachment is already registered.
     *
     * This supports retrying a confirmation request after a successful
     * registration when the client did not receive the original response.
     */
    if (intent.status === "consumed" && existingFile?.storageKey === publicId) {
        return {
            intent,
            file: existingFile
        };
    }

    /*
     * A pending intent cannot be reused when an attachment is already
     * registered, and consumed intents cannot authorize a different file.
     */
    if (intent.status !== "pending" || existingFile) {
        throw fail(
            "An attachment is already registered.",
            "EVIDENCE_ATTACHMENT_EXISTS"
        );
    }

    configureEvidenceStorage();

    let resource;
    let bytes;

    try {
        /*
         * Retrieve the provider asset through the authenticated Cloudinary
         * API rather than trusting metadata supplied by the browser.
         */
        resource = await cloudinary.api.resource(publicId, {
            resource_type: "raw",
            type: "authenticated"
        });

        /*
         * Verify that the provider asset matches the upload intent.
         *
         * The asset folder and public identifier must belong to the
         * expected organization/evidence storage namespace.
         */
        if (
            resource.public_id !== publicId ||
            resource.resource_type !== "raw" ||
            resource.type !== "authenticated" ||
            resource.bytes !== size ||
            resource.asset_folder !==
                `ascendra/evidence/${orgId}/${evidenceId}` ||
            !resource.asset_id
        ) {
            throw fail(
                "Uploaded evidence ownership could not be verified.",
                "UPLOAD_VERIFICATION_FAILED",
                400
            );
        }

        /*
         * Generate a short-lived authenticated download URL.
         *
         * The backend downloads the file to inspect the actual bytes.
         * This URL is not returned to the browser.
         */
        const url = cloudinary.utils.private_download_url(publicId, undefined, {
            resource_type: "raw",
            type: "authenticated",
            expires_at: Math.floor(Date.now() / 1000) + 60
        });

        const response = await fetch(url, {
            signal: AbortSignal.timeout(20000)
        });

        if (!response.ok || !response.body) {
            throw new Error("Provider download failed");
        }

        /*
         * Read the response incrementally.
         *
         * This avoids accepting an unexpectedly large provider response
         * and enforces the maximum authorized file size during download.
         */
        const chunks = [];
        let total = 0;

        for await (const chunk of response.body) {
            total += chunk.length;

            if (total > MAX_EVIDENCE_FILE_SIZE || total > size) {
                throw fail(
                    "Uploaded evidence exceeds the authorized size.",
                    "INVALID_EVIDENCE_FILE",
                    400
                );
            }

            chunks.push(chunk);
        }

        bytes = Buffer.concat(chunks);
    } catch (error) {
        /*
         * Preserve application errors raised by our verification checks.
         *
         * Provider API failures, network failures, timeouts, and other
         * unexpected errors are converted into a consistent storage error.
         */
        if (error instanceof AppError) {
            throw error;
        }

        throw fail(
            "The storage provider could not verify this file. Retry confirmation.",
            "EVIDENCE_STORAGE_UNAVAILABLE",
            502
        );
    }

    /*
     * Confirm that the downloaded file contains exactly the number
     * of bytes authorized by the original upload intent.
     */
    if (bytes.length !== size) {
        throw fail(
            "Uploaded evidence size does not match.",
            "INVALID_EVIDENCE_FILE",
            400
        );
    }

    /*
     * Reuse the shared storage validator so direct uploads and
     * server-mediated uploads enforce the same file contract.
     *
     * This validates the extension, MIME type, size, and file signature,
     * then calculates a SHA-256 checksum from the actual downloaded bytes.
     */
    const { checksum } = validateEvidenceFile({
        originalname: originalName,
        mimetype: mimeType,
        buffer: bytes
    });

    /*
     * Return normalized metadata.
     *
     * The calling route is responsible for atomically registering this
     * metadata on the evidence record and consuming the upload intent.
     */
    return {
        intent,

        file: {
            originalName: path.basename(originalName),

            storageProvider: "cloudinary",
            storageKey: publicId,

            mimeType,
            size,

            checksum,

            uploadedAt: new Date(),
            verifiedUpload: true
        }
    };
}
