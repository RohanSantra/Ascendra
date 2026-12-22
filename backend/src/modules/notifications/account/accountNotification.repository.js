/**
 * @file accountNotification.repository.js
 * @module notifications/account/accountNotification.repository.js
 * @description
 * Database access for authenticated account-level notifications and
 * notification preferences.
 *
 * Account notifications are intentionally restricted to the authenticated
 * recipient and global account scope (org: null). Organization-scoped
 * notifications belong to the separate tenant notification workflow.
 */

import Notification from "../notification.model.js";
import { NotificationPreference } from "./notificationPreference.model.js";

/**
 * Builds the ownership and visibility filter for account notifications.
 *
 * Expired notifications are excluded from reads and mutations. The supplied
 * timestamp lets callers use one consistent expiry boundary across a workflow.
 *
 * @param {string} userId - Authenticated account user ID.
 * @param {Date} now - Current server timestamp.
 * @returns {Object} MongoDB notification filter.
 */
function buildOwnedNotificationFilter(userId, now) {
    return {
        recipient: userId,
        org: null,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
    };
}

/**
 * Retrieves a paginated account notification list.
 *
 * @param {Object} params - Query parameters.
 * @param {string} params.userId - Authenticated account user ID.
 * @param {Object} params.query - Validated list filters and pagination.
 * @param {Date} params.now - Current server timestamp.
 * @returns {Promise<{items: Object[], total: number}>}
 */
export async function findAccountNotifications({ userId, query, now }) {
    const { page, limit, status, type, sortOrder } = query;

    const filter = {
        ...buildOwnedNotificationFilter(userId, now),
        ...(status && { status }),
        ...(type && { type })
    };

    const [items, total] = await Promise.all([
        Notification.find(filter)
            .sort({
                createdAt: sortOrder === "asc" ? 1 : -1,
                _id: 1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        Notification.countDocuments(filter)
    ]);

    return { items, total };
}

/**
 * Counts unread, visible account notifications.
 *
 * @param {Object} params - Query context.
 * @param {string} params.userId - Authenticated account user ID.
 * @param {Date} params.now - Current server timestamp.
 * @returns {Promise<number>} Unread notification count.
 */
export function countUnreadAccountNotifications({ userId, now }) {
    return Notification.countDocuments({
        ...buildOwnedNotificationFilter(userId, now),
        status: "unread"
    });
}

/**
 * Marks all visible unread account notifications as read.
 *
 * @param {Object} params - Mutation context.
 * @param {string} params.userId - Authenticated account user ID.
 * @param {Date} params.now - Current server timestamp.
 * @returns {Promise<{matchedCount: number, modifiedCount: number}>}
 */
export async function markAllAccountNotificationsRead({ userId, now }) {
    const result = await Notification.updateMany(
        {
            ...buildOwnedNotificationFilter(userId, now),
            status: "unread"
        },
        {
            $set: {
                status: "read",
                readAt: now
            }
        }
    );

    return {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
    };
}

/**
 * Finds one visible account notification belonging to the requested user.
 *
 * @param {Object} params - Lookup context.
 * @param {string} params.userId - Authenticated account user ID.
 * @param {string} params.notificationId - Notification document ID.
 * @param {Date} params.now - Current server timestamp.
 * @returns {Promise<Object|null>} Notification document or null.
 */
export function findAccountNotificationById({ userId, notificationId, now }) {
    return Notification.findOne({
        ...buildOwnedNotificationFilter(userId, now),
        _id: notificationId
    }).lean();
}

/**
 * Marks one visible unread account notification as read.
 *
 * The update is conditional on the unread state to avoid overwriting an
 * existing read timestamp or performing unnecessary writes.
 *
 * @param {Object} params - Mutation context.
 * @param {string} params.userId - Authenticated account user ID.
 * @param {string} params.notificationId - Notification document ID.
 * @param {Date} params.now - Current server timestamp.
 * @returns {Promise<void>}
 */
export async function markAccountNotificationRead({
    userId,
    notificationId,
    now
}) {
    await Notification.updateOne(
        {
            ...buildOwnedNotificationFilter(userId, now),
            _id: notificationId,
            status: "unread"
        },
        {
            $set: {
                status: "read",
                readAt: now
            }
        }
    );
}

/**
 * Finds an account's notification preferences.
 *
 * @param {string} userId - Authenticated account user ID.
 * @returns {Promise<Object|null>} Preference projection or null.
 */
export function findAccountNotificationPreferences(userId) {
    return NotificationPreference.findOne({ user: userId })
        .select("inApp email learning support announcements -_id")
        .lean();
}

/**
 * Creates or replaces an account's notification preferences.
 *
 * @param {Object} params - Preference update.
 * @param {string} params.userId - Authenticated account user ID.
 * @param {Object} params.preferences - Validated preference values.
 * @returns {Promise<Object>} Persisted preference projection.
 */
export function saveAccountNotificationPreferences({ userId, preferences }) {
    return NotificationPreference.findOneAndUpdate(
        { user: userId },
        { $set: preferences },
        {
            upsert: true,
            returnDocument: "after",
            runValidators: true
        }
    )
        .select("inApp email learning support announcements -_id")
        .lean();
}
