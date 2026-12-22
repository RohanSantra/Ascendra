import {
  useMutation,
  useQuery,
  useQueries,
  useQueryClient
} from "@tanstack/react-query";

import {
  getMyTrainerProfile,
  updateMyProfessionalDetails,
  updateMyTrainerAvailability
} from "@/features/trainerProfiles/api/trainerProfiles.api.js";
import { useAuthStore } from "@/stores/auth.store.js";

export const trainerProfileKeys = {
  all: ["trainer-profile"],
  organization: (organizationId) => [...trainerProfileKeys.all, organizationId],
  mine: (organizationId, userId = null) => [
    ...trainerProfileKeys.organization(organizationId),
    "mine",
    userId
  ]
};

export function useMyTrainerProfile(organizationId, options = {}) {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authenticated = useAuthStore(
    (state) => state.status === "authenticated"
  );
  return useQuery({
    queryKey: trainerProfileKeys.mine(organizationId, userId),
    queryFn: () => getMyTrainerProfile(organizationId),
    enabled:
      authenticated &&
      Boolean(organizationId && userId) &&
      (options.enabled ?? true)
  });
}

export function useUpdateMyProfessionalDetails() {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateMyProfessionalDetails,
    onSuccess: (profile, variables) => {
      queryClient.setQueryData(
        trainerProfileKeys.mine(variables.organizationId, userId),
        profile
      );
    }
  });
}

export function useUpdateMyTrainerAvailability() {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateMyTrainerAvailability,
    onSuccess: (profile, variables) => {
      queryClient.setQueryData(
        trainerProfileKeys.mine(variables.organizationId, userId),
        profile
      );
    }
  });
}

/** Each accessible trainer organization has an independent cache and error state. */
export function useMyTrainerProfiles(memberships, { enabled = true } = {}) {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authenticated = useAuthStore(
    (state) => state.status === "authenticated"
  );
  const organizationIds = [
    ...new Set(
      memberships
        .filter(
          (item) =>
            item.role === "trainer" &&
            item.status === "approved" &&
            !item.endedAt &&
            item.organization?.status === "active"
        )
        .map((item) => item.organization.id)
    )
  ];
  const queries = useQueries({
    queries: organizationIds.map((organizationId) => ({
      queryKey: trainerProfileKeys.mine(organizationId, userId),
      queryFn: () => getMyTrainerProfile(organizationId),
      enabled: enabled && authenticated && Boolean(userId),
      staleTime: 30_000
    }))
  });
  return Object.fromEntries(
    organizationIds.map((id, index) => [id, queries[index]])
  );
}
