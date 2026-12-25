/**
 * @file supportCase.notification.service.js
 * @description Centralizes support-case audit events and business
 * notification delivery.
 *
 * Responsibilities:
 * - Record support-case activity in the audit log.
 * - Notify reporters about case updates.
 * - Notify eligible handlers about new cases, replies, and attachments.
 * - Respect confidential-case handler authorization.
 *
 * Security boundaries:
 * - Organization notifications retain the case's organization context.
 * - Platform notifications do not carry an organization identifier.
 * - Confidential notifications are restricted to explicitly authorized,
 *   active platform administrators.
 * - Reporters are excluded from handler notifications.
 *
 * Transaction behavior:
 * - Database operations receive the caller's MongoDB session.
 * - Notification queue operations participate in the caller's transaction
 *   according to the notification delivery service contract.
 *
 * @module support/shared/supportCase.notification.service.js
 */

import User from "../../auth/user.model.js";
import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";

import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";
import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";

/**
 * Records an audit event associated with a support case.
 *
 * The audit event captures the support scope, actor, case identifier,
 * confidentiality classification, and optional reason.
 *
 * @param {Object} context Authenticated support access context.
 * @param {Object} item Support-case document or plain object.
 * @param {string} action Audit action identifier.
 * @param {import("mongoose").ClientSession|null} [session=null]
 *        MongoDB transaction session.
 * @param {string} [reason] Optional explanation for the action.
 * @returns {Promise<Object>} Result returned by the audit service.
 */
export function audit(
    context,
    item,
    action,
    session = null,
    reason = undefined
) {
    return recordAuditEvent({
        scope: item.scope === "platform" ? "platform" : "organization",
        organizationId: item.org,

        actor: {
            id: context.userId,
            type:
                context.platformRole === "platform_admin"
                    ? "platform_admin"
                    : "user",
            role: context.role
        },

        action,
        category: "support",
        description: "Support case activity recorded.",

        resource: {
            type: "support_case",
            id: String(item._id)
        },

        status: "success",
        severity: item.confidential ? "warning" : "info",

        metadata: {
            confidential: item.confidential,
            ...(reason && { reason })
        },

        session
    });
}

/**
 * Queues a notification for a support-case recipient.
 *
 * Platform cases are delivered without an organization context.
 * Organization cases retain their owning organization identifier.
 *
 * The notification message deliberately directs recipients to the
 * appropriate support workspace instead of embedding case content.
 *
 * @param {Object} item Support-case document or plain object.
 * @param {string|import("mongoose").Types.ObjectId} userId Recipient ID.
 * @param {string} key Unique notification event key.
 * @param {import("mongoose").ClientSession} session MongoDB session.
 * @returns {Promise<Object>} Result returned by the notification service.
 */
export function notify(item, userId, key, session) {
    return queueBusinessNotification(
        {
            eventKey: key,
            recipient: userId,
            org: item.scope === "organization" ? item.org : null,
            category: "support",

            title: "Support case updated",
            message: `There is an update to case ${item.reference}. Open Support & reports to view it.`,

            path: `/workspace/support?scope=${item.scope}&caseId=${item._id}`,

            sendEmail: true,

            critical:
                item.confidential ||
                ["security", "privacy", "data_exposure"].includes(item.category)
        },
        { session }
    );
}

/**
 * Resolves eligible handlers and queues notifications for them.
 *
 * Recipient selection follows the case's scope:
 *
 * - Assigned cases notify only the assigned handler.
 * - Confidential platform cases notify only active, explicitly authorized
 *   platform administrators with confidential_cases permission.
 * - Non-confidential platform cases notify active platform administrators.
 * - Organization cases notify approved organization administrators.
 *
 * The reporter and an optional excluded user are never notified through
 * this handler-notification path.
 *
 * @param {Object} item Support-case document or plain object.
 * @param {string} key Unique notification event key.
 * @param {import("mongoose").ClientSession} session MongoDB session.
 * @param {string|import("mongoose").Types.ObjectId|null} [excluding=null]
 *        Optional user to exclude from notifications.
 * @returns {Promise<void>}
 */
export async function notifyHandlers(item, key, session, excluding = null) {
    let ids;

    if (item.confidential) {
        const authorizedHandlers = item.authorizedHandlers ?? [];
        const assignedHandlerIsAuthorized =
            !item.assignedTo ||
            authorizedHandlers.some(
                (id) => String(id) === String(item.assignedTo)
            );
        const candidateIds = item.assignedTo
            ? assignedHandlerIsAuthorized
                ? [item.assignedTo]
                : []
            : authorizedHandlers;

        // Revalidate confidential access at delivery time. Assignments and
        // case routing can outlive a handler's platform permission.
        ids = (
            await User.find({
                _id: { $in: candidateIds },
                status: "active",
                platformRole: "platform_admin",
                platformPermissions: "confidential_cases"
            })
                .select("_id")
                .session(session)
                .lean()
        ).map((row) => row._id);
    } else if (item.assignedTo) {
        // Once a case is assigned, notify its assignee rather than the
        // entire administrative handler group.
        ids = [item.assignedTo];
    } else if (item.scope === "platform") {
        ids = (
            await User.find({
                status: "active",
                platformRole: "platform_admin"
            })
                .select("_id")
                .session(session)
                .lean()
        ).map((row) => row._id);
    } else {
        ids = await OrganizationMembership.distinct("user", {
            org: item.org,
            status: "approved",
            role: "admin",
            endedAt: null
        }).session(session);
    }

    for (const id of ids) {
        if (
            String(id) === String(item.reporter) ||
            String(id) === String(excluding)
        ) {
            continue;
        }

        await notify(item, id, key, session);
    }
}
