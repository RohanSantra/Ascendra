import { Navigate, useLocation, useParams } from "react-router";

/** Existing learning bookmarks and notifications resolve into the single workspace shell. */
export function LearningRouteRedirect({ to }) {
  const params = useParams();
  const { search, hash } = useLocation();
  const path = to.replace(/:(\w+)/g, (_, key) =>
    encodeURIComponent(params[key] ?? "")
  );
  return <Navigate replace to={`${path}${search}${hash}`} />;
}
