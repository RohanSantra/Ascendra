/**
 * @file tenantEntry.middleware.js
 * Tenant Entry Middleware
 *
 * Provides Express middleware for controlling access to organization
 * application and tenant-membership entry workflows.
 *
 * Responsibilities:
 * - Enforce the platform-wide organization application setting.
 * - Prevent platform administrators from entering organization-member
 *   workflows.
 *
 * Security boundaries:
 * - Organization application availability is controlled by platform
 *   settings rather than organization-level configuration.
 * - Platform administrators operate at the platform level and must not
 *   become organization members through tenant-entry workflows.
 * - These middleware functions complement authentication and route-level
 *   authorization; they do not replace them.
 *
 * @module auth/tenantEntry.middleware.js
 * @description Enforces platform-controlled organization entry restrictions.
 */

import AppError from "../../core/errors/AppError.js";
import asyncHandler from "../../core/utils/asyncHandler.js";

import PlatformSettings from "../settings/platformSettings.model.js";

/**
 * Require organization applications to be open.
 *
 * Reads the platform settings document and checks whether organization
 * applications are currently enabled.
 *
 * When `allowOrganizationApplications` is explicitly false, the request
 * is rejected with an application-closed error.
 *
 * If the setting is missing or the settings document does not exist,
 * the middleware currently permits the request. This preserves the
 * existing default-open behavior.
 *
 * The query selects only the setting required by this middleware to avoid
 * retrieving unrelated platform configuration.
 *
 * @route Middleware
 * @access Public routes that allow organization applications.
 *
 * @param {import("express").Request} _req - Express request.
 * @param {import("express").Response} _res - Express response.
 * @param {import("express").NextFunction} next - Express next callback.
 * @returns {Promise<void>} Continues the request when applications are open.
 * @throws {AppError} When organization applications are closed.
 */
export const requireOrganizationApplicationsOpen = asyncHandler(
    async (_req, _res, next) => {
        const settings = await PlatformSettings.findOne({
            key: "platform"
        })
            .select("allowOrganizationApplications")
            .lean();

        /*
         * Only an explicit false value closes organization applications.
         * Missing settings retain the current default-open behavior.
         */
        if (settings?.allowOrganizationApplications === false) {
            throw new AppError(
                "New organization applications are currently closed.",
                403,
                "APPLICATIONS_CLOSED"
            );
        }

        next();
    }
);

/**
 * Prevent platform administrators from entering tenant-member workflows.
 *
 * Platform administrators are platform operators, not organization
 * members. They must use platform-level workflows rather than obtaining
 * organization membership through tenant registration or entry routes.
 *
 * This middleware assumes authentication middleware has already populated
 * `req.user`.
 *
 * Requests without the platform administrator role continue to the next
 * middleware, where organization membership and role authorization must
 * still be verified.
 *
 * @route Middleware
 * @access Authenticated tenant-entry routes.
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} _res - Express response.
 * @param {import("express").NextFunction} next - Express next callback.
 * @returns {void} Continues the request for permitted identities.
 * @throws {AppError} When the authenticated identity is a platform admin.
 */
export const requireTenantIdentity = (req, _res, next) => {
    /*
     * Platform administrators are intentionally excluded from
     * organization-member identity workflows.
     */
    if (req.user?.platformRole === "platform_admin") {
        return next(
            new AppError(
                "Platform administrators cannot become organization members.",
                403,
                "PLATFORM_TENANT_ACCESS_DENIED"
            )
        );
    }

    next();
};
