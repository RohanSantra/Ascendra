/**
 * @file professionalDocument.query.service.js
 * @description Provides read operations for professional documents and
 *              organization-member document access.
 *
 * Responsibilities:
 * - List the authenticated user's professional documents.
 * - List documents associated with an organization member.
 * - Restrict non-approved members' document visibility to application files.
 * - Retrieve an individual document within its ownership scope.
 * - Generate short-lived private Cloudinary download access.
 *
 * Security boundaries:
 * - Personal document queries are always scoped to the document owner.
 * - Organization document queries are scoped to the requested organization
 *   membership and target member.
 * - Non-approved memberships expose only documents referenced by
 *   applicationDocuments.
 * - Internal Cloudinary identifiers and asset metadata are not returned
 *   in ordinary document-list responses.
 * - The controller must authorize the requesting user's permission to
 *   review organization-member documents before calling these functions.
 *
 * @module users/professionalDocuments/professionalDocument.query.service.js
 */

import mongoose from "mongoose";

import ProfessionalDocument from "./professionalDocument.model.js";
import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";

import AppError from "../../../core/errors/AppError.js";

import { createPrivateCloudinaryFileAccess } from "./professionalDocument.storage.service.js";

/**
 * Creates a standardized application error for document queries.
 *
 * @param {string} message - Safe error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError}
 */
const queryError = (message, statusCode = 400, code = "VALIDATION_ERROR") =>
    new AppError(message, statusCode, code);

/**
 * Validates a MongoDB ObjectId at the service boundary.
 *
 * @param {string} value - Identifier to validate.
 * @param {string} label - Identifier description for the error message.
 * @returns {void}
 * @throws {AppError} When the identifier is invalid.
 */
const validateObjectId = (value, label) => {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw queryError(`Invalid ${label}.`);
    }
};

/**
 * Projects a persisted document into its safe API representation.
 *
 * Storage keys, Cloudinary asset IDs, and internal ownership fields are
 * deliberately excluded from ordinary list responses.
 *
 * @param {object} document - Persisted professional document.
 * @returns {object} Safe document metadata.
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
 * Resolves which professional documents an organization member may expose
 * through the application-document review workflow.
 *
 * Approved members may expose all their professional documents. For other
 * membership statuses, the document query is restricted to IDs explicitly
 * referenced by applicationDocuments.
 *
 * Pending applications, approved members, and non-ended suspended members
 * may expose documents. Rejected and ended memberships are not eligible.
 *
 * @param {string} orgId - Organization identifier.
 * @param {string} memberUserId - Target member's user identifier.
 * @returns {Promise<{user: string, documentIds: string[]|null}>}
 *          Target user and optional document allowlist.
 * @throws {AppError} When the active membership cannot be found.
 */
const resolveMemberDocumentScope = async (orgId, memberUserId) => {
    validateObjectId(orgId, "organization identifier");
    validateObjectId(memberUserId, "member identifier");

    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: memberUserId,
        endedAt: null,
        status: { $in: ["pending", "approved", "suspended"] }
    })
        .select("status applicationDocuments")
        .lean();

    if (!membership) {
        throw queryError(
            "The requested organization member was not found.",
            404,
            "NOT_FOUND"
        );
    }

    /*
     * Application documents are the explicit allowlist for members who
     * have not reached approved membership status.
     *
     * An empty allowlist intentionally returns no documents.
     */
    const documentIds =
        membership.status === "approved"
            ? null
            : (membership.applicationDocuments || []).map((documentId) =>
                  documentId.toString()
              );

    return {
        user: memberUserId,
        documentIds
    };
};

/**
 * Lists professional documents owned by a user.
 *
 * @param {string} userId - Authenticated user's identifier.
 * @returns {Promise<object[]>} Safe document metadata, newest first.
 * @throws {AppError} When the user identifier is invalid.
 */
export const listProfessionalDocuments = async (userId) => {
    validateObjectId(userId, "user identifier");

    const documents = await ProfessionalDocument.find({
        user: userId
    })
        .sort({
            createdAt: -1
        })
        .lean();

    return documents.map(safeDocument);
};

/**
 * Lists professional documents available for an organization member review.
 *
 * This function enforces the document-visibility boundary based on the
 * target member's membership state. It does not authorize the caller.
 *
 * The calling controller must independently verify that the requester has
 * permission to access the target member's documents in the organization.
 *
 * @param {object} input - Organization-member document query.
 * @param {string} input.orgId - Organization identifier.
 * @param {string} input.memberUserId - Target member's user identifier.
 * @returns {Promise<object[]>} Safe document metadata, newest first.
 * @throws {AppError} When the target membership cannot be found.
 */
export const listOrganizationMemberProfessionalDocuments = async ({
    orgId,
    memberUserId
}) => {
    const memberScope = await resolveMemberDocumentScope(orgId, memberUserId);

    const filter = {
        user: memberScope.user
    };

    if (memberScope.documentIds !== null) {
        filter._id = {
            $in: memberScope.documentIds
        };
    }

    const documents = await ProfessionalDocument.find(filter)
        .sort({
            createdAt: -1
        })
        .lean();

    return documents.map(safeDocument);
};

/**
 * Retrieves private access to a specific professional document.
 *
 * Personal access is scoped to the authenticated owner. Organization access
 * is scoped to the target member's active membership and, when the member
 * is not approved, to the application's explicitly associated documents.
 *
 * The generated Cloudinary URL is short-lived and uses authenticated
 * delivery. It must not be cached or persisted as a permanent file URL.
 *
 * @param {object} input - Document access request.
 * @param {string} input.userId - Authenticated user's identifier.
 * @param {string} input.documentId - Document identifier.
 * @param {string} [input.orgId] - Organization identifier for reviewer access.
 * @param {string} [input.memberUserId] - Target member for reviewer access.
 * @returns {Promise<object>} Safe document metadata and temporary URL.
 * @throws {AppError} When the document is outside the requested scope.
 */
export const getProfessionalDocumentAccess = async ({
    userId,
    documentId,
    orgId,
    memberUserId
}) => {
    validateObjectId(documentId, "document identifier");

    let filter;

    if (orgId) {
        /*
         * Organization access must identify the target member explicitly.
         * The requesting user's reviewer authorization is enforced by the
         * controller before this service is called.
         */
        if (!memberUserId) {
            throw queryError("A target organization member is required.");
        }

        const memberScope = await resolveMemberDocumentScope(
            orgId,
            memberUserId
        );

        filter = {
            user: memberScope.user,
            _id: documentId
        };

        if (memberScope.documentIds !== null) {
            filter.$and = [
                {
                    _id: {
                        $in: memberScope.documentIds
                    }
                }
            ];
        }
    } else {
        validateObjectId(userId, "user identifier");

        filter = {
            _id: documentId,
            user: userId
        };
    }

    const document = await ProfessionalDocument.findOne(filter).lean();

    if (!document) {
        throw queryError(
            "Document was not found in this scope.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    return createPrivateCloudinaryFileAccess(document);
};
