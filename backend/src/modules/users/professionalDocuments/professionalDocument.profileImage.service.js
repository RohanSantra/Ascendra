/**
 * @file professionalDocument.profileImage.service.js
 * @description Manages private user profile-image uploads and access.
 *
 * Responsibilities:
 * - Create temporary profile-image upload intents.
 * - Generate authenticated Cloudinary upload signatures.
 * - Verify uploaded profile images against their original intents.
 * - Atomically consume upload intents and update User.profileImage.
 * - Generate short-lived private profile-image access URLs.
 * - Attempt cleanup of previously replaced Cloudinary assets.
 *
 * Security and consistency boundaries:
 * - Profile images are owned by the authenticated user.
 * - Upload intents are bound to the user and expire independently of TTL cleanup.
 * - Cloudinary resources are verified server-side before persistence.
 * - Intent consumption and profile metadata updates share one MongoDB transaction.
 * - Cloudinary deletion occurs only after the database transaction commits.
 * - A cleanup failure does not invalidate a successfully committed replacement.
 *
 * @module users/professionalDocuments/professionalDocument.profileImage.service.js
 */

import mongoose from "mongoose";

import { ProfessionalDocumentUploadIntent } from "./professionalDocument.model.js";
import User from "../../auth/user.model.js";

import { lockIdentityAuthorization } from "../../auth/identityAuthorization.service.js";

import AppError from "../../../core/errors/AppError.js";

import {
    createProfessionalUploadSignature,
    verifyProfessionalCloudinaryResource,
    createPrivateCloudinaryFileAccess,
    deletePrivateCloudinaryResource
} from "./professionalDocument.storage.service.js";

const INTENT_LIFETIME_MS = 15 * 60 * 1000;
const CONSUMED_INTENT_RETENTION_MS = 24 * 60 * 60 * 1000;

/**
 * Creates a standardized application error for profile-image operations.
 *
 * @param {string} message - Safe error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError}
 */
const profileImageError = (
    message,
    statusCode = 400,
    code = "VALIDATION_ERROR"
) => new AppError(message, statusCode, code);

/**
 * Validates an authenticated user identifier.
 *
 * @param {string} userId - Authenticated user identifier.
 * @returns {void}
 * @throws {AppError} When the identifier is invalid.
 */
const validateUserId = (userId) => {
    if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
        throw profileImageError("Invalid user identifier.");
    }
};

/**
 * Extracts the resource type and public ID from a storage key.
 *
 * @param {string|null|undefined} storageKey - Persisted Cloudinary key.
 * @returns {{resourceType: string, publicId: string}|null}
 */
const parseStorageKey = (storageKey) => {
    if (typeof storageKey !== "string" || !storageKey.includes(":")) {
        return null;
    }

    const separatorIndex = storageKey.indexOf(":");

    const resourceType = storageKey.slice(0, separatorIndex);
    const publicId = storageKey.slice(separatorIndex + 1);

    if (!["raw", "image"].includes(resourceType) || !publicId) {
        return null;
    }

    return {
        resourceType,
        publicId
    };
};

/**
 * Creates a temporary Cloudinary upload intent for a profile image.
 *
 * The profile-image category and title are fixed server-side. The caller
 * cannot use this operation to create a professional-document intent.
 *
 * @param {object} input - Profile-image upload metadata.
 * @param {string} input.userId - Authenticated user identifier.
 * @param {string} input.originalName - Original filename.
 * @param {string} input.mimeType - Declared MIME type.
 * @param {number} input.size - File size in bytes.
 * @returns {Promise<object>} Upload signature and intent identifier.
 * @throws {AppError} When the upload request is invalid.
 */
