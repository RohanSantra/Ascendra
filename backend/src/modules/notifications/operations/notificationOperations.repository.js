/**
 * @file notificationOperations.repository.js
 * @module notifications/operations/notificationOperations.repository.js
 * @description Encapsulates database queries and persistence operations used
 * by notification administration workflows.
 *
 * Scope filters are constructed centrally to prevent platform and
 * organization operations from accidentally sharing tenant records.
 */

import mongoose from "mongoose";
import NotificationDelivery from "../delivery/notificationDelivery.model.js";
import { NotificationFanout } from "../fanout/notificationFanout.model.js";

/**
 * @name buildNotificationOperationsScopeFilter
 * @description Creates the database scope filter for notification operations.
 *
 * Platform operations only access records with org:null. Organization
 * operations are restricted to the authenticated organization.
 *
 * @param {"platform"|"organization"} scope - Selected operations scope.
 * @param {string} organizationId - Authenticated organization identifier.
 * @returns {object} MongoDB scope filter.
 */
export function buildNotificationOperationsScopeFilter(scope, organizationId) {
    return {
        org: scope === "platform" ? null : organizationId
    };
}

/**
 * @name findNotificationDeliveryOperationsPage
 * @description Retrieves a paginated notification delivery operations page,
 * including delivery status statistics and unfinished fanout count.
 *
 * @param {object} options - Listing options.
 * @param {"platform"|"organization"} options.scope - Operations scope.
 * @param {string} options.organizationId - Organization identifier.
 * @param {number} options.page - Requested page.
 * @param {number} options.limit - Page size.
 * @param {string} [options.status] - Optional email delivery status.
 * @returns {Promise<object>} Delivery listing and aggregate statistics.
 */
export async function findNotificationDeliveryOperationsPage({
    scope,
    organizationId,
    page,
    limit,
    status
}) {
    const scopeFilter = buildNotificationOperationsScopeFilter(
        scope,
        organizationId
    );

    const filter = {
        ...scopeFilter,
        ...(status && { emailStatus: status })
    };

    const aggregateScopeFilter =
        scope === "platform"
            ? { org: null }
            : { org: new mongoose.Types.ObjectId(organizationId) };

    const [items, total, stats, fanoutPending] = await Promise.all([
        NotificationDelivery.find(filter)
            .select(
                "eventKey recipient title category emailStatus attempts finished nextAttemptAt inAppDeliveredAt lastFailureCode lastFailedAt createdAt updatedAt"
            )
            .sort({ createdAt: -1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        NotificationDelivery.countDocuments(filter),

        NotificationDelivery.aggregate([
            { $match: aggregateScopeFilter },
            {
                $group: {
                    _id: "$emailStatus",
                    count: { $sum: 1 }
                }
            }
        ]),

        NotificationFanout.countDocuments({
            ...scopeFilter,
            finished: false
        })
    ]);

    return {
        items,
        total,
        stats: Object.fromEntries(stats.map((row) => [row._id, row.count])),
        fanoutPending
    };
}

/**
 * @name findNotificationDeliveryForRetry
 * @description Atomically requeues an eligible failed delivery.
 *
 * The failed and finished conditions prevent retrying an active or
 * successfully completed delivery. The lease condition prevents an
 * operator from taking over a currently leased job.
 *
 * @param {object} options - Retry options.
 * @param {string} options.id - Delivery identifier.
 * @param {"platform"|"organization"} options.scope - Operations scope.
 * @param {string} options.organizationId - Organization identifier.
 * @param {import("mongoose").ClientSession} options.session - Transaction session.
 * @returns {Promise<object|null>} Updated delivery or null if ineligible.
 */
export function findNotificationDeliveryForRetry({
    id,
    scope,
    organizationId,
    session
}) {
    return NotificationDelivery.findOneAndUpdate(
        {
            _id: id,
            ...buildNotificationOperationsScopeFilter(scope, organizationId),
            emailStatus: "failed",
            finished: true,
            $or: [{ leaseUntil: null }, { leaseUntil: { $lt: new Date() } }]
        },
        {
            $set: {
                finished: false,
                emailStatus: "pending",
                attempts: 0,
                nextAttemptAt: new Date(),
                leaseToken: null,
                leaseUntil: null
            }
        },
        {
            session,
            returnDocument: "after"
        }
    )
        .select("emailStatus attempts nextAttemptAt")
        .lean();
}

/**
 * @name findNotificationFanoutOperationsPage
 * @description Retrieves a paginated list of audience fanout jobs.
 *
 * @param {object} options - Listing options.
 * @param {"platform"|"organization"} options.scope - Operations scope.
 * @param {string} options.organizationId - Organization identifier.
 * @param {number} options.page - Requested page.
 * @param {number} options.limit - Page size.
 * @returns {Promise<object>} Fanout jobs and pagination total.
 */
export async function findNotificationFanoutOperationsPage({
    scope,
    organizationId,
    page,
    limit
}) {
    const filter = buildNotificationOperationsScopeFilter(
        scope,
        organizationId
    );

    const [items, total] = await Promise.all([
        NotificationFanout.find(filter)
            .select(
                "title kind finished failed attempts failureCode createdAt updatedAt"
            )
            .sort({ createdAt: -1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        NotificationFanout.countDocuments(filter)
    ]);

    return { items, total };
}

/**
 * @name findNotificationFanoutForRetry
 * @description Requeues a failed fanout job while preserving its committed
 * recipient cursor so processing can resume from the last completed batch.
 *
 * @param {object} options - Retry options.
 * @param {string} options.id - Fanout job identifier.
 * @param {"platform"|"organization"} options.scope - Operations scope.
 * @param {string} options.organizationId - Organization identifier.
 * @param {import("mongoose").ClientSession} options.session - Transaction session.
 * @returns {Promise<object|null>} Updated fanout job or null.
 */
export function findNotificationFanoutForRetry({
    id,
    scope,
    organizationId,
    session
}) {
    return NotificationFanout.findOneAndUpdate(
        {
            _id: id,
            ...buildNotificationOperationsScopeFilter(scope, organizationId),
            failed: true,
            finished: true
        },
        {
            $set: {
                finished: false,
                failed: false,
                attempts: 0,
                leaseUntil: null,
                leaseToken: null
            }
        },
        {
            session,
            returnDocument: "after"
        }
    )
        .select("finished failed attempts")
        .lean();
}
