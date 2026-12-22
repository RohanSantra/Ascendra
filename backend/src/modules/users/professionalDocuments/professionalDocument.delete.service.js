/**
 * @file professionalDocument.delete.service.js
 * @description Handles deletion of user-owned professional documents.
 *
 * Responsibilities:
 * - Verify document ownership.
 * - Prevent deletion of documents referenced by active applications.
 * - Serialize deletion with identity authorization changes.
 * - Delete the database record transactionally.
 * - Delete the Cloudinary asset after the database transaction commits.
 *
 * Consistency:
 * MongoDB and Cloudinary cannot share a transaction. The database deletion
 * therefore commits first. A Cloudinary cleanup failure is reported
 * separately and must be handled by an operational cleanup mechanism.
 *
 * @module users/professionalDocuments/professionalDocument.delete.service.js
 */

import mongoose from "mongoose";

import ProfessionalDocument from "./professionalDocument.model.js";
import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";

import { lockIdentityAuthorization } from "../../auth/identityAuthorization.service.js";

import AppError from "../../../core/errors/AppError.js";

import { deletePrivateCloudinaryResource } from "./professionalDocument.storage.service.js";

/**
 * Creates a standardized application error.
 *
 * @param {string} message - Safe error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError}
 */
const deleteError = (message, statusCode = 400, code = "VALIDATION_ERROR") =>
    new AppError(message, statusCode, code);

/**
 * Validates an ObjectId at the service boundary.
 *
 * @param {string} value - Identifier to validate.
 * @param {string} label - Identifier description.
 * @returns {void}
 * @throws {AppError} When the identifier is invalid.
 */
const validateObjectId = (value, label) => {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw deleteError(`Invalid ${label}.`);
    }
};

/**
 * Deletes a user's professional document.
 *
 * A document referenced by a pending, approved, or suspended organization
 * membership cannot be deleted because it may still be required for review.
 *
 * The identity lock and database transaction protect the ownership and
 * application-reference checks against concurrent identity changes.
 *
 * @param {object} input - Deletion request.
 * @param {string} input.userId - Authenticated user identifier.
 * @param {string} input.documentId - Document identifier.
 * @returns {Promise<object>} Deletion result.
 * @throws {AppError} When the document is missing, in use, or cannot be deleted.
 */
export const deleteProfessionalDocument = async ({ userId, documentId }) => {
    validateObjectId(userId, "user identifier");
    validateObjectId(documentId, "document identifier");

    const session = await mongoose.startSession();

    let deletedDocument;

    try {
        await session.withTransaction(async () => {
            await lockIdentityAuthorization(userId, session);

            const document = await ProfessionalDocument.findOne({
                _id: documentId,
                user: userId
            })
                .session(session)
                .lean();

            if (!document) {
                throw deleteError(
                    "Professional document was not found.",
                    404,
                    "RESOURCE_NOT_FOUND"
                );
            }

            const shared = await OrganizationMembership.exists({
                user: userId,
                endedAt: null,
                status: {
                    $in: ["pending", "approved", "suspended"]
                },
                applicationDocuments: documentId
            }).session(session);

            if (shared) {
                throw deleteError(
                    "This document belongs to an active application or membership. Keep it available for the organization reviewer.",
                    409,
                    "DOCUMENT_IN_USE"
                );
            }

            const result = await ProfessionalDocument.deleteOne({
                _id: documentId,
                user: userId
            }).session(session);

            if (result.deletedCount !== 1) {
                throw deleteError(
                    "Professional document could not be deleted.",
                    409,
                    "DOCUMENT_DELETE_CONFLICT"
                );
            }

            deletedDocument = document;
        });
    } finally {
        await session.endSession();
    }

    /*
     * The database transaction has committed. Cloudinary cleanup is now
     * independent and cannot cause the database transaction to roll back.
     */
    const separatorIndex = deletedDocument.storageKey.indexOf(":");

    const resourceType = deletedDocument.storageKey.slice(0, separatorIndex);

    const publicId = deletedDocument.storageKey.slice(separatorIndex + 1);

    let cleanupPending = false;

    try {
        await deletePrivateCloudinaryResource({
            publicId,
            resourceType: deletedDocument.resourceType || resourceType
        });
    } catch {
        cleanupPending = true;
    }

    return {
        id: documentId,
        cleanupPending
    };
};
