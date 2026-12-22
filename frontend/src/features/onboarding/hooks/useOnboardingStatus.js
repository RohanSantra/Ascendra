import { useAuthStore } from "@/stores/auth.store.js";
import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useMyTrainerProfile } from "@/features/trainerProfiles/hooks/useTrainerProfile.js";
import {
  canEnterOrganization,
  resolveMembershipStatus
} from "@/features/memberships/utils/membershipStatus.js";

/** Backend status of the explicitly selected journey; never chooses a global winner. */
export function useOnboardingStatus(
  selectedOrganizationId,
  { path = null } = {}
) {
  const authStatus = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = authStatus === "authenticated";
  const query = useMyMemberships({ enabled: isAuthenticated });
  const memberships = query.data ?? [];
  const membership = selectedOrganizationId
    ? (memberships.find(
        (item) =>
          item.organization?.id === selectedOrganizationId &&
          (!path ||
            (path === "organization"
              ? item.role === "admin"
              : item.role !== "admin"))
      ) ?? null)
    : null;
  const canReadTrainer =
    isAuthenticated &&
    membership?.role === "trainer" &&
    canEnterOrganization(membership);
  const trainerQuery = useMyTrainerProfile(
    canReadTrainer ? selectedOrganizationId : null,
    { enabled: canReadTrainer }
  );
  const empty = {
    path,
    membership: null,
    organization: null,
    trainerProfile: null,
    nextAction: null
  };
  let status;
  if (!isAuthenticated)
    status = { ...empty, kind: "unauthenticated", nextAction: "sign-in" };
  else if (query.isPending) status = { ...empty, kind: "loading" };
  else if (query.isError)
    status = { ...empty, kind: "error", nextAction: "retry" };
  else if (!selectedOrganizationId)
    status = {
      ...empty,
      kind: "organization-not-selected",
      nextAction: "choose-organization"
    };
  else if (!membership)
    status = {
      ...empty,
      kind: "membership-not-requested",
      nextAction: "discover-organizations"
    };
  else status = resolveMembershipStatus(membership, trainerQuery);
  return {
    ...status,
    user,
    isAuthenticated,
    memberships,
    selectedOrganizationId: selectedOrganizationId ?? null,
    isLoading:
      isAuthenticated &&
      (query.isPending || status.kind === "trainer-status-loading"),
    isError:
      isAuthenticated &&
      (query.isError || status.kind === "trainer-status-error"),
    refresh: () =>
      Promise.all([
        query.refetch(),
        ...(canReadTrainer ? [trainerQuery.refetch()] : [])
      ])
  };
}
