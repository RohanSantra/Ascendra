/**
 * @file organizationApplicationDocument.service.js
 * @description Handles the complete lifecycle of organization application
 * supporting documents, including signed Cloudinary uploads, upload
 * verification, document persistence, listing, and private file access.
 *
 * Security responsibilities:
 * - Only the creator of a pending organization application can initiate
 *   or confirm supporting-document uploads.
 * - The creator may read their own submitted documents after review; trusted
 *   platform callers may also read application documents.
 * - Upload intents bind the organization, user, file metadata, and
 *   Cloudinary public ID to a short-lived upload authorization.
 * - Cloudinary resources are verified server-side before being attached
 *   to an organization application.
 * - Document access is restricted to documents referenced by the
 *   requested organization application.
 * - Platform access is explicitly passed by trusted server-side callers;
 *   it must never be derived from client-provided input.
 *
 * Storage flow:
 * 1. The server creates a short-lived upload intent and signs the upload.
 * 2. The browser uploads the file directly to Cloudinary.
 * 3. The server verifies the uploaded Cloudinary resource.
 * 4. A MongoDB transaction creates the document, attaches it to the
 *    organization application, and consumes the upload intent atomically.
 *
 * @module organizations/applicationDocuments/organizationApplicationDocument.service.js
 */

import { createPrivateFileAccess } from "../../users/professionalDocuments/professionalDocument.service.js";
import { deletePrivateCloudinaryResource } from "../../users/professionalDocuments/professionalDocument.storage.service.js";
import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";
import path from "node:path";
import mongoose from "mongoose";

import Organization from "../organization.model.js";
import OrganizationApplicationDocument, {
    OrganizationApplicationUploadIntent
} from "./organizationApplicationDocument.model.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Maps accepted MIME types to their expected file extensions.
 *
 * This mapping is used to reject mismatches between the filename extension
 * and the declared MIME type before creating an upload authorization.
 *
 * @type {Record<string, string>}
 */
const mimeExtensions = {
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        ".docx",
    "image/jpeg": ".jpg",
    "image/png": ".png"
};

/**
 * Configures the Cloudinary SDK using server-side credentials.
 *
 * Credentials are read exclusively from environment variables and are
 * never returned to the client. The API key is returned because it is
 * required by the browser's signed-upload request; the API secret remains
 * server-side for signature generation and resource verification.
 *
 * @returns {{ cloudName: string, apiKey: string, apiSecret: string }}
 * @throws {AppError} If Cloudinary credentials are not configured.
 */
const configured = () => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
        throw new AppError(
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

    return { cloudName, apiKey, apiSecret };
};

/**
 * Validates the declared filename, MIME type, and file size.
 *
 * This validation runs before generating an upload signature and again
 * before confirming an upload. It prevents unsupported file declarations
 * and enforces the application-level 20 MB limit.
 *
 * @param {{ originalName: string, mimeType: string, size: number }} file
 * @throws {AppError} If the extension, MIME type, or size is invalid.
 */
const validate = ({ originalName, mimeType, size }) => {
    if (
        !mimeExtensions[mimeType] ||
        (path.extname(originalName).toLowerCase() !==
            mimeExtensions[mimeType] &&
            !(
                mimeType === "image/jpeg" &&
                path.extname(originalName).toLowerCase() === ".jpeg"
            ))
    ) {
        throw new AppError(
            "File extension and MIME type do not match.",
            415,
            "INVALID_FILE_TYPE"
        );
    }

    if (!Number.isInteger(size) || size < 1 || size > 20 * 1024 * 1024) {
        throw new AppError(
            "File size is outside the permitted limit.",
            413,
            "FILE_TOO_LARGE"
        );
    }
};

/**
 * Retrieves an organization application within the caller's authorization
 * boundary.
 *
 * Applicant access is restricted to the creator of the application.
 * Upload operations separately require the application to remain pending.
 * Platform access is permitted only when the trusted controller explicitly
 * supplies `platform: true` after checking the authenticated user's role.
 *
 * @param {Object} params
 * @param {string} params.organizationId Organization identifier.
 * @param {string} params.userId Authenticated user identifier.
 * @param {boolean} [params.platform=false] Whether the caller has
 *        platform-level access.
 * @returns {Promise<Object>} The organization application data required
 *          by the document workflow.
 * @throws {AppError} If the identifier is invalid or the application
 *         cannot be accessed.
 */
