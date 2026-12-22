/**
 * @file calendarEvent.routes.js
 * Calendar Event Routes
 *
 * Registers authenticated, organization-scoped calendar endpoints.
 *
 * Responsibilities:
 * - Authenticate incoming requests.
 * - Load the authenticated user's organization membership.
 * - Enforce role-based access to calendar operations.
 * - Validate route parameters and request payloads.
 * - Delegate HTTP handling to calendar controllers.
 *
 * All routes require authentication and an organization membership context.
 *
 * @module calendar/calendarEvent.routes.js
 * @description Authenticated, tenant-scoped calendar event routes.
 */

import { Router } from "express";
import { authenticate } from "../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../auth/authorization.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";

import {
    listCalendarEventsRequestSchema,
    createCalendarEventRequestSchema,
    updateCalendarEventRequestSchema,
    cancelCalendarEventRequestSchema
} from "./calendarEvent.validation.js";

import {
    listCalendarEventsController,
    createCalendarEventController,
    updateCalendarEventController,
    cancelCalendarEventController
} from "./calendarEvent.controller.js";

const router = Router();

/*
 * Apply authentication and organization membership loading to every
 * calendar endpoint so individual routes cannot accidentally omit them.
 */
router.use(authenticate, loadOrganizationMembership);

/**
 * Retrieve calendar events.
 *
 * @route GET /
 * @access Organization admin, trainer, trainee
 */
router.get(
    "/",
    authorizeRoles("admin", "trainer", "trainee"),
    validateRequest(listCalendarEventsRequestSchema, {
        query: true
    }),
    listCalendarEventsController
);

/**
 * Schedule a calendar event.
 *
 * @route POST /
 * @access Organization admin, trainer
 */
router.post(
    "/",
    authorizeRoles("admin", "trainer"),
    validateRequest(createCalendarEventRequestSchema, {
        body: true
    }),
    createCalendarEventController
);

/**
 * Update an existing calendar event.
 *
 * The expected revision is required for concurrency protection.
 *
 * @route PUT /:id
 * @access Organization admin, trainer
 */
router.put(
    "/:id",
    authorizeRoles("admin", "trainer"),
    validateRequest(updateCalendarEventRequestSchema, {
        params: true,
        body: true
    }),
    updateCalendarEventController
);

/**
 * Cancel an existing calendar event.
 *
 * The expected revision is required to prevent stale cancellation requests.
 *
 * @route POST /:id/cancel
 * @access Organization admin, trainer
 */
router.post(
    "/:id/cancel",
    authorizeRoles("admin", "trainer"),
    validateRequest(cancelCalendarEventRequestSchema, {
        params: true,
        body: true
    }),
    cancelCalendarEventController
);

export default router;
