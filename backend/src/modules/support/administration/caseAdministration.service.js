/**
 * @file caseAdministration.service.js
 * @description Implements administrative support-case workflows, including
 * handler discovery, confidential routing, handler authorization, and
 * routing audit events.
 *
 * Responsibilities:
 * - Determine whether a platform administrator can manage confidential
 *   case routing.
 * - Discover eligible platform or organization support handlers.
 * - Retrieve the confidential platform-case routing queue.
 * - Configure explicitly authorized handlers for confidential cases.
 *
 * Security boundaries:
 * - Confidential routing requires explicit platform permissions.
 * - A case reporter cannot be assigned as their own handler.
 * - Confidential handlers must be active platform administrators with
 *   the confidential_cases permission.
 * - Confidential routing changes use optimistic concurrency control.
 * - Handler grants, audit events, and notification queue operations are
 *   coordinated within the same MongoDB transaction.
 * - Confidential case details are not exposed through the routing queue.
 *
 * @module support/administration/caseAdministration.service.js
 */

import mongoose from "mongoose";

import SupportCase from "../supportCase.model.js";
import User from "../../auth/user.model.js";
import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";

import { loadCase, isCaseHandler } from "../supportCase.service.js";
import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";
import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Determines whether the supplied platform context has permission to
 * configure confidential support-case routing.
 *
 * Confidential routing requires both the platform administrator role
 * and the explicit confidential-case and administrator-management
 * permissions.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} context.scope Access scope.
 * @param {string} context.platformRole Platform role.
 * @param {string[]} [context.platformPermissions] Granted permissions.
 * @returns {boolean} Whether confidential routing is permitted.
 */
export function canRouteConfidential(context) {
    return (
        context.scope === "platform" &&
        context.platformRole === "platform_admin" &&
        ["confidential_cases", "manage_administrators"].every((permission) =>
            context.platformPermissions?.includes(permission)
        )
    );
}

/**
 * Retrieves eligible support handlers for the current access context.
 *
 * When caseId is supplied, the requested case is loaded and the caller
 * must already be authorized to handle it.
 *
 * Without caseId, this function provides an administrative handler
 * discovery workflow. Platform-level discovery requires confidential
 * routing permissions.
 *
 * Platform handlers are restricted to active platform administrators.
 * Confidential cases additionally restrict candidates to users with
 * confidential_cases permission and, for an existing case, its currently
 * authorized handler list.
 *
 * Organization handlers are restricted to approved organization
 * administrators who are not platform administrators.
 *
 * @param {Object} context Authenticated support access context.
 * @param {Object} [options] Handler discovery options.
 * @param {string} [options.caseId] Optional support case identifier.
 * @param {string} [options.search=""] Name search term.
 * @param {number} [options.page=1] Pagination page.
 * @param {number} [options.limit=30] Maximum results per page.
 * @param {boolean} [options.confidential=false] Whether confidential
 *        handler discovery is requested.
 * @returns {Promise<Object>} Handler results and pagination metadata.
 * @throws {AppError} If the caller lacks the required handler permissions.
 */
