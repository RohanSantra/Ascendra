/**
 * @file professionalDocument.storage.service.js
 * @description Provides Cloudinary storage operations for professional
 *              documents and user profile images.
 *
 * Responsibilities:
 * - Configure the Cloudinary SDK using server-side credentials.
 * - Generate category-scoped direct-upload signatures.
 * - Verify uploaded resources against their authorized upload metadata.
 * - Generate short-lived private download URLs.
 *
 * Security boundaries:
 * - Cloudinary credentials and API secrets never leave the server.
 * - Upload signatures authorize only server-generated public identifiers.
 * - Uploaded resources must belong to the expected user-specific asset folder.
 * - Client-provided metadata is compared against the upload intent and
 *   Cloudinary resource metadata.
 * - Private file access uses authenticated Cloudinary delivery.
 * - Organization logos use public delivery because they appear in public
 *   organization identity and discovery views.
 *
 * Important:
 * - This module does not create, consume, or authorize upload intents.
 * - Upload-intent ownership, expiry, and one-time consumption belong to
 *   professionalDocument.upload.service.js.
 *
 * @module users/professionalDocuments/professionalDocument.storage.service.js
 */

import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";
import path from "node:path";

import AppError from "../../../core/errors/AppError.js";

const DOC_MAX = 20 * 1024 * 1024;
const IMAGE_MAX = 5 * 1024 * 1024;

const DOCUMENT_MIME = Object.freeze({
    "application/pdf": {
        extension: ".pdf",
        formats: ["pdf"]
    },
    "application/msword": {
        extension: ".doc",
        formats: ["doc"]
    },
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
        extension: ".docx",
        formats: ["docx"]
    },
    "image/jpeg": {
        extension: ".jpg",
        formats: ["jpg", "jpeg"]
    },
    "image/png": {
        extension: ".png",
        formats: ["png"]
    }
});

const IMAGE_MIME = Object.freeze({
    "image/jpeg": {
        extension: ".jpg",
        formats: ["jpg", "jpeg"]
    },
    "image/png": {
        extension: ".png",
        formats: ["png"]
    },
    "image/webp": {
        extension: ".webp",
        formats: ["webp"]
    }
});

const RAW_UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|doc|docx)$/i;

const IMAGE_UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Creates a standardized application error for storage operations.
 *
 * @param {string} message - Safe error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError}
 */
const storageError = (message, statusCode = 400, code = "VALIDATION_ERROR") =>
    new AppError(message, statusCode, code);

/**
 * Validates and configures the Cloudinary SDK.
 *
 * Credentials are read exclusively from server environment variables.
 *
 * @returns {{cloudName: string, apiKey: string, apiSecret: string}}
 * @throws {AppError} When Cloudinary configuration is incomplete.
 */
export const configureCloudinary = () => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
        throw storageError(
            "Cloudinary storage is not configured.",
            500,
            "INTERNAL_SERVER_ERROR"
        );
    }

    cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true
    });

    return {
        cloudName,
        apiKey,
        apiSecret
    };
};

/**
 * Removes control characters and surrounding whitespace from a document title.
 *
 * @param {unknown} value - Untrusted title.
 * @returns {string} Sanitized title.
 */
export const safeTitle = (value) => {
    if (typeof value !== "string") {
        return "";
    }

    return Array.from(value)
        .filter((character) => {
            const code = character.charCodeAt(0);

            return code >= 32 && code !== 127;
        })
        .join("")
        .trim();
};

/**
 * Validates filename, declared MIME type, and file size before signing.
 *
 * This validates the upload request, not the actual file contents. The
 * resource verification step performs additional checks after upload.
 *
 * @param {string} originalName - Original filename supplied by the client.
 * @param {string} mimeType - Declared MIME type.
 * @param {number} size - Declared file size in bytes.
 * @param {number} maxSize - Maximum permitted file size.
 * @param {Record<string, {extension: string}>} mimeMap - Allowed MIME map.
 * @returns {void}
 * @throws {AppError} When the upload metadata is invalid.
 */
export const validateProfessionalFile = (
    originalName,
    mimeType,
    size,
    maxSize,
    mimeMap
) => {
    if (
        typeof originalName !== "string" ||
        !originalName.trim() ||
        originalName.length > 255
    ) {
        throw storageError("Invalid original filename.");
    }

    const basename = path.basename(originalName);
    const extension = path.extname(basename).toLowerCase();
    const allowedType = mimeMap[mimeType];

    if (
        !allowedType ||
        (extension !== allowedType.extension &&
            !(mimeType === "image/jpeg" && extension === ".jpeg"))
    ) {
        throw storageError(
            "File extension and MIME type do not match.",
            415,
            "INVALID_FILE_TYPE"
        );
    }

    if (!Number.isSafeInteger(size) || size < 1 || size > maxSize) {
        throw storageError(
            "File size is outside the permitted limit.",
            413,
            "FILE_TOO_LARGE"
        );
    }
};

