/**
 * @file notificationOperations.controller.js
 * @module notifications/operations/notificationOperations.controller.js
 * @description Handles HTTP requests and responses for notification
 * operations endpoints.
 *
 * Controllers use validated request data and delegate business workflows
 * to the notification operations service.
 */

import ApiResponse from "../../../core/responses/ApiResponse.js";
import {
    listNotificationDeliveryOperations,
    listNotificationFanoutOperations,
    queuePlatformCommunication,
    retryNotificationDelivery,
    retryNotificationFanout
} from "./notificationOperations.service.js";

/**
 * @name getNotificationDeliveryOperations
 * @description Returns a paginated delivery operations listing, status
 * statistics, and the number of unfinished fanout jobs.
 *
 * @param {import("express").Request} req - Validated request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} API response.
 */
export async function getNotificationDeliveryOperations(req, res) {
    const { scope, page, limit, status } = req.validated.query;

    const result = await listNotificationDeliveryOperations({
        scope,
        organizationId: req.user.orgId,
        page,
        limit,
        status
    });

    return ApiResponse.ok(
        res,
        "Notification delivery operations retrieved.",
        {
            items: result.items,
            stats: result.stats,
            fanoutPending: result.fanoutPending
        },
        {
            page,
            limit,
            total: result.total,
            totalPages: Math.ceil(result.total / limit)
        }
    );
}

/**
 * @name retryNotificationDeliveryController
 * @description Handles an operator request to retry a failed notification
 * delivery.
 *
 * @param {import("express").Request} req - Validated request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} API response.
 */
export async function retryNotificationDeliveryController(req, res) {
    const result = await retryNotificationDelivery({
        request: req,
        id: req.validated.params.id,
        reason: req.validated.body.reason
    });

    return ApiResponse.ok(
        res,
        "Delivery queued for retry; it has not been sent yet.",
        result
    );
}

/**
 * @name getNotificationFanoutOperations
 * @description Returns a paginated list of audience fanout jobs.
 *
 * @param {import("express").Request} req - Validated request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} API response.
 */
export async function getNotificationFanoutOperations(req, res) {
    const { scope, page, limit } = req.validated.query;

    const result = await listNotificationFanoutOperations({
        scope,
        organizationId: req.user.orgId,
        page,
        limit
    });

    return ApiResponse.ok(
        res,
        "Audience delivery jobs retrieved.",
        result.items,
        {
            page,
            limit,
            total: result.total,
            totalPages: Math.ceil(result.total / limit)
        }
    );
}

/**
 * @name retryNotificationFanoutController
 * @description Handles an operator request to resume a failed audience
 * fanout job.
 *
 * @param {import("express").Request} req - Validated request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} API response.
 */
export async function retryNotificationFanoutController(req, res) {
    const result = await retryNotificationFanout({
        request: req,
        id: req.validated.params.id,
        reason: req.validated.body.reason
    });

    return ApiResponse.ok(
        res,
        "Audience job queued to resume from its last committed recipient.",
        result
    );
}

/**
 * @name createPlatformCommunication
 * @description Queues a generic platform-wide communication for fanout
 * processing.
 *
 * @param {import("express").Request} req - Validated request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} API response.
 */
export async function createPlatformCommunication(req, res) {
    const result = await queuePlatformCommunication({
        request: req,
        communication: req.validated.body
    });

    return ApiResponse.created(
        res,
        "Platform communication queued for delivery.",
        result
    );
}
