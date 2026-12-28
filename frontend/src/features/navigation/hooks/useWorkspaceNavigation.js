import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";
import { getWorkspaceNavigationSections } from "@/app/router/routeConfig.js";
import { platformNavigationSections } from "@/app/router/platformNavigation.js";
const EMPTY = [];

/** One visibility policy for sidebar, command search and record searches. Backend authorization remains authoritative. */
export function useWorkspaceNavigation() {
  const access = useCurrentOrganizationMembership();
  const { isPlatformWorkspace } = useWorkspaceScope();
  const userId = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const authenticated = useAuthStore(
    (state) =>
      state.status === "authenticated" &&
      !(state.user?.isDemoSession && state.user?.demoRole === "platform_admin")
  );
  const permissions = useAuthStore(
    (state) => state.user?.platformPermissions ?? EMPTY
  );
  const sections = isPlatformWorkspace
    ? platformNavigationSections
        .map((section) => ({
          ...section,
          items: section.items.filter(
            (item) => !item.permission || permissions.includes(item.permission)
          )
        }))
        .filter((section) => section.items.length)
    : getWorkspaceNavigationSections({
        role: access.role,
        hasMembership: Boolean(access.membership),
        hasApprovedMembership:
          access.memberships?.some(
            (item) => item.status === "approved" && !item.endedAt
          ) ?? Boolean(access.membership)
      });
  const scope = JSON.stringify([
    userId ?? "guest",
    isPlatformWorkspace ? "platform" : (access.organizationId ?? "account"),
    access.role ?? "personal",
    [...permissions].sort()
  ]);
  return {
    ...access,
    authenticated,
    userId,
    isPlatformWorkspace,
    sections,
    scope
  };
}
