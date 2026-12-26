/**
 * @file evidenceAttachment.routes.js
 * Evidence Attachment Routes
 *
 * Registers authenticated, tenant-scoped competency evidence attachment
 * endpoints.
 *
 * Responsibilities:
 * - Apply authentication and organization membership middleware.
 * - Enforce administrator and trainer role restrictions.
 * - Apply upload rate limiting.
 * - Configure Multer for server-mediated uploads.
 * - Translate Multer errors into application errors.
 * - Validate request parameters and metadata.
 * - Delegate HTTP handling to attachment controllers.
 *
 * Supported upload workflows:
 * - Direct upload: browser uploads directly to the storage provider.
 * - Server-mediated upload: browser uploads through the application API.
 *
 * @module competencyEvidence/attachments/evidenceAttachment.routes.js
 * @description Registers authenticated competency evidence attachment routes.
 */

import {
    receiveFile,
    uploadLimit,
    ensureEditableEvidence
} from "./evidenceAttachment.middleware.js";

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import {
    evidenceAttachmentParamsSchema,
    initiateEvidenceUploadSchema,
    confirmEvidenceUploadSchema
} from "./evidenceAttachment.validation.js";

import {
    initiateEvidenceAttachmentController,
    confirmEvidenceAttachmentController,
    uploadEvidenceAttachmentController,
    getEvidenceAttachmentAccessController,
    removeEvidenceAttachmentController
} from "./evidenceAttachment.controller.js";

const router = Router();

/*
 * Shared authentication and organization membership middleware.
 *
 * Only organization administrators and trainers can access attachment
 * endpoints. Individual mutation routes further restrict access to trainers.
 */
const readers = [
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer")
];

/*
 * Validate evidence identifiers for routes that do not require a body.
 */
const validateEvidenceParams = validateRequest(evidenceAttachmentParamsSchema, {
    params: true
});

/**
 * @route POST /:id/attachment/upload/initiate
 * @description Creates authorization for a direct evidence attachment upload.
 * @access Trainer
 */
router.post(
    "/:id/attachment/upload/initiate",
    ...readers,
    authorizeRoles("trainer"),
    uploadLimit,

    validateRequest(initiateEvidenceUploadSchema, {
        params: true,
        body: true
    }),

    initiateEvidenceAttachmentController
);

/**
 * @route POST /:id/attachment/upload/confirm
 * @description Verifies a direct upload and registers the evidence attachment.
 * @access Trainer
 */
router.post(
    "/:id/attachment/upload/confirm",
    ...readers,
    authorizeRoles("trainer"),

    validateRequest(confirmEvidenceUploadSchema, {
        params: true,
        body: true
    }),

    confirmEvidenceAttachmentController
);

/**
 * @route POST /:id/attachment
 * @description Uploads and registers an evidence attachment through the API.
 * @access Trainer
 */
router.post(
    "/:id/attachment",
    ...readers,
    authorizeRoles("trainer"),

    validateEvidenceParams,
    uploadLimit,

    /*
     * Check evidence editability before accepting the multipart file.
     * This avoids buffering a file when the evidence cannot be modified.
     */
    ensureEditableEvidence,

    receiveFile,
    uploadEvidenceAttachmentController
);

/**
 * @route GET /:id/attachment/access
 * @description Generates authorized access information for an evidence file.
 * @access Admin, Trainer
 */
router.get(
    "/:id/attachment/access",
    ...readers,
    validateEvidenceParams,
    getEvidenceAttachmentAccessController
);

router.delete(
    "/:id/attachment",
    ...readers,
    authorizeRoles("trainer"),
    validateEvidenceParams,
    removeEvidenceAttachmentController
);

export default router;
