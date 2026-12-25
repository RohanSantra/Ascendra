/**
 * @file notificationOperations.service.js
 * @module notifications/operations/notificationOperations.service.js
 * @description Implements notification operations workflows, including
 * delivery retries, fanout retries, and platform-wide communications.
 *
 * Database reads and updates are delegated to the repository. Audit records
 * and notification fanout jobs are created within the corresponding
 * transaction to preserve operational consistency.
 */

import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import AppError from "../../../core/errors/AppError.js";
import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";
import { queueFanout } from "../fanout/notificationFanout.service.js";
import {
    findNotificationDeliveryOperationsPage,
    findNotificationFanoutOperationsPage,
    findNotificationDeliveryForRetry,
    findNotificationFanoutForRetry
} from "./notificationOperations.repository.js";

function requirePlatformCommunicationPermission(request) {
    if (
        request?.validated?.query?.scope !== "platform" ||
        request.user?.platformRole !== "platform_admin" ||
        !request.user.platformPermissions?.includes("manage_settings")
    ) {
        throw new AppError(
            "Platform communication permission required.",
            403,
            "PLATFORM_COMMUNICATION_FORBIDDEN"
        );
    }
}

/**
 * @name recordNotificationOperationsAudit
 * @description Records a notification operations audit event using the
 * authenticated actor and selected operations scope.
 *
 * @param {object} options - Audit event details.
 * @param {object} options.request - Authenticated Express request.
 * @param {string} options.action - Audit action identifier.
 * @param {string} options.resource - Affected resource identifier.
 * @param {string} options.reason - Operator-supplied reason.
 * @param {import("mongoose").ClientSession} options.session - Transaction session.
 * @returns {Promise<object>} Created audit event result.
 */
async function recordNotificationOperationsAudit({
    request,
    action,
    resource,
    reason,
    session
}) {
    const scope = request.validated.query.scope;

    return recordAuditEvent({
        scope,
        organizationId: scope === "organization" ? request.user.orgId : null,
        actor: {
            id: request.user.userId,
            type: scope === "platform" ? "platform_admin" : "user",
            role: request.organizationMembership?.role
        },
        action,
        category: "notifications",
        description: "Notification operations action recorded.",
        resource: {
            type: "notification_delivery",
            id: resource
        },
        status: "success",
        severity: "warning",
        metadata: { reason },
        session
    });
}

/**
 * @name retryNotificationDelivery
 * @description Requeues a failed notification delivery and records the
 * operator's reason in the same MongoDB transaction.
 *
 * A successful response means the delivery was queued for another attempt;
 * it does not mean that the notification has already been sent.
 *
 * @param {object} options - Retry request options.
 * @param {object} options.request - Authenticated and validated request.
 * @param {string} options.id - Delivery identifier.
 * @param {string} options.reason - Operator-supplied retry reason.
 * @returns {Promise<object>} Requeued delivery details.
 * @throws {AppError} When the delivery is not eligible for retry.
 */
export async function retryNotificationDelivery({ request, id, reason }) {
    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            result = await findNotificationDeliveryForRetry({
                id,
                scope: request.validated.query.scope,
                organizationId: request.user.orgId,
                session
            });

            if (!result) {
                throw new AppError(
                    "Only an unleased failed delivery in this scope can be retried.",
                    409,
                    "RETRY_CONFLICT"
                );
            }

            await recordNotificationOperationsAudit({
                request,
                action: "notification.delivery.retried",
                resource: id,
                reason,
                session
            });
        });
    } finally {
        await session.endSession();
    }

    return result;
}

/**
 * @name retryNotificationFanout
 * @description Requeues a failed audience fanout job and records the retry
 * audit event atomically.
 *
 * The persisted recipient cursor is deliberately retained. The fanout worker
 * can therefore resume from the last committed batch instead of starting
 * the audience expansion again.
 *
 * @param {object} options - Retry request options.
 * @param {object} options.request - Authenticated and validated request.
 * @param {string} options.id - Fanout job identifier.
 * @param {string} options.reason - Operator-supplied retry reason.
 * @returns {Promise<object>} Requeued fanout job details.
 * @throws {AppError} When the failed fanout job is not found in this scope.
 */
export async function retryNotificationFanout({ request, id, reason }) {
    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            result = await findNotificationFanoutForRetry({
                id,
                scope: request.validated.query.scope,
                organizationId: request.user.orgId,
                session
            });

            if (!result) {
                throw new AppError(
                    "Failed audience job not found in this scope.",
                    409,
                    "RETRY_CONFLICT"
                );
            }

            await recordNotificationOperationsAudit({
                request,
                action: "notification.audience.retried",
                resource: id,
                reason,
                session
            });
        });
    } finally {
        await session.endSession();
    }

    return result;
}

/**
 * @name queuePlatformCommunication
 * @description Creates a platform-wide communication fanout job and its
 * audit record atomically.
 *
 * This workflow intentionally sends generic platform communications.
 * It does not accept organization identifiers or tenant-confidential
 * notification content.
 *
 * @param {object} options - Communication options.
 * @param {object} options.request - Authenticated and validated request.
 * @param {object} options.communication - Validated communication content.
 * @returns {Promise<object>} Queued communication event identifier.
 */
export async function queuePlatformCommunication({ request, communication }) {
    requirePlatformCommunicationPermission(request);

    const session = await mongoose.startSession();
    const eventKey = `platform-communication:${randomUUID()}`;

    try {
        await session.withTransaction(async () => {
            await queueFanout(
                {
                    eventKey,
                    org: null,
                    kind: "platform_users",
                    title: communication.title,
                    message: communication.message,
                    category:
                        communication.kind === "security"
                            ? "security"
                            : "announcements",
                    critical: communication.kind === "security",
                    path: "/workspace/account-notifications"
                },
                session
            );

            await recordNotificationOperationsAudit({
                request,
                action: "notification.communication.queued",
                resource: eventKey,
                reason: communication.kind,
                session
            });
        });
    } finally {
        await session.endSession();
    }

    return { eventKey };
}

/**
 * Lists delivery status within the scope authorized by operations middleware.
 * @param {object} options Validated scope, tenant, pagination and status filters.
 * @returns {Promise<object>} Delivery page, status counts and pending fanout count.
 */
export async function listNotificationDeliveryOperations(options) {
    return findNotificationDeliveryOperationsPage(options);
}

/**
 * Lists recipient-expansion jobs within the authorized operations scope.
 * @param {object} options Validated scope, tenant and pagination filters.
 * @returns {Promise<object>} Fanout page and total count.
 */
export async function listNotificationFanoutOperations(options) {
    return findNotificationFanoutOperationsPage(options);
}
