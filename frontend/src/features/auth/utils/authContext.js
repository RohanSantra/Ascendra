import { getSafeAuthDestination } from "./authRedirect.js";
/** Carries only safe protected destinations across authentication pages. */
export function getAuthContext(location) {
  const from = getSafeAuthDestination(location.state?.from);
  const requestedPath = new URLSearchParams(location.search ?? "").get("path");
  const path = ["individual", "organization"].includes(requestedPath)
    ? requestedPath
    : null;
  const state = { ...location.state };
  delete state.intent;
  return {
    from,
    path,
    pathSearch: path ? `?path=${path}` : "",
    state: { ...state, from }
  };
}
