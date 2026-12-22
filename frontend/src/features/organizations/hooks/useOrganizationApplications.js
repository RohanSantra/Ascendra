import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  approveOrganizationApplication,
  getDiscoverableOrganizations,
  getPlatformOrganizations,
  getPendingOrganizationApplications,
  reactivateOrganization,
  rejectOrganizationApplication,
  submitOrganizationApplication,
  suspendOrganization
} from "@/features/organizations/api/organizations.api.js";
import {
  organizationListingQuerySchema,
  pendingOrganizationListingQuerySchema
} from "@/features/organizations/schemas/organization.schema.js";

/**
 * Centralized organization query keys.
 *
 * Keeping related queries under one root allows organization mutations
 * to invalidate discovery and application data consistently.
 */
export const organizationKeys = {
  all: ["organizations"],

  discovery: () => [...organizationKeys.all, "discovery"],

  discoverable: (params) => [...organizationKeys.discovery(), params],
  platform: (params) => [...organizationKeys.all, "platform", params],

  applications: () => [...organizationKeys.all, "applications"],

  pendingApplications: (params) => [
    ...organizationKeys.applications(),
    "pending",
    params
  ]
};

/**
 * Retrieves active organizations available for public discovery.
 */
export function useDiscoverableOrganizations(
  params = {},
  { enabled = true } = {}
) {
  const query = organizationListingQuerySchema.parse(params);

  return useQuery({
    queryKey: organizationKeys.discoverable(query),
    queryFn: () => getDiscoverableOrganizations(query),
    enabled
  });
}

export function usePlatformOrganizations(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: organizationKeys.platform(params),
    queryFn: () => getPlatformOrganizations(params),
    enabled
  });
}

/**
 * Retrieves pending organization applications.
 */
export function usePendingOrganizationApplications(
  params = {},
  { enabled = true } = {}
) {
  const query = pendingOrganizationListingQuerySchema.parse(params);

  return useQuery({
    queryKey: organizationKeys.pendingApplications(query),
    queryFn: () => getPendingOrganizationApplications(query),
    enabled
  });
}

/**
 * Submits an organization application.
 */
export function useSubmitOrganizationApplication() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: submitOrganizationApplication,

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["memberships", "me"]
        }),
        queryClient.invalidateQueries({ queryKey: ["dashboards", "platform"] }),
        queryClient.invalidateQueries({ queryKey: ["platform-audit"] }),
        queryClient.invalidateQueries({
          queryKey: organizationKeys.applications()
        })
      ]);
    }
  });
}

/**
 * Approves an organization application.
 */
export function useApproveOrganizationApplication() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: approveOrganizationApplication,

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: organizationKeys.all
        }),
        queryClient.invalidateQueries({
          queryKey: ["memberships", "me"]
        }),
        queryClient.invalidateQueries({ queryKey: ["dashboards", "platform"] }),
        queryClient.invalidateQueries({ queryKey: ["platform-audit"] })
      ]);
    }
  });
}

/**
 * Rejects an organization application.
 */
export function useRejectOrganizationApplication() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: rejectOrganizationApplication,

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: organizationKeys.all
        }),
        queryClient.invalidateQueries({
          queryKey: ["memberships", "me"]
        }),
        queryClient.invalidateQueries({ queryKey: ["dashboards", "platform"] }),
        queryClient.invalidateQueries({ queryKey: ["platform-audit"] })
      ]);
    }
  });
}

/**
 * Suspends an active organization.
 */
export function useSuspendOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: suspendOrganization,

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: organizationKeys.all
        }),
        queryClient.invalidateQueries({
          queryKey: ["memberships", "me"]
        }),
        queryClient.invalidateQueries({ queryKey: ["dashboards", "platform"] }),
        queryClient.invalidateQueries({ queryKey: ["platform-audit"] })
      ]);
    }
  });
}

/**
 * Reactivates a suspended organization.
 */
export function useReactivateOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: reactivateOrganization,

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: organizationKeys.all
        }),
        queryClient.invalidateQueries({
          queryKey: ["memberships", "me"]
        }),
        queryClient.invalidateQueries({ queryKey: ["dashboards", "platform"] }),
        queryClient.invalidateQueries({ queryKey: ["platform-audit"] })
      ]);
    }
  });
}
