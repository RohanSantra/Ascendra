/**
 * @file certificate.routes.js
 * Certificate Routes
 *
 * Registers Express routes for certificate issuance, retrieval,
 * revocation, and public verification.
 *
 * Responsibilities:
 * - Register certificate-related HTTP endpoints.
 * - Apply authentication and organization membership middleware.
 * - Enforce role-based route access.
 * - Attach request validation schemas.
 * - Delegate request handling to certificate controllers.
 *
 * Public verification is intentionally accessible without authentication.
 * All other routes require an authenticated organization membership.
 *
 * @module certifications/certificate.routes.js
 * @description Registers authenticated, tenant-scoped certificate routes
 * and the public certificate verification endpoint.
 */

import { Router } from "express";
import { authenticate } from "../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../auth/authorization.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";

import {
    verifyCertificateRequestSchema,
    listCertificatesRequestSchema,
    issueCertificateRequestSchema,
    revokeCertificateRequestSchema
} from "./certificate.validation.js";

import {
    verifyCertificateController,
    listCertificatesController,
    issueCertificateController,
    revokeCertificateController
} from "./certificate.controller.js";

const router = Router();

/*
 * Shared authentication and tenant membership middleware.
 *
 * These middleware functions are applied only to organization-scoped
 * certificate operations. Public verification deliberately bypasses them.
 */
const protectedRoute = [authenticate, loadOrganizationMembership];

/**
 * @route GET /verify/:reference
 * @description Publicly verifies a certificate using its verification reference.
 * @access Public
 */
router.get(
    "/verify/:reference",
    validateRequest(verifyCertificateRequestSchema, {
        params: true
    }),
    verifyCertificateController
);

/**
 * @route GET /
 * @description Retrieves certificates visible to the authenticated user.
 * @access Admin, Trainer, Trainee
 */
router.get(
    "/",
    ...protectedRoute,
    authorizeRoles("admin", "trainer", "trainee"),
    validateRequest(listCertificatesRequestSchema, {
        query: true
    }),
    listCertificatesController
);

/**
 * @route POST /
 * @description Issues a certificate after verifying completion eligibility.
 * @access Admin, Trainee
 */
router.post(
    "/",
    ...protectedRoute,
    authorizeRoles("admin", "trainee"),
    validateRequest(issueCertificateRequestSchema, {
        body: true
    }),
    issueCertificateController
);

/**
 * @route PATCH /:id/revoke
 * @description Revokes an issued certificate.
 * @access Admin
 */
router.patch(
    "/:id/revoke",
    ...protectedRoute,
    authorizeRoles("admin"),
    validateRequest(revokeCertificateRequestSchema, {
        params: true,
        body: true
    }),
    revokeCertificateController
);

export default router;
