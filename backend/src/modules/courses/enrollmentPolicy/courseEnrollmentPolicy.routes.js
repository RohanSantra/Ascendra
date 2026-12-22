/**
 * @file courseEnrollmentPolicy.routes.js
 *
 * This module registers authenticated, tenant-scoped course enrollment
 * policy routes.
 *
 * It connects authentication, organization membership loading, role-based
 * authorization, request validation, and the corresponding controllers.
 *
 * Business logic and API response construction are delegated to the
 * controller and service layers.
 *
 * @module courses/enrollmentPolicy/courseEnrollmentPolicy.routes.js
 * @description Registers course enrollment policy API routes.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import {
    enrollmentPolicyParamsSchema,
    updateEnrollmentPolicySchema
} from "./courseEnrollmentPolicy.validation.js";

import {
    getEnrollmentPolicyController,
    updateEnrollmentPolicyController
} from "./courseEnrollmentPolicy.controller.js";

const router = Router();

/**
 * Shared middleware for protected enrollment policy routes.
 *
 * Authentication establishes the user identity. Organization membership
 * loading resolves the tenant context, and role authorization restricts
 * policy management to administrators and trainers.
 */
const protect = [
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer")
];

/**
 * @route GET /:id/enrollment-policy
 * @description Retrieves the enrollment policy for a course.
 * @access Admin, Trainer
 */
router.get(
    "/:id/enrollment-policy",
    ...protect,
    validateRequest(enrollmentPolicyParamsSchema, {
        params: true
    }),
    getEnrollmentPolicyController
);

/**
 * @route PUT /:id/enrollment-policy
 * @description Updates the enrollment policy for a course.
 * @access Admin, Trainer
 */
router.put(
    "/:id/enrollment-policy",
    ...protect,
    validateRequest(updateEnrollmentPolicySchema, {
        params: true,
        body: true
    }),
    updateEnrollmentPolicyController
);

/**
 * Exports the configured course enrollment policy router.
 *
 * @type {import("express").Router}
 */
export default router;
