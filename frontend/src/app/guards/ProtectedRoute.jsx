import { Navigate, Outlet, useLocation } from "react-router";

import { useAuthStore } from "@/stores/auth.store.js";
import { SessionLoading } from "./SessionLoading.jsx";

/**
 * Restricts nested application routes to authenticated users.
 *
 * This component is used as a React Router parent route element, so it
 * must render Outlet when no explicit children are supplied.
 *
 * The guard is a navigation boundary only. Backend middleware remains
 * responsible for authenticating and authorizing every API request.
 */
export function ProtectedRoute({ children }) {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === "unknown" || status === "initializing") {
    return <SessionLoading />;
  }

  if (status !== "authenticated") {
    return <Navigate to="/sign-in" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
}