const organization = async (organizationId, userId, platform = false) => {
    if (!mongoose.isValidObjectId(organizationId)) {
        throw new AppError(
            "Invalid organization identifier.",
            400,
            "VALIDATION_ERROR"
        );
    }

    const found = await Organization.findOne(
        platform
            ? { _id: organizationId }
            : { _id: organizationId, createdBy: userId }
    )
        .select("_id createdBy status supportingDocuments")
        .lean();

    if (!found) {
        throw new AppError(
            "Organization application was not found.",
            404,
            "NOT_FOUND"
        );
    }

    return found;
};

const pendingOrganization = async (organizationId, userId) => {
    const found = await organization(organizationId, userId);

    if (found.status !== "pending") {
        throw new AppError(
            "Organization application was not found.",
            404,
            "NOT_FOUND"
        );
    }

    return found;
};

/**
 * Creates a short-lived authorization for a browser-to-Cloudinary upload.
 *
 * The server stores the upload intent before returning the signed upload
 * parameters. The intent binds the intended organization, authenticated
 * applicant, generated Cloudinary public ID, and declared file metadata.
 *
 * The browser receives the Cloudinary API key and signature, but never
 * receives the API secret. The upload is configured as authenticated so
 * the resulting file is not publicly accessible by default.
 *
 * @param {Object} params
 * @param {string} params.organizationId Organization application identifier.
 * @param {string} params.userId Authenticated applicant identifier.
 * @param {string} params.originalName Original filename.
 * @param {string} params.mimeType Declared MIME type.
 * @param {number} params.size Declared file size in bytes.
 * @param {string} params.title User-facing document title.
 * @returns {Promise<Object>} Signed Cloudinary upload configuration and
 *          the metadata required by the browser.
 * @throws {AppError} If the application is inaccessible, the file metadata
 *         is invalid, or Cloudinary is not configured.
 */
export async function initiateOrganizationApplicationDocument({
    organizationId,
    userId,
    originalName,
    mimeType,
    size,
    title
}) {
    // Only the creator of a pending application can upload its documents.
    await pendingOrganization(organizationId, userId);

    validate({ originalName, mimeType, size });

    const { cloudName, apiKey, apiSecret } = configured();

    // Cloudinary requires the resource type to distinguish ordinary images
    // from files such as PDFs and Office documents.
    const resourceType = mimeType.startsWith("image/") ? "image" : "raw";

    // UUID-based identifiers prevent user-controlled filenames from becoming
    // storage paths and reduce the possibility of public ID collisions.
    const publicId =
        resourceType === "raw"
            ? `${randomUUID()}${mimeExtensions[mimeType]}`
            : randomUUID();

    const assetFolder = `ascendra/organization-applications/${organizationId}`;
    const timestamp = Math.floor(Date.now() / 1000);

    // These parameters are included in the server-generated signature.
    // The browser must submit the corresponding signed parameters when
    // performing the direct upload.
    const signedParameters = {
        asset_folder: assetFolder,
        public_id: publicId,
        timestamp,
        type: "authenticated",
        overwrite: false,
        unique_filename: false
    };

    // Upload intents expire after 15 minutes. This prevents an old upload
    // authorization from being used indefinitely.
    await OrganizationApplicationUploadIntent.create({
        organization: organizationId,
        user: userId,
        publicId,
        resourceType,
        title: title.trim(),
        originalName: path.basename(originalName),
        mimeType,
        size,
        expiresAt: new Date(Date.now() + 900000)
    });

    return {
        cloudName,
        apiKey,
        timestamp,
        signature: cloudinary.utils.api_sign_request(
            signedParameters,
            apiSecret
        ),
        assetFolder,
        publicId,
        resourceType,
        deliveryType: "authenticated",
        maxFileSize: 20 * 1024 * 1024,
        originalName: path.basename(originalName),
        mimeType,
        size,
        title: title.trim()
    };
}

