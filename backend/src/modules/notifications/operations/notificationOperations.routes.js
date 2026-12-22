/**
 * @file notificationOperations.routes.js
 * @module notifications/operations/notificationOperations.routes.js
 * @description Registers authenticated notification operations endpoints
 * and connects authorization, request validation, and controllers.
 *
 * @route GET /
 * @route POST /:id/retry
 * @route GET /fanout
 * @route POST /fanout/:id/retry
 * @route POST /communications
 *
 * All routes require an explicitly selected operations scope.
 */

import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../auth/auth.middleware.js";
import validateRequest from "../../../middleware/validate.middleware.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

import { authorizeNotificationOperations } from "./notificationOperations.authorization.js";

import {
    listNotificationDeliveriesRequestSchema,
    retryNotificationDeliveryRequestSchema,
    listNotificationFanoutRequestSchema,
    retryNotificationFanoutRequestSchema,
    createPlatformCommunicationRequestSchema
} from "./notificationOperations.validation.js";

import {
    getNotificationDeliveryOperations,
    retryNotificationDeliveryController,
    getNotificationFanoutOperations,
    retryNotificationFanoutController,
    createPlatformCommunication
} from "./notificationOperations.controller.js";

const router = Router();

/**
 * @name communicationLimit
 * @description Restricts platform communication creation to five requests
 * per authenticated user per hour.
 *
 * The authenticated user identifier is used as the rate-limit key so that
 * the limit is applied independently to each operator.
 */
const communicationLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => req.user.userId,
    standardHeaders: "draft-8",
    legacyHeaders: false
});

/**
 * @route USE /
 * @description Requires authentication and explicit operations-scope
 * authorization before any notification operations endpoint is reached.
 * @access Platform administrator or organization administrator, depending
 * on the selected scope.
 */
router.use(authenticate, authorizeNotificationOperations);

/**
 * @route GET /
 * @description Retrieves paginated notification delivery operations,
 * delivery statistics, and unfinished fanout count.
 * @access Platform administrator or organization administrator.
 */
router.get(
    "/",
    validateRequest(listNotificationDeliveriesRequestSchema, { query: true }),
    asyncHandler(getNotificationDeliveryOperations)
);

/**
 * @route POST /:id/retry
 * @description Requeues an eligible failed notification delivery.
 * @access Platform administrator with the required permission or
 * organization administrator.
 */
router.post(
    "/:id/retry",
    validateRequest(retryNotificationDeliveryRequestSchema, {
        params: true,
        query: true,
        body: true
    }),
    asyncHandler(retryNotificationDeliveryController)
);

/**
 * @route GET /fanout
 * @description Retrieves paginated audience fanout jobs.
 * @access Platform administrator or organization administrator.
 */
router.get(
    "/fanout",
    validateRequest(listNotificationFanoutRequestSchema, { query: true }),
    asyncHandler(getNotificationFanoutOperations)
);

/**
 * @route POST /fanout/:id/retry
 * @description Requeues a failed audience fanout job, preserving its
 * previously committed recipient cursor.
 * @access Platform administrator with the required permission or
 * organization administrator.
 */
router.post(
    "/fanout/:id/retry",
    validateRequest(retryNotificationFanoutRequestSchema, {
        params: true,
        query: true,
        body: true
    }),
    asyncHandler(retryNotificationFanoutController)
);

/**
 * @route POST /communications
 * @description Queues a generic platform-wide announcement, maintenance
 * communication, or security communication.
 * @access Platform administrator with manage_settings permission.
 */
router.post(
    "/communications",
    communicationLimit,
    validateRequest(createPlatformCommunicationRequestSchema, {
        query: true,
        body: true
    }),
    asyncHandler(createPlatformCommunication)
);

export default router;
