import { apiClient } from "@/lib/api/apiClient.js";

import {
  discoverableOrganizationSchema,
  organizationApplicationSchema,
  organizationApplicationDecisionResponseSchema,
  organizationApplicationDetailsResponseSchema,
  organizationRecordSchema,
  organizationApplicationResponseSchema,
  organizationApplicationResubmissionSchema,
  organizationListingQuerySchema,
  organizationLifecycleResponseSchema,
  organizationObjectIdSchema,
  organizationPaginationSchema,
  platformOrganizationListingQuerySchema,
  organizationReasonSchema,
  pendingOrganizationApplicationSchema,
  pendingOrganizationListingQuerySchema
} from "@/features/organizations/schemas/organization.schema.js";

/**
 * Normalizes a MongoDB-backed organization into the frontend identifier
 * convention while preserving all other backend-provided fields.
 *
 * @param {object} organization
 * @returns {object}
 */
function normalizeOrganization(organization) {
  if (!organization || typeof organization !== "object") {
    throw new Error("The server returned an invalid organization.");
  }

  const id = organization.id ?? organization._id;

  return {
    ...organization,
    id: organizationObjectIdSchema.parse(id)
  };
}

/**
 * Validates an organization ID before using it in an API route.
 *
 * @param {string} organizationId
 * @returns {string}
 */
function parseOrganizationId(organizationId) {
  return organizationObjectIdSchema.parse(organizationId);
}

/**
 * Parses the pagination metadata returned by ApiResponse.meta.
 *
 * @param {unknown} metadata
 * @returns {object}
 */
function parsePagination(metadata) {
  return organizationPaginationSchema.parse(metadata);
}

/**
 * Returns active organizations available for public discovery.
 *
 * Backend:
 * GET /organizations
 *
 * The backend returns a compact organization projection and pagination
 * metadata separately in the standard API response envelope.
 *
 * @param {{page?: number, limit?: number, search?: string}} params
 * @returns {Promise<{organizations: Array, pagination: object}>}
 */
export async function getDiscoverableOrganizations({
  page = 1,
  limit = 20,
  search = ""
} = {}) {
  const query = organizationListingQuerySchema.parse({
    page,
    limit,
    search
  });

  const response = await apiClient.get("/organizations", {
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {})
    }
  });

  const organizations = response.data?.data;
  const metadata = response.data?.meta;

  if (!Array.isArray(organizations)) {
    throw new Error("The server returned an invalid organization list.");
  }

  return {
    organizations: organizations.map((organization) =>
      discoverableOrganizationSchema.parse(normalizeOrganization(organization))
    ),
    pagination: parsePagination(metadata)
  };
}

export async function getPlatformOrganizations(params = {}) {
  const query = platformOrganizationListingQuerySchema.parse(params);
  const response = await apiClient.get("/organizations/platform", {
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {}),
      ...(query.status ? { status: query.status } : {})
    }
  });
  const organizations = response.data?.data;
  if (!Array.isArray(organizations)) {
    throw new Error(
      "The server returned an invalid platform organization list."
    );
  }
  return {
    organizations: organizations.map((organization) =>
      organizationRecordSchema.parse(normalizeOrganization(organization))
    ),
    pagination: parsePagination(response.data?.meta)
  };
}

/**
 * Submits an authenticated user's organization application.
 *
 * Backend:
 * POST /organizations/applications
 *
 * Applicant identity and the initial admin membership are assigned
 * by the backend. The frontend must never submit applicant IDs or roles.
 *
 * @param {object} application
 * @returns {Promise<object>}
 */
export async function submitOrganizationApplication(application) {
  const payload = organizationApplicationSchema.parse(application);

  const response = await apiClient.post("/organizations/applications", payload);

  const result = organizationApplicationResponseSchema.parse(
    response.data?.data
  );

  return {
    organization: normalizeOrganization(result.organization),
    membership: result.membership
  };
}

export async function getOrganizationApplication(organizationId) {
  const id = parseOrganizationId(organizationId);
  const response = await apiClient.get(`/organizations/applications/${id}`);
  const result = organizationApplicationDetailsResponseSchema.parse(
    response.data?.data
  );

  return {
    organization: normalizeOrganization(result.organization),
    membership: result.membership
  };
}

