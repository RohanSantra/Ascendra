import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  getOrganizationInvitations,
  revokeOrganizationInvitation
} from "@/features/invitations/api/invitations.api.js";
import { listOrganizationInvitationsQuerySchema } from "@/features/invitations/schemas/invitation.schema.js";

/**
 * Centralized invitation query keys.
 *
 * Organization IDs are included in every organization-scoped key to
 * prevent cached invitation records from crossing organization boundaries.
 */
export const invitationKeys = {
  all: ["organization-invitations"],

  organization: (organizationId) => [...invitationKeys.all, organizationId],

  list: (organizationId, params) => [
    ...invitationKeys.organization(organizationId),
    params
  ]
};

/**
 * Retrieves invitations for the selected organization.
 */
export function useOrganizationInvitations(
  { organizationId, page = 1, limit = 20, status },
  { enabled = true } = {}
) {
  const query = listOrganizationInvitationsQuerySchema.parse({
    page,
    limit,
    status
  });

  return useQuery({
    queryKey: invitationKeys.list(organizationId, query),
    queryFn: () =>
      getOrganizationInvitations({
        organizationId,
        ...query
      }),
    enabled: enabled && Boolean(organizationId)
  });
}

/**
 * Creates an invitation and refreshes the selected organization's list.
 */
export function useCreateOrganizationInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createOrganizationInvitation,

    onSuccess: async (invitation, variables) => {
      await queryClient.invalidateQueries({
        queryKey: invitationKeys.organization(variables.organizationId)
      });
    }
  });
}

/**
 * Revokes an invitation and refreshes the selected organization's list.
 */
export function useRevokeOrganizationInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: revokeOrganizationInvitation,

    onSuccess: async (invitation, variables) => {
      await queryClient.invalidateQueries({
        queryKey: invitationKeys.organization(variables.organizationId)
      });
    }
  });
}

/**
 * Accepts an invitation and refreshes the current user's memberships.
 */
export function useAcceptOrganizationInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: acceptOrganizationInvitation,

    onSuccess: async (membership) => {
      const invalidations = [
        queryClient.invalidateQueries({
          queryKey: ["memberships", "me"]
        }),
        queryClient.invalidateQueries({
          queryKey: ["memberships"]
        })
      ];

      if (membership?.orgId) {
        invalidations.push(
          queryClient.invalidateQueries({
            queryKey: ["trainer-profile", membership.orgId]
          })
        );
      }

      await Promise.all(invalidations);
    }
  });
}
