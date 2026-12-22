import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

export function QueryState({
  query,
  label = "Loading records",
  variant = "compact",
  rows,
  columns,
  view,
  gridVariant = "cards",
  children
}) {
  if (query.isPending && view === "grid")
    return (
      <SectionSkeleton
        label={label}
        variant={gridVariant}
        rows={rows}
        columns={columns}
      />
    );
  if (query.isPending)
    return (
      <SectionSkeleton
        label={label}
        variant={variant}
        rows={rows}
        columns={columns}
      />
    );
  if (query.isError) {
    const status = query.error?.response?.status ?? query.error?.status;
    const stale = query.data !== undefined && status !== 401 && status !== 403;
    const subject = label
      .replace(/^Loading\b\s*/i, "")
      .replace(/[.\s\u2026]+$/u, "");
    const notice = (
      <RequestErrorNotice
        title={subject ? "Couldn’t load " + subject : undefined}
        error={query.error}
        onRetry={query.refetch}
        retrying={query.isFetching}
        stale={stale}
      />
    );

    if (!stale) return notice;
    return (
      <div className="min-w-0 space-y-3">
        {notice}
        {children}
      </div>
    );
  }

  return children;
}
