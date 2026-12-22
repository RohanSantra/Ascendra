const PREFIX = "ascendra:navigation:v1:";
/** Store only known page paths, scoped to account, organisation and role. No searches or record titles are persisted. */
export function readNavigationPreferences(scope, allowedPaths) {
  try {
    const stored = JSON.parse(localStorage.getItem(PREFIX + scope) ?? "{}");
    const clean = (values, max) =>
      Array.isArray(values)
        ? [
            ...new Set(values.filter((value) => allowedPaths.includes(value)))
          ].slice(0, max)
        : [];
    return { recent: clean(stored.recent, 6), pinned: clean(stored.pinned, 5) };
  } catch {
    return { recent: [], pinned: [] };
  }
}
export function saveNavigationPreferences(scope, value) {
  try {
    localStorage.setItem(
      PREFIX + scope,
      JSON.stringify({
        recent: value.recent.slice(0, 6),
        pinned: value.pinned.slice(0, 5)
      })
    );
  } catch {
    /* Navigation still works when browser storage is unavailable. */
  }
}
