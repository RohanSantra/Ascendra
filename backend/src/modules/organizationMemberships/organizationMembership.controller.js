/**
 * @file organizationMembership.controller.js
 * @module organizationMemberships/organizationMembership.controller.js
 * @description Adapts organization membership HTTP requests to application
 * service operations and serializes their API responses.
 *
 * Controllers consume request data prepared by validation and authorization
 * middleware. They do not implement persistence queries or membership
 * lifecycle business rules.
 *
 * @security Organization identifiers and actor identifiers are taken from
 * the authenticated request context. Target member identifiers and other
 * client-supplied values are taken from validated request data.
 */

import {
    createMembershipRequest,
    listPendingMemberships,
    listOrganizationMembers,
    approveMembership,
    rejectMembership,
    suspendMembership,
    endMembership,
    listMyMemberships,
    getOrganizationMemberIdentity as fetchOrganizationMemberIdentity
} from "./organizationMembership.service.js";

import { getOrganizationMemberDetail as fetchOrganizationMemberDetail } from "./members/organizationMemberDetail.service.js";
import {
    getPendingMembershipReview,
    requestMembershipCorrection
} from "./applicantReview.service.js";

import {
    listOrganizationMemberProfessionalDocuments,
    getProfessionalDocumentAccess
} from "../users/professionalDocuments/professionalDocument.service.js";

import ApiResponse from "../../core/responses/ApiResponse.js";
import { asyncHandler } from "../../core/utils/index.js";

/**
 * @name requestOrganizationMembership
 * @description Submits a request for the authenticated user to join
 * an organization.
 *
 * @route POST /api/v1/memberships/request
 * @access Authenticated tenant identity
 */
export const requestOrganizationMembership = asyncHandler(async (req, res) => {
    const result = await createMembershipRequest({
        orgId: req.validated.body.orgId,
        userId: req.user.userId,
        role: req.validated.body.role
    });

    return ApiResponse.created(
        res,
        "Organization membership request submitted successfully.",
        {
            membership: result
        }
    );
});

/**
 * @name getMyMemberships
 * @description Retrieves all organization memberships belonging to the
 * authenticated user.
 *
 * @route GET /api/v1/memberships/me
 * @access Authenticated user
 */
export const getMyMemberships = asyncHandler(async (req, res) => {
    const memberships = await listMyMemberships(req.user.userId);

    return ApiResponse.ok(
        res,
        "Your organization memberships retrieved successfully.",
        {
            memberships
        }
    );
});

/**
 * @name getPendingMemberships
 * @description Retrieves paginated pending membership requests for the
 * authenticated administrator's organization.
 *
 * @route GET /api/v1/memberships/pending
 * @access Organization administrator
 */
export const getPendingMemberships = asyncHandler(async (req, res) => {
    const result = await listPendingMemberships({
        orgId: req.user.orgId,
        page: req.validated.query.page,
        limit: req.validated.query.limit
    });

    return ApiResponse.ok(
        res,
        "Pending membership requests retrieved successfully.",
        result.items,
        {
            pagination: result.pagination
        }
    );
});

/**
 * @name getPendingMembershipReviewDetails
 * @description Retrieves the organization-scoped professional information
 * and application documents shared by a pending applicant.
 *
 * @route GET /api/v1/memberships/:id/review
 * @access Organization administrator
 */
export const getPendingMembershipReviewDetails = asyncHandler(
    async (req, res) => {
        res.set("Cache-Control", "private, no-store");

        const review = await getPendingMembershipReview({
            orgId: req.user.orgId,
            membershipId: req.validated.params.id
        });

        return ApiResponse.ok(
            res,
            "Membership applicant review retrieved.",
            review
        );
    }
);

/**
 * @name requestOrganizationMembershipCorrection
 * @description Records feedback requesting corrections while leaving the
 * pending membership state unchanged.
 *
 * @route PATCH /api/v1/memberships/:id/request-correction
 * @access Organization administrator
 */
export const requestOrganizationMembershipCorrection = asyncHandler(
    async (req, res) => {
        const result = await requestMembershipCorrection({
            membershipId: req.validated.params.id,
            orgId: req.user.orgId,
            adminId: req.user.userId,
            feedback: req.validated.body.feedback
        });

        return ApiResponse.ok(res, "Applicant correction feedback recorded.", {
            review: result
        });
    }
);

/**
 * @name getOrganizationMembers
 * @description Retrieves the paginated member directory for the
 * authenticated administrator's organization.
 *
 * @route GET /api/v1/memberships/members
 * @access Organization administrator
 */
export const getOrganizationMembers = asyncHandler(async (req, res) => {
    const result = await listOrganizationMembers({
        orgId: req.user.orgId,
        ...req.validated.query
    });

    return ApiResponse.ok(
        res,
        "Organization members retrieved successfully.",
        result.items,
        {
            pagination: result.pagination
        }
    );
});