export const initiateProfileImageUpload = async ({
    userId,
    originalName,
    mimeType,
    size
}) => {
    validateUserId(userId);

    const signature = createProfessionalUploadSignature({
        userId,
        type: "other",
        title: "Profile image",
        originalName,
        mimeType,
        size,
        kind: "profile_image"
    });

    const intent = await ProfessionalDocumentUploadIntent.create({
        user: userId,
        publicId: signature.publicId,
        resourceType: signature.resourceType,
        type: "other",
        title: "Profile image",
        originalName: signature.normalizedOriginalName,
        mimeType,
        size,
        kind: "profile_image",
        status: "pending",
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
 * Loads and validates a pending or consumed profile-image upload intent.
 *
 * The intent must belong to the authenticated user and match the supplied
 * resource metadata. Expiry is checked explicitly because MongoDB TTL
 * deletion is asynchronous.
 *
 * @param {object} input - Confirmation request.
 * @returns {Promise<object>} Valid upload intent.
 * @throws {AppError} When the intent is invalid or expired.
 */
const loadProfileImageIntent = async (input) => {
    if (
        input.intentId !== undefined &&
        !mongoose.isValidObjectId(input.intentId)
    ) {
        throw profileImageError("Invalid upload intent identifier.");
    }

    const intent = await ProfessionalDocumentUploadIntent.findOne({
        ...(input.intentId !== undefined && { _id: input.intentId }),
        user: input.userId,
        publicId: input.publicId,
        resourceType: "image",
        kind: "profile_image",
        expiresAt: {
            $gt: new Date()
        }
    }).lean();

    if (!intent) {
        throw profileImageError(
            "This upload is not authorized or has expired.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    const originalName =
        typeof input.originalName === "string"
            ? input.originalName.split(/[\\/]/).pop()
            : "";

    if (
        intent.originalName !== originalName ||
        intent.mimeType !== input.mimeType ||
        intent.size !== input.size ||
        intent.type !== "other" ||
        intent.title !== "Profile image"
    ) {
        throw profileImageError(
            "Uploaded file metadata does not match the authorized upload.",
            400,
            "UPLOAD_METADATA_MISMATCH"
        );
    }

    return intent;
};

/**
 * Executes profile-image persistence while holding the identity
 * authorization lock.
 *
 * @param {string} userId - Authenticated user identifier.
 * @param {(session: mongoose.ClientSession) => Promise<any>} callback
 *        Transaction operation.
 * @returns {Promise<any>} Transaction callback result.
 */
const inIdentityTransaction = async (userId, callback) => {
    const session = await mongoose.startSession();

    let result;

    try {
        await session.withTransaction(async () => {
            await lockIdentityAuthorization(userId, session);
            result = await callback(session);
        });
    } finally {
        await session.endSession();
    }

    return result;
};

/**
 * Confirms a profile-image upload and updates the user's profile metadata.
 *
 * Cloudinary verification happens before the transaction. The upload intent
 * is then consumed atomically with the User.profileImage update.
 *
 * If the same confirmation is repeated while the uploaded image is still
 * the user's current profile image, the operation returns the existing
 * upload timestamp without creating another update.
 *
 * A previous Cloudinary asset is deleted only after the database transaction
 * commits. If deletion fails, the new profile image remains valid.
 *
 * @param {object} input - Profile-image confirmation request.
 * @param {string} input.userId - Authenticated user identifier.
 * @param {string} input.intentId - Upload intent identifier.
 * @param {string} input.publicId - Cloudinary public identifier.
 * @param {string} input.originalName - Original filename.
 * @param {string} input.mimeType - Declared MIME type.
 * @param {number} input.size - File size in bytes.
 * @returns {Promise<object>} Profile-image update result.
 * @throws {AppError} When verification or persistence fails.
 */
export const confirmProfileImageUpload = async (input) => {
    validateUserId(input.userId);

    const intent = await loadProfileImageIntent(input);

    /*
     * The intent is the source of truth for the resource type, MIME type,
     * size, and owner. Do not trust the browser's upload response.
     */
    const resource = await verifyProfessionalCloudinaryResource({
        publicId: intent.publicId,
        resourceType: intent.resourceType,
        userId: input.userId,
        kind: "profile_image",
        mimeType: intent.mimeType,
        size: intent.size
    });

    const result = await inIdentityTransaction(
        input.userId,
        async (session) => {
            const user = await User.findById(input.userId)
                .select("profileImage")
                .session(session)
                .lean();

            if (!user) {
                throw profileImageError(
                    "User account was not found.",
                    404,
                    "NOT_FOUND"
                );
            }

            const newStorageKey = `image:${resource.public_id}`;

            /*
             * A consumed intent is idempotent only while it still points
             * to the user's current profile image. It must not restore an
             * older image after a later replacement.
             */
            if (intent.status === "consumed") {
                if (user.profileImage?.storageKey === newStorageKey) {
                    return {
                        uploadedAt: user.profileImage.uploadedAt,
                        previousAsset: null
                    };
                }

                throw profileImageError(
                    "This upload intent has already been consumed.",
                    409,
                    "UPLOAD_INTENT_INVALID"
                );
            }

            if (intent.status !== "pending" || intent.expiresAt <= new Date()) {
                throw profileImageError(
                    "This upload is no longer available. Start a new upload.",
                    409,
                    "UPLOAD_INTENT_INVALID"
                );
            }

            const previousAsset = parseStorageKey(
                user.profileImage?.storageKey
            );

            const claimed = await ProfessionalDocumentUploadIntent.updateOne(
                {
                    _id: intent._id,
                    user: input.userId,
                    publicId: intent.publicId,
                    kind: "profile_image",
                    status: "pending",
                    expiresAt: {
                        $gt: new Date()
                    }
                },
                {
                    $set: {
                        status: "consumed",
                        expiresAt: new Date(
                            Date.now() + CONSUMED_INTENT_RETENTION_MS
                        )
                    }
                },
                {
                    session
                }
            );

            if (claimed.modifiedCount !== 1) {
                throw profileImageError(
                    "This upload is no longer available. Start a new upload.",
                    409,
                    "UPLOAD_INTENT_INVALID"
                );
            }

            const metadata = {
                originalName: intent.originalName,
                storageProvider: "cloudinary",
                storageKey: newStorageKey,
                mimeType: intent.mimeType,
                size: resource.bytes,
                checksum: null,
                uploadedAt: new Date()
            };

            const update = await User.updateOne(
                {
                    _id: input.userId
                },
                {
                    $set: {
                        profileImage: metadata
                    }
                },
                {
                    session
                }
            );

            if (update.matchedCount !== 1) {
                throw profileImageError(
                    "User account was not found.",
                    404,
                    "NOT_FOUND"
                );
            }

            /*
             * Avoid deleting the new resource if the previous metadata
             * unexpectedly references the same asset.
             */
            const oldAsset =
                previousAsset &&
                previousAsset.resourceType === "image" &&
                previousAsset.publicId !== resource.public_id
                    ? previousAsset
                    : null;

            return {
                uploadedAt: metadata.uploadedAt,
                previousAsset: oldAsset
            };
        }
    );

    /*
     * Cloudinary cannot participate in MongoDB transaction rollback.
     * Delete the previous asset only after the new metadata is committed.
     *
     * A cleanup failure must not make the caller believe that the profile
     * image update failed: the database already points to the new asset.
     */
    let cleanupPending = false;

    if (result.previousAsset) {
        try {
            await deletePrivateCloudinaryResource(result.previousAsset);
        } catch {
            cleanupPending = true;
        }
    }

    return {
        uploadedAt: result.uploadedAt,
        cleanupPending
    };
};

/** Removes the authenticated user's profile image and cleans up private storage after commit. */
export const removeProfileImage = async (userId) => {
    validateUserId(userId);

    const result = await inIdentityTransaction(userId, async (session) => {
        const user = await User.findById(userId)
            .select("profileImage")
            .session(session)
            .lean();

        if (!user) {
            throw profileImageError(
                "User account was not found.",
                404,
                "NOT_FOUND"
            );
        }

        if (!user.profileImage?.storageKey) {
            return { removed: false, asset: null };
        }

        const asset = parseStorageKey(user.profileImage.storageKey);
        const update = await User.updateOne(
            { _id: userId },
            { $unset: { profileImage: 1 } },
            { session }
        );

        if (update.matchedCount !== 1) {
            throw profileImageError(
                "User account was not found.",
                404,
                "NOT_FOUND"
            );
        }

        return { removed: true, asset };
    });

    let cleanupPending = false;
    if (result.asset) {
        try {
            await deletePrivateCloudinaryResource(result.asset);
        } catch {
            cleanupPending = true;
        }
    }

    return { removed: result.removed, cleanupPending };
};

/**
 * Retrieves short-lived private access to the current profile image.
 *
 * @param {string} userId - Authenticated user identifier.
 * @returns {Promise<object|null>} Private access details or null when absent.
 * @throws {AppError} When the user identifier is invalid.
 */
export const getProfileImageAccess = async (userId) => {
    validateUserId(userId);

    const user = await User.findById(userId).select("profileImage").lean();

    if (!user?.profileImage?.storageKey) {
        return null;
    }

    return createPrivateCloudinaryFileAccess({
        ...user.profileImage,
        _id: user._id,
        type: "profile_image",
        title: "Profile image",
        resourceType: "image"
    });
};
