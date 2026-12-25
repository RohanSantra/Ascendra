/**
 * @file organization.controller.js
 * @module organizations/organization.controller.js
 * @description
 * Handles HTTP requests for organization discovery, organization
 * applications, application document uploads, and platform-level
 * organization administration.
 *
 * This controller acts as the HTTP boundary between Express routes and
 * the application services. It consumes request data prepared by
 * validation and authentication middleware, delegates operations to
 * services, and serializes results through ApiResponse.
 *
 * Business rules, persistence operations, authorization decisions, and
 * transaction management belong to the service and middleware layers.
 */

import {
    listDiscoverableOrganizations,
    listPlatformOrganizations,
    createOrganizationApplication,
    getOrganizationApplication,
    resubmitOrganizationApplication,
    listPendingOrganizationApplications,
    approveOrganizationApplication,
    rejectOrganizationApplication,
    suspendOrganization,
    reactivateOrganization
} from "./organization.service.js";

import {
    initiateOrganizationApplicationDocument,
    confirmOrganizationApplicationDocument,
    listOrganizationApplicationDocuments,
    deleteOrganizationApplicationDocument,
    getOrganizationApplicationDocumentAccess
} from "./applicationDocuments/organizationApplicationDocument.service.js";
import {
    confirmOrganizationLogoUpload,
    initiateOrganizationLogoUpload
} from "./organizationLogoUpload.service.js";
import { serializeOrganizationLogo } from "./organizationLogo.utils.js";

import ApiResponse from "../../core/responses/ApiResponse.js";
import { asyncHandler } from "../../core/utils/index.js";

const serializeApplicationReviewHistory = (history = []) =>
    history.map((entry) => ({
        id: String(entry._id),
        action: entry.action,
        reason: entry.reason ?? null,
        occurredAt: entry.occurredAt,
        actor: entry.actor
            ? {
                  id: String(entry.actor._id ?? entry.actor),
                  name: ["approved", "rejected"].includes(entry.action)
                      ? "Platform administrator"
                      : "Organization applicant"
              }
            : null
    }));

/**
 * @name getDiscoverableOrganizations
 * @description
 * Retrieves publicly discoverable active organizations.
 *
 * Pagination and filtering parameters are supplied by request validation
 * middleware. The service determines which organizations are discoverable.
 *
 * @route GET /organizations
 * @access Public
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Paginated organization list.
 */
export const getDiscoverableOrganizations = asyncHandler(async (req, res) => {
    const result = await listDiscoverableOrganizations(req.validated.query);

    return ApiResponse.ok(
        res,
        "Organisations retrieved successfully.",
        result.organizations,
        result.pagination
    );
});

/**
 * @name getPlatformOrganizations
 * @description
 * Retrieves organizations for platform administration.
 *
 * The route middleware is responsible for restricting access to authorized
 * platform administrators. The service handles filtering and pagination.
 *
 * @route GET /organizations/platform
 * @access Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Paginated organization list.
 */
export const getPlatformOrganizations = asyncHandler(async (req, res) => {
    const result = await listPlatformOrganizations(req.validated.query);

    return ApiResponse.ok(
        res,
        "Platform organisations retrieved successfully.",
        result.organizations,
        result.pagination
    );
});

/**
 * @name submitOrganizationApplication
 * @description
 * Submits an authenticated user's application to create an organization.
 *
 * The authenticated user's identity is taken from the authentication
 * middleware rather than the request body. The application service handles
 * organization creation and the associated pending administrator
 * membership.
 *
 * @route POST /organizations/applications
 * @access Authenticated User
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Created application details.
 */
export const submitOrganizationApplication = asyncHandler(async (req, res) => {
    const result = await createOrganizationApplication({
        applicantId: req.user.userId,
        applicationData: req.validated.body
    });

    return ApiResponse.created(
        res,
        "Organisation application submitted successfully.",
        {
            organization: {
                id: result.organization._id,
                name: result.organization.name,
                slug: result.organization.slug,
                logo: serializeOrganizationLogo(result.organization.logo),
                reviewHistory: serializeApplicationReviewHistory(
                    result.organization.reviewHistory
                ),
                status: result.organization.status,
                createdAt: result.organization.createdAt
            },
            membership: {
                id: result.membership._id,
                role: result.membership.role,
                status: result.membership.status
            }
        }
    );
});

/**
 * Returns an authenticated applicant's own application and decision history.
 *
 * @route GET /organizations/applications/:id
 * @access Application owner
 */
export const getOrganizationApplicationController = asyncHandler(
    async (req, res) => {
        const result = await getOrganizationApplication({
            organizationId: req.validated.params.id,
            applicantId: req.user.userId
        });

        return ApiResponse.ok(
            res,
            "Organization application retrieved successfully.",
            result
        );
    }
);

/**
 * Resubmits corrected details for a rejected application without accepting
 * a replacement logo.
 *
 * @route PATCH /organizations/applications/:id/resubmit
 * @access Application owner
 */
