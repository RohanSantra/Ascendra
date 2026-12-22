import { useId, useState } from "react";
import {
  ChevronDown,
  Filter,
  ListChecks,
  Search,
  SlidersHorizontal,
  X
} from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { DataViewToggle } from "./DataViewToggle.jsx";
import { cn } from "@/lib/utils/cn.js";

const filterControlClassName =
  "data-toolbar-filter-control border-input bg-background text-foreground focus-visible:ring-ring h-11 w-full min-w-0 rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50";

/** A compact, consistently sized filter select for data toolbars. */
export function DataToolbarSelect({
  id,
  label,
  visibleLabel,
  children,
  className,
  wrapperClassName,
  ...props
}) {
  return (
    <label className={cn("data-toolbar-filter-field", wrapperClassName)}>
      <span
        className={cn(
          "text-muted-foreground text-xs font-medium",
          !visibleLabel && "sr-only"
        )}
      >
        {visibleLabel || label}
      </span>
      <select
        id={id}
        aria-label={label}
        className={cn(filterControlClassName, className)}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

/** A compact, consistently sized text filter for data toolbars. */
export function DataToolbarInput({
  id,
  label,
  visibleLabel,
  className,
  wrapperClassName,
  ...props
}) {
  return (
    <label className={cn("data-toolbar-filter-field", wrapperClassName)}>
      <span
        className={cn(
          "text-muted-foreground text-xs font-medium",
          !visibleLabel && "sr-only"
        )}
      >
        {visibleLabel || label}
      </span>
      <input
        id={id}
        aria-label={label}
        className={cn(filterControlClassName, className)}
        {...props}
      />
    </label>
  );
}

/**
 * Shared search, filter, result summary, layout, and action surface for data pages.
 * Filter controls are passed by the page so each workflow keeps its own vocabulary.
 */
export function DataToolbar({
  searchId,
  searchLabel = "Search records",
  searchPlaceholder = "Search...",
  searchValue,
  onSearchChange,
  searchMaxLength,
  onSearchSubmit,
  searchSubmitLabel,
  filters,
  actions,
  resultCount,
  resultLabel = "records",
  totalCount,
  isBusy = false,
  hasActiveFilters = false,
  onClearFilters,
  view,
  onViewChange,
  viewLabel = "Result layout",
  className,
  children,
  surface = true,
  filterTitle,
  filterDescription,
  footerNote,
  defaultFiltersOpen = true
}) {
  const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen);
  const generatedId = useId();
  const inputId = searchId ?? generatedId;
  const filterPanelId = `${inputId}-filters`;
  const displayed = Number.isFinite(resultCount) ? resultCount : null;
  const total = Number.isFinite(totalCount) ? totalCount : displayed;

  const Wrapper = surface ? Card : "div";

  return (
    <Wrapper
      className={cn(
        "data-toolbar-responsive min-w-0 overflow-visible p-0",
        className
      )}
    >
      <div className="data-toolbar-layout flex min-w-0 flex-col">
        <div
          className="data-toolbar-top"
          data-filter-panel-open={filters && filtersOpen ? "true" : "false"}
        >
          {onSearchChange ? (
            <form
              className="data-toolbar-search flex min-w-0 flex-1 gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onSearchSubmit?.();
              }}
            >
              <label htmlFor={inputId} className="sr-only">
                {searchLabel}
              </label>
              <div className="relative min-w-0 flex-1">
                <Search
                  size={16}
                  strokeWidth={1.8}
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id={inputId}
                  type="search"
                  value={searchValue ?? ""}
                  onChange={(event) => onSearchChange(event.target.value)}
                  maxLength={searchMaxLength}
                  onKeyDown={(event) => {
                    if (
                      event.key !== "Enter" ||
                      !onSearchSubmit ||
                      searchSubmitLabel
                    )
                      return;
                    event.preventDefault();
                    onSearchSubmit();
                  }}
                  placeholder={searchPlaceholder}
                  autoComplete="off"
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring h-11 w-full min-w-0 rounded-xl border pr-10 pl-9 text-sm transition-shadow outline-none focus-visible:ring-2"
                />
                {searchValue ? (
                  <button
                    type="button"
                    aria-label={`Clear ${searchLabel.toLowerCase()}`}
                    onClick={() => onSearchChange("")}
                    className="button-focus-ring text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-lg outline-none focus-visible:ring-2"
                  >
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              {searchSubmitLabel ? (
                <Button type="submit" size="sm" className="h-11 shrink-0">
                  {searchSubmitLabel}
                </Button>
              ) : null}
            </form>
          ) : null}

          {filters || (view && onViewChange) || actions ? (
            <div className="data-toolbar-controls">
              {filters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={filtersOpen}
                  aria-controls={filterPanelId}
                  onClick={() => setFiltersOpen((open) => !open)}
                  className={cn(
                    "data-toolbar-filter-toggle h-11 shrink-0",
                    filtersOpen && "data-toolbar-filter-toggle-open"
                  )}
                >
                  <SlidersHorizontal
                    size={15}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  Filters
                  <ChevronDown
                    size={14}
                    className={cn(
                      "transition-transform",
                      filtersOpen && "rotate-180"
                    )}
                    aria-hidden="true"
                  />
                </Button>
              ) : null}

              {view && onViewChange ? (
                <div className="data-toolbar-view-toggle">
                  <DataViewToggle
                    value={view}
                    onChange={onViewChange}
                    label={viewLabel}
                    disabled={isBusy}
                  />
                </div>
              ) : null}

              {actions ? (
                <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
                  {actions}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {filters ? (
          <section
            id={filterPanelId}
            aria-label="Search filters"
            hidden={!filtersOpen}
            className="data-toolbar-filter-panel"
          >
            {(filterTitle || filterDescription) && (
              <div className="data-toolbar-filter-intro">
                <span className="data-toolbar-filter-intro-icon">
                  <Filter size={15} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <h3>{filterTitle}</h3>
                  <p>{filterDescription}</p>
                </div>
              </div>
            )}
            <div
              data-slot="data-toolbar-filters"
              className="data-toolbar-filters"
            >
              {filters}
            </div>
          </section>
        ) : null}

        {displayed !== null || (hasActiveFilters && onClearFilters) ? (
          <div className="data-toolbar-meta">
            {displayed !== null ? (
              <p
                className="text-muted-foreground min-h-10 content-center text-[13px] tabular-nums"
                aria-live="polite"
              >
                <ListChecks
                  size={14}
                  strokeWidth={1.8}
                  className="mr-1.5 inline-block align-[-2px]"
                  aria-hidden="true"
                />
                {isBusy ? "Updating results..." : null}
                {!isBusy && total !== null
                  ? `${displayed} of ${total} ${resultLabel}`
                  : !isBusy
                    ? `${displayed} ${resultLabel}`
                    : null}
              </p>
            ) : null}

            {hasActiveFilters && onClearFilters ? (
              <button
                type="button"
                onClick={onClearFilters}
                className="button-focus-ring text-primary hover:bg-primary/5 focus-visible:ring-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium outline-none focus-visible:ring-2"
              >
                <X size={13} strokeWidth={1.8} aria-hidden="true" />
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {children || footerNote ? (
        <div
          data-slot="data-toolbar-footer"
          className="border-border border-t px-3.5 py-3 sm:px-4"
        >
          {children ?? footerNote}
        </div>
      ) : null}
    </Wrapper>
  );
}
