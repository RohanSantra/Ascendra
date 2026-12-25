/**
 * @file organizationLogoUpload.service.js
 * @module organizations/organizationLogoUpload.service.js
 * @description Signs and verifies organization-logo uploads before an
 * application can reference them.
 */

import mongoose from "mongoose";

import AppError from "../../core/errors/AppError.js";
import { ProfessionalDocumentUploadIntent } from "../users/professionalDocuments/professionalDocument.model.js";
import {
    createProfessionalUploadSignature,
    verifyProfessionalCloudinaryResource
} from "../users/professionalDocuments/professionalDocument.storage.service.js";

const INTENT_LIFETIME_MS = 15 * 60 * 1000;
const CONSUMED_INTENT_RETENTION_MS = 24 * 60 * 60 * 1000;
const PUBLIC_ID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const logoError = (message, statusCode = 400, code = "VALIDATION_ERROR") =>
    new AppError(message, statusCode, code);

const filename = (value) =>
    typeof value === "string" ? value.split(/[\\/]/).pop().trim() : "";

const validateUserId = (userId) => {
    if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
        throw logoError("Invalid user identifier.");
    }
};

const validateFileMetadata = ({ originalName, mimeType, size }) => {
    if (!filename(originalName) || filename(originalName).length > 255) {
        throw logoError("Invalid organization logo filename.");
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw logoError(
            "Organization logos must be JPEG, PNG, or WebP images.",
            415,
            "INVALID_FILE_TYPE"
        );
    }

    if (!Number.isSafeInteger(size) || size < 1 || size > 5 * 1024 * 1024) {
        throw logoError(
            "Organization logos must be no larger than 5 MB.",
            413,
            "FILE_TOO_LARGE"
        );
    }
};

