import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { demoQueryKeys } from "@/features/demo/api/demo.api.js";

import {
  approveOrganizationMembership,
  getMyMemberships,
  getPendingMemberships,
  getPendingMembershipReview,
  getOrganizationMembers,
  rejectOrganizationMembership,
  requestMembershipCorrection,
  requestOrganizationMembership,
  suspendOrganizationMembership,
  endOrganizationMembership,
  getOrganizationMemberDocuments
} from "@/features/memberships/api/memberships.api.js";
import { pendingMembershipQuerySchema } from "@/features/memberships/schemas/membership.schema.js";
import { useAuthStore } from "@/stores/auth.store.js";

/**
 * Query keys for membership-related server state.
 */
export const membershipQueryKeys = {
  all: ["memberships"],

  mine: () => [...membershipQueryKeys.all, "me"],

  organization: (organizationId) => [
    ...membershipQueryKeys.all,
    "organization",
    organizationId
  ],

  pending: (organizationId, page, limit) => [
    ...membershipQueryKeys.organization(organizationId),
    "pending",
    page,
    limit
  ],
  review: (organizationId, membershipId) => [
    ...membershipQueryKeys.organization(organizationId),
    "review",
    membershipId
  ],
  members: (organizationId, params) => [
    ...membershipQueryKeys.organization(organizationId),
    "members",
    params
  ]
};

/**
 * Loads the authenticated user's organization memberships.
 *
 * The query is disabled until authentication has been restored.
 *
 * @param {{ enabled?: boolean }} options
 */
export function useMyMemberships({ enabled = true } = {}) {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);
  return useQuery({
    queryKey: [...membershipQueryKeys.mine(), userId],
    queryFn: getMyMemberships,
    enabled: enabled && authStatus === "authenticated" && Boolean(userId),
    staleTime: 60_000
  });
}

/**
 * Submits an organization membership request.
 *
 * On success, the user's membership query is invalidated so the new
 * pending membership appears throughout the application.
 */
export function useRequestOrganizationMembership() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: requestOrganizationMembership,

    onSuccess: async (membership) => {
      const invalidations = [
        queryClient.invalidateQueries({
          queryKey: membershipQueryKeys.mine()
        }),
        queryClient.invalidateQueries({
          queryKey: demoQueryKeys.all
        })
      ];

      if (membership?.role === "trainer" && membership.orgId) {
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

/**
 * Loads pending membership requests for the selected organisation.
 *
 * Disabled until an organisation is selected. The backend still
 * authorizes the caller as an organisation administrator.
 *
 * @param {{
 *   organizationId?: string | null,
 *   page?: number,
 *   limit?: number,
 *   enabled?: boolean
 * }} options
 */
export function usePendingMemberships({
  organizationId,
  page = 1,
  limit = 20,
  enabled = true
}) {
  const query = pendingMembershipQuerySchema.parse({ page, limit });

  return useQuery({
    queryKey: membershipQueryKeys.pending(
      organizationId,
      query.page,
      query.limit
    ),
    queryFn: () =>
      getPendingMemberships({
        organizationId,
        ...query
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

export function usePendingMembershipReview({
  organizationId,
  membershipId,
  enabled = true
}) {
  return useQuery({
    queryKey: membershipQueryKeys.review(organizationId, membershipId),
    queryFn: () => getPendingMembershipReview({ organizationId, membershipId }),
    enabled: Boolean(organizationId && membershipId && enabled),
    staleTime: 30_000
  });
}

export function useOrganizationMembers({
  organizationId,
  page = 1,
  limit = 20,
  status = "approved",
  role,
  search,
  enabled = true
}) {
  return useQuery({
    queryKey: membershipQueryKeys.members(organizationId, {
      page,
      limit,
      status,
      role,
      search
    }),
    queryFn: () =>
      getOrganizationMembers({
        organizationId,
        page,
        limit,
        status,
        role,
        search
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

/**
 * Invalidates membership lists after an administrator decision.
 *
 * Pending requests and the signed-in user's own memberships can both
 * change when a request is approved, rejected, or suspended.
 *
 * @param {(variables: object) => Promise<object>} mutationFn
 */
function useMembershipAdministrationMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: membershipQueryKeys.organization(variables.organizationId)
        }),
        ...(variables.membershipId
          ? [
              queryClient.invalidateQueries({
                queryKey: membershipQueryKeys.review(
                  variables.organizationId,
                  variables.membershipId
                )
              })
            ]
          : []),
        queryClient.invalidateQueries({
          queryKey: membershipQueryKeys.mine()
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization-member-detail", variables.organizationId]
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization-member-documents", variables.organizationId]
        }),
        queryClient.invalidateQueries({
          queryKey: ["member-identity", variables.organizationId]
        }),
        queryClient.invalidateQueries({
          queryKey: ["audit-logs", "organization", variables.organizationId]
        }),
        queryClient.invalidateQueries({
          queryKey: ["dashboards", "organization", variables.organizationId]
        }),
        queryClient.invalidateQueries({
          queryKey: demoQueryKeys.all
        })
      ]);
    }
  });
}

/** Approves a pending membership in the selected organisation. */
export function useApproveOrganizationMembership() {
  return useMembershipAdministrationMutation(approveOrganizationMembership);
}

/** Rejects a pending membership in the selected organisation. */
export function useRejectOrganizationMembership() {
  return useMembershipAdministrationMutation(rejectOrganizationMembership);
}

export function useRequestMembershipCorrection() {
  return useMembershipAdministrationMutation(requestMembershipCorrection);
}

/** Suspends an approved membership in the selected organisation. */
export function useSuspendOrganizationMembership() {
  return useMembershipAdministrationMutation(suspendOrganizationMembership);
}

/** Formally ends an approved membership in the selected organisation. */
export function useEndOrganizationMembership() {
  return useMembershipAdministrationMutation(endOrganizationMembership);
}

export function useOrganizationMemberDocuments({
  organizationId,
  memberUserId,
  enabled = true
}) {
  return useQuery({
    queryKey: ["organization-member-documents", organizationId, memberUserId],
    queryFn: () =>
      getOrganizationMemberDocuments({ organizationId, memberUserId }),
    enabled: Boolean(organizationId && memberUserId && enabled)
  });
}