/**
 * Converts a persisted application document into its safe API representation.
 *
 * Internal storage identifiers and Cloudinary details are deliberately
 * excluded from the response. Clients receive only the document metadata
 * required to display and manage the application attachments.
 *
 * @param {Object} document Persisted application document.
 * @returns {Object} Safe document representation.
 */
const safeDocument = (document) => ({
    id: String(document._id),
    title: document.title,
    originalName: document.originalName,
    mimeType: document.mimeType,
    size: document.size,
    uploadedAt: document.uploadedAt
});

/**
 * Verifies a completed Cloudinary upload and attaches it to an application.
 *
 * The client cannot confirm a document merely by submitting a public ID.
 * The service first checks the corresponding upload intent and then
 * retrieves the resource from Cloudinary using server-side credentials.
 *
 * After verification, a MongoDB transaction:
 * - Creates the application document record.
 * - Attaches the document ID to the organization's supportingDocuments.
 * - Atomically changes the upload intent from pending to consumed.
 *
 * This keeps document persistence, application attachment, and intent
 * consumption consistent if any step fails.
 *
 * A consumed intent retains a longer expiry so a repeated confirmation
 * can return the already-created document instead of creating duplicates.
 *
 * @param {Object} params
 * @param {string} params.organizationId Organization application identifier.
 * @param {string} params.userId Authenticated applicant identifier.
 * @param {string} params.publicId Cloudinary public ID returned at initiation.
 * @param {string} params.resourceType Cloudinary resource type.
 * @param {string} params.originalName Original filename.
 * @param {string} params.mimeType Declared MIME type.
 * @param {number} params.size Declared file size in bytes.
 * @param {string} params.title User-facing document title.
 * @returns {Promise<Object>} Safe representation of the confirmed document.
 * @throws {AppError} If the upload intent, Cloudinary resource, or
 *         organization application cannot be verified.
 */
