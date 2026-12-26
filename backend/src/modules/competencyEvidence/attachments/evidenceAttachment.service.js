/**
 * @file evidenceAttachment.service.js
 * Evidence Attachment Service
 *
 * Implements the business workflows for competency evidence attachments.
 *
 * Responsibilities:
 * - Retrieve evidence within the active organization.
 * - Enforce evidence ownership and editability.
 * - Enforce trainer profile approval requirements.
 * - Verify direct-upload authorization.
 * - Atomically register direct-uploaded attachments.
 * - Register server-mediated file uploads.
 * - Coordinate cleanup when database registration fails.
 * - Generate authorized attachment access information.
 *
 * Upload infrastructure is delegated to:
 * - evidenceAttachmentDirectUpload.js
 * - evidenceAttachment.storage.js
 *
 * Tenant isolation:
 * Evidence records are always retrieved using the active organization.
 *
 * Concurrency:
 * Trainer profile attachmentRevision is incremented within the
 * registration transaction to serialize attachment changes against
 * trainer profile approval updates.
 *
 * @module competencyEvidence/attachments/evidenceAttachment.service.js
 * @description Evidence Attachment Service Implements the business workflows for competency evidence attachments.
 */

import mongoose from "mongoose";

import CompetencyEvidence from "../submissions/competencyEvidence.model.js";
import TrainerProfile from "../../trainerProfiles/trainerProfile.model.js";

import { getMyEvidenceById } from "../submissions/competencyEvidence.service.js";

import {
    initiateEvidenceDirectUpload,
    verifyEvidenceDirectUpload
} from "./uploads/evidenceDirectUpload.service.js";
import { EvidenceUploadIntent } from "./uploads/evidenceUploadIntent.model.js";

import {
    validateEvidenceFile,
    uploadEvidenceFile,
    deleteEvidenceFile,
    getEvidenceFileAccess
} from "./evidenceAttachment.storage.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Retrieve an evidence record accessible to the current user.
 *
 * Evidence is scoped to the active organization and excludes deleted
 * or superseded records.
 *
 * Trainers are restricted to their own evidence records. Organization
 * administrators can retrieve evidence belonging to their organization.
 *
 * @param {Object} context - Authenticated request context.
 * @param {string} context.orgId - Active organization identifier.
 * @param {string} context.userId - Authenticated user identifier.
 * @param {string} context.role - Authenticated user role.
 * @param {string} evidenceId - Evidence record identifier.
 * @param {Object|null} [session=null] - Optional MongoDB session.
 * @returns {Promise<Object>} Accessible competency evidence document.
 * @throws {AppError} When the evidence record is not accessible.
 */
