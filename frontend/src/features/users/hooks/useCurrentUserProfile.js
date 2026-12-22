import { useQuery } from "@tanstack/react-query";

import { getCurrentUserProfile } from "@/features/users/api/users.api.js";
import { useAuthStore } from "@/stores/auth.store.js";

export const userQueryKeys = {
  all: ["users"],
  current: () => [...userQueryKeys.all, "current"]
};

/** Loads the authenticated user's profile from the backend. */
export function useCurrentUserProfile() {
  const authenticated = useAuthStore(
    (state) => state.status === "authenticated"
  );

  return useQuery({
    queryKey: userQueryKeys.current(),
    queryFn: getCurrentUserProfile,
    enabled: authenticated,
    staleTime: 60_000
  });
}
