/**
 * @file supportCase.attachment.service.js
 * @description Validates and stores support-case attachments.
 *
 * Responsibilities:
 * - Verify file signatures instead of trusting the supplied MIME type.
 * - Enforce the 5 MB upload limit.
 * - Restrict uploads to PNG, JPEG and PDF.
 * - Enforce the three-attachment case limit atomically.
 * - Store attachment metadata and binary data.
 * - Record attachment activity and notify the relevant case participants.
 *
 * Security boundaries:
 * - The caller must have access to the support case.
 * - Closed cases cannot receive attachments.
 * - File content is checked using magic bytes.
 * - The attachment counter is updated atomically to prevent concurrent
 *   uploads from exceeding the case limit.
 * - The atomic case update repeats scope and organization constraints.
 *
 * @module support/attachments/supportCase.attachment.service.js
 */

import mongoose from "mongoose";

import SupportCase, { CaseAttachment } from "../supportCase.model.js";

import AppError from "../../../core/errors/AppError.js";

import {
    audit,
    notify,
    notifyHandlers
} from "../shared/supportCase.notification.service.js";

import { loadCase } from "../shared/supportCase.access.service.js";

/**
 * Determines the actual supported MIME type from the file signature.
 *
 * The supplied Content-Type header is not trusted. The function recognizes
 * only PNG, JPEG and PDF signatures and rejects buffers outside the
 * permitted size range.
 *
 * @param {Buffer} buffer Uploaded file bytes.
 * @returns {"image/png"|"image/jpeg"|"application/pdf"|null}
 *          Detected MIME type, or null for unsupported content.
 */
export function sniffAttachment(buffer) {
    if (
        !Buffer.isBuffer(buffer) ||
        buffer.length < 8 ||
        buffer.length > 5 * 1024 * 1024
    ) {
        return null;
    }

    // PNG signature: 89 50 4E 47 0D 0A 1A 0A.
    if (
        buffer
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ) {
        return "image/png";
    }

    // JPEG files begin with the SOI marker followed by a marker prefix.
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return "image/jpeg";
    }

    // PDF files begin with the literal %PDF- header.
    if (buffer.subarray(0, 5).toString() === "%PDF-") {
        return "application/pdf";
    }

    return null;
}

/**
 * Uploads an attachment to an accessible support case.
 *
 * The case attachment counter and revision are incremented in the same
 * transaction as the attachment creation. This prevents concurrent
 * requests from exceeding the three-file limit.
 *
 * After a successful upload:
 * - Reporter uploads notify the case handlers.
 * - Handler uploads notify the reporter.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} id Support-case identifier.
 * @param {Object} file Uploaded file data.
 * @param {Buffer} file.buffer File bytes.
 * @param {string} file.name Validated filename.
 * @param {string} file.mimeType Supplied MIME type from the request.
 * @returns {Promise<Object>} Safe attachment metadata.
 * @throws {AppError} If access is denied, the case is closed, the file is
 *         invalid, or the attachment limit has been reached.
 */
export async function attachToCase(context, id, { buffer, name, mimeType }) {
    const item = await loadCase(context, id);

    if (item.status === "closed") {
        throw new AppError(
            "Reopen the case before attaching a file.",
            409,
            "CASE_CLOSED"
        );
    }

    // Compare the detected file signature with the request MIME type.
    // A client cannot make unsupported content acceptable by changing
    // the Content-Type header.
    if (sniffAttachment(buffer) !== mimeType) {
        throw new AppError(
            "Upload a valid PNG, JPEG or PDF of at most 5 MB.",
            422,
            "ATTACHMENT_INVALID"
        );
    }

    const session = await mongoose.startSession();
    let attachment;

    try {
        await session.withTransaction(async () => {
            const filter = {
                _id: id,
                scope: context.scope,
                revision: item.revision,
                attachmentCount: { $lt: 3 },
                status: { $ne: "closed" },
                ...(context.scope === "organization" && {
                    org: context.orgId
                })
            };

            const changed = await SupportCase.updateOne(
                filter,
                {
                    $inc: {
                        attachmentCount: 1,
                        revision: 1
                    }
                },
                { session }
            );

            if (!changed.modifiedCount) {
                throw new AppError(
                    "Case changed or the three attachment limit was reached.",
                    409,
                    "ATTACHMENT_LIMIT"
                );
            }

            [attachment] = await CaseAttachment.create(
                [
                    {
                        case: id,
                        uploadedBy: context.userId,
                        name,
                        mimeType,
                        size: buffer.length,
                        data: buffer
                    }
                ],
                { session }
            );

            await audit(context, item, "support.attachment.added", session);

            // Reporters and handlers receive different notifications.
            // A reporter must not be notified as their own case handler.
            if (String(item.reporter) === String(context.userId)) {
                await notifyHandlers(
                    item,
                    `case:${id}:attachment:${attachment._id}`,
                    session,
                    context.userId
                );
            } else {
                await notify(
                    item,
                    item.reporter,
                    `case:${id}:attachment:${attachment._id}`,
                    session
                );
            }
        });
    } finally {
        await session.endSession();
    }

    // Never return the stored binary data to the upload response.
    return {
        _id: attachment._id,
        name: attachment.name,
        mimeType,
        size: buffer.length
    };
}

/**
 * Loads private attachment bytes only after authorizing the parent case.
 * The case predicate prevents attachment IDs from being reused across cases.
 * @param {object} context Authenticated support access context.
 * @param {string} id Parent case identifier.
 * @param {string} attachmentId Attachment identifier.
 * @returns {Promise<object>} Attachment including its otherwise excluded data.
 * @throws {AppError} When access is denied or the attachment is missing.
 */
export async function getCaseAttachment(context, id, attachmentId) {
    await loadCase(context, id);
    const file = await CaseAttachment.findOne({
        _id: attachmentId,
        case: id
    }).select("+data");
    if (!file) throw new AppError("Attachment not found.", 404, "NOT_FOUND");
    return file;
}