export async function findEvidence(context, evidenceId, session = null) {
    const evidence = await CompetencyEvidence.findOne({
        _id: evidenceId,
        org: context.orgId,
        isDeleted: false,
        supersededBy: null,

        ...(context.role === "trainer" ? { user: context.userId } : {})
    }).session(session);

    if (!evidence) {
        throw new AppError(
            "Evidence was not found.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    return evidence;
}

/**
 * Verify that an evidence record can receive or change an attachment.
 *
 * Attachment changes are permitted only while evidence remains a draft
 * and the associated trainer profile is pending or approved.
 *
 * The trainer profile must belong to the authenticated user and the
 * active organization.
 *
 * @param {Object} context - Authenticated request context.
 * @param {string} evidenceId - Evidence record identifier.
 * @param {Object|null} [session=null] - Optional MongoDB session.
 * @returns {Promise<Object>} Editable competency evidence document.
 * @throws {AppError} When evidence has already been reviewed or the
 * trainer profile is not eligible.
 */
export async function requireEditableEvidence(
    context,
    evidenceId,
    session = null
) {
    const evidence = await findEvidence(context, evidenceId, session);

    if (evidence.submissionStatus !== "draft") {
        throw new AppError(
            "Only draft evidence attachments can be changed.",
            409,
            "EVIDENCE_REVIEWED"
        );
    }

    /*
     * Attachment operations require an associated trainer profile
     * owned by the authenticated trainer.
     *
     * Pending and approved profiles may manage self-reported evidence.
     */
    const profile = await TrainerProfile.findOne({
        _id: evidence.trainerProfile,
        org: context.orgId,
        user: context.userId,
        "approval.status": {
            $in: ["pending", "approved"]
        }
    }).session(session);

    if (!profile) {
        throw new AppError(
            "A pending or approved trainer profile is required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    return evidence;
}

/** Remove a draft attachment and delete its private storage object. */
export async function removeEvidenceAttachment(context, evidenceId) {
    let removedFile = null;
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            const evidence = await requireEditableEvidence(
                context,
                evidenceId,
                session
            );
            if (!evidence.file) {
                throw new AppError(
                    "No attachment is registered.",
                    404,
                    "RESOURCE_NOT_FOUND"
                );
            }
            removedFile = evidence.file.toObject?.() ?? evidence.file;
            evidence.file = null;
            await evidence.save({ session });
        });
    } finally {
        await session.endSession();
    }

    if (removedFile?.storageProvider === "cloudinary") {
        try {
            await deleteEvidenceFile(removedFile.storageKey);
        } catch {
            // The private object is detached from the evidence record. A
            // storage cleanup failure must not restore a stale attachment.
        }
    }

    return getMyEvidenceById({
        evidenceId,
        orgId: context.orgId,
        userId: context.userId
    });
}

/**
 * Initiate a direct evidence file upload.
 *
 * Confirms that the evidence is editable and does not already have
 * a registered attachment before creating a direct-upload intent.
 *
 * The actual file transfer takes place directly between the browser
 * and the configured storage provider.
 *
 * @param {Object} context - Authenticated trainer context.
 * @param {string} evidenceId - Evidence record identifier.
 * @param {Object} metadata - Validated file metadata.
 * @returns {Promise<Object>} Direct-upload authorization details.
 * @throws {AppError} When the evidence already has an attachment or
 * cannot be modified.
 */
export async function initiateEvidenceAttachmentUpload(
    context,
    evidenceId,
    metadata
) {
    const evidence = await requireEditableEvidence(context, evidenceId);

    if (evidence.file) {
        throw new AppError(
            "An attachment is already registered.",
            409,
            "EVIDENCE_ATTACHMENT_EXISTS"
        );
    }

    return initiateEvidenceDirectUpload({
        orgId: context.orgId,
        userId: context.userId,
        evidenceId: String(evidence._id),
        ...metadata
    });
}

/**
 * Confirm and register a direct-uploaded evidence attachment.
 *
 * The storage provider upload is verified against the existing upload
 * intent before the database registration transaction begins.
 *
 * The transaction:
 * 1. Rechecks evidence editability.
 * 2. Handles an already registered matching attachment.
 * 3. Locks the trainer profile by incrementing attachmentRevision.
 * 4. Registers the verified attachment on the evidence record.
 * 5. Atomically consumes the pending upload intent.
 *
 * An already consumed intent is not consumed again. The final evidence
 * lookup is still performed so the caller receives the current record.
 *
 * @param {Object} context - Authenticated trainer context.
 * @param {string} evidenceId - Evidence record identifier.
 * @param {Object} metadata - Validated upload metadata and provider details.
 * @returns {Promise<Object>} Updated evidence record.
 * @throws {AppError} When upload authorization, evidence state, or
 * trainer approval changes during confirmation.
 */
export async function confirmEvidenceAttachmentUpload(
    context,
    evidenceId,
    metadata
) {
    const existing = await requireEditableEvidence(context, evidenceId);

    const { intent, file } = await verifyEvidenceDirectUpload(
        {
            orgId: context.orgId,
            userId: context.userId,
            evidenceId: String(existing._id),
            ...metadata
        },
        existing.file
    );

    if (intent.status !== "consumed") {
        const session = await mongoose.startSession();

        try {
            await session.withTransaction(async () => {
                const evidence = await requireEditableEvidence(
                    context,
                    evidenceId,
                    session
                );

                /*
                 * Allow a repeated confirmation to succeed when the
                 * same verified attachment has already been registered.
                 */
                if (evidence.file?.storageKey === file.storageKey) {
                    return;
                }

                /*
                 * Incrementing the profile revision creates a write
                 * conflict with concurrent approval/profile updates
                 * participating in the same locking convention.
                 */
                const lockedProfile = await TrainerProfile.findOneAndUpdate(
                    {
                        _id: evidence.trainerProfile,
                        org: context.orgId,
                        user: context.userId,
                        "approval.status": {
                            $in: ["pending", "approved"]
                        }
                    },
                    {
                        $inc: {
                            attachmentRevision: 1
                        }
                    },
                    {
                        session,
                        returnDocument: "after"
                    }
                );

                if (!lockedProfile) {
                    throw new AppError(
                        "Trainer approval changed. Refresh before retrying.",
                        409,
                        "RESOURCE_CONFLICT"
                    );
                }

                /*
                 * Register the attachment only if the evidence still
                 * has no file and remains an editable active record.
                 */
                const updated = await CompetencyEvidence.findOneAndUpdate(
                    {
                        _id: evidence._id,
                        org: context.orgId,
                        user: context.userId,
                        file: null,
                        isDeleted: false,
                        supersededBy: null,
                        "verification.status": "self_reported"
                    },
                    {
                        $set: {
                            file
                        }
                    },
                    {
                        session,
                        returnDocument: "after",
                        runValidators: true
                    }
                );

                if (!updated) {
                    throw new AppError(
                        "Evidence changed during upload.",
                        409,
                        "RESOURCE_CONFLICT"
                    );
                }

                /*
                 * Consume the upload intent in the same transaction
                 * as attachment registration.
                 *
                 * Extending expiresAt retains the consumed intent
                 * temporarily for idempotent confirmation handling.
                 */
                const claimed = await EvidenceUploadIntent.updateOne(
                    {
                        _id: intent._id,
                        status: "pending",
                        expiresAt: {
                            $gt: new Date()
                        }
                    },
                    {
                        $set: {
                            status: "consumed",
                            expiresAt: new Date(Date.now() + 86400000)
                        }
                    },
                    {
                        session
                    }
                );

                if (!claimed.modifiedCount) {
                    throw new AppError(
                        "Upload authorization has expired.",
                        409,
                        "UPLOAD_INTENT_INVALID"
                    );
                }
            });
        } finally {
            await session.endSession();
        }
    }

    return getMyEvidenceById({
        orgId: context.orgId,
        userId: context.userId,
        evidenceId: existing._id
    });
}

/**
 * Register an evidence attachment using the server-mediated upload path.
 *
 * The uploaded file is validated and transferred through the storage
 * service. Database registration then occurs inside a MongoDB transaction.
 *
 * If registration fails after the storage upload succeeds, the uploaded
 * object is deleted to avoid leaving an unreferenced attachment.
 *
 * A verified existing attachment with the same checksum is treated as
 * an idempotent retry.
 *
 * @param {Object} context - Authenticated trainer context.
 * @param {string} evidenceId - Evidence record identifier.
 * @param {Object} uploadedFile - Multer file object.
 * @returns {Promise<Object>} Updated evidence record.
 * @throws {AppError} When the file is invalid, evidence already has a
 * different attachment, or registration conflicts with another update.
 */
export async function registerEvidenceAttachment(
    context,
    evidenceId,
    uploadedFile
) {
    const { checksum } = validateEvidenceFile(uploadedFile);

    const existing = await requireEditableEvidence(context, evidenceId);

    if (existing.file) {
        /*
         * A retry containing the exact same verified file is safe to
         * acknowledge without uploading or registering another object.
         */
        if (
            existing.file.verifiedUpload &&
            existing.file.checksum === checksum
        ) {
            return getMyEvidenceById({
                orgId: context.orgId,
                userId: context.userId,
                evidenceId: existing._id
            });
        }

        throw new AppError(
            "An attachment is already registered. Submit separate evidence for a different document.",
            409,
            "EVIDENCE_ATTACHMENT_EXISTS"
        );
    }

    /*
     * Upload the binary to storage before starting the database transaction.
     * The storage operation is external and cannot participate in the
     * MongoDB transaction.
     */
    const file = await uploadEvidenceFile({
        file: uploadedFile,
        orgId: context.orgId,
        evidenceId: existing._id.toString()
    });

    let session;

    try {
        session = await mongoose.startSession();

        await session.withTransaction(async () => {
            const evidence = await requireEditableEvidence(
                context,
                evidenceId,
                session
            );

            /*
             * Serialize attachment registration against trainer profile
             * approval changes.
             */
            const lockedProfile = await TrainerProfile.findOneAndUpdate(
                {
                    _id: evidence.trainerProfile,
                    org: context.orgId,
                    user: context.userId,
                    "approval.status": {
                        $in: ["pending", "approved"]
                    }
                },
                {
                    $inc: {
                        attachmentRevision: 1
                    }
                },
                {
                    session,
                    returnDocument: "after"
                }
            );

            if (!lockedProfile) {
                throw new AppError(
                    "Trainer approval changed. Refresh before retrying.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }

            /*
             * The conditional update prevents concurrent requests from
             * replacing or overwriting an attachment registered by
             * another request.
             */
            const updated = await CompetencyEvidence.findOneAndUpdate(
                {
                    _id: evidence._id,
                    org: context.orgId,
                    user: context.userId,
                    file: null,
                    isDeleted: false,
                    supersededBy: null,
                    "verification.status": "self_reported"
                },
                {
                    $set: {
                        file
                    }
                },
                {
                    session,
                    returnDocument: "after",
                    runValidators: true
                }
            );

            if (!updated) {
                throw new AppError(
                    "Evidence changed during upload. Refresh before retrying.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }
        });
    } catch (error) {
        /*
         * MongoDB cannot roll back an upload performed by an external
         * storage provider. Remove the uploaded object if registration
         * fails.
         *
         * Cleanup failure is logged for operational follow-up, while
         * the original registration error remains the primary error.
         */
        await deleteEvidenceFile(file.storageKey).catch(() => {
            console.warn("Evidence upload cleanup required:", file.storageKey);
        });

        throw error;
    } finally {
        await session?.endSession();
    }

    return getMyEvidenceById({
        orgId: context.orgId,
        userId: context.userId,
        evidenceId: existing._id
    });
}

/**
 * Generate authorized access information for an evidence attachment.
 *
 * The evidence record is retrieved using the caller's organization
 * and role-specific visibility rules.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {string} evidenceId - Evidence record identifier.
 * @returns {Promise<Object>} Storage access information.
 * @throws {AppError} When evidence or its attachment cannot be found.
 */
export async function getEvidenceAttachmentAccess(context, evidenceId) {
    const evidence = await findEvidence(context, evidenceId);

    if (!evidence.file) {
        throw new AppError(
            "No attachment is registered.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    return getEvidenceFileAccess(
        evidence.file,
        context.orgId,
        evidence._id.toString()
    );
}