export const resubmitOrganizationApplicationController = asyncHandler(
    async (req, res) => {
        const result = await resubmitOrganizationApplication({
            organizationId: req.validated.params.id,
            applicantId: req.user.userId,
            applicationData: req.validated.body
        });

        return ApiResponse.ok(
            res,
            "Organization application resubmitted successfully.",
            {
                organization: {
                    id: result.organization._id,
                    name: result.organization.name,
                    slug: result.organization.slug,
                    logo: serializeOrganizationLogo(result.organization.logo),
                    reviewHistory: serializeApplicationReviewHistory(
                        result.organization.reviewHistory
                    ),
                    status: result.organization.status,
                    createdAt: result.organization.createdAt
                },
                membership: {
                    id: result.membership._id,
                    role: result.membership.role,
                    status: result.membership.status
                }
            }
        );
    }
);

/**
 * Creates a signed upload authorization for an organization logo.
 */
export const initiateOrganizationLogoUploadController = asyncHandler(
    async (req, res) => {
        const result = await initiateOrganizationLogoUpload({
            userId: req.user.userId,
            ...req.validated.body
        });

        return ApiResponse.ok(
            res,
            "Organization logo upload initialized.",
            result
        );
    }
);

/**
 * Confirms a verified organization-logo upload for the authenticated
 * applicant. Submission will recheck and consume this applicant-owned intent.
 */
export const confirmOrganizationLogoUploadController = asyncHandler(
    async (req, res) => {
        const result = await confirmOrganizationLogoUpload({
            userId: req.user.userId,
            ...req.validated.body
        });

        return ApiResponse.ok(
            res,
            "Organization logo uploaded successfully.",
            result
        );
    }
);

/**
 * @name initiateApplicationDocumentUpload
 * @description
 * Creates an upload intent for an organization application document.
 *
 * The authenticated user's identity and organization identifier are
 * obtained from trusted middleware-validated request context. The document
 * service handles upload authorization and intent creation.
 *
 * @route POST /organizations/:id/application-documents/upload-intent
 * @access Organization Applicant
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Upload intent details.
 */
export const initiateApplicationDocumentUpload = asyncHandler(
    async (req, res) => {
        const result = await initiateOrganizationApplicationDocument({
            organizationId: req.validated.params.id,
            userId: req.user.userId,
            ...req.validated.body
        });

        return ApiResponse.ok(
            res,
            "Organization application document upload initialized.",
            result
        );
    }
);

/**
 * @name confirmApplicationDocumentUpload
 * @description
 * Confirms an organization application document after the client-side
 * upload has completed.
 *
 * The service verifies the upload intent and performs the corresponding
 * document confirmation. The controller does not receive or process the
 * uploaded binary data.
 *
 * @route POST /organizations/:id/application-documents/confirm
 * @access Organization Applicant
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Confirmed document details.
 */
export const confirmApplicationDocumentUpload = asyncHandler(
    async (req, res) => {
        const result = await confirmOrganizationApplicationDocument({
            organizationId: req.validated.params.id,
            userId: req.user.userId,
            ...req.validated.body
        });

        return ApiResponse.created(
            res,
            "Organization application document uploaded.",
            result
        );
    }
);

/**
 * @name getApplicationDocuments
 * @description
 * Retrieves documents associated with an organization application.
 *
 * The platform administrator flag is derived from the authenticated
 * identity. The document service remains responsible for deciding which
 * documents the caller is permitted to access.
 *
 * @route GET /organizations/:id/application-documents
 * @access Organization Applicant / Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Application documents.
 */
export const getApplicationDocuments = asyncHandler(async (req, res) => {
    const result = await listOrganizationApplicationDocuments({
        organizationId: req.validated.params.id,
        userId: req.user.userId,
        platform: req.user.platformRole === "platform_admin"
    });

    return ApiResponse.ok(
        res,
        "Organization application documents retrieved.",
        result
    );
});

/**
 * Removes an applicant-owned document while its application is pending.
 */
export const deleteApplicationDocument = asyncHandler(async (req, res) => {
    const result = await deleteOrganizationApplicationDocument({
        organizationId: req.validated.params.id,
        documentId: req.validated.params.documentId,
        userId: req.user.userId
    });

    return ApiResponse.ok(
        res,
        result.cleanupPending
            ? "Application document removed; file cleanup is pending."
            : "Application document removed.",
        result
    );
});

/**
 * @name getPendingOrganizationApplications
 * @description
 * Retrieves pending organization applications for platform review.
 *
 * Filtering and pagination parameters are supplied by request validation
 * middleware. Platform-level authorization is enforced by the route.
 *
 * @route GET /organizations/applications/pending
 * @access Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Pending applications.
 */