/**
 * Generates a Cloudinary signature for a server-generated asset identifier.
 *
 * The resulting signature is intended for direct browser-to-Cloudinary
 * uploads. The application server does not receive the file binary.
 *
 * @param {object} input - Upload metadata.
 * @param {string} input.userId - Authenticated user identifier.
 * @param {string} input.mimeType - Declared MIME type.
 * @param {"document"|"profile_image"|"organization_logo"} input.kind - Upload category.
 * @returns {object} Cloudinary upload configuration.
 * @throws {AppError} When the upload metadata or storage configuration is invalid.
 */
export const createProfessionalUploadSignature = ({
    userId,
    type,
    title,
    originalName,
    mimeType,
    size,
    kind
}) => {
    const profileImage = kind === "profile_image";
    const organizationLogo = kind === "organization_logo";

    if (kind !== "document" && !profileImage && !organizationLogo) {
        throw storageError("Invalid upload category.");
    }

    if (typeof userId !== "string" || !/^[a-f\d]{24}$/i.test(userId)) {
        throw storageError("Invalid user identifier.");
    }

    const normalizedTitle = safeTitle(
        title ||
            (organizationLogo
                ? "Organization logo"
                : profileImage
                  ? "Profile image"
                  : "")
    );

    if (!normalizedTitle || normalizedTitle.length > 120) {
        throw storageError("A readable document title is required.");
    }

    const imageUpload = profileImage || organizationLogo;
    const mimeMap = imageUpload ? IMAGE_MIME : DOCUMENT_MIME;
    const maxSize = imageUpload ? IMAGE_MAX : DOC_MAX;

    validateProfessionalFile(originalName, mimeType, size, maxSize, mimeMap);

    if (
        !profileImage &&
        !["resume", "identity", "certificate", "other"].includes(type)
    ) {
        throw storageError("Invalid professional document type.");
    }

    const { cloudName, apiKey, apiSecret } = configureCloudinary();

    const resourceType =
        profileImage || mimeType.startsWith("image/") ? "image" : "raw";

    const publicId =
        resourceType === "raw"
            ? `${randomUUID()}${mimeMap[mimeType].extension}`
            : randomUUID();

    const assetFolder = `ascendra/users/${userId}/${
        organizationLogo
            ? "organization-logos"
            : profileImage
              ? "profile-images"
              : "professional-documents"
    }`;

    const timestamp = Math.floor(Date.now() / 1000);
    const deliveryType = organizationLogo ? "upload" : "authenticated";

    const signedParameters = {
        asset_folder: assetFolder,
        public_id: publicId,
        timestamp,
        type: deliveryType,
        overwrite: false,
        unique_filename: false
    };

    const signature = cloudinary.utils.api_sign_request(
        signedParameters,
        apiSecret
    );

    return {
        cloudName,
        apiKey,
        timestamp,
        signature,
        assetFolder,
        publicId,
        resourceType,
        deliveryType,
        maxFileSize: maxSize,
        normalizedTitle,
        normalizedOriginalName: path.basename(originalName)
    };
};

/**
 * Verifies the identity and metadata of an uploaded Cloudinary resource.
 *
 * The expected values must originate from a previously validated upload
 * intent. The function independently retrieves the actual Cloudinary
 * resource rather than trusting the browser's upload response.
 *
 * @param {object} input - Expected resource metadata.
 * @returns {Promise<object>} Verified Cloudinary resource.
 * @throws {AppError} When the resource is missing or does not match its intent.
 */
