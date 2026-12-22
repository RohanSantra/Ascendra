import { Navigate, Outlet, useLocation } from "react-router";

import { useAuthStore } from "@/stores/auth.store.js";
import { getAuthContext } from "@/features/auth/utils/authContext.js";
import { SessionLoading } from "./SessionLoading.jsx";

/**
 * Restricts guest-only routes to unauthenticated visitors.
 *
 * This component is used as a React Router parent route element, so it
 * must render Outlet when no explicit children are supplied.
 */
export function GuestOnlyRoute({ children }) {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === "unknown" || status === "initializing") {
    return <SessionLoading />;
  }

  if (status === "authenticated") {
    const context = getAuthContext(location);
    const destination =
      context.from ??
      (context.path ? `/workspace?start=${context.path}` : "/workspace");

    return <Navigate to={destination} replace />;
  }

  return children ?? <Outlet />;
}
