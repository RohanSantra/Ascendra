/**
 * @file learningAnalytics.routes.js
 *
 * Registers authenticated, tenant-scoped dashboard routes and connects
 * authentication, organization membership authorization, validation,
 * and analytics controllers.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.routes.js
 * @description Registers authenticated, tenant-scoped dashboard routes and connects authentication, organization membership authorization, validation,
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

import { analyticsQuery } from "./learningAnalytics.validation.js";

import {
    exportLearningAnalytics,
    getLearningAnalytics
} from "./learningAnalytics.controller.js";

const router = Router();

/**
 * @route GET /learning-analytics/export
 * @description Streams all learner records matching the authorized filters.
 * @access Organization admin, trainer
 */
router.get(
    "/learning-analytics/export",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(analyticsQuery, { query: true }),
    asyncHandler(exportLearningAnalytics)
);

/**
 * @route GET /learning-analytics
 * @description Retrieves learning analytics for the authenticated
 * organization administrator or trainer.
 * @access Organization admin, trainer
 */
router.get(
    "/learning-analytics",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(analyticsQuery, { query: true }),
    asyncHandler(getLearningAnalytics)
);

export default router;
