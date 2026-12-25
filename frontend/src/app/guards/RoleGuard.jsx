import { Navigate, Outlet } from "react-router";

import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { SessionLoading } from "./SessionLoading.jsx";

/**
 * Restricts nested routes to approved organization roles or a platform role.
 *
 * This guard improves frontend navigation and user experience. It is not
 * a substitute for backend authenticate, membership and role middleware.
 *
 * @param {{
 *   allowedRoles?: Array<"admin" | "trainer" | "trainee">,
 *   platformAdminOnly?: boolean,
 *   allowPlatformAdmin?: boolean,
 *   children?: import("react").ReactNode
 * }} props
 */
export function RoleGuard({
  allowedRoles = [],
  platformAdminOnly = false,
  allowPlatformAdmin = false,
  children
}) {
  const authStatus = useAuthStore((state) => state.status);

  const { membership, memberships, isPlatformAdmin, isPending, isError } =
    useCurrentOrganizationMembership();

  if (authStatus === "unknown" || authStatus === "initializing") {
    return <SessionLoading />;
  }

  if (authStatus !== "authenticated") {
    return <Navigate to="/sign-in" replace />;
  }

  if (platformAdminOnly) {
    return isPlatformAdmin ? (
      (children ?? <Outlet />)
    ) : (
      <Navigate to="/workspace" replace />
    );
  }

  if (isPlatformAdmin) {
    return allowPlatformAdmin ? (
      (children ?? <Outlet />)
    ) : (
      <Navigate to="/workspace/platform-dashboard" replace />
    );
  }

  if (isPending) {
    return <SessionLoading />;
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-xl py-12" role="alert">
        <h1 className="text-lg font-semibold">
          Unable to verify organization access
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Your membership could not be verified. Refresh the page and try again.
        </p>
      </div>
    );
  }

  if (!membership) {
    // WorkspaceLayout's switcher reconciles organization selection after
    // memberships load. Wait for that effect before redirecting deep links.
    if (
      memberships.some(
        (item) =>
          item.status === "approved" &&
          !item.endedAt &&
          item.organization?.status === "active"
      )
    ) {
      return <SessionLoading />;
    }
    return <Navigate to="/workspace" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(membership.role)) {
    return <Navigate to="/workspace" replace />;
  }

  return children ?? <Outlet />;
}
