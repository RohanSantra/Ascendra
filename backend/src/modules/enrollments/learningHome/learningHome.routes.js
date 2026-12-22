/**
 * @file learningHome.routes.js
 * @module enrollments/learningHome/learningHome.routes.js
 * @description
 * Registers authenticated, tenant-scoped learning-home routes.
 *
 * Routes connect authentication, organization membership authorization,
 * request validation, and controllers.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import { learningHomeRequestSchema } from "./learningHome.validation.js";

import { getLearningHomeController } from "./learningHome.controller.js";

const router = Router();

/**
 * @route GET /learning-home
 * @access Authenticated trainee
 * @description Retrieves the trainee's paginated learning home.
 *
 * Authentication and organization membership are verified before
 * allowing access to the trainee-specific learning data.
 */
router.get(
    "/learning-home",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainee"),
    validateRequest(learningHomeRequestSchema, { query: true }),
    getLearningHomeController
);

/**
 * Provides the learning-home router.
 *
 * @name learningHomeRouter
 */
export default router;
