/**
 * @file auditLog.routes.js
 * @module auditLogs/auditLog.routes.js
 * @description Composes routes and access middleware for append-only audit events and scoped audit browsing.
 *
 * Audit Log Routes
 *
 * Defines HTTP endpoints for retrieving organization-level and
 * platform-level audit records.
 *
 * Route groups:
 *
 * Platform:
 * - GET /platform
 * - GET /platform/:id
 *
 * Organization:
 * - GET /
 * - GET /:id
 *
 * Security boundaries:
 * - Every endpoint requires authentication.
 * - Platform endpoints require platform-administrator authorization.
 * - Organization endpoints require organization membership to be loaded
 *   and the authenticated user to have the admin role.
 * - Request validation runs after authentication and authorization.
 *
 * Audit logs are exposed through read-only endpoints. No create, update,
 * or delete routes are registered here.
 */

import { Router } from "express";

import { authenticate } from "../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles,
    authorizePlatformAdmin
} from "../auth/authorization.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";

import {
    listOrganizationAuditLogsController,
    getOrganizationAuditLogController,
    listPlatformAuditLogsController,
    getPlatformAuditLogController
} from "./auditLog.controller.js";

import {
    auditLogListQuerySchema,
    platformAuditLogListQuerySchema,
    auditLogIdParamsSchema
} from "./auditLog.validation.js";

const router = Router();

/*
 * Platform audit-log routes
 *
 * These endpoints operate exclusively on platform-scope audit records.
 * Platform administrators are platform operators and do not need an
 * organization membership to access these routes.
 *
 * The platform authorization middleware must reject users who are not
 * authorized platform administrators.
 */

/**
 * Retrieve platform audit logs.
 *
 * Middleware order:
 * 1. Authenticate the request.
 * 2. Verify platform-administrator privileges.
 * 3. Validate listing query parameters.
 * 4. Execute the platform listing controller.
 *
 * @route GET /platform
 * @access Platform administrator
 */
router.get(
    "/platform",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(platformAuditLogListQuerySchema, {
        query: true
    }),
    listPlatformAuditLogsController
);

/**
 * Retrieve one platform audit-log record.
 *
 * Middleware order:
 * 1. Authenticate the request.
 * 2. Verify platform-administrator privileges.
 * 3. Validate the audit-log ID.
 * 4. Execute the platform detail controller.
 *
 * @route GET /platform/:id
 * @access Platform administrator
 */
router.get(
    "/platform/:id",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(auditLogIdParamsSchema, {
        params: true
    }),
    getPlatformAuditLogController
);

/*
 * Organization audit-log routes
 *
 * These endpoints operate within the authenticated user's active
 * organization context.
 *
 * Organization membership is loaded before role authorization so the
 * authorization middleware can evaluate the user's organization role.
 * Only users authorized with the admin role can access these endpoints.
 */

/**
 * Retrieve organization audit logs.
 *
 * Middleware order:
 * 1. Authenticate the request.
 * 2. Load the authenticated user's organization membership.
 * 3. Verify the admin role.
 * 4. Validate listing query parameters.
 * 5. Execute the organization listing controller.
 *
 * @route GET /
 * @access Organization admin
 */
router.get(
    "/",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin"),
    validateRequest(auditLogListQuerySchema, {
        query: true
    }),
    listOrganizationAuditLogsController
);

/**
 * Retrieve one organization audit-log record.
 *
 * Middleware order:
 * 1. Authenticate the request.
 * 2. Load the authenticated user's organization membership.
 * 3. Verify the admin role.
 * 4. Validate the audit-log ID.
 * 5. Execute the organization detail controller.
 *
 * @route GET /:id
 * @access Organization admin
 */
router.get(
    "/:id",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin"),
    validateRequest(auditLogIdParamsSchema, {
        params: true
    }),
    getOrganizationAuditLogController
);

/**
 * Provides router for this module.
 */
export default router;
