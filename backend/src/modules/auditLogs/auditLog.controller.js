/**
 * @file auditLog.controller.js
 * Audit Log Controllers
 *
 * Handles HTTP requests for organization-level and platform-level
 * audit-log operations.
 *
 * Responsibilities:
 * - Extract validated request parameters and query data.
 * - Pass the required scope information to the audit-log service.
 * - Return standardized successful API responses.
 *
 * Architectural boundaries:
 * - Controllers do not perform database queries.
 * - Controllers do not implement audit-log filtering or pagination.
 * - Controllers do not independently determine authorization.
 * - Request validation and route middleware are responsible for validating
 *   input and enforcing access permissions.
 * - The service remains responsible for audit-log retrieval and scope-aware
 *   data filtering.
 *
 * All controller handlers use asyncHandler so asynchronous errors are
 * forwarded to the application's centralized error-handling middleware.
 * @module auditLogs/auditLog.controller.js
 * @description Handles HTTP requests for append-only audit events and scoped audit browsing.
 */

import ApiResponse from "../../core/responses/ApiResponse.js";
import { asyncHandler } from "../../core/utils/index.js";

import {
    listOrganizationAuditLogs,
    listPlatformAuditLogs,
    getOrganizationAuditLog,
    getPlatformAuditLog
} from "./auditLog.service.js";

/**
 * Retrieve a paginated list of audit logs for the authenticated user's
 * current organization.
 *
 * The organization ID comes from the authenticated request context rather
 * than from client-supplied query parameters. This prevents the client from
 * selecting an arbitrary organization through the listing endpoint.
 *
 * Validated query parameters are passed to the service, which applies
 * organization-scoped filtering and pagination.
 *
 * @route GET /api/v1/audit-logs
 * @access Organization administrator / authorized organization role
 */
export const listOrganizationAuditLogsController = asyncHandler(
    async (req, res) => {
        const result = await listOrganizationAuditLogs({
            organizationId: req.user.orgId,
            ...req.validated.query
        });

        return ApiResponse.ok(
            res,
            "Organization audit logs retrieved successfully.",
            result.events,
            result.pagination
        );
    }
);

/**
 * Retrieve one audit-log record belonging to the authenticated user's
 * current organization.
 *
 * The record ID comes from validated route parameters. The organization ID
 * is obtained from the authenticated request context so the service can
 * enforce organization ownership when retrieving the record.
 *
 * @route GET /api/v1/audit-logs/:id
 * @access Organization administrator / authorized organization role
 */
export const getOrganizationAuditLogController = asyncHandler(
    async (req, res) => {
        const auditLog = await getOrganizationAuditLog({
            organizationId: req.user.orgId,
            id: req.validated.params.id
        });

        return ApiResponse.ok(
            res,
            "Organization audit log retrieved successfully.",
            auditLog
        );
    }
);

/**
 * Retrieve a paginated list of platform-level audit logs.
 *
 * Platform audit-log access is controlled by the platform route middleware.
 * No organization ID is supplied because this operation retrieves records
 * from the platform audit scope rather than an individual organization.
 *
 * The service remains responsible for applying platform-specific
 * visibility restrictions and query filters.
 *
 * @route GET /api/v1/platform/audit-logs
 * @access Platform administrator
 */
export const listPlatformAuditLogsController = asyncHandler(
    async (req, res) => {
        const result = await listPlatformAuditLogs(req.validated.query);

        return ApiResponse.ok(
            res,
            "Platform audit logs retrieved successfully.",
            result.events,
            result.pagination
        );
    }
);

/**
 * Retrieve one platform-level audit-log record.
 *
 * The validated record ID is passed to the service, which must ensure that
 * the requested record belongs to the platform audit scope.
 *
 * @route GET /api/v1/platform/audit-logs/:id
 * @access Platform administrator
 */
export const getPlatformAuditLogController = asyncHandler(async (req, res) => {
    const auditLog = await getPlatformAuditLog({
        id: req.validated.params.id
    });

    return ApiResponse.ok(
        res,
        "Platform audit log retrieved successfully.",
        auditLog
    );
});
