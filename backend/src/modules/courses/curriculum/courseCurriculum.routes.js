/**
 * @file courseCurriculum.routes.js
 *
 * This module registers authenticated, tenant-scoped course curriculum and
 * completion routes.
 *
 * It connects authentication, organization membership loading, role-based
 * authorization, request validation, and the corresponding controllers.
 *
 * Business logic and API response construction are delegated to the
 * controller and service layers.
 *
 * @module courses/curriculum/courseCurriculum.routes.js
 * @description Registers course curriculum and completion API routes.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import {
    curriculumParamsSchema,
    saveCurriculumSchema,
    publishCurriculumSchema
} from "./courseCurriculum.validation.js";

import {
    getCurriculumController,
    saveCurriculumController,
    publishCurriculumController,
    getCompletionController,
    completeCourseController
} from "./courseCurriculum.controller.js";

const router = Router();

/**
 * Shared middleware for protected organization-scoped curriculum routes.
 *
 * Authentication establishes the user's identity. Organization membership
 * loading resolves the active tenant membership before route-level role
 * authorization is evaluated.
 */
const protect = [authenticate, loadOrganizationMembership];

/**
 * @route GET /:id/curriculum
 * @description Retrieves the curriculum visible to the current user.
 * @access Admin, Trainer, Trainee
 */
router.get(
    "/:id/curriculum",
    ...protect,
    authorizeRoles("admin", "trainer", "trainee"),
    validateRequest(curriculumParamsSchema, { params: true }),
    getCurriculumController
);

/**
 * @route PUT /:id/curriculum
 * @description Saves changes to the course curriculum draft.
 * @access Admin, Trainer
 */
router.put(
    "/:id/curriculum",
    ...protect,
    authorizeRoles("admin", "trainer"),
    validateRequest(saveCurriculumSchema, {
        params: true,
        body: true
    }),
    saveCurriculumController
);

/**
 * @route POST /:id/curriculum/publish
 * @description Publishes the current curriculum draft as a new immutable version.
 * @access Admin, Trainer
 */
router.post(
    "/:id/curriculum/publish",
    ...protect,
    authorizeRoles("admin", "trainer"),
    validateRequest(publishCurriculumSchema, {
        params: true,
        body: true
    }),
    publishCurriculumController
);

/**
 * @route GET /:id/completion
 * @description Retrieves completion requirements and progress for a trainee.
 * @access Trainee
 */
router.get(
    "/:id/completion",
    ...protect,
    authorizeRoles("trainee"),
    validateRequest(curriculumParamsSchema, { params: true }),
    getCompletionController
);

/**
 * @route POST /:id/complete
 * @description Completes the authenticated trainee's course.
 * @access Trainee
 */
router.post(
    "/:id/complete",
    ...protect,
    authorizeRoles("trainee"),
    validateRequest(curriculumParamsSchema, { params: true }),
    completeCourseController
);

/**
 * Exports the configured course curriculum router.
 *
 * @type {import("express").Router}
 */
export default router;