export async function confirmOrganizationApplicationDocument({
    organizationId,
    userId,
    publicId,
    resourceType,
    originalName,
    mimeType,
    size,
    title
}) {
    // Recheck ownership and application status at confirmation time. An
    // application may have changed after the upload intent was created.
    await pendingOrganization(organizationId, userId);

    validate({ originalName, mimeType, size });

    // The intent must belong to this applicant and organization, match the
    // Cloudinary resource type, and remain within its authorized lifetime.
    const intent = await OrganizationApplicationUploadIntent.findOne({
        organization: organizationId,
        user: userId,
        publicId,
        resourceType,
        expiresAt: { $gt: new Date() }
    }).lean();

    if (
        !intent ||
        intent.originalName !== path.basename(originalName) ||
        intent.mimeType !== mimeType ||
        intent.size !== size ||
        intent.title !== title.trim()
    ) {
        throw new AppError(
            "Upload authorization is missing, expired, or does not match this file.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    // Make confirmation idempotent: a retry after a successful confirmation
    // returns the existing document rather than creating another record.
    if (intent.status === "consumed") {
        const existing = await OrganizationApplicationDocument.findById(
            intent.document
        ).lean();

        if (existing) return safeDocument(existing);

        throw new AppError(
            "The confirmed document is no longer available.",
            409,
            "UPLOAD_INTENT_INVALID"
        );
    }

    configured();

    let resource;

    try {
        // Verify the uploaded resource directly with Cloudinary. Client-provided
        // metadata is not sufficient proof that the file exists or belongs to
        // the intended upload.
        resource = await cloudinary.api.resource(publicId, {
            resource_type: resourceType,
            type: "authenticated"
        });
    } catch {
        throw new AppError(
            "Unable to verify the uploaded file with Cloudinary.",
            502,
            "EXTERNAL_SERVICE_ERROR"
        );
    }

    // Check resource identity, storage location, resource type, and actual
    // byte size before allowing the file to become an application attachment.
    if (
        resource.public_id !== publicId ||
        resource.resource_type !== resourceType ||
        resource.type !== "authenticated" ||
        resource.asset_folder !==
            `ascendra/organization-applications/${organizationId}` ||
        resource.bytes !== size ||
        (resourceType === "image" &&
            !(
                {
                    "image/jpeg": ["jpg", "jpeg"],
                    "image/png": ["png"]
                }[mimeType] || []
            ).includes(resource.format))
    ) {
        throw new AppError(
            "Uploaded resource ownership or format could not be verified.",
            400,
            "UPLOAD_VERIFICATION_FAILED"
        );
    }

    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            // Re-read the intent inside the transaction. Another confirmation
            // request may have consumed it after the initial lookup.
            const current = await OrganizationApplicationUploadIntent.findById(
                intent._id
            )
                .session(session)
                .lean();

            if (current?.status === "consumed") {
                // Concurrent confirmations should converge on the same document.
                result = safeDocument(
                    await OrganizationApplicationDocument.findById(
                        current.document
                    )
                        .session(session)
                        .lean()
                );
                return;
            }

            const [document] = await OrganizationApplicationDocument.create(
                [
                    {
                        originalName: path.basename(originalName),
                        title: title.trim(),
                        storageKey: `${resourceType}:${publicId}`,
                        resourceType,
                        mimeType,
                        size: resource.bytes
                    }
                ],
                { session }
            );

            // Attach the document only while the application is still pending
            // and owned by the applicant performing the confirmation.
            const attached = await Organization.updateOne(
                {
                    _id: organizationId,
                    createdBy: userId,
                    status: "pending"
                },
                {
                    $addToSet: { supportingDocuments: document._id }
                },
                { session }
            );

            if (!attached.matchedCount) {
                throw new AppError(
                    "Application review has already finished. Documents can only be attached to a pending application.",
                    409,
                    "APPLICATION_CHANGED"
                );
            }

            // Claim the upload intent atomically. The pending-status and expiry
            // conditions prevent concurrent requests or expired authorizations
            // from consuming the same intent more than once.
            const claimed = await OrganizationApplicationUploadIntent.updateOne(
                {
                    _id: intent._id,
                    status: "pending",
                    expiresAt: { $gt: new Date() }
                },
                {
                    $set: {
                        status: "consumed",
                        document: document._id,
                        // Retain the consumed intent temporarily for idempotent retries.
                        expiresAt: new Date(Date.now() + 86400000)
                    }
                },
                { session }
            );

            if (!claimed.modifiedCount) {
                throw new AppError(
                    "The upload has expired.",
                    409,
                    "UPLOAD_INTENT_INVALID"
                );
            }

            result = safeDocument(document);
        });
    } finally {
        // Sessions must be closed even when a transaction or validation step
        // throws, otherwise database resources may remain occupied.
        await session.endSession();
    }

    return result;
}

/**
 * Lists the supporting documents attached to an organization application.
 *
 * Applicants can access their own application documents. Trusted
 * platform-level callers can also list documents by explicitly supplying
 * the platform authorization flag.
 *
 * The organization record is the ownership boundary: document IDs are
 * resolved only from its supportingDocuments array.
 *
 * @param {Object} params
 * @param {string} params.organizationId Organization application identifier.
 * @param {string} params.userId Authenticated user identifier.
 * @param {boolean} [params.platform=false] Whether the caller has
 *        platform-level access.
 * @returns {Promise<Object[]>} Safe document representations, newest first.
 * @throws {AppError} If the organization application cannot be accessed.
 */
export async function listOrganizationApplicationDocuments({
    organizationId,
    userId,
    platform = false
}) {
    const org = await organization(organizationId, userId, platform);

    return (
        await OrganizationApplicationDocument.find({
            _id: { $in: org.supportingDocuments ?? [] }
        })
            .sort({ uploadedAt: -1 })
            .lean()
    ).map(safeDocument);
}

