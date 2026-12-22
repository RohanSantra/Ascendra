/**
 * @file supportCase.middleware.js
 * @module support/shared/supportCase.middleware.js
 * @description Resolves explicit support scope before organization membership checks.
 */
import { loadOrganizationMembership } from "../../auth/authorization.middleware.js";
import AppError from "../../../core/errors/AppError.js";
import { caseContextQuery } from "../supportCase.validation.js";

/**
 * Resolves the requested support scope and loads organization membership
 * when the request targets organization support.
 *
 * Platform requests continue to platform-level authorization in the
 * relevant service operations.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @param {Function} next Express next middleware.
 * @returns {void}
 */
export function resolveSupportScope(req, res, next) {
    const parsed = caseContextQuery.safeParse({
        scope: req.query.scope
    });

    if (!parsed.success) {
        return next(
            new AppError(
                "Select organization or platform support.",
                422,
                "SUPPORT_SCOPE_REQUIRED"
            )
        );
    }

    req.supportScope = parsed.data.scope;

    if (req.supportScope === "organization") {
        return loadOrganizationMembership(req, res, next);
    }

    return next();
}
