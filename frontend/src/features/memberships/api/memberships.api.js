import { z } from "zod";
import { apiClient } from "@/lib/api/apiClient.js";

import {
  membershipMutationRecordSchema,
  membershipObjectIdSchema,
  membershipRequestSchema,
  myMembershipRecordSchema,
  pendingMembershipPaginationSchema,
  pendingMembershipQuerySchema,
  pendingMembershipRecordSchema,
  organizationMemberRecordSchema,
  organizationMembersPaginationSchema,
  organizationMembersQuerySchema,
  rejectMembershipSchema,
  pendingMembershipReviewSchema,
  membershipCorrectionRequestSchema,
  membershipCorrectionRecordSchema
} from "@/features/memberships/schemas/membership.schema.js";

/**
 * Validates an organization identifier before using it in a scoped request.
 *
 * @param {string} organizationId
 * @returns {string}
 */
function parseOrganizationId(organizationId) {
  return membershipObjectIdSchema.parse(organizationId);
}

/**
 * Validates a membership identifier before constructing a route.
 *
 * @param {string} membershipId
 * @returns {string}
 */
function parseMembershipId(membershipId) {
  return membershipObjectIdSchema.parse(membershipId);
}

/**
 * Validates and returns a serialized membership mutation result.
 *
 * @param {unknown} membership
 * @returns {object}
 */
function normalizeMembership(membership) {
  return membershipMutationRecordSchema.parse(membership);
}

/**
 * Retrieves the authenticated user's organization memberships.
 *
 * The backend derives the user from the access token and returns compact
 * membership summaries with populated organization information.
 *
 * Backend: GET /memberships/me
 *
 * @returns {Promise<Array>}
 */
export async function getMyMemberships() {
  const response = await apiClient.get("/memberships/me");
  const memberships = response.data?.data?.memberships;

  if (!Array.isArray(memberships)) {
    throw new Error(
      "The server returned an invalid organization memberships response."
    );
  }

  return memberships.map((membership) =>
    myMembershipRecordSchema.parse(membership)
  );
}

/**
 * Requests membership in an active organization.
 *
 * The backend creates or reopens the membership request and creates
 * an organization-specific trainer profile when the requested role is trainer.
 *
 * Backend: POST /memberships/request
 *
 * @param {{orgId: string, role: "trainer" | "trainee"}} payload
 * @returns {Promise<object>}
 */
export async function requestOrganizationMembership(payload) {
  const request = membershipRequestSchema.parse(payload);

  const response = await apiClient.post("/memberships/request", request);

  const membership = response.data?.data?.membership;

  if (!membership) {
    throw new Error(
      "The server returned an invalid membership request response."
    );
  }

  return normalizeMembership(membership);
}

/**
 * Retrieves pending membership requests for the selected organization.
 *
 * Organization scope is supplied through apiClient configuration.
 * The backend derives the organization from X-Organization-Id and
 * authorizes the caller as an organization administrator.
 *
 * Backend: GET /memberships/pending
 *
 * @param {{
 *   organizationId: string,
 *   page?: number,
 *   limit?: number
 * }} params
 * @returns {Promise<{items: Array, pagination: object}>}
 */
export async function getPendingMemberships({
  organizationId,
  page = 1,
  limit = 20
}) {
  const organization = parseOrganizationId(organizationId);
  const query = pendingMembershipQuerySchema.parse({ page, limit });

  const response = await apiClient.get("/memberships/pending", {
    organizationId: organization,
    params: query
  });

  const memberships = response.data?.data;
  const pagination = response.data?.meta?.pagination;

  if (!Array.isArray(memberships)) {
    throw new Error("The server returned an invalid pending membership list.");
  }

  return {
    items: memberships.map((membership) =>
      pendingMembershipRecordSchema.parse(membership)
    ),
    pagination: pendingMembershipPaginationSchema.parse(pagination)
  };
}

export async function getPendingMembershipReview({
  organizationId,
  membershipId
}) {
  const organization = parseOrganizationId(organizationId);
  const membership = parseMembershipId(membershipId);
  const response = await apiClient.get(`/memberships/${membership}/review`, {
    organizationId: organization
  });
  const review = response.data?.data;

  if (!review) {
    throw new Error("The server returned an invalid applicant review.");
  }

  return pendingMembershipReviewSchema.parse(review);
}

