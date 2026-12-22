/**
 * @file accountNotification.routes.js
 * @module notifications/account/accountNotification.routes.js
 * @description
 * Registers authenticated account-notification and notification-preference
 * routes. Authentication, request validation, and asynchronous error handling
 * are applied at the HTTP boundary.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";
import validateRequest from "../../../middleware/validate.middleware.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

import {
    listNotificationsQuerySchema,
    notificationIdParamsSchema
} from "../notification.validation.js";

import { notificationPreferencesRequestSchema } from "./accountNotification.validation.js";

import {
    listAccountNotificationsController,
    getUnreadAccountNotificationCountController,
    markAllAccountNotificationsAsReadController,
    getAccountNotificationController,
    markAccountNotificationAsReadController,
    getAccountNotificationPreferencesController,
    updateAccountNotificationPreferencesController
} from "./accountNotification.controller.js";

const router = Router();

/**
 * All account-notification endpoints require an authenticated user.
 */
router.use(authenticate);

/**
 * @route GET /notifications
 * @description Retrieves a paginated list of the authenticated user's account notifications.
 * @access Authenticated
 */
router.get(
    "/notifications",
    validateRequest(listNotificationsQuerySchema, { query: true }),
    asyncHandler(listAccountNotificationsController)
);

/**
 * @route GET /notifications/unread-count
 * @description Retrieves the unread account-notification count.
 * @access Authenticated
 */
router.get(
    "/notifications/unread-count",
    asyncHandler(getUnreadAccountNotificationCountController)
);

/**
 * @route PATCH /notifications/read-all
 * @description Marks all visible unread account notifications as read.
 * @access Authenticated
 */
router.patch(
    "/notifications/read-all",
    asyncHandler(markAllAccountNotificationsAsReadController)
);

/**
 * @route GET /notifications/:notificationId
 * @description Retrieves one account notification owned by the authenticated user.
 * @access Authenticated
 */
router.get(
    "/notifications/:notificationId",
    validateRequest(notificationIdParamsSchema, { params: true }),
    asyncHandler(getAccountNotificationController)
);

/**
 * @route PATCH /notifications/:notificationId/read
 * @description Marks one account notification as read.
 * @access Authenticated
 */
router.patch(
    "/notifications/:notificationId/read",
    validateRequest(notificationIdParamsSchema, { params: true }),
    asyncHandler(markAccountNotificationAsReadController)
);

/**
 * @route GET /notification-preferences
 * @description Retrieves account notification preferences.
 * @access Authenticated
 */
router.get(
    "/notification-preferences",
    asyncHandler(getAccountNotificationPreferencesController)
);

/**
 * @route PUT /notification-preferences
 * @description Replaces account notification preferences.
 * @access Authenticated
 */
router.put(
    "/notification-preferences",
    validateRequest(notificationPreferencesRequestSchema, { body: true }),
    asyncHandler(updateAccountNotificationPreferencesController)
);

export default router;
