/**
 * @file evidenceAttachment.controller.js
 * Evidence Attachment Controller
 *
 * Implements HTTP handlers for competency evidence attachment operations.
 *
 * Responsibilities:
 * - Construct the authenticated organization context.
 * - Extract validated route parameters and request bodies.
 * - Delegate attachment operations to the attachment service.
 * - Set HTTP response headers where required.
 * - Format responses using ApiResponse.
 * - Forward asynchronous errors to Express error handling middleware.
 *
 * Controllers do not implement storage operations or database
 * transaction logic.
 *
 * @module competencyEvidence/attachments/evidenceAttachment.controller.js
 * @description Evidence Attachment Controller Implements HTTP handlers for competency evidence attachment operations.
 */

import asyncHandler from "../../../core/utils/asyncHandler.js";
import ApiResponse from "../../../core/responses/ApiResponse.js";

import {
    initiateEvidenceAttachmentUpload,
    confirmEvidenceAttachmentUpload,
    registerEvidenceAttachment,
    getEvidenceAttachmentAccess,
    removeEvidenceAttachment
} from "./evidenceAttachment.service.js";

/**
 * Build the authenticated context used by evidence attachment services.
 *
 * The user role is taken from the authenticated user object to preserve
 * the role check used by the original evidence attachment workflow.
 *
 * @param {Object} req - Express request object.
 * @returns {Object} Evidence attachment request context.
 */
function getEvidenceAttachmentContext(req) {
    return {
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.user.role
    };
}

/**
 * Initiate a direct evidence attachment upload.
 *
 * @route POST /:id/attachment/upload/initiate
 * @access Trainer
 */
export const initiateEvidenceAttachmentController = asyncHandler(
    async (req, res) => {
        const result = await initiateEvidenceAttachmentUpload(
            getEvidenceAttachmentContext(req),
            req.validated.params.id,
            req.validated.body
        );

        return ApiResponse.ok(
            res,
            "Evidence direct upload initialized.",
            result
        );
    }
);

/**
 * Confirm and register a direct-uploaded evidence attachment.
 *
 * @route POST /:id/attachment/upload/confirm
 * @access Trainer
 */
export const confirmEvidenceAttachmentController = asyncHandler(
    async (req, res) => {
        const result = await confirmEvidenceAttachmentUpload(
            getEvidenceAttachmentContext(req),
            req.validated.params.id,
            req.validated.body
        );

        return ApiResponse.ok(res, "Evidence attachment registered.", result);
    }
);

/**
 * Upload and register an evidence attachment through the application server.
 *
 * The Multer middleware populates req.file before this controller runs.
 *
 * @route POST /:id/attachment
 * @access Trainer
 */
export const uploadEvidenceAttachmentController = asyncHandler(
    async (req, res) => {
        const result = await registerEvidenceAttachment(
            getEvidenceAttachmentContext(req),
            req.validated.params.id,
            req.file
        );

        return ApiResponse.ok(res, "Attachment registered.", result);
    }
);

/**
 * Generate authorized access information for an evidence attachment.
 *
 * Cache-Control is set to no-store because the response contains
 * temporary access information for a potentially private evidence file.
 *
 * @route GET /:id/attachment/access
 * @access Admin, Trainer
 */
export const getEvidenceAttachmentAccessController = asyncHandler(
    async (req, res) => {
        const result = await getEvidenceAttachmentAccess(
            getEvidenceAttachmentContext(req),
            req.validated.params.id
        );

        res.set("Cache-Control", "no-store");

        return ApiResponse.ok(
            res,
            "Evidence attachment access granted.",
            result
        );
    }
);

/** Remove an attachment from the authenticated trainer's draft. */
export const removeEvidenceAttachmentController = asyncHandler(
    async (req, res) => {
        const result = await removeEvidenceAttachment(
            getEvidenceAttachmentContext(req),
            req.validated.params.id
        );
        return ApiResponse.ok(res, "Draft attachment removed.", result);
    }
);
