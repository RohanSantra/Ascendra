import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";

/**
 * Keeps the in-memory selected organization aligned with the user's current
 * server-returned memberships.
 *
 * Platform administrators are isolated from tenant membership context, so any
 * previously selected organization is cleared for them. For tenant users, only
 * approved, non-ended memberships in active organizations remain selectable;
 * the backend still authorizes every scoped request independently.
 */
export function OrganizationContextProvider({ children }) {
  const authenticated = useAuthStore(
    (state) => state.status === "authenticated"
  );
  const platform = useAuthStore(
    (state) => state.user?.platformRole === "platform_admin"
  );
  const selection = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );
  const select = useOrganizationStore((state) => state.selectMembership);
  const clear = useOrganizationStore(
    (state) => state.clearSelectedOrganization
  );
  const memberships = useMyMemberships({ enabled: authenticated });
  useEffect(() => {
    if (!authenticated || !memberships.isSuccess) return;
    if (platform) {
      if (selection) clear();
      return;
    }
    const available = memberships.data.filter(
      (item) =>
        item.status === "approved" &&
        !item.endedAt &&
        item.organization?.status === "active"
    );
    const selected =
      available.find((item) => item.organization.id === selection) ??
      available[0];
    if (selected) select(selected);
    else clear();
  }, [
    authenticated,
    platform,
    memberships.isSuccess,
    memberships.data,
    selection,
    select,
    clear
  ]);
  return children;
}