export const verifyProfessionalCloudinaryResource = async ({
    publicId,
    resourceType,
    userId,
    kind,
    mimeType,
    size
}) => {
    configureCloudinary();

    if (typeof userId !== "string" || !/^[a-f\d]{24}$/i.test(userId)) {
        throw storageError("Invalid user identifier.");
    }

    const profileImage = kind === "profile_image";
    const organizationLogo = kind === "organization_logo";

    if (kind !== "document" && !profileImage && !organizationLogo) {
        throw storageError("Invalid upload category.");
    }

    const imageUpload = profileImage || organizationLogo;
    const mimeMap = imageUpload ? IMAGE_MIME : DOCUMENT_MIME;

    if (!mimeMap[mimeType]) {
        throw storageError(
            "Unsupported uploaded file type.",
            415,
            "INVALID_FILE_TYPE"
        );
    }

    if (resourceType !== "image" && resourceType !== "raw") {
        throw storageError("Invalid Cloudinary resource type.");
    }

    if (
        imageUpload
            ? resourceType !== "image"
            : resourceType !== "image" && resourceType !== "raw"
    ) {
        throw storageError(
            "Cloudinary resource type does not match the upload."
        );
    }

    if (
        resourceType === "raw"
            ? !RAW_UUID_PATTERN.test(publicId)
            : !IMAGE_UUID_PATTERN.test(publicId)
    ) {
        throw storageError("Invalid Cloudinary public identifier.");
    }

    const deliveryType = organizationLogo ? "upload" : "authenticated";
    let resource;

    try {
        resource = await cloudinary.api.resource(publicId, {
            resource_type: resourceType,
            type: deliveryType
        });
    } catch (error) {
        if (error?.http_code === 404) {
            throw storageError(
                "Uploaded file was not found in Cloudinary.",
                404,
                "RESOURCE_NOT_FOUND"
            );
        }

        throw storageError(
            "Unable to verify the uploaded file with Cloudinary.",
            502,
            "EXTERNAL_SERVICE_ERROR"
        );
    }

    const expectedFolder = `ascendra/users/${userId}/${
        organizationLogo
            ? "organization-logos"
            : profileImage
              ? "profile-images"
              : "professional-documents"
    }`;

    if (
        resource.public_id !== publicId ||
        resource.resource_type !== resourceType ||
        resource.type !== deliveryType ||
        resource.asset_folder !== expectedFolder
    ) {
        throw storageError(
            "Cloudinary resource identity or ownership could not be verified."
        );
    }

    if (resource.bytes !== size) {
        throw storageError(
            "Uploaded file size does not match the authorized upload."
        );
    }

    const allowedFormats = mimeMap[mimeType].formats;

    // Raw assets carry their extension in the verified public ID; Cloudinary
    // may omit format for them. Images must provide detected format metadata.
    const actualFormat =
        typeof resource.format === "string"
            ? resource.format.toLowerCase()
            : resourceType === "raw"
              ? path.extname(resource.public_id).slice(1).toLowerCase()
              : null;

    if (!actualFormat || !allowedFormats.includes(actualFormat)) {
        throw storageError(
            "Uploaded file format does not match its declared MIME type.",
            415,
            "INVALID_FILE_TYPE"
        );
    }

    return resource;
};

/**
 * Generates a short-lived authenticated Cloudinary download URL.
 *
 * Raw resources already include their extension in the public ID. Image
 * resources use the original filename extension to select the download format.
 *
 * @param {object} document - Persisted document metadata.
 * @returns {object} Safe document metadata and temporary access URL.
 * @throws {AppError} When document storage metadata is invalid.
 */
export const createPrivateCloudinaryFileAccess = (document) => {
    configureCloudinary();

    if (
        !document ||
        typeof document.storageKey !== "string" ||
        !document.storageKey.includes(":")
    ) {
        throw storageError(
            "Invalid document storage reference.",
            500,
            "INTERNAL_SERVER_ERROR"
        );
    }

    const separatorIndex = document.storageKey.indexOf(":");
    const storedResourceType = document.storageKey.slice(0, separatorIndex);
    const publicId = document.storageKey.slice(separatorIndex + 1);

    const resourceType = document.resourceType || storedResourceType;

    if (
        storedResourceType !== resourceType ||
        !["raw", "image"].includes(resourceType) ||
        !publicId
    ) {
        throw storageError(
            "Invalid document storage reference.",
            500,
            "INTERNAL_SERVER_ERROR"
        );
    }

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const format =
        resourceType === "raw"
            ? ""
            : path
                  .extname(document.originalName || "")
                  .slice(1)
                  .replace(/^jpeg$/i, "jpg");

    const url = cloudinary.utils.private_download_url(publicId, format, {
        resource_type: resourceType,
        type: "authenticated",
        attachment: false,
        expires_at: Math.floor(expiresAt.getTime() / 1000)
    });

    return {
        id: document._id.toString(),
        type: document.type,
        title: document.title,
        originalName: document.originalName,
        mimeType: document.mimeType,
        size: document.size,
        uploadedAt: document.uploadedAt,
        url,
        expiresAt
    };
};

/**
 * Deletes an authenticated Cloudinary asset.
 *
 * This operation must be called outside a MongoDB transaction. Cloudinary
 * cannot participate in MongoDB transaction rollback.
 *
 * @param {object} input - Asset deletion details.
 * @param {string} input.publicId - Cloudinary public identifier.
 * @param {"raw"|"image"} input.resourceType - Cloudinary resource type.
 * @returns {Promise<object>} Cloudinary deletion result.
 * @throws {AppError} When Cloudinary cannot complete the deletion.
 */
export const deletePrivateCloudinaryResource = async ({
    publicId,
    resourceType
}) => {
    configureCloudinary();

    if (
        typeof publicId !== "string" ||
        !publicId ||
        !["raw", "image"].includes(resourceType)
    ) {
        throw storageError(
            "Invalid Cloudinary deletion reference.",
            500,
            "INTERNAL_SERVER_ERROR"
        );
    }

    try {
        const result = await cloudinary.uploader.destroy(publicId, {
            resource_type: resourceType,
            type: "authenticated",
            invalidate: true
        });

        if (result?.result !== "ok" && result?.result !== "not found") {
            throw new Error("Unexpected Cloudinary deletion response.");
        }

        return result;
    } catch {
        throw storageError(
            "Cloudinary could not delete the document.",
            502,
            "EXTERNAL_SERVICE_ERROR"
        );
    }
};

export { DOC_MAX, IMAGE_MAX, DOCUMENT_MIME, IMAGE_MIME };
