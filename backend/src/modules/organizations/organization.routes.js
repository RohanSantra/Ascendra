/**
 * @file organization.routes.js
 * @module organizations/organization.routes.js
 * @description
 * Registers organization discovery, application, document, and
 * platform-administration routes.
 *
 * This module is responsible only for HTTP route composition. Authentication,
 * tenant-entry restrictions, platform authorization, and request validation
 * are applied here before requests reach their controller handlers.
 */

import { Router } from "express";

import {
    requireTenantIdentity,
    requireOrganizationApplicationsOpen
} from "../auth/tenantEntry.middleware.js";

import { authenticate } from "../auth/auth.middleware.js";
import { authorizePlatformAdmin } from "../auth/authorization.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";

import {
    discoverOrganizationsQuerySchema,
    platformOrganizationListingQuerySchema,
    pendingOrganizationApplicationsQuerySchema,
    createOrganizationApplicationSchema,
    resubmitOrganizationApplicationSchema,
    organizationIdParamsSchema,
    rejectOrganizationApplicationSchema,
    suspendOrganizationSchema,
    reactivateOrganizationSchema,
    initiateOrganizationApplicationDocumentSchema,
    confirmOrganizationApplicationDocumentSchema,
    organizationApplicationDocumentAccessParamsSchema,
    deleteOrganizationApplicationDocumentSchema,
    initiateOrganizationLogoUploadSchema,
    confirmOrganizationLogoUploadSchema
} from "./organization.validation.js";

import {
    getDiscoverableOrganizations,
    getPlatformOrganizations,
    submitOrganizationApplication,
    getOrganizationApplicationController,
    resubmitOrganizationApplicationController,
    getPendingOrganizationApplications,
    approveOrganization,
    rejectOrganization,
    suspendOrganizationController,
    reactivateOrganizationController,
    initiateApplicationDocumentUpload,
    confirmApplicationDocumentUpload,
    getApplicationDocuments,
    deleteApplicationDocument,
    getApplicationDocumentAccess,
    initiateOrganizationLogoUploadController,
    confirmOrganizationLogoUploadController
} from "./organization.controller.js";

const router = Router();

/**
 * @route GET /
 * @description Retrieves publicly discoverable active organizations.
 * @access Public
 */
router.get(
    "/",
    validateRequest(discoverOrganizationsQuerySchema, {
        query: true
    }),
    getDiscoverableOrganizations
);

/**
 * @route GET /platform
 * @description Retrieves organizations for platform administration.
 * @access Platform Administrator
 */
router.get(
    "/platform",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(platformOrganizationListingQuerySchema, {
        query: true
    }),
    getPlatformOrganizations
);

/**
 * @route POST /applications
 * @description Submits an organization creation application.
 * @access Authenticated User
 *
 * Tenant identity and application availability are checked before
 * accepting the application.
 */
router.post(
    "/applications",
    authenticate,
    requireTenantIdentity,
    requireOrganizationApplicationsOpen,
    validateRequest(createOrganizationApplicationSchema, {
        body: true
    }),
    submitOrganizationApplication
);

/**
 * @route POST /applications/logo/upload/initiate
 * @description Creates a signed upload authorization for a logo.
 * @access Authenticated organization applicant
 */
router.post(
    "/applications/logo/upload/initiate",
    authenticate,
    requireTenantIdentity,
    requireOrganizationApplicationsOpen,
    validateRequest(initiateOrganizationLogoUploadSchema, { body: true }),
    initiateOrganizationLogoUploadController
);

/**
 * @route POST /applications/logo/upload/confirm
 * @description Verifies an uploaded organization logo.
 * @access Authenticated organization applicant
 */
router.post(
    "/applications/logo/upload/confirm",
    authenticate,
    requireTenantIdentity,
    requireOrganizationApplicationsOpen,
    validateRequest(confirmOrganizationLogoUploadSchema, { body: true }),
    confirmOrganizationLogoUploadController
);

/**
 * @route GET /applications/pending
 * @description Lists pending organization applications.
 * @access Platform Administrator
 */
