/**
 * @file professionalDocument.upload.service.js
 * @description Manages professional-document upload intents and confirmation.
 *
 * Responsibilities:
 * - Create temporary upload intents for authenticated Cloudinary uploads.
 * - Bind upload intents to their owner and authorized file metadata.
 * - Verify uploaded resources against their original intent.
 * - Atomically consume intents and persist professional document metadata.
 * - Prevent duplicate document creation during concurrent confirmations.
 *
 * Security and consistency boundaries:
 * - The authenticated user ID is supplied by the calling controller.
 * - An upload intent is valid only for its owner and before its expiry.
 * - Cloudinary resource verification is performed server-side.
 * - Intent consumption and document creation share one MongoDB transaction.
 * - Identity authorization is locked before document persistence.
 * - Consumed intents cannot be reused to create another document.
 *
 * Cloudinary and MongoDB do not share a transaction. This module verifies
 * the remote resource before starting the database transaction and performs
 * only MongoDB operations inside that transaction.
 *
 * @module users/professionalDocuments/professionalDocument.upload.service.js
 */

import mongoose from "mongoose";
import path from "node:path";

import ProfessionalDocument, {
    ProfessionalDocumentUploadIntent
} from "./professionalDocument.model.js";

import { lockIdentityAuthorization } from "../../auth/identityAuthorization.service.js";

import AppError from "../../../core/errors/AppError.js";

import {
    createProfessionalUploadSignature,
    verifyProfessionalCloudinaryResource,
    safeTitle
} from "./professionalDocument.storage.service.js";

const INTENT_LIFETIME_MS = 15 * 60 * 1000;
const CONSUMED_INTENT_RETENTION_MS = 24 * 60 * 60 * 1000;

/**
 * Creates a standardized application error for upload operations.
 *
 * @param {string} message - Safe error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError}
 */
const uploadError = (message, statusCode = 400, code = "VALIDATION_ERROR") =>
    new AppError(message, statusCode, code);

/**
 * Validates an authenticated user identifier at the service boundary.
 *
 * @param {string} userId - Authenticated user identifier.
 * @returns {void}
 * @throws {AppError} When the identifier is invalid.
 */
const validateUserId = (userId) => {
    if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
        throw uploadError("Invalid user identifier.");
    }
};

/**
 * Creates a safe document response without exposing internal storage fields.
 *
 * @param {object} document - Persisted professional document.
 * @returns {object} Public document metadata.
 */
const safeDocument = (document) => ({
    id: document._id.toString(),
    type: document.type,
    title: document.title,
    originalName: document.originalName,
    mimeType: document.mimeType,
    size: document.size,
    uploadedAt: document.uploadedAt
});

/**
 * Builds the storage key used to identify a Cloudinary asset.
 *
 * The resource type is part of the key because Cloudinary public identifiers
 * are scoped by resource type.
 *
 * @param {"raw"|"image"} resourceType - Cloudinary resource type.
 * @param {string} publicId - Cloudinary public identifier.
 * @returns {string}
 */
const createStorageKey = (resourceType, publicId) =>
    `${resourceType}:${publicId}`;

/**
 * Creates a pending upload intent and its corresponding Cloudinary signature.
 *
 * The public identifier and asset folder are generated server-side. The
 * browser receives only the parameters required to upload directly to
 * Cloudinary.
 *
 * @param {object} input - Upload request.
 * @param {string} input.userId - Authenticated user identifier.
 * @param {string} input.type - Professional document category.
 * @param {string} input.title - Document title.
 * @param {string} input.originalName - Original filename.
 * @param {string} input.mimeType - Declared MIME type.
 * @param {number} input.size - File size in bytes.
 * @returns {Promise<object>} Upload signature and intent identifier.
 * @throws {AppError} When the upload request is invalid.
 */
