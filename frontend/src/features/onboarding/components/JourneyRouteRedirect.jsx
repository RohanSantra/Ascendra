import { Navigate, useLocation } from "react-router";

/** Legacy account links retain their query context while resolving into Apply or My journey. */
export function JourneyRouteRedirect({ applicationPath }) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (applicationPath) params.set("path", applicationPath);
  return (
    <Navigate
      replace
      to={`${applicationPath ? "/workspace/apply" : "/workspace/journey"}${params.size ? `?${params}` : ""}${hash}`}
    />
  );
}
