/**
 * @file settings.controller.js
 * @description HTTP controllers for platform and organization settings.
 *
 * Controllers delegate validation to route middleware and business logic
 * to settings.service.js. They do not perform database operations directly.
 *
 * @module settings/settings.controller.js
 */

import asyncHandler from "../../core/utils/asyncHandler.js";
import ApiResponse from "../../core/responses/ApiResponse.js";

import {
    getPublicPlatformSettings,
    getPlatformSettings,
    updatePlatformSettings,
    getOrganizationSettings,
    updateOrganizationSettings
} from "./settings.service.js";

/**
 * Returns the authenticated user's public support configuration.
 *
 * @route GET /platform/public
 * @access Authenticated users
 */
export const getPublicPlatformSettingsController = asyncHandler(
    async (_req, res) => {
        const settings = await getPublicPlatformSettings();

        return ApiResponse.ok(
            res,
            "Support configuration retrieved.",
            settings
        );
    }
);

/**
 * Returns platform settings and infrastructure configuration indicators.
 *
 * @route GET /platform
 * @access Platform administrators
 */
export const getPlatformSettingsController = asyncHandler(async (_req, res) => {
    const settings = await getPlatformSettings();

    return ApiResponse.ok(res, "Platform settings retrieved.", settings);
});

/**
 * Updates global platform configuration.
 *
 * The platform administrator identity comes from authentication middleware.
 * Only the validated request body is passed to the service.
 *
 * @route PUT /platform
 * @access Platform administrators with manage_settings permission
 */
export const updatePlatformSettingsController = asyncHandler(
    async (req, res) => {
        const { expectedRevision, ...data } = req.validated.body;

        const settings = await updatePlatformSettings({
            data,
            expectedRevision,
            userId: req.user.userId
        });

        return ApiResponse.ok(res, "Platform settings saved.", settings);
    }
);

/**
 * Returns settings for the authenticated user's active organization.
 *
 * The tenant identifier is taken from req.user.orgId, which is populated
 * by the organization membership middleware.
 *
 * @route GET /organization
 * @access Organization administrators
 */
export const getOrganizationSettingsController = asyncHandler(
    async (req, res) => {
        const settings = await getOrganizationSettings(req.user.orgId);

        return ApiResponse.ok(
            res,
            "Organization settings retrieved.",
            settings
        );
    }
);

/**
 * Updates settings for the authenticated user's active organization.
 *
 * The controller separates expectedRevision and timezone from the remaining
 * settings fields before delegating to the service.
 *
 * @route PUT /organization
 * @access Organization administrators
 */
export const updateOrganizationSettingsController = asyncHandler(
    async (req, res) => {
        const { expectedRevision, timezone, ...data } = req.validated.body;

        const settings = await updateOrganizationSettings({
            organizationId: req.user.orgId,
            userId: req.user.userId,
            data,
            timezone,
            expectedRevision
        });

        return ApiResponse.ok(res, "Organization settings saved.", settings);
    }
);