export async function eligibleHandlers(
    context,
    { caseId, search = "", page = 1, limit = 30, confidential = false } = {}
) {
    let item;

    if (caseId) {
        // Case-specific discovery requires the caller to be an authorized
        // handler of the requested case.
        item = await loadCase(context, caseId);

        if (!isCaseHandler(context, item)) {
            throw new AppError(
                "Handler permission required.",
                403,
                "FORBIDDEN"
            );
        }
    } else if (!canRouteConfidential(context)) {
        // Administrative discovery without a case must not become a way
        // for ordinary users to enumerate support handlers.
        throw new AppError(
            "Confidential routing permission required.",
            403,
            "FORBIDDEN"
        );
    }

    const filter = {
        status: "active",
        ...(item && {
            _id: { $ne: item.reporter }
        })
    };

    if (context.scope === "platform") {
        filter.platformRole = "platform_admin";

        if (item?.confidential || confidential) {
            filter.platformPermissions = "confidential_cases";

            if (item) {
                // Existing confidential cases can only be routed to
                // handlers already explicitly authorized for that case.
                filter._id = {
                    $in: item.authorizedHandlers,
                    $ne: item.reporter
                };
            }
        }
    } else {
        filter.platformRole = { $ne: "platform_admin" };

        // Only approved organization administrators are eligible.
        // The reporter exclusion is conditional because administrative
        // discovery without caseId has no case reporter to exclude.
        const organizationAdmins = await OrganizationMembership.distinct(
            "user",
            {
                org: context.orgId,
                role: "admin",
                status: "approved",
                endedAt: null
            }
        );

        filter._id = {
            $in: organizationAdmins,
            ...(item && { $ne: item.reporter })
        };
    }

    if (search) {
        // Escape regular-expression metacharacters so the search input is
        // interpreted as literal text rather than executable regex syntax.
        const expression = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.$or = [
            {
                firstName: {
                    $regex: expression,
                    $options: "i"
                }
            },
            {
                lastName: {
                    $regex: expression,
                    $options: "i"
                }
            }
        ];
    }

    // Fetch the current page and total count concurrently. Only the
    // minimum handler identity fields are returned to the caller.
    const [items, total] = await Promise.all([
        User.find(filter)
            .select("firstName lastName")
            .sort({ firstName: 1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        User.countDocuments(filter)
    ]);

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Retrieves the confidential platform-case routing queue.
 *
 * The queue deliberately returns routing metadata rather than case
 * descriptions or confidential conversation content.
 *
 * Viewing this queue generates an audit event because access to
 * confidential routing information is security-sensitive.
 *
 * @param {Object} context Authenticated platform administrator context.
 * @param {Object} options Pagination options.
 * @param {number} [options.page=1] Pagination page.
 * @param {number} [options.limit=20] Maximum results per page.
 * @returns {Promise<Object>} Confidential routing records and pagination.
 * @throws {AppError} If the caller lacks confidential routing permissions.
 */
export async function confidentialRoutingQueue(
    context,
    { page = 1, limit = 20 }
) {
    if (!canRouteConfidential(context)) {
        throw new AppError(
            "Explicit confidential routing permissions required.",
            403,
            "FORBIDDEN"
        );
    }

    const filter = {
        scope: "platform",
        confidential: true,
        reporter: { $ne: context.userId },
        status: {
            $nin: ["resolved", "closed"]
        }
    };

    // Return only the fields needed for confidential routing decisions.
    // Case descriptions, messages, and attachments are intentionally omitted.
    const [items, total] = await Promise.all([
        SupportCase.find(filter)
            .select(
                "reference category priority status authorizedHandlers assignedTo revision createdAt"
            )
            .sort({ createdAt: 1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        SupportCase.countDocuments(filter)
    ]);

    await recordAuditEvent({
        scope: "platform",
        actor: {
            id: context.userId,
            type: "platform_admin"
        },
        action: "support.routing.viewed",
        category: "support",
        description: "Confidential routing metadata viewed.",
        resource: {
            type: "support_routing",
            id: "confidential"
        },
        status: "success",
        severity: "warning"
    });

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Configures the explicitly authorized handlers for a confidential case.
 *
 * The operation validates every selected handler and updates the case
 * using optimistic concurrency control.
 *
 * If the current assignee is removed from the authorized handler list,
 * the assignment is cleared.
 *
 * The following operations are coordinated within one MongoDB transaction:
 * - Case handler authorization update.
 * - Case revision increment and history entry.
 * - Audit event creation.
 * - Notifications for newly authorized handlers.
 *
 * @param {Object} context Authenticated platform administrator context.
 * @param {string} id Confidential support case identifier.
 * @param {Object} data Handler configuration.
 * @param {number} data.expectedRevision Expected case revision.
 * @param {string[]} data.handlerIds Selected handler identifiers.
 * @param {string} data.reason Explanation for the authorization change.
 * @returns {Promise<Object>} Updated case routing information.
 * @throws {AppError} If authorization fails, handlers are invalid, or
 *         the case has changed since it was loaded.
 */
export async function configureConfidentialHandlers(
    context,
    id,
    { expectedRevision, handlerIds, reason }
) {
    if (!canRouteConfidential(context)) {
        throw new AppError(
            "Explicit confidential routing permissions required.",
            403,
            "FORBIDDEN"
        );
    }

    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            // Only confidential platform cases that do not belong to the
            // requesting administrator can be managed through this workflow.
            const item = await SupportCase.findOne({
                _id: id,
                scope: "platform",
                confidential: true,
                reporter: { $ne: context.userId }
            })
                .session(session)
                .lean();

            if (!item) {
                throw new AppError(
                    "Routing record not found.",
                    404,
                    "NOT_FOUND"
                );
            }

            // Remove duplicate selections before validating and persisting
            // the authorized handler list.
            const unique = [...new Set(handlerIds)];

            // Every selected handler must be an active platform administrator
            // with explicit permission to access confidential cases.
            const valid = await User.countDocuments({
                _id: {
                    $in: unique,
                    $ne: item.reporter
                },
                platformRole: "platform_admin",
                status: "active",
                platformPermissions: "confidential_cases"
            }).session(session);

            if (!unique.length || valid !== unique.length) {
                throw new AppError(
                    "Select active, explicitly authorized handlers other than the reporter.",
                    422,
                    "HANDLERS_INVALID"
                );
            }

            // Update only if the caller's expected revision still matches.
            // This prevents concurrent administrators from silently
            // overwriting one another's handler configuration.
            result = await SupportCase.findOneAndUpdate(
                {
                    _id: id,
                    revision: expectedRevision
                },
                {
                    $set: {
                        authorizedHandlers: unique,

                        // Clear the current assignment if its handler is
                        // no longer included in the authorization list.
                        ...(!unique.includes(String(item.assignedTo)) && {
                            assignedTo: null
                        })
                    },
                    $inc: {
                        revision: 1
                    },
                    $push: {
                        history: {
                            action: "handlers_changed",
                            actor: context.userId,
                            reason
                        }
                    }
                },
                {
                    session,
                    returnDocument: "after",
                    runValidators: true
                }
            ).lean();

            if (!result) {
                throw new AppError(
                    "Case changed. Reload before routing.",
                    409,
                    "CASE_CONFLICT"
                );
            }

            // Record both newly granted and removed handler permissions.
            // This audit record shares the transaction with the case update.
            await recordAuditEvent({
                scope: "platform",
                actor: {
                    id: context.userId,
                    type: "platform_admin"
                },
                action: "support.handlers.changed",
                category: "support",
                description: "Confidential case handler grants updated.",
                resource: {
                    type: "support_case",
                    id
                },
                status: "success",
                severity: "warning",
                metadata: {
                    reason,
                    granted: unique,
                    removed: item.authorizedHandlers
                        .filter((old) => !unique.includes(String(old)))
                        .map(String)
                },
                session
            });

            // Notify only newly authorized handlers. Existing handlers
            // should not receive duplicate assignment notifications.
            for (const recipient of unique.filter(
                (next) =>
                    !item.authorizedHandlers.some((old) => String(old) === next)
            )) {
                await queueBusinessNotification(
                    {
                        eventKey: `case:${id}:handler:${result.revision}`,
                        recipient,
                        org: null,
                        category: "support",
                        title: "Confidential case assigned for review",
                        message:
                            "You have been granted access to a restricted support case. Open the support inbox for details.",
                        path: `/workspace/support?scope=platform&caseId=${id}`,
                        sendEmail: true,
                        critical: true
                    },
                    { session }
                );
            }
        });
    } finally {
        // Always release the session, including when validation or
        // transaction operations fail.
        await session.endSession();
    }

    // Return only the routing information required by the caller.
    return {
        _id: result._id,
        reference: result.reference,
        authorizedHandlers: result.authorizedHandlers,
        revision: result.revision
    };
}
