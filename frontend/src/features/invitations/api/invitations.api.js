import { apiClient } from "@/lib/api/apiClient.js";
import {
  acceptInvitationSchema,
  createInvitationSchema,
  listOrganizationInvitationsQuerySchema
} from "@/features/invitations/schemas/invitation.schema.js";

/**
 * Retrieves organization invitations.
 *
 * Organization-scoped administrator endpoints require the selected
 * organization ID. apiClient converts this option into X-Organization-Id.
 *
 * @param {{
 *   organizationId: string,
 *   page?: number,
 *   limit?: number,
 *   status?: string
 * }} params
 */
export async function getOrganizationInvitations({
  organizationId,
  page = 1,
  limit = 20,
  status
}) {
  if (!organizationId) {
    throw new Error("Select an organization to view its invitations.");
  }

  const query = listOrganizationInvitationsQuerySchema.parse({
    page,
    limit,
    status
  });

  const response = await apiClient.get("/organization-invitations", {
    organizationId,
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.status ? { status: query.status } : {})
    }
  });

  const invitations = response.data?.data;

  if (!Array.isArray(invitations)) {
    throw new Error("The server returned an invalid invitation list.");
  }

  return {
    invitations,
    pagination: response.data?.meta?.pagination ?? null
  };
}

/**
 * Creates an invitation and triggers backend email delivery.
 *
 * The raw token is deliberately not expected in the response.
 *
 * @param {{
 *   organizationId: string,
 *   email: string,
 *   role: string,
 *   expiresInDays: number
 * }} payload
 */
export async function createOrganizationInvitation({
  organizationId,
  email,
  role,
  expiresInDays
}) {
  if (!organizationId) {
    throw new Error("Select an organization before creating an invitation.");
  }

  const invitationRequest = createInvitationSchema.parse({
    email,
    role,
    expiresInDays
  });

  const response = await apiClient.post(
    "/organization-invitations",
    invitationRequest,
    {
      organizationId
    }
  );

  const invitation = response.data?.data;

  if (!invitation?.id) {
    throw new Error("The server returned an invalid invitation response.");
  }

  return invitation;
}

/**
 * Revokes a pending invitation.
 *
 * @param {{ organizationId: string, invitationId: string }} payload
 */
export async function revokeOrganizationInvitation({
  organizationId,
  invitationId
}) {
  if (!organizationId) {
    throw new Error("Select an organization before revoking an invitation.");
  }

  const response = await apiClient.patch(
    `/organization-invitations/${invitationId}/revoke`,
    {},
    {
      organizationId
    }
  );

  return response.data?.data;
}

/**
 * Accepts an invitation for the currently authenticated user.
 *
 * This endpoint intentionally does not receive an organization header.
 * The backend identifies the organization from the invitation token.
 *
 * @param {string} token
 */
export async function acceptOrganizationInvitation(token) {
  const request = acceptInvitationSchema.parse({ token });
  const response = await apiClient.post(
    "/organization-invitations/accept",
    request
  );

  const membership = response.data?.data;

  if (!membership?.id) {
    throw new Error("The server returned an invalid membership response.");
  }

  return membership;
}
