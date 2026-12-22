/**
 * @file accountNotification.service.js
 * @module notifications/account/accountNotification.service.js
 * @description
 * Implements account-level notification workflows, including listing,
 * unread counts, read-state changes, and notification preference management.
 *
 * This service operates only on notifications owned by the authenticated
 * account. It does not provide access to organization-scoped notifications.
 */

import AppError from "../../../core/errors/AppError.js";

import {
    findAccountNotifications,
    countUnreadAccountNotifications,
    markAllAccountNotificationsRead,
    findAccountNotificationById,
    markAccountNotificationRead,
    findAccountNotificationPreferences,
    saveAccountNotificationPreferences
} from "./accountNotification.repository.js";

const DEFAULT_NOTIFICATION_PREFERENCES = Object.freeze({
    inApp: true,
    email: true,
    learning: true,
    support: true,
    announcements: true
});

/**
 * Retrieves a paginated list of visible account notifications.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @param {Object} query - Validated list filters and pagination.
 * @returns {Promise<Object>} Notification page and pagination metadata.
 */
export async function listAccountNotifications(context, query) {
    const now = new Date();

    const { items, total } = await findAccountNotifications({
        userId: context.userId,
        query,
        now
    });

    return {
        items,
        pagination: {
            page: query.page,
            limit: query.limit,
            total,
            totalPages: Math.ceil(total / query.limit)
        }
    };
}

/**
 * Retrieves the unread count for visible account notifications.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @returns {Promise<{unreadCount: number}>}
 */
export async function getUnreadAccountNotificationCount(context) {
    const unreadCount = await countUnreadAccountNotifications({
        userId: context.userId,
        now: new Date()
    });

    return { unreadCount };
}

/**
 * Marks all visible unread account notifications as read.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @returns {Promise<{matchedCount: number, modifiedCount: number}>}
 */
export function markAllAccountNotificationsAsRead(context) {
    return markAllAccountNotificationsRead({
        userId: context.userId,
        now: new Date()
    });
}

/**
 * Retrieves one visible account notification.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @param {string} notificationId - Requested notification ID.
 * @returns {Promise<Object>} Notification document.
 * @throws {AppError} NOT_FOUND when the notification is unavailable to the user.
 */
export async function getAccountNotification(context, notificationId) {
    const item = await findAccountNotificationById({
        userId: context.userId,
        notificationId,
        now: new Date()
    });

    if (!item) {
        throw new AppError("Notification not found.", 404, "NOT_FOUND");
    }

    return item;
}

/**
 * Marks one visible account notification as read and returns its current state.
 *
 * This operation is intentionally idempotent: an already-read notification
 * remains readable and is returned without changing its existing readAt value.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @param {string} notificationId - Requested notification ID.
 * @returns {Promise<Object>} Updated or already-read notification.
 * @throws {AppError} NOT_FOUND when the notification is unavailable to the user.
 */
export async function markAccountNotificationAsRead(context, notificationId) {
    const now = new Date();

    await markAccountNotificationRead({
        userId: context.userId,
        notificationId,
        now
    });

    // Read after the conditional update so repeated requests return the same
    // resource without resetting the original read timestamp.
    const item = await findAccountNotificationById({
        userId: context.userId,
        notificationId,
        now
    });

    if (!item || item.status !== "read") {
        throw new AppError("Notification not found.", 404, "NOT_FOUND");
    }

    return item;
}

/**
 * Retrieves account notification preferences.
 *
 * Accounts without a stored preference document receive the system defaults.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @returns {Promise<Object>} Effective notification preferences.
 */
export async function getAccountNotificationPreferences(context) {
    const record = await findAccountNotificationPreferences(context.userId);

    return record ?? { ...DEFAULT_NOTIFICATION_PREFERENCES };
}

/**
 * Replaces an account's notification preferences.
 *
 * @param {Object} context - Authenticated account context.
 * @param {string} context.userId - Authenticated user ID.
 * @param {Object} preferences - Fully validated preference configuration.
 * @returns {Promise<Object>} Persisted notification preferences.
 */
export function updateAccountNotificationPreferences(context, preferences) {
    return saveAccountNotificationPreferences({
        userId: context.userId,
        preferences
    });
}
