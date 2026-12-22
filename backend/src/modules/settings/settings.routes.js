/**
 * @file settings.routes.js
 * @description Registers platform and organization settings endpoints.
 *
 * Routes compose authentication, authorization, request validation,
 * and controller handlers. Business logic is delegated to controllers
 * and services.
 *
 * @module settings/settings.routes.js
 */

import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";
import {
    loadOrganizationMembership,
    authorizeRoles,
    authorizePlatformAdmin
} from "../auth/authorization.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";
import AppError from "../../core/errors/AppError.js";

import {
    updatePlatformSettingsSchema,
    updateOrganizationSettingsSchema
} from "./settings.validation.js";

import {
    getPublicPlatformSettingsController,
    getPlatformSettingsController,
    updatePlatformSettingsController,
    getOrganizationSettingsController,
    updateOrganizationSettingsController
} from "./settings.controller.js";

const router = Router();

/**
 * Requires the explicit manage_settings platform permission.
 *
 * Platform administrator status alone does not grant access to every
 * platform operation. This additional permission check preserves the
 * least-privilege boundary for settings management.
 */
const requireManageSettings = (req, _res, next) => {
    if (req.user.platformPermissions?.includes("manage_settings")) {
        return next();
    }

    return next(
        new AppError(
            "Explicit platform settings permission required.",
            403,
            "SETTINGS_PERMISSION_REQUIRED"
        )
    );
};

/**
 * @route GET /platform/public
 * @description Retrieves the limited support configuration available to
 * authenticated users.
 * @access Authenticated users
 */
router.get(
    "/platform/public",
    authenticate,
    getPublicPlatformSettingsController
);

/**
 * @route GET /platform
 * @description Retrieves global platform settings and infrastructure
 * configuration indicators.
 * @access Platform administrators
 */
router.get(
    "/platform",
    authenticate,
    authorizePlatformAdmin,
    getPlatformSettingsController
);

/**
 * @route PUT /platform
 * @description Updates global platform settings.
 * @access Platform administrators with manage_settings permission
 */
router.put(
    "/platform",
    authenticate,
    authorizePlatformAdmin,
    requireManageSettings,
    validateRequest(updatePlatformSettingsSchema, { body: true }),
    updatePlatformSettingsController
);

/**
 * @route GET /organization
 * @description Retrieves settings for the authenticated user's active
 * organization.
 * @access Organization administrators
 */
router.get(
    "/organization",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin"),
    getOrganizationSettingsController
);

/**
 * @route PUT /organization
 * @description Updates settings for the authenticated user's active
 * organization.
 * @access Organization administrators
 */
router.put(
    "/organization",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin"),
    validateRequest(updateOrganizationSettingsSchema, { body: true }),
    updateOrganizationSettingsController
);

export default router;
