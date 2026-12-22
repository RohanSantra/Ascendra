/**
 * @file certificate.controller.js
 * Certificate Controller
 *
 * Implements HTTP request handlers for certificate-related operations.
 *
 * Responsibilities:
 * - Construct the authenticated organization context.
 * - Extract validated request parameters, queries, and bodies.
 * - Delegate certificate business operations to the service layer.
 * - Format successful HTTP responses using ApiResponse.
 * - Forward asynchronous errors to Express error handling middleware.
 *
 * Controllers do not implement certificate business rules or directly
 * perform database operations.
 *
 * @module certifications/certificate.controller.js
 * @description Handles HTTP requests for certificate issuance,
 * retrieval, revocation, and public verification.
 */

import asyncHandler from "../../core/utils/asyncHandler.js";
import ApiResponse from "../../core/responses/ApiResponse.js";

import {
    issueCertificate,
    listCertificates,
    revokeCertificate,
    verifyCertificate
} from "./certificate.service.js";

/**
 * Build the organization context required by certificate services.
 *
 * The organization identifier and user identifier come from the
 * authenticated request. The role comes from the organization membership
 * loaded by the authorization middleware.
 *
 * @param {Object} req - Express request object.
 * @returns {Object} Authenticated organization context.
 */
function getCertificateContext(req) {
    return {
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.organizationMembership.role
    };
}

/**
 * Verify a certificate using its public verification reference.
 *
 * This endpoint does not require authentication because certificate
 * verification is intended to be publicly accessible.
 *
 * @route GET /verify/:reference
 * @access Public
 */
export const verifyCertificateController = asyncHandler(async (req, res) => {
    const result = await verifyCertificate(req.validated.params.reference);

    return ApiResponse.ok(res, "Certificate verification.", result);
});

/**
 * Retrieve certificates visible to the authenticated organization user.
 *
 * The service applies role-specific visibility rules and pagination.
 *
 * @route GET /
 * @access Admin, Trainer, Trainee
 */
export const listCertificatesController = asyncHandler(async (req, res) => {
    const result = await listCertificates(
        getCertificateContext(req),
        req.validated.query
    );

    return ApiResponse.ok(
        res,
        "Certificates retrieved.",
        result.items,
        result.pagination
    );
});

/**
 * Issue a certificate after verifying course completion eligibility.
 *
 * The service determines the final recipient based on the caller's role.
 *
 * @route POST /
 * @access Admin, Trainee
 */
export const issueCertificateController = asyncHandler(async (req, res) => {
    const certificate = await issueCertificate(
        getCertificateContext(req),
        req.validated.body
    );

    return ApiResponse.created(
        res,
        "Certificate eligibility verified.",
        certificate
    );
});

/**
 * Revoke an issued certificate.
 *
 * Only organization administrators are permitted to perform this action.
 *
 * @route PATCH /:id/revoke
 * @access Admin
 */
export const revokeCertificateController = asyncHandler(async (req, res) => {
    const certificate = await revokeCertificate(
        getCertificateContext(req),
        req.validated.params.id,
        req.validated.body.reason
    );

    return ApiResponse.ok(res, "Certificate revoked.", certificate);
});
