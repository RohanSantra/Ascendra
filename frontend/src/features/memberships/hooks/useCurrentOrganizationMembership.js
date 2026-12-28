import { useMemo } from "react";

import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

/**
 * Resolves the authenticated user's membership in the selected organization.
 *
 * The selected organization ID is only a context hint. This hook grants
 * frontend access only when the backend-returned membership is approved
 * and the organization is active.
 *
 * @returns {{
 *   memberships: Array,
 *   membership: Object | null,
 *   organizationId: string | null,
 *   role: string | null,
 *   isPlatformAdmin: boolean,
 *   isPending: boolean,
 *   isError: boolean,
 *   error: Error | null,
 *   refetch: Function
 * }}
 */
export function useCurrentOrganizationMembership() {
  const authStatus = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const isDemoPlatformAdmin =
    user?.isDemoSession && user?.demoRole === "platform_admin";

  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const membershipsQuery = useMyMemberships({
    enabled: authStatus === "authenticated" && !isDemoPlatformAdmin
  });

  const memberships = useMemo(
    () => membershipsQuery.data ?? [],
    [membershipsQuery.data]
  );

  const membership = useMemo(() => {
    if (!selectedOrganizationId) {
      return null;
    }

    return (
      memberships.find(
        (item) =>
          item.organization?.id === selectedOrganizationId &&
          item.status === "approved" &&
          !item.endedAt &&
          item.organization?.status === "active"
      ) ?? null
    );
  }, [memberships, selectedOrganizationId]);

  return {
    memberships,
    membership,
    organizationId: membership?.organization?.id ?? null,
    role: membership?.role ?? null,
    isPlatformAdmin: user?.platformRole === "platform_admin",
    isPending: membershipsQuery.isPending,
    isError: membershipsQuery.isError,
    error: membershipsQuery.error,
    refetch: membershipsQuery.refetch
  };
}
