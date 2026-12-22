/**
 * @file calendarEvent.controller.js
 * Calendar Event Controllers
 *
 * Handles HTTP requests for organization calendar operations.
 *
 * Responsibilities:
 * - Extract authenticated user and organization context.
 * - Pass validated request data to calendar services.
 * - Return standardized API responses.
 *
 * Security boundaries:
 * - Organization and user identifiers come from authenticated request
 *   context, never from client-supplied organization identifiers.
 * - Role authorization and request validation are handled by route
 *   middleware.
 * - Tenant isolation and business rules are enforced by the service layer.
 *
 * @module calendar/calendarEvent.controller.js
 * @description HTTP controllers for organization calendar events.
 */

import ApiResponse from "../../core/responses/ApiResponse.js";
import asyncHandler from "../../core/utils/asyncHandler.js";

import { saveEvent, listEvents, cancelEvent } from "./calendarEvent.service.js";

/**
 * Build the organization and user context required by calendar services.
 *
 * The context is derived from authenticated request information and the
 * organization membership loaded by authorization middleware.
 *
 * @param {Object} req - Express request.
 * @returns {{orgId: string, userId: string, role: string}}
 * Authenticated organization and user context.
 */
const getCalendarContext = (req) => ({
    orgId: req.user.orgId,
    userId: req.user.userId,
    role: req.organizationMembership.role
});

/**
 * Retrieve calendar events for the authenticated user's organization.
 *
 * The service applies organization scope, audience visibility, filtering,
 * and pagination.
 *
 * @route GET /
 * @access Organization admin, trainer, trainee
 */
export const listCalendarEventsController = asyncHandler(async (req, res) => {
    const result = await listEvents(
        getCalendarContext(req),
        req.validated.query
    );

    return ApiResponse.ok(
        res,
        "Calendar events retrieved.",
        result.items,
        result.pagination
    );
});

/**
 * Schedule a new calendar event.
 *
 * The authenticated user and active organization are supplied through
 * server-derived context rather than the request body.
 *
 * @route POST /
 * @access Organization admin, trainer
 */
export const createCalendarEventController = asyncHandler(async (req, res) => {
    const event = await saveEvent(getCalendarContext(req), req.validated.body);

    return ApiResponse.created(res, "Event scheduled.", event);
});

/**
 * Update an existing calendar event.
 *
 * The expected revision is passed to the service to detect stale updates
 * and prevent silent overwriting of concurrent changes.
 *
 * @route PUT /:id
 * @access Organization admin, trainer
 */
export const updateCalendarEventController = asyncHandler(async (req, res) => {
    const event = await saveEvent(
        getCalendarContext(req),
        req.validated.body.event,
        {
            id: req.validated.params.id,
            expectedRevision: req.validated.body.expectedRevision
        }
    );

    return ApiResponse.ok(res, "Event updated.", event);
});

/**
 * Cancel an existing calendar event.
 *
 * The expected revision allows the service to detect stale cancellation
 * requests before changing the event's lifecycle status.
 *
 * @route POST /:id/cancel
 * @access Organization admin, trainer
 */
export const cancelCalendarEventController = asyncHandler(async (req, res) => {
    const event = await cancelEvent(
        getCalendarContext(req),
        req.validated.params.id,
        req.validated.body.expectedRevision
    );

    return ApiResponse.ok(res, "Event cancelled.", event);
});
