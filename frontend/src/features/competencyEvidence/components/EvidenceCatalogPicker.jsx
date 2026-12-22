import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCompetencies } from "@/features/competencies/api/competencies.api.js";
import { getSkills } from "@/features/skills/api/skills.api.js";
import { Button } from "@/components/ui/Button.jsx";
import { Skeleton } from "@/components/ui/Skeleton.jsx";

export function EvidenceCatalogPicker({
  organizationId,
  kind,
  selected,
  onChange
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const querySearch = useDeferredValue(search);
  const query = useQuery({
    queryKey: ["evidence-catalog", organizationId, kind, page, querySearch],
    queryFn: () =>
      (kind === "competencies" ? getCompetencies : getSkills)({
        organizationId,
        page,
        limit: 20,
        search: querySearch,
        status: "active"
      }),
    enabled: Boolean(organizationId)
  });
  const label = kind === "competencies" ? "Competencies" : "Skills";
  function toggle(item) {
    const exists = selected.some((entry) => entry.id === item.id);
    onChange(
      exists
        ? selected.filter((entry) => entry.id !== item.id)
        : [...selected, { id: item.id, name: item.name }]
    );
  }
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <label className="block text-sm">
        Search {label.toLowerCase()}
        <input
          className="border-input bg-background mt-1 w-full rounded-lg border px-3 py-2"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </label>
      {selected.length > 0 && (
        <div
          className="flex flex-wrap gap-2"
          aria-label={`Selected ${label.toLowerCase()}`}
        >
          {selected.map((item) => (
            <button
              className="bg-muted rounded px-2 py-1 text-xs"
              key={item.id}
              type="button"
              onClick={() => toggle(item)}
              aria-label={`Remove ${item.name}`}
            >
              {item.name} (remove)
            </button>
          ))}
        </div>
      )}
      {query.isPending && (
        <div
          role="status"
          aria-label={`Loading ${label.toLowerCase()}`}
          className="space-y-2"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-2.5 px-1 py-1">
              <Skeleton className="size-4 shrink-0 rounded" />
              <Skeleton
                className={`h-3 ${index % 2 === 0 ? "w-3/4" : "w-1/2"}`}
              />
            </div>
          ))}
          <span className="sr-only">Loading {label.toLowerCase()}...</span>
        </div>
      )}
      {query.isError && (
        <div role="alert">
          <p>{query.error.message}</p>
          <Button type="button" onClick={() => query.refetch()}>
            Retry {label.toLowerCase()}
          </Button>
        </div>
      )}
      {!query.isPending && !query.isError && !query.data?.items.length && (
        <p className="text-muted-foreground text-sm">
          No active {label.toLowerCase()} found.
        </p>
      )}
      <div className="max-h-48 space-y-2 overflow-y-auto">
        {query.data?.items.map((item) => (
          <label className="flex items-center gap-2 text-sm" key={item.id}>
            <input
              type="checkbox"
              checked={selected.some((entry) => entry.id === item.id)}
              disabled={
                selected.length >= 50 &&
                !selected.some((entry) => entry.id === item.id)
              }
              onChange={() => toggle(item)}
            />
            {item.name}
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <Button
          type="button"
          variant="outline"
          aria-label={`Previous ${label.toLowerCase()}`}
          disabled={page <= 1 || query.isFetching}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="whitespace-nowrap">Page {page}</span>
        <Button
          type="button"
          variant="outline"
          aria-label={`Next ${label.toLowerCase()}`}
          disabled={
            query.isFetching || page >= (query.data?.pagination.totalPages || 1)
          }
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </fieldset>
  );
}
