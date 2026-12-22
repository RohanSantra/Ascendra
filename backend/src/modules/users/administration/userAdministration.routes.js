/**
 * @file userAdministration.routes.js
 * @description Registers authenticated platform user administration routes.
 *
 * Responsibilities:
 * - Apply authentication and platform administrator authorization.
 * - Validate incoming query parameters, route parameters, and request bodies.
 * - Delegate HTTP handling to the user administration controller.
 *
 * @module users/administration/userAdministration.routes.js
 */

import { Router } from "express";
import { authenticate } from "../../auth/auth.middleware.js";

import { authorizePlatformAdmin } from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import asyncHandler from "../../../core/utils/asyncHandler.js";

import {
    administerUserRequestSchema,
    listPlatformUsersRequestSchema
} from "./userAdministration.validation.js";

import {
    getPlatformUsers,
    updatePlatformUser
} from "./userAdministration.controller.js";

const router = Router();

/**
 * @route USE /
 * @description Requires authentication and platform administrator access.
 * @access Authenticated platform administrator
 */
router.use(authenticate, authorizePlatformAdmin);

/**
 * @route GET /
 * @description Retrieves a filtered and paginated platform user list.
 * @access Platform administrator
 */
router.get(
    "/",
    validateRequest(listPlatformUsersRequestSchema, { query: true }),
    asyncHandler(getPlatformUsers)
);

/**
 * @route PATCH /:id
 * @description Updates a user's global account access or platform privileges.
 * @access Platform administrator
 */
router.patch(
    "/:id",
    validateRequest(administerUserRequestSchema, {
        params: true,
        body: true
    }),
    asyncHandler(updatePlatformUser)
);

export default router;