const loadIntent = async ({ userId, intentId, publicId, file }) => {
    const intent = await ProfessionalDocumentUploadIntent.findOne({
        _id: intentId,
        user: userId,
        publicId,
        resourceType: "image",
        kind: "organization_logo",
        type: "other",
        title: "Organization logo",
        status: "pending",
        expiresAt: { $gt: new Date() }
    }).lean();

    if (
        !intent ||
        intent.originalName !== filename(file.originalName) ||
        intent.mimeType !== file.mimeType ||
        intent.size !== file.size
    ) {
        throw logoError(
            "Organization logo upload authorization is missing, expired, or does not match the file.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    return intent;
};

/**
 * Creates a short-lived signed Cloudinary upload authorization bound to the
 * authenticated applicant. The uploaded logo is public because it is
 * organization identity displayed in the public directory.
 */
export const initiateOrganizationLogoUpload = async ({
    userId,
    originalName,
    mimeType,
    size
}) => {
    validateUserId(userId);

    const file = { originalName: filename(originalName), mimeType, size };
    validateFileMetadata(file);

    const signature = createProfessionalUploadSignature({
        userId,
        type: "other",
        title: "Organization logo",
        ...file,
        kind: "organization_logo"
    });

    const intent = await ProfessionalDocumentUploadIntent.create({
        user: userId,
        publicId: signature.publicId,
        resourceType: signature.resourceType,
        type: "other",
        title: "Organization logo",
        originalName: file.originalName,
        mimeType,
        size,
        kind: "organization_logo",
        expiresAt: new Date(Date.now() + INTENT_LIFETIME_MS)
    });

    return {
        intentId: intent._id.toString(),
        cloudName: signature.cloudName,
        apiKey: signature.apiKey,
        timestamp: signature.timestamp,
        signature: signature.signature,
        assetFolder: signature.assetFolder,
        publicId: signature.publicId,
        resourceType: signature.resourceType,
        deliveryType: signature.deliveryType,
        maxFileSize: signature.maxFileSize
    };
};

/**
 * Verifies the Cloudinary upload and records it as ready for a new
 * organization application. The intent remains applicant-owned until
 * submission consumes it atomically with organization creation.
 */
export const confirmOrganizationLogoUpload = async ({
    userId,
    intentId,
    publicId,
    resourceType,
    originalName,
    mimeType,
    size
}) => {
    validateUserId(userId);
    const file = { originalName, mimeType, size };
    validateFileMetadata(file);

    if (
        typeof intentId !== "string" ||
        !mongoose.isValidObjectId(intentId) ||
        typeof publicId !== "string" ||
        !PUBLIC_ID_PATTERN.test(publicId) ||
        resourceType !== "image"
    ) {
        throw logoError("Invalid organization logo upload reference.");
    }

    const intent = await loadIntent({ userId, intentId, publicId, file });

    await verifyProfessionalCloudinaryResource({
        publicId,
        resourceType,
        userId,
        kind: "organization_logo",
        mimeType,
        size
    });

    const verifiedAt = new Date();
    const updated = await ProfessionalDocumentUploadIntent.updateOne(
        {
            _id: intent._id,
            user: userId,
            kind: "organization_logo",
            status: "pending",
            expiresAt: { $gt: verifiedAt }
        },
        { $set: { verifiedAt } }
    );

    if (!updated.matchedCount) {
        throw logoError(
            "Organization logo upload authorization has expired.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    return {
        intentId: intent._id.toString(),
        publicId,
        resourceType,
        originalName: intent.originalName,
        mimeType: intent.mimeType,
        size: intent.size
    };
};

/**
 * Revalidates a previously verified logo before creating the organization.
 * The returned metadata is constructed from the upload intent and Cloudinary,
 * never from client-provided storage fields.
 */
export const prepareOrganizationLogoForSubmission = async ({
    userId,
    logo
}) => {
    validateUserId(userId);

    if (!logo || typeof logo !== "object") {
        throw logoError(
            "An organization logo is required to submit an application.",
            400,
            "ORGANIZATION_LOGO_REQUIRED"
        );
    }

    const file = {
        originalName: logo.originalName,
        mimeType: logo.mimeType,
        size: logo.size
    };
    validateFileMetadata(file);

    if (
        typeof logo.intentId !== "string" ||
        !mongoose.isValidObjectId(logo.intentId) ||
        typeof logo.publicId !== "string" ||
        !PUBLIC_ID_PATTERN.test(logo.publicId) ||
        logo.resourceType !== "image"
    ) {
        throw logoError("Invalid organization logo metadata.");
    }

    const intent = await loadIntent({
        userId,
        intentId: logo.intentId,
        publicId: logo.publicId,
        file
    });

    if (!intent.verifiedAt) {
        throw logoError(
            "Upload and verify an organization logo before submitting.",
            409,
            "ORGANIZATION_LOGO_NOT_VERIFIED"
        );
    }

    const resource = await verifyProfessionalCloudinaryResource({
        publicId: intent.publicId,
        resourceType: intent.resourceType,
        userId,
        kind: "organization_logo",
        mimeType: intent.mimeType,
        size: intent.size
    });

    if (
        typeof resource.secure_url !== "string" ||
        !resource.secure_url.startsWith("https://")
    ) {
        throw logoError(
            "The organization logo could not be safely displayed.",
            502,
            "UPLOAD_VERIFICATION_FAILED"
        );
    }

    return {
        intent,
        logo: {
            originalName: intent.originalName,
            storageProvider: "cloudinary",
            storageKey: `${intent.resourceType}:${intent.publicId}`,
            mimeType: intent.mimeType,
            size: resource.bytes,
            checksum: resource.etag,
            url: resource.secure_url,
            uploadedAt: new Date()
        }
    };
};

/**
 * Consumes a verified logo upload intent as part of organization creation.
 * Must be called inside the transaction creating the organization.
 */
export const consumeOrganizationLogoUpload = async (
    intent,
    userId,
    session
) => {
    const claimed = await ProfessionalDocumentUploadIntent.updateOne(
        {
            _id: intent._id,
            user: userId,
            publicId: intent.publicId,
            kind: "organization_logo",
            status: "pending",
            verifiedAt: { $ne: null },
            expiresAt: { $gt: new Date() }
        },
        {
            $set: {
                status: "consumed",
                expiresAt: new Date(Date.now() + CONSUMED_INTENT_RETENTION_MS)
            }
        },
        { session }
    );

    if (!claimed.modifiedCount) {
        throw logoError(
            "Organization logo upload authorization has expired or was already used.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }
};