router.get(
    "/applications/pending",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(pendingOrganizationApplicationsQuerySchema, {
        query: true
    }),
    getPendingOrganizationApplications
);

/**
 * @route GET /applications/:id
 * @description Retrieves an applicant's own application and review history.
 * @access Authenticated applicant
 */
router.get(
    "/applications/:id",
    authenticate,
    validateRequest(organizationIdParamsSchema, { params: true }),
    getOrganizationApplicationController
);

/**
 * @route PATCH /applications/:id/resubmit
 * @description Corrects and resubmits a rejected application without changing its logo.
 * @access Authenticated applicant
 */
router.patch(
    "/applications/:id/resubmit",
    authenticate,
    requireTenantIdentity,
    validateRequest(resubmitOrganizationApplicationSchema, {
        params: true,
        body: true
    }),
    resubmitOrganizationApplicationController
);

/**
 * @route POST /applications/:id/documents/upload/initiate
 * @description Creates an upload intent for an application document.
 * @access Authenticated Organization Applicant
 */
router.post(
    "/applications/:id/documents/upload/initiate",
    authenticate,
    requireTenantIdentity,
    validateRequest(initiateOrganizationApplicationDocumentSchema, {
        params: true,
        body: true
    }),
    initiateApplicationDocumentUpload
);

/**
 * @route POST /applications/:id/documents/upload/confirm
 * @description Confirms a previously uploaded application document.
 * @access Authenticated Organization Applicant
 */
router.post(
    "/applications/:id/documents/upload/confirm",
    authenticate,
    requireTenantIdentity,
    validateRequest(confirmOrganizationApplicationDocumentSchema, {
        params: true,
        body: true
    }),
    confirmApplicationDocumentUpload
);

/**
 * @route GET /applications/:id/documents/:documentId/access
 * @description Retrieves authorized access details for an application document.
 * @access Authenticated Applicant / Platform Administrator
 *
 * The controller applies private, no-store response caching because
 * document access information may contain temporary delivery credentials.
 */
router.get(
    "/applications/:id/documents/:documentId/access",
    authenticate,
    validateRequest(organizationApplicationDocumentAccessParamsSchema, {
        params: true
    }),
    getApplicationDocumentAccess
);

/**
 * @route GET /applications/:id/documents
 * @description Lists documents associated with an organization application.
 * @access Authenticated Applicant / Platform Administrator
 */
router.get(
    "/applications/:id/documents",
    authenticate,
    validateRequest(organizationIdParamsSchema, {
        params: true
    }),
    getApplicationDocuments
);

/**
 * @route DELETE /applications/:id/documents/:documentId
 * @description Removes an applicant-owned document from a pending application.
 * @access Authenticated Organization Applicant
 */
router.delete(
    "/applications/:id/documents/:documentId",
    authenticate,
    requireTenantIdentity,
    validateRequest(deleteOrganizationApplicationDocumentSchema, {
        params: true
    }),
    deleteApplicationDocument
);

/**
 * @route PATCH /applications/:id/approve
 * @description Approves a pending organization application.
 * @access Platform Administrator
 */
router.patch(
    "/applications/:id/approve",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(organizationIdParamsSchema, {
        params: true
    }),
    approveOrganization
);

/**
 * @route PATCH /applications/:id/reject
 * @description Rejects a pending organization application.
 * @access Platform Administrator
 */
router.patch(
    "/applications/:id/reject",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(rejectOrganizationApplicationSchema, {
        params: true,
        body: true
    }),
    rejectOrganization
);

/**
 * @route PATCH /:id/suspend
 * @description Suspends an active organization.
 * @access Platform Administrator
 */
router.patch(
    "/:id/suspend",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(suspendOrganizationSchema, {
        params: true,
        body: true
    }),
    suspendOrganizationController
);

/**
 * @route PATCH /:id/reactivate
 * @description Reactivates a suspended organization.
 * @access Platform Administrator
 */
router.patch(
    "/:id/reactivate",
    authenticate,
    authorizePlatformAdmin,
    validateRequest(reactivateOrganizationSchema, {
        params: true,
        body: true
    }),
    reactivateOrganizationController
);

export default router;