export async function requestMembershipCorrection({
  organizationId,
  membershipId,
  feedback
}) {
  const organization = parseOrganizationId(organizationId);
  const membership = parseMembershipId(membershipId);
  const request = membershipCorrectionRequestSchema.parse({ feedback });
  const response = await apiClient.patch(
    `/memberships/${membership}/request-correction`,
    request,
    { organizationId: organization }
  );
  const review = response.data?.data?.review;

  if (!review) {
    throw new Error("The server returned an invalid correction response.");
  }

  return membershipCorrectionRecordSchema.parse(review);
}

export async function getOrganizationMembers({
  organizationId,
  page = 1,
  limit = 20,
  status = "approved",
  role,
  search
}) {
  const organization = parseOrganizationId(organizationId);
  const query = organizationMembersQuerySchema.parse({
    page,
    limit,
    status,
    ...(role ? { role } : {}),
    ...(search ? { search } : {})
  });
  const response = await apiClient.get("/memberships/members", {
    organizationId: organization,
    params: query
  });
  const memberships = response.data?.data;
  if (!Array.isArray(memberships)) {
    throw new Error("The server returned an invalid organization member list.");
  }
  return {
    items: memberships.map((membership) =>
      organizationMemberRecordSchema.parse(membership)
    ),
    pagination: organizationMembersPaginationSchema.parse(
      response.data?.meta?.pagination
    )
  };
}

export async function getOrganizationMemberDocuments({
  organizationId,
  memberUserId
}) {
  const organization = parseOrganizationId(organizationId);
  const member = parseOrganizationId(memberUserId);
  const response = await apiClient.get(
    `/memberships/members/${member}/documents`,
    { organizationId: organization }
  );
  const result = response.data?.data?.documents;
  if (!Array.isArray(result)) {
    throw new Error("The server returned an invalid member document response.");
  }
  return result;
}

/**
 * Reads and validates the membership returned by a mutation endpoint.
 *
 * @param {object} response
 * @returns {object}
 */
function readMembershipResult(response) {
  const membership = response.data?.data?.membership;

  if (!membership) {
    throw new Error("The server returned an invalid membership response.");
  }

  return normalizeMembership(membership);
}

/**
 * Approves a pending organization membership.
 *
 * Backend: PATCH /memberships/:id/approve
 *
 * @param {{organizationId: string, membershipId: string}} params
 * @returns {Promise<object>}
 */
export async function approveOrganizationMembership({
  organizationId,
  membershipId
}) {
  const organization = parseOrganizationId(organizationId);
  const membership = parseMembershipId(membershipId);

  const response = await apiClient.patch(
    `/memberships/${membership}/approve`,
    {},
    { organizationId: organization }
  );

  return readMembershipResult(response);
}

/**
 * Rejects a pending organization membership.
 *
 * The backend requires a rejection reason between 3 and 1000 characters.
 *
 * Backend: PATCH /memberships/:id/reject
 *
 * @param {{
 *   organizationId: string,
 *   membershipId: string,
 *   reason: string
 * }} params
 * @returns {Promise<object>}
 */
export async function rejectOrganizationMembership({
  organizationId,
  membershipId,
  reason
}) {
  const organization = parseOrganizationId(organizationId);
  const membership = parseMembershipId(membershipId);
  const payload = rejectMembershipSchema.parse({ reason });

  const response = await apiClient.patch(
    `/memberships/${membership}/reject`,
    payload,
    { organizationId: organization }
  );

  return readMembershipResult(response);
}

/**
 * Suspends an approved organization membership.
 *
 * The backend also suspends the associated trainer profile when the
 * membership role is trainer.
 *
 * Backend: PATCH /memberships/:id/suspend
 *
 * @param {{organizationId: string, membershipId: string}} params
 * @returns {Promise<object>}
 */
export async function suspendOrganizationMembership({
  organizationId,
  membershipId
}) {
  const organization = parseOrganizationId(organizationId);
  const membership = parseMembershipId(membershipId);

  const response = await apiClient.patch(
    `/memberships/${membership}/suspend`,
    {},
    { organizationId: organization }
  );

  return readMembershipResult(response);
}

/**
 * Formally ends an approved organization membership.
 *
 * Backend: PATCH /memberships/:id/end
 *
 * @param {{organizationId: string, membershipId: string, reason: string}} params
 * @returns {Promise<object>}
 */
export async function endOrganizationMembership({
  organizationId,
  membershipId,
  reason
}) {
  const organization = parseOrganizationId(organizationId);
  const membership = parseMembershipId(membershipId);
  const payload = {
    reason: z.string().trim().min(10).max(1000).parse(reason)
  };

  const response = await apiClient.patch(
    `/memberships/${membership}/end`,
    payload,
    { organizationId: organization }
  );

  return readMembershipResult(response);
}
