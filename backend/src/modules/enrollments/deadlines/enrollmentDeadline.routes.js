/**
 * @file enrollmentDeadline.routes.js
 * @module enrollments/deadlines/enrollmentDeadline.routes.js
 * @description
 * Registers authenticated, tenant-scoped enrollment deadline routes.
 *
 * Authentication establishes the user identity, organization membership
 * resolves the active tenant context, and role authorization restricts
 * deadline management to administrators and trainers.
 *
 * Request validation runs before the controller.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import { updateEnrollmentDeadlineSchema } from "./enrollmentDeadline.validation.js";

import { updateEnrollmentDeadlineController } from "./enrollmentDeadline.controller.js";

const router = Router();

/**
 * @route PATCH /enrollments/:id/deadline
 * @description Updates the deadline of an active enrollment.
 * @access Private - Organization admin or trainer.
 *
 * Middleware order:
 * 1. Authenticate the user.
 * 2. Load the active organization membership.
 * 3. Authorize the organization role.
 * 4. Validate route parameters and request body.
 * 5. Execute the deadline update controller.
 */
router.patch(
    "/enrollments/:id/deadline",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(updateEnrollmentDeadlineSchema, {
        params: true,
        body: true
    }),
    updateEnrollmentDeadlineController
);

export default router;