/**
 * Removes an applicant-owned document from a pending application.
 *
 * The application reference and document record are deleted atomically.
 * Cloudinary cleanup runs only after the transaction commits.
 *
 * @param {Object} params
 * @param {string} params.organizationId Organization application identifier.
 * @param {string} params.userId Authenticated applicant identifier.
 * @param {string} params.documentId Application document identifier.
 * @returns {Promise<{id: string, cleanupPending: boolean}>} Deletion result.
 * @throws {AppError} If the caller cannot remove the document.
 */
export async function deleteOrganizationApplicationDocument({
    organizationId,
    userId,
    documentId
}) {
    if (
        !mongoose.isValidObjectId(organizationId) ||
        !mongoose.isValidObjectId(userId) ||
        !mongoose.isValidObjectId(documentId)
    ) {
        throw new AppError(
            "Invalid organization or document identifier.",
            400,
            "VALIDATION_ERROR"
        );
    }

    const session = await mongoose.startSession();
    let deletedDocument;

    try {
        await session.withTransaction(async () => {
            const org = await Organization.findOne({
                _id: organizationId,
                createdBy: userId,
                status: "pending",
                supportingDocuments: documentId
            })
                .select("_id")
                .session(session)
                .lean();

            if (!org) {
                throw new AppError(
                    "Document was not found in this pending application.",
                    404,
                    "NOT_FOUND"
                );
            }

            deletedDocument = await OrganizationApplicationDocument.findById(
                documentId
            )
                .session(session)
                .lean();

            if (!deletedDocument) {
                throw new AppError(
                    "Document was not found in this pending application.",
                    404,
                    "NOT_FOUND"
                );
            }

            const detached = await Organization.updateOne(
                {
                    _id: organizationId,
                    createdBy: userId,
                    status: "pending",
                    supportingDocuments: documentId
                },
                { $pull: { supportingDocuments: documentId } },
                { session }
            );

            const removed = await OrganizationApplicationDocument.deleteOne(
                { _id: documentId },
                { session }
            );

            if (!detached.modifiedCount || removed.deletedCount !== 1) {
                throw new AppError(
                    "The application document changed before it could be removed.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }
        });
    } finally {
        await session.endSession();
    }

    const separatorIndex = deletedDocument.storageKey.indexOf(":");
    const storedResourceType = deletedDocument.storageKey.slice(
        0,
        separatorIndex
    );
    const publicId = deletedDocument.storageKey.slice(separatorIndex + 1);
    let cleanupPending = false;

    try {
        if (
            separatorIndex < 1 ||
            !publicId ||
            storedResourceType !== deletedDocument.resourceType
        ) {
            throw new Error("Invalid application document storage reference.");
        }

        await deletePrivateCloudinaryResource({
            publicId,
            resourceType: deletedDocument.resourceType
        });
    } catch {
        cleanupPending = true;
    }

    return {
        id: String(documentId),
        cleanupPending
    };
}

/**
 * Creates a short-lived private access response for an application document.
 *
 * The requested document must be referenced by the organization application.
 * This prevents a caller from using a valid document ID belonging to another
 * application to access that file.
 *
 * The actual private-file delivery behavior is delegated to the shared
 * professional-document service so that private storage access follows the
 * same established delivery contract.
 *
 * @param {Object} params
 * @param {string} params.organizationId Organization application identifier.
 * @param {string} params.userId Authenticated user identifier.
 * @param {boolean} [params.platform=false] Whether the caller has
 *        platform-level access.
 * @param {string} params.documentId Requested document identifier.
 * @returns {Promise<Object>} Private file access information.
 * @throws {AppError} If the organization or document cannot be accessed.
 */
export async function getOrganizationApplicationDocumentAccess({
    organizationId,
    userId,
    platform = false,
    documentId
}) {
    const org = await organization(organizationId, userId, platform);

    // Enforce the relationship between the requested document and the
    // organization application instead of querying by document ID alone.
    const document = await OrganizationApplicationDocument.findOne({
        _id: { $eq: documentId, $in: org.supportingDocuments || [] }
    }).lean();

    if (!document) {
        throw new AppError(
            "Document was not found in this application.",
            404,
            "NOT_FOUND"
        );
    }

    return createPrivateFileAccess(document);
}