export const initiateProfessionalDocumentUpload = async ({
    userId,
    type,
    title,
    originalName,
    mimeType,
    size
}) => {
    validateUserId(userId);

    const signature = createProfessionalUploadSignature({
        userId,
        type,
        title,
        originalName,
        mimeType,
        size,
        kind: "document"
    });

    const intent = await ProfessionalDocumentUploadIntent.create({
        user: userId,
        publicId: signature.publicId,
        resourceType: signature.resourceType,
        type,
        title: signature.normalizedTitle,
        originalName: signature.normalizedOriginalName,
        mimeType,
        size,
        kind: "document",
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
 * Verifies that confirmation metadata matches the original upload intent.
 *
 * Client-provided values are never used as the source of truth. They must
 * match the metadata persisted when the server issued the upload signature.
 *
 * @param {object} intent - Persisted upload intent.
 * @param {object} input - Confirmation request.
 * @returns {void}
 * @throws {AppError} When confirmation metadata does not match the intent.
 */
const validateIntentMetadata = (intent, input) => {
    const originalName =
        typeof input.originalName === "string"
            ? path.basename(input.originalName)
            : "";

    const title = safeTitle(input.title);

    if (
        intent.originalName !== originalName ||
        intent.mimeType !== input.mimeType ||
        intent.size !== input.size ||
        intent.type !== input.type ||
        intent.title !== title ||
        intent.resourceType !== input.resourceType
    ) {
        throw uploadError(
            "Uploaded file metadata does not match the authorized upload.",
            400,
            "UPLOAD_METADATA_MISMATCH"
        );
    }
};

/**
 * Loads an upload intent belonging to the authenticated user.
 *
 * Expiry is checked explicitly because MongoDB TTL deletion is asynchronous.
 *
 * @param {object} input - Confirmation request.
 * @returns {Promise<object>} Valid upload intent.
 * @throws {AppError} When the intent is missing, expired, or unauthorized.
 */
const loadDocumentIntent = async (input) => {
    const intent = await ProfessionalDocumentUploadIntent.findOne({
        ...(input.intentId !== undefined && { _id: input.intentId }),
        publicId: input.publicId,
        resourceType: input.resourceType,
        user: input.userId,
        kind: "document",
        expiresAt: {
            $gt: new Date()
        }
    }).lean();

    if (!intent) {
        throw uploadError(
            "This upload is not authorized or has expired.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    validateIntentMetadata(intent, input);

    return intent;
};

/**
 * Returns an already-created document for a previously consumed intent.
 *
 * This makes repeated confirmation requests idempotent without permitting
 * a consumed intent to create another document.
 *
 * @param {object} intent - Consumed upload intent.
 * @param {string} userId - Authenticated user identifier.
 * @returns {Promise<object>} Existing document response.
 * @throws {AppError} When the consumed intent has no matching document.
 */
const getConsumedDocument = async (intent, userId) => {
    const document = await ProfessionalDocument.findOne({
        user: userId,
        storageKey: createStorageKey(intent.resourceType, intent.publicId)
    }).lean();

    if (!document) {
        throw uploadError(
            "The upload intent has already been consumed.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    return safeDocument(document);
};

/**
 * Runs a document persistence operation while holding the identity
 * authorization lock.
 *
 * The lock ensures that document changes are serialized with other identity
 * authorization operations that use the same locking mechanism.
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
 * Atomically consumes a pending intent and persists its professional document.
 *
 * Cloudinary verification is completed before this transaction begins.
 * Inside the transaction, the intent is claimed with a conditional update
 * before the document record is inserted.
 *
 * @param {object} input - Confirmation request.
 * @param {string} input.userId - Authenticated user identifier.
 * @param {string} input.intentId - Upload intent identifier.
 * @param {string} input.publicId - Cloudinary public identifier.
 * @param {"raw"|"image"} input.resourceType - Cloudinary resource type.
 * @param {string} input.type - Professional document category.
 * @param {string} input.title - Document title.
 * @param {string} input.originalName - Original filename.
 * @param {string} input.mimeType - Declared MIME type.
 * @param {number} input.size - File size in bytes.
 * @returns {Promise<object>} Safe persisted document metadata.
 * @throws {AppError} When verification or persistence fails.
 */
export const confirmProfessionalDocumentUpload = async (input) => {
    validateUserId(input.userId);

    if (
        input.intentId !== undefined &&
        !mongoose.isValidObjectId(input.intentId)
    ) {
        throw uploadError("Invalid upload intent identifier.");
    }

    const intent = await loadDocumentIntent(input);

    if (intent.status === "consumed") {
        return getConsumedDocument(intent, input.userId);
    }

    const resource = await verifyProfessionalCloudinaryResource({
        publicId: intent.publicId,
        resourceType: intent.resourceType,
        userId: input.userId,
        kind: "document",
        mimeType: intent.mimeType,
        size: intent.size
    });

    return inIdentityTransaction(input.userId, async (session) => {
        /*
         * Re-read the intent inside the transaction. Another confirmation
         * request may have consumed it after the initial verification.
         */
        const currentIntent = await ProfessionalDocumentUploadIntent.findOne({
            _id: intent._id,
            user: input.userId,
            publicId: intent.publicId,
            kind: "document"
        })
            .session(session)
            .lean();

        if (!currentIntent) {
            throw uploadError(
                "This upload is no longer available.",
                409,
                "UPLOAD_INTENT_INVALID"
            );
        }

        if (currentIntent.status === "consumed") {
            const existing = await ProfessionalDocument.findOne({
                user: input.userId,
                storageKey: createStorageKey(
                    currentIntent.resourceType,
                    currentIntent.publicId
                )
            })
                .session(session)
                .lean();

            if (!existing) {
                throw uploadError(
                    "The upload intent has already been consumed.",
                    409,
                    "UPLOAD_INTENT_INVALID"
                );
            }

            return safeDocument(existing);
        }

        if (
            currentIntent.expiresAt <= new Date() ||
            currentIntent.status !== "pending"
        ) {
            throw uploadError(
                "This upload is no longer available. Start a new upload.",
                409,
                "UPLOAD_INTENT_INVALID"
            );
        }

        /*
         * Claim the intent using a conditional update. The transaction
         * guarantees that a failed document insertion rolls this claim back.
         */
        const claimed = await ProfessionalDocumentUploadIntent.updateOne(
            {
                _id: currentIntent._id,
                user: input.userId,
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
            throw uploadError(
                "This upload is no longer available. Start a new upload.",
                409,
                "UPLOAD_INTENT_INVALID"
            );
        }

        const storageKey = createStorageKey(
            resource.resource_type,
            resource.public_id
        );

        const [document] = await ProfessionalDocument.create(
            [
                {
                    user: input.userId,
                    type: currentIntent.type,
                    title: currentIntent.title,
                    originalName: currentIntent.originalName,
                    storageProvider: "cloudinary",
                    storageKey,
                    resourceType: resource.resource_type,
                    mimeType: currentIntent.mimeType,
                    size: resource.bytes,
                    assetId: resource.asset_id || null,
                    uploadedAt: new Date()
                }
            ],
            {
                session
            }
        );

        return safeDocument(document);
    });
};
