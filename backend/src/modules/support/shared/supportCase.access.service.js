/**
 * @file supportCase.access.service.js
 * @description Centralizes support-case access control, authorization checks,
 * safe response projections, and authorized case retrieval.
 *
 * Responsibilities:
 * - Determine whether a user is an authorized case handler.
 * - Enforce reporter and tenant access boundaries.
 * - Project case records according to the caller's authorization.
 * - Load cases using the authenticated support scope.
 * - Audit denied case-access attempts.
 *
 * Security boundaries:
 * - Reporters are never treated as handlers of their own cases.
 * - Platform administrators cannot access organization cases through
 *   platform-level administrative privileges.
 * - Organization access is restricted to the caller's organization.
 * - Confidential platform cases require explicit permission and an
 *   individual authorized-handler grant.
 * - Unauthorized and nonexistent cases produce the same not-found response.
 *
 * @module support/shared/supportCase.access.service.js
 */

import SupportCase from "../supportCase.model.js";

import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Creates the intentionally generic error returned when a case is missing
 * or the current user is not authorized to access it.
 *
 * Returning the same response for both situations prevents callers from
 * using case identifiers to discover records outside their access scope.
 *
 * @returns {AppError} Standard support-case not-found error.
 */
function deny() {
    return new AppError(
        "Support case not found or access is not authorized.",
        404,
        "CASE_NOT_FOUND"
    );
}

/**
 * Determines whether the authenticated user can act as a handler for a case.
 *
 * A reporter cannot act as a handler of their own case, even if they also
 * hold an administrative role.
 *
 * Platform cases:
 * - Non-confidential cases are available to platform administrators.
 * - Confidential cases require the confidential_cases permission and
 *   explicit inclusion in the case's authorizedHandlers list.
 *
 * Organization cases:
 * - The caller must not be a platform administrator.
 * - The caller must hold the organization admin role.
 * - The case must belong to the caller's active organization context.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} context.userId Authenticated user identifier.
 * @param {string} context.scope Requested support scope.
 * @param {string} [context.orgId] Active organization identifier.
 * @param {string} [context.role] Organization membership role.
 * @param {string} [context.platformRole] Platform role.
 * @param {string[]} [context.platformPermissions] Platform permissions.
 * @param {Object} item Support-case document or plain object.
 * @returns {boolean} Whether the caller is an authorized case handler.
 */
export function isCaseHandler(context, item) {
    // Reporter access always takes precedence over administrative roles.
    if (String(item.reporter) === String(context.userId)) {
        return false;
    }

    if (item.scope === "platform") {
        return (
            context.platformRole === "platform_admin" &&
            (!item.confidential ||
                ((context.platformPermissions ?? []).includes(
                    "confidential_cases"
                ) &&
                    item.authorizedHandlers.some(
                        (id) => String(id) === String(context.userId)
                    )))
        );
    }

    return (
        context.platformRole !== "platform_admin" &&
        context.role === "admin" &&
        String(item.org) === String(context.orgId)
    );
}

/**
 * Determines whether the caller can access a support case.
 *
 * Access is granted to:
 * - The original reporter.
 * - An authorized case handler.
 *
 * The requested scope must match the case scope. Organization cases also
 * require an exact organization match and explicitly reject platform
 * administrators.
 *
 * @param {Object} context Authenticated support access context.
 * @param {Object} item Support-case document or plain object.
 * @returns {boolean} Whether the caller can access the case.
 */
export function canAccessCase(context, item) {
    if (item.scope !== context.scope) {
        return false;
    }

    if (
        item.scope === "organization" &&
        (context.platformRole === "platform_admin" ||
            String(item.org) !== String(context.orgId))
    ) {
        return false;
    }

    return (
        String(item.reporter) === String(context.userId) ||
        isCaseHandler(context, item)
    );
}

/**
 * Produces a caller-safe representation of a support case.
 *
 * Authorized handlers can receive the complete case object because their
 * role grants access to handler-only metadata.
 *
 * Other callers do not receive:
 * - authorizedHandlers: internal handler authorization information.
 * - history: administrative workflow and audit-related history.
 *
 * This projection does not replace authorization checks. Callers must
 * establish access before invoking it.
 *
 * @param {Object} context Authenticated support access context.
 * @param {Object} item Support-case document or plain object.
 * @returns {Object} Case representation appropriate to the caller.
 */
export function projectCase(context, item) {
    if (isCaseHandler(context, item)) {
        return item;
    }

    const {
        authorizedHandlers: _authorized,
        history: _history,
        ...safe
    } = item;

    return safe;
}

/**
 * Loads a support case within the caller's requested access scope.
 *
 * Organization lookups always include the organization identifier in the
 * database query. This prevents loading another tenant's record before
 * authorization is evaluated.
 *
 * Failed lookups and authorization failures are audited and return the same
 * generic not-found error.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} id Support-case identifier.
 * @returns {Promise<Object>} Authorized support-case document.
 * @throws {AppError} When the case is missing or inaccessible.
 */
export async function loadCase(context, id) {
    const item = await SupportCase.findOne({
        _id: id,
        scope: context.scope,
        ...(context.scope === "organization" && {
            org: context.orgId
        })
    }).lean();

    if (!item || !canAccessCase(context, item)) {
        await recordAuditEvent({
            scope: context.scope,
            organizationId:
                context.scope === "organization" ? context.orgId : null,
            actor: {
                id: context.userId,
                type:
                    context.platformRole === "platform_admin"
                        ? "platform_admin"
                        : "user"
            },
            action: "support.access.denied",
            category: "support",
            description: "Support case access denied.",
            resource: {
                type: "support_case",
                id
            },
            status: "denied",
            severity: "warning"
        });

        throw deny();
    }

    return item;
}
