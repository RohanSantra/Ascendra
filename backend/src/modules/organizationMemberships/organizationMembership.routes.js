/**
 * @file organizationMembership.routes.js
 * @module organizationMemberships/organizationMembership.routes.js
 * @description Registers authenticated organization membership routes and
 * connects authentication, tenant authorization, request validation,
 * and controller handlers.
 *
 * @security Administrative routes require an authenticated organization
 * membership with the admin role. Tenant identity is established by
 * authorization middleware before controller execution.
 */

import { Router } from "express";

import { requireTenantIdentity } from "../auth/tenantEntry.middleware.js";
import { authenticate } from "../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../auth/authorization.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";

import {
    createMembershipRequestSchema,
    membershipIdParamsSchema,
    pendingMembershipQuerySchema,
    organizationMembersQuerySchema,
    rejectMembershipSchema,
    endMembershipSchema,
    organizationMemberParamsSchema,
    organizationMemberDetailQuerySchema,
    organizationMemberDocumentAccessParamsSchema,
    requestMembershipCorrectionSchema
} from "./organizationMembership.validation.js";

import {
    requestOrganizationMembership,
    getPendingMemberships,
    getPendingMembershipReviewDetails,
    requestOrganizationMembershipCorrection,
    getOrganizationMembers,
    getOrganizationMemberIdentity,
    getOrganizationMemberDetail,
    getOrganizationMemberDocuments,
    getOrganizationMemberDocumentAccess,
    approveOrganizationMembership,
    rejectOrganizationMembership,
    suspendOrganizationMembership,
    endOrganizationMembership,
    getMyMemberships
} from "./organizationMembership.controller.js";

const router = Router();

/**
 * Shared middleware for organization-administrator endpoints.
 *
 * Authentication establishes the actor identity.
 * Membership loading establishes the active organization context.
 * Role authorization restricts these operations to organization admins.
 */
const adminOnly = [
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin")
];

/**
 * @route GET /api/v1/memberships/me
 * @description Lists organization memberships belonging to the
 * authenticated user.
 * @access Authenticated user
 */
router.get("/me", authenticate, getMyMemberships);

/**
 * @route POST /api/v1/memberships/request
 * @description Submits a request to join an existing organization.
 * @access Authenticated tenant identity
 *
 * Platform administrators are not permitted to enter the tenant
 * membership workflow.
 */
router.post(
    "/request",
    authenticate,
    requireTenantIdentity,
    validateRequest(createMembershipRequestSchema, {
        body: true
    }),
    requestOrganizationMembership
);

/**
 * @route GET /api/v1/memberships/pending
 * @description Lists pending membership requests for the current organization.
 * @access Organization administrator
 */
router.get(
    "/pending",
    ...adminOnly,
    validateRequest(pendingMembershipQuerySchema, {
        query: true
    }),
    getPendingMemberships
);

/**
 * @route GET /api/v1/memberships/:id/review
 * @description Retrieves application-only information for one pending applicant.
 * @access Organization administrator
 */
router.get(
    "/:id/review",
    ...adminOnly,
    validateRequest(membershipIdParamsSchema, {
        params: true
    }),
    getPendingMembershipReviewDetails
);

/**
 * @route PATCH /api/v1/memberships/:id/request-correction
 * @description Records applicant-facing correction feedback without changing
 * the pending membership state.
 * @access Organization administrator
 */
router.patch(
    "/:id/request-correction",
    ...adminOnly,
    validateRequest(requestMembershipCorrectionSchema, {
        params: true,
        body: true
    }),
    requestOrganizationMembershipCorrection
);

/**
 * @route GET /api/v1/memberships/members
 * @description Retrieves the organization member directory.
 * @access Organization administrator
 */
router.get(
    "/members",
    ...adminOnly,
    validateRequest(organizationMembersQuerySchema, {
        query: true
    }),
    getOrganizationMembers
);

/**
 * @route GET /api/v1/memberships/members/:userId/identity
 * @description Retrieves minimal identity and membership information
 * for a member of the current organization.
 * @access Organization administrator
 */
router.get(
    "/members/:userId/identity",
    ...adminOnly,
    validateRequest(organizationMemberParamsSchema, {
        params: true
    }),
    getOrganizationMemberIdentity
);

/**
 * @route GET /api/v1/memberships/members/:userId
 * @description Retrieves a member overview and a paginated detail section.
 * @access Organization administrator
 */
router.get(
    "/members/:userId",
    ...adminOnly,
    validateRequest(
        organizationMemberParamsSchema.extend(
            organizationMemberDetailQuerySchema.shape
        ),
        {
            params: true,
            query: true
        }
    ),
    getOrganizationMemberDetail
);

/**
 * @route GET /api/v1/memberships/members/:userId/documents/:documentId/access
 * @description Retrieves temporary access information for a member's
 * professional document.
 * @access Organization administrator
 */
router.get(
    "/members/:userId/documents/:documentId/access",
    ...adminOnly,
    validateRequest(organizationMemberDocumentAccessParamsSchema, {
        params: true
    }),
    getOrganizationMemberDocumentAccess
);

/**
 * @route GET /api/v1/memberships/members/:userId/documents
 * @description Lists professional documents belonging to an organization member.
 * @access Organization administrator
 */
router.get(
    "/members/:userId/documents",
    ...adminOnly,
    validateRequest(organizationMemberParamsSchema, {
        params: true
    }),
    getOrganizationMemberDocuments
);

/**
 * @route PATCH /api/v1/memberships/:id/approve
 * @description Approves a pending organization membership.
 * @access Organization administrator
 */
router.patch(
    "/:id/approve",
    ...adminOnly,
    validateRequest(membershipIdParamsSchema, {
        params: true
    }),
    approveOrganizationMembership
);

/**
 * @route PATCH /api/v1/memberships/:id/reject
 * @description Rejects a pending organization membership.
 * @access Organization administrator
 */
router.patch(
    "/:id/reject",
    ...adminOnly,
    validateRequest(rejectMembershipSchema, {
        params: true,
        body: true
    }),
    rejectOrganizationMembership
);

/**
 * @route PATCH /api/v1/memberships/:id/suspend
 * @description Suspends an approved organization membership.
 * @access Organization administrator
 */
router.patch(
    "/:id/suspend",
    ...adminOnly,
    validateRequest(membershipIdParamsSchema, {
        params: true
    }),
    suspendOrganizationMembership
);

/**
 * @route PATCH /api/v1/memberships/:id/end
 * @description Formally ends an approved organization membership.
 * @access Organization administrator
 */
router.patch(
    "/:id/end",
    ...adminOnly,
    validateRequest(endMembershipSchema, {
        params: true,
        body: true
    }),
    endOrganizationMembership
);

export default router;
