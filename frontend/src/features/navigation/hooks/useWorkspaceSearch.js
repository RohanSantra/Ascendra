import { useEffect, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { searchWorkspaceRecords } from "../api/workspaceSearch.api.js";

/** Searches only eligible resource families, after a short debounce, with cancellation and isolated cache keys. */
export function useWorkspaceSearch(access, term, filter) {
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term), 220);
    return () => clearTimeout(timer);
  }, [term]);
  const kinds = access.isPlatformWorkspace
    ? ["organizations", "applications"]
    : [
        ...(access.membership ? ["courses"] : []),
        ...(access.role === "admin" && access.membership ? ["people"] : []),
        "documents"
      ];
  const active = kinds.filter((kind) => filter === "all" || filter === kind);
  const queries = useQueries({
    queries: active.map((kind) => ({
      queryKey: ["workspace-search", access.scope, kind, debounced],
      queryFn: ({ signal }) =>
        searchWorkspaceRecords({
          kind,
          term: debounced,
          organizationId: access.isPlatformWorkspace
            ? null
            : access.organizationId,
          role: access.role,
          signal
        }),
      enabled:
        access.authenticated && debounced.length >= 2 && term === debounced,
      staleTime: 30_000,
      gcTime: 60_000,
      retry: 0
    }))
  });
  const ready = term.length >= 2 && debounced === term;
  const results = ready
    ? queries.flatMap((query) => (query.isSuccess ? query.data : []))
    : [];
  const errors = ready
    ? queries.flatMap((query, index) =>
        query.isError ? [{ kind: active[index], retry: query.refetch }] : []
      )
    : [];
  return {
    kinds,
    results,
    errors,
    busy:
      term.length >= 2 &&
      (term !== debounced || queries.some((query) => query.isFetching)),
    ready
  };
}