/**
 * @name getOrganizationMemberIdentity
 * @description Retrieves minimal identity and membership information
 * for one member of the authenticated administrator's organization.
 *
 * @route GET /api/v1/memberships/members/:userId/identity
 * @access Organization administrator
 */
export const getOrganizationMemberIdentity = asyncHandler(async (req, res) => {
    const member = await fetchOrganizationMemberIdentity({
        orgId: req.user.orgId,
        userId: req.validated.params.userId
    });

    return ApiResponse.ok(res, "Member identity retrieved.", member);
});

/**
 * @name getOrganizationMemberDetail
 * @description Retrieves the member overview and selected paginated
 * detail section for the authenticated administrator's organization.
 *
 * @route GET /api/v1/memberships/members/:userId
 * @access Organization administrator
 */
export const getOrganizationMemberDetail = asyncHandler(async (req, res) => {
    const result = await fetchOrganizationMemberDetail({
        orgId: req.user.orgId,
        userId: req.validated.params.userId,
        ...req.validated.query
    });

    return ApiResponse.ok(
        res,
        "Organization member details retrieved.",
        result
    );
});

/**
 * @name getOrganizationMemberDocuments
 * @description Retrieves the professional documents belonging to a
 * member within the authenticated administrator's organization.
 *
 * @route GET /api/v1/memberships/members/:userId/documents
 * @access Organization administrator
 */
export const getOrganizationMemberDocuments = asyncHandler(async (req, res) => {
    const documents = await listOrganizationMemberProfessionalDocuments({
        orgId: req.user.orgId,
        memberUserId: req.validated.params.userId
    });

    return ApiResponse.ok(
        res,
        "Organization member documents retrieved successfully.",
        {
            documents
        }
    );
});

/**
 * @name getOrganizationMemberDocumentAccess
 * @description Retrieves temporary access information for a member's
 * professional document.
 *
 * The response is marked private and non-cacheable because it may contain
 * temporary document access information.
 *
 * @route GET /api/v1/memberships/members/:userId/documents/:documentId/access
 * @access Organization administrator
 */
export const getOrganizationMemberDocumentAccess = asyncHandler(
    async (req, res) => {
        res.set("Cache-Control", "private, no-store");

        const access = await getProfessionalDocumentAccess({
            orgId: req.user.orgId,
            memberUserId: req.validated.params.userId,
            documentId: req.validated.params.documentId
        });

        return ApiResponse.ok(res, "Member document access retrieved.", access);
    }
);

/**
 * @name approveOrganizationMembership
 * @description Approves a pending membership request.
 *
 * @route PATCH /api/v1/memberships/:id/approve
 * @access Organization administrator
 */
export const approveOrganizationMembership = asyncHandler(async (req, res) => {
    const result = await approveMembership({
        membershipId: req.validated.params.id,
        orgId: req.user.orgId,
        adminId: req.user.userId
    });

    return ApiResponse.ok(
        res,
        "Organization membership approved successfully.",
        {
            membership: result
        }
    );
});

/**
 * @name rejectOrganizationMembership
 * @description Rejects a pending membership request with an audit reason.
 *
 * @route PATCH /api/v1/memberships/:id/reject
 * @access Organization administrator
 */
export const rejectOrganizationMembership = asyncHandler(async (req, res) => {
    const result = await rejectMembership({
        membershipId: req.validated.params.id,
        orgId: req.user.orgId,
        adminId: req.user.userId,
        reason: req.validated.body.reason
    });

    return ApiResponse.ok(
        res,
        "Organization membership rejected successfully.",
        {
            membership: result
        }
    );
});

/**
 * @name suspendOrganizationMembership
 * @description Suspends an approved organization membership.
 *
 * @route PATCH /api/v1/memberships/:id/suspend
 * @access Organization administrator
 */
export const suspendOrganizationMembership = asyncHandler(async (req, res) => {
    const result = await suspendMembership({
        membershipId: req.validated.params.id,
        orgId: req.user.orgId,
        adminId: req.user.userId
    });

    return ApiResponse.ok(
        res,
        "Organization membership suspended successfully.",
        {
            membership: result
        }
    );
});

/**
 * @name endOrganizationMembership
 * @description Formally ends an approved organization membership.
 *
 * @route PATCH /api/v1/memberships/:id/end
 * @access Organization administrator
 */
export const endOrganizationMembership = asyncHandler(async (req, res) => {
    const result = await endMembership({
        membershipId: req.validated.params.id,
        orgId: req.user.orgId,
        actorId: req.user.userId,
        reason: req.validated.body.reason
    });

    return ApiResponse.ok(res, "Organization membership ended successfully.", {
        membership: result
    });
});
