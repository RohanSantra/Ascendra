/**
 * @file accountNotification.controller.js
 * @module notifications/account/accountNotification.controller.js
 * @description
 * HTTP controllers for authenticated account notifications and notification
 * preferences. Business rules and database access remain in their respective
 * service and repository layers.
 */

import ApiResponse from "../../../core/responses/ApiResponse.js";

import {
    listAccountNotifications,
    getUnreadAccountNotificationCount,
    markAllAccountNotificationsAsRead,
    getAccountNotification,
    markAccountNotificationAsRead,
    getAccountNotificationPreferences,
    updateAccountNotificationPreferences
} from "./accountNotification.service.js";

/**
 * Builds the authenticated account context from the authentication middleware.
 *
 * @param {Object} req - Express request.
 * @returns {{userId: string}} Authenticated account context.
 */
function getAccountContext(req) {
    return {
        userId: req.user.userId
    };
}

/**
 * Lists the authenticated user's account notifications.
 *
 * @route GET /notifications
 * @access Authenticated
 */
export async function listAccountNotificationsController(req, res) {
    const result = await listAccountNotifications(
        getAccountContext(req),
        req.validated.query
    );

    return ApiResponse.ok(
        res,
        "Account notifications retrieved.",
        result.items,
        result.pagination
    );
}

/**
 * Retrieves the authenticated user's unread notification count.
 *
 * @route GET /notifications/unread-count
 * @access Authenticated
 */
export async function getUnreadAccountNotificationCountController(req, res) {
    const result = await getUnreadAccountNotificationCount(
        getAccountContext(req)
    );

    return ApiResponse.ok(res, "Unread count retrieved.", result);
}

/**
 * Marks all visible unread account notifications as read.
 *
 * @route PATCH /notifications/read-all
 * @access Authenticated
 */
export async function markAllAccountNotificationsAsReadController(req, res) {
    const result = await markAllAccountNotificationsAsRead(
        getAccountContext(req)
    );

    return ApiResponse.ok(res, "Account notifications marked as read.", result);
}

/**
 * Retrieves one account notification owned by the authenticated user.
 *
 * @route GET /notifications/:notificationId
 * @access Authenticated
 */
export async function getAccountNotificationController(req, res) {
    const item = await getAccountNotification(
        getAccountContext(req),
        req.validated.params.notificationId
    );

    return ApiResponse.ok(res, "Notification retrieved.", item);
}

/**
 * Marks one account notification as read.
 *
 * @route PATCH /notifications/:notificationId/read
 * @access Authenticated
 */
export async function markAccountNotificationAsReadController(req, res) {
    const item = await markAccountNotificationAsRead(
        getAccountContext(req),
        req.validated.params.notificationId
    );

    return ApiResponse.ok(res, "Notification marked as read.", item);
}

/**
 * Retrieves effective notification preferences for the authenticated account.
 *
 * @route GET /notification-preferences
 * @access Authenticated
 */
export async function getAccountNotificationPreferencesController(req, res) {
    const preferences = await getAccountNotificationPreferences(
        getAccountContext(req)
    );

    return ApiResponse.ok(
        res,
        "Notification preferences retrieved.",
        preferences
    );
}

/**
 * Replaces notification preferences for the authenticated account.
 *
 * @route PUT /notification-preferences
 * @access Authenticated
 */
export async function updateAccountNotificationPreferencesController(req, res) {
    const preferences = await updateAccountNotificationPreferences(
        getAccountContext(req),
        req.validated.body
    );

    return ApiResponse.ok(res, "Notification preferences saved.", preferences);
}
