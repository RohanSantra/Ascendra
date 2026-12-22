import { useMyMemberships } from "./useMyMemberships.js";
import { useMyTrainerProfiles } from "@/features/trainerProfiles/hooks/useTrainerProfile.js";
import { resolveMembershipStatus } from "@/features/memberships/utils/membershipStatus.js";

export function useMembershipOverview() {
  const query = useMyMemberships();
  const memberships = query.data ?? [];
  const trainerQueries = useMyTrainerProfiles(memberships, {
    enabled: query.isSuccess
  });
  const entries = memberships.map((membership) => ({
    ...resolveMembershipStatus(
      membership,
      trainerQueries[membership.organization?.id]
    ),
    trainerQuery: trainerQueries[membership.organization?.id]
  }));
  return {
    ...query,
    memberships,
    entries,
    trainerQueries,
    refresh: () =>
      Promise.all([
        query.refetch(),
        ...Object.values(trainerQueries).map((item) => item.refetch())
      ]),
    isRefreshing:
      query.isFetching ||
      Object.values(trainerQueries).some((item) => item.isFetching)
  };
}
