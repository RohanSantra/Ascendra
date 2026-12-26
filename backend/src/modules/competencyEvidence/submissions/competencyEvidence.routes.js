/**
 * @file competencyEvidence.routes.js
 * @module competencyEvidence/submissions/competencyEvidence.routes.js
 * @description Composes routes and access middleware for trainer evidence submissions.
 */

import evidenceAttachmentRoutes from "../attachments/evidenceAttachment.routes.js";

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import {
    createEvidenceSchema,
    updateEvidenceSchema,
    evidenceIdParamsSchema,
    evidenceListQuerySchema
} from "./competencyEvidence.validation.js";

import {
    createEvidenceHandler,
    listMyEvidenceHandler,
    getMyEvidenceHandler,
    deleteMyEvidenceHandler,
    updateMyEvidenceDraftHandler,
    submitMyEvidenceDraftHandler
} from "./competencyEvidence.controller.js";

const router = Router();
/**
 * @route USE the module router
 * @description Registers the USE route for the module router.
 */
router.use(evidenceAttachmentRoutes);

/**
 * @name trainerOnly
 * @description Applies authentication, organization membership
 * validation, and trainer role authorization.
 */
const trainerOnly = [
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainer")
];

/**
 * @route POST /
 * @description Submits new competency evidence.
 * @access Trainer
 */
router.post(
    "/",
    ...trainerOnly,
    validateRequest(createEvidenceSchema, {
        body: true
    }),
    createEvidenceHandler
);

router.put(
    "/:id",
    ...trainerOnly,
    validateRequest(updateEvidenceSchema, { params: true, body: true }),
    updateMyEvidenceDraftHandler
);

router.post(
    "/:id/submit",
    ...trainerOnly,
    validateRequest(evidenceIdParamsSchema, { params: true }),
    submitMyEvidenceDraftHandler
);

/**
 * @route GET /
 * @description Retrieves the authenticated trainer's evidence
 * with pagination and optional filters.
 * @access Trainer
 */
router.get(
    "/",
    ...trainerOnly,
    validateRequest(evidenceListQuerySchema, {
        query: true
    }),
    listMyEvidenceHandler
);

/**
 * @route GET /:id
 * @description Retrieves an individual evidence record
 * belonging to the authenticated trainer.
 * @access Trainer
 */
router.get(
    "/:id",
    ...trainerOnly,
    validateRequest(evidenceIdParamsSchema, {
        params: true
    }),
    getMyEvidenceHandler
);

/**
 * @route DELETE /:id
 * @description Soft-deletes an evidence record belonging
 * to the authenticated trainer.
 * @access Trainer
 */
router.delete(
    "/:id",
    ...trainerOnly,
    validateRequest(evidenceIdParamsSchema, {
        params: true
    }),
    deleteMyEvidenceHandler
);

/**
 * Provides router for this module.
 */
export default router;