export const getPendingOrganizationApplications = asyncHandler(
    async (req, res) => {
        const result = await listPendingOrganizationApplications(
            req.validated.query
        );

        return ApiResponse.ok(
            res,
            "Pending organisation applications retrieved successfully.",
            result.organizations,
            result.pagination
        );
    }
);

/**
 * @name approveOrganization
 * @description
 * Approves a pending organization application.
 *
 * The platform administrator identity is taken from the authenticated
 * request. The service handles the approval workflow and associated
 * membership changes.
 *
 * @route PATCH /organizations/applications/:id/approve
 * @access Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Approved organization data.
 */
export const approveOrganization = asyncHandler(async (req, res) => {
    const result = await approveOrganizationApplication({
        organizationId: req.validated.params.id,
        platformAdminId: req.user.userId
    });

    return ApiResponse.ok(
        res,
        "Organisation application approved successfully.",
        {
            organization: {
                id: result.organization._id,
                name: result.organization.name,
                slug: result.organization.slug,
                status: result.organization.status,
                statusChangedAt: result.organization.statusChangedAt
            },
            membership: {
                id: result.membership._id,
                user: result.membership.user,
                role: result.membership.role,
                status: result.membership.status,
                joinedAt: result.membership.joinedAt
            }
        }
    );
});

/**
 * @name rejectOrganization
 * @description
 * Rejects a pending organization application.
 *
 * The rejection reason is taken from validated request data. The service
 * handles the application status transition and related membership changes.
 *
 * @route PATCH /organizations/applications/:id/reject
 * @access Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Rejected application data.
 */
export const rejectOrganization = asyncHandler(async (req, res) => {
    const result = await rejectOrganizationApplication({
        organizationId: req.validated.params.id,
        platformAdminId: req.user.userId,
        reason: req.validated.body.reason
    });

    return ApiResponse.ok(
        res,
        "Organisation application rejected successfully.",
        {
            organization: {
                id: result.organization._id,
                name: result.organization.name,
                slug: result.organization.slug,
                status: result.organization.status,
                statusChangedAt: result.organization.statusChangedAt,
                statusChangeReason: result.organization.statusChangeReason
            },
            membership: {
                id: result.membership._id,
                user: result.membership.user,
                role: result.membership.role,
                status: result.membership.status,
                rejectedAt: result.membership.rejectedAt,
                rejectionReason: result.membership.rejectionReason
            }
        }
    );
});

/**
 * @name suspendOrganizationController
 * @description
 * Suspends an active organization.
 *
 * The platform administrator identity and validated suspension reason are
 * passed to the application service. The service enforces the permitted
 * organization lifecycle transition.
 *
 * @route PATCH /organizations/:id/suspend
 * @access Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Updated organization data.
 */
export const suspendOrganizationController = asyncHandler(async (req, res) => {
    const organization = await suspendOrganization({
        organizationId: req.validated.params.id,
        platformAdminId: req.user.userId,
        reason: req.validated.body.reason
    });

    return ApiResponse.ok(res, "Organisation suspended successfully.", {
        id: organization._id,
        name: organization.name,
        slug: organization.slug,
        status: organization.status,
        statusChangedAt: organization.statusChangedAt,
        statusChangeReason: organization.statusChangeReason
    });
});

/**
 * @name reactivateOrganizationController
 * @description
 * Reactivates a suspended organization.
 *
 * The platform administrator identity and validated reactivation reason
 * are passed to the application service. The service enforces the permitted
 * organization lifecycle transition.
 *
 * @route PATCH /organizations/:id/reactivate
 * @access Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Updated organization data.
 */
export const reactivateOrganizationController = asyncHandler(
    async (req, res) => {
        const organization = await reactivateOrganization({
            organizationId: req.validated.params.id,
            platformAdminId: req.user.userId,
            reason: req.validated.body.reason
        });

        return ApiResponse.ok(res, "Organisation reactivated successfully.", {
            id: organization._id,
            name: organization.name,
            slug: organization.slug,
            status: organization.status,
            statusChangedAt: organization.statusChangedAt,
            statusChangeReason: organization.statusChangeReason
        });
    }
);

/**
 * @name getApplicationDocumentAccess
 * @description
 * Retrieves authorized access details for an organization application
 * document.
 *
 * The service verifies whether the authenticated applicant or platform
 * administrator is permitted to access the requested document.
 *
 * The response is marked private and non-cacheable because it may contain
 * temporary document delivery information.
 *
 * @route GET /applications/:id/documents/:documentId/access
 * @access Authenticated Applicant / Platform Administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<import("express").Response>} Document access details.
 */
export const getApplicationDocumentAccess = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    const result = await getOrganizationApplicationDocumentAccess({
        organizationId: req.validated.params.id,
        userId: req.user.userId,
        platform: req.user.platformRole === "platform_admin",
        documentId: req.validated.params.documentId
    });

    return ApiResponse.ok(
        res,
        "Application document access retrieved.",
        result
    );
});