export async function resubmitOrganizationApplication({
  organizationId,
  application
}) {
  const id = parseOrganizationId(organizationId);
  const payload = organizationApplicationResubmissionSchema.parse(application);
  const response = await apiClient.patch(
    `/organizations/applications/${id}/resubmit`,
    payload
  );
  const result = organizationApplicationResponseSchema.parse(
    response.data?.data
  );

  return {
    organization: normalizeOrganization(result.organization),
    membership: result.membership
  };
}

/**
 * Retrieves pending organization applications for platform administrators.
 *
 * Backend:
 * GET /organizations/applications/pending
 *
 * The backend populates createdBy with applicant identity information.
 *
 * @param {{page?: number, limit?: number, search?: string}} params
 * @returns {Promise<{applications: Array, pagination: object}>}
 */
export async function getPendingOrganizationApplications({
  page = 1,
  limit = 20,
  search = "",
  applicationId
} = {}) {
  const query = pendingOrganizationListingQuerySchema.parse({
    page,
    limit,
    search,
    ...(applicationId && { applicationId })
  });

  const response = await apiClient.get("/organizations/applications/pending", {
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {}),
      ...(query.applicationId ? { applicationId: query.applicationId } : {})
    }
  });

  const organizations = response.data?.data;
  const metadata = response.data?.meta;

  if (!Array.isArray(organizations)) {
    throw new Error("The server returned an invalid application list.");
  }

  return {
    applications: organizations.map((organization) =>
      pendingOrganizationApplicationSchema.parse(
        normalizeOrganization(organization)
      )
    ),
    pagination: parsePagination(metadata)
  };
}

/**
 * Approves a pending organization application.
 *
 * Backend:
 * PATCH /organizations/applications/:id/approve
 *
 * The backend transaction also approves the applicant's initial admin
 * membership. No separate membership mutation should be performed.
 *
 * @param {string} organizationId
 * @returns {Promise<object>}
 */
export async function approveOrganizationApplication(organizationId) {
  const id = parseOrganizationId(organizationId);

  const response = await apiClient.patch(
    `/organizations/applications/${id}/approve`
  );

  const result = organizationApplicationDecisionResponseSchema.parse(
    response.data?.data
  );

  return {
    ...result,
    organization: normalizeOrganization(result.organization)
  };
}

/**
 * Rejects a pending organization application.
 *
 * Backend:
 * PATCH /organizations/applications/:id/reject
 *
 * Both the organization and its initial admin membership are rejected
 * atomically by the backend.
 *
 * @param {{organizationId: string, reason: string}} payload
 * @returns {Promise<object>}
 */
export async function rejectOrganizationApplication({
  organizationId,
  reason
}) {
  const id = parseOrganizationId(organizationId);
  const validatedPayload = organizationReasonSchema.parse({ reason });

  const response = await apiClient.patch(
    `/organizations/applications/${id}/reject`,
    validatedPayload
  );

  const result = organizationApplicationDecisionResponseSchema.parse(
    response.data?.data
  );

  return {
    ...result,
    organization: normalizeOrganization(result.organization)
  };
}

/**
 * Suspends an active organization.
 *
 * Backend:
 * PATCH /organizations/:id/suspend
 *
 * This is a platform-level organization operation. It does not individually
 * suspend the organization's membership records.
 *
 * @param {{organizationId: string, reason: string}} payload
 * @returns {Promise<object>}
 */
export async function suspendOrganization({ organizationId, reason }) {
  const id = parseOrganizationId(organizationId);
  const validatedPayload = organizationReasonSchema.parse({ reason });

  const response = await apiClient.patch(
    `/organizations/${id}/suspend`,
    validatedPayload
  );

  return organizationLifecycleResponseSchema.parse(response.data?.data);
}

/**
 * Reactivates a suspended organization.
 *
 * Backend:
 * PATCH /organizations/:id/reactivate
 *
 * Existing approved memberships remain unchanged. Organization access
 * becomes available again through the backend organization context checks.
 *
 * @param {{organizationId: string, reason: string}} payload
 * @returns {Promise<object>}
 */
export async function reactivateOrganization({ organizationId, reason }) {
  const id = parseOrganizationId(organizationId);
  const validatedPayload = organizationReasonSchema.parse({ reason });

  const response = await apiClient.patch(
    `/organizations/${id}/reactivate`,
    validatedPayload
  );

  return organizationLifecycleResponseSchema.parse(response.data?.data);
}
