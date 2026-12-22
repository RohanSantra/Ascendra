/**
 * @file notificationOperations.authorization.js
 * @module notifications/operations/notificationOperations.authorization.js
 * @description Enforces explicit platform or organization scope authorization
 * for notification operations endpoints.
 *
 * Platform operators and organization administrators have separate
 * authorization boundaries. Platform access must never implicitly grant
 * access to organization-scoped notification records.
 */

import AppError from "../../../core/errors/AppError.js";
import { loadOrganizationMembership } from "../../auth/authorization.middleware.js";

/**
 * @name authorizeNotificationOperations
 * @description Requires an authenticated user to explicitly select an
 * authorized notification operations scope.
 *
 * Platform administrators may read platform operations. Mutating platform
 * operations additionally require the manage_settings permission.
 * Organization operations require an organization administrator membership.
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Express next function.
 * @returns {void}
 */
export function authorizeNotificationOperations(req, res, next) {
    const selectedScope = req.query.scope;

    if (selectedScope === "platform") {
        const isPlatformAdmin = req.user.platformRole === "platform_admin";

        const canManagePlatformSettings =
            req.user.platformPermissions?.includes("manage_settings");

        if (
            !isPlatformAdmin ||
            (req.method !== "GET" && !canManagePlatformSettings)
        ) {
            return next(
                new AppError(
                    "Explicit platform operations permission required.",
                    403,
                    "FORBIDDEN"
                )
            );
        }

        return next();
    }

    if (selectedScope !== "organization") {
        return next(
            new AppError("Select an operations scope.", 422, "SCOPE_REQUIRED")
        );
    }

    return loadOrganizationMembership(req, res, (error) => {
        if (error) {
            return next(error);
        }

        if (req.organizationMembership?.role !== "admin") {
            return next(
                new AppError(
                    "Organization administrator required.",
                    403,
                    "FORBIDDEN"
                )
            );
        }

        return next();
    });
}
