import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, RefreshCw } from "@/components/ui/icons.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarInput,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 20;

const INITIAL_FILTERS = {
  search: "",
  status: "",
  severity: "",
  category: "",
  order: "desc",
  page: 1
};

/**
 * Formats a platform audit timestamp without allowing invalid dates
 * to produce an unreadable value in the activity list.
 */
function formatDate(value) {
  if (!value) return "Time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Time unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Converts backend enum values into readable labels.
 */
function humanize(value) {
  return String(value ?? "Unknown")
    .replaceAll(".", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Uses only the semantic badge tones supported by the shared Badge component.
 */
function getStatusTone(status) {
  if (status === "success") return "success";
  if (status === "failure" || status === "denied") return "warning";

  return "neutral";
}

/**
 * Highlights critical events while keeping informational events visually quiet.
 */
function getSeverityTone(severity) {
  if (severity === "critical" || severity === "warning") return "warning";

  return "neutral";
}

/**
 * Resolves an actor label from the available audit event information.
 */
function getActorName(actor) {
  return (
    actor?.name ||
    actor?.email ||
    (actor?.type === "system"
      ? "System"
      : humanize(actor?.type || "Unknown actor"))
  );
}

/**
 * Fetches and displays platform-level audit events.
 *
 * This page deliberately uses the platform audit endpoint and does not
 * request organization-scoped audit data.
 */
export function PlatformAuditPage() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [view, setView] = useCollectionViewMode("platform-audit-logs");
  const queryFilters = useDeferredValue(filters);

  const query = useQuery({
    queryKey: ["platform-audit", queryFilters],
    queryFn: async () => {
      const params = Object.fromEntries(
        Object.entries(queryFilters).filter(([, value]) => value !== "")
      );

      const { data } = await apiClient.get("/audit-logs/platform", {
        params: {
          ...params,
          limit: PAGE_SIZE,
          sort: "occurredAt"
        }
      });

      if (!Array.isArray(data.data) || !data.meta) {
        throw new Error("Invalid platform audit response.");
      }

      return {
        events: data.data,
        pagination: data.meta
      };
    }
  });

  /**
   * Updates one filter and resets pagination so the user does not remain
   * on a page that may no longer exist under the new filter combination.
   */
  function changeFilter(key, value) {
    setFilters((current) => ({
      ...current,
      [key]: value,
      page: 1
    }));
  }

  const events = query.data?.events ?? [];

  return (
    <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Platform governance"
        title="Platform audit logs"
        description="Monitor platform-level administrative activity and investigate security-sensitive operations. Organization activity is excluded."
        icon={ShieldCheck}
      />

      <DataToolbar
        searchId="platform-audit-search"
        searchLabel="Search platform audit events"
        searchPlaceholder="Search actions, descriptions, or actors..."
        searchValue={filters.search}
        onSearchChange={(value) => changeFilter("search", value.slice(0, 200))}
        filters={
          <>
            <DataToolbarInput
              id="platform-audit-category"
              label="Filter by category"
              visibleLabel="Category"
              maxLength={80}
              value={filters.category}
              onChange={(event) => changeFilter("category", event.target.value)}
              placeholder="Category"
              wrapperClassName="min-w-32"
            />
            <DataToolbarSelect
              id="platform-audit-outcome"
              label="Filter by outcome"
              visibleLabel="Outcome"
              value={filters.status}
              onChange={(event) => changeFilter("status", event.target.value)}
              wrapperClassName="min-w-32"
            >
              <option value="">All outcomes</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
              <option value="denied">Denied</option>
            </DataToolbarSelect>
            <DataToolbarSelect
              id="platform-audit-severity"
              label="Filter by severity"
              visibleLabel="Severity"
              value={filters.severity}
              onChange={(event) => changeFilter("severity", event.target.value)}
              wrapperClassName="min-w-32"
            >
              <option value="">All severity</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </DataToolbarSelect>
            <DataToolbarSelect
              id="platform-audit-order"
              label="Sort platform audit events by time"
              visibleLabel="Sort by"
              value={filters.order}
              onChange={(event) => changeFilter("order", event.target.value)}
              wrapperClassName="min-w-36"
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </DataToolbarSelect>
          </>
        }
        resultCount={events.length}
        totalCount={query.data?.pagination?.totalItems ?? events.length}
        resultLabel="events"
        view={view}
        onViewChange={setView}
        viewLabel="Audit event layout"
        isBusy={query.isFetching || queryFilters !== filters}
        hasActiveFilters={Boolean(
          filters.search ||
          filters.status ||
          filters.severity ||
          filters.category ||
          filters.order !== "desc" ||
          filters.page !== 1
        )}
        onClearFilters={() => setFilters(INITIAL_FILTERS)}
        actions={
          <Button
            type="button"
            variant="outline"
            aria-label={
              query.isFetching
                ? "Refreshing audit events"
                : "Refresh audit events"
            }
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw
              className={`size-4 ${query.isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        }
      />

      <div className="min-w-0 space-y-3">
        {/* Query states */}
        {query.isPending ? (
          <CollectionSkeleton
            label="Loading platform audit events"
            view={view}
            rows={6}
            columns={6}
            cardVariant="auditCards"
          />
        ) : query.isError ? (
          <Card
            role="alert"
            className="border-destructive/25 bg-destructive/5 flex flex-col gap-2 p-5 sm:p-6"
          >
            <h2 className="text-foreground text-sm font-semibold">
              Platform audit events could not be loaded.
            </h2>
            <p className="text-muted-foreground max-w-[65ch] text-sm leading-6">
              {query.error?.message || "An unexpected error occurred."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => query.refetch()}
            >
              <RefreshCw size={14} />
              Try again
            </Button>
          </Card>
        ) : events.length === 0 ? (
          <EmptyState
            title="No platform events found"
            description="No recorded events match the current search and filters."
            icon={ShieldCheck}
          />
        ) : (
          <DataTable
            caption="Platform audit events"
            minWidth="76rem"
            view={view}
            rows={events}
            getRowKey={(event) => event.id}
            columns={[
              {
                key: "occurredAt",
                label: "Time",
                render: (event) => formatDate(event.occurredAt)
              },
              {
                key: "event",
                label: "Event",
                rowHeader: true,
                render: (event) => (
                  <div className="min-w-48 space-y-1">
                    <Link
                      to={`/workspace/platform-audit-logs/${event.id}`}
                      className="text-primary focus-visible:ring-ring font-medium outline-none hover:underline focus-visible:ring-2"
                    >
                      {humanize(event.action)}
                    </Link>
                    {event.description ? (
                      <p className="text-muted-foreground max-w-lg text-xs leading-5">
                        {event.description}
                      </p>
                    ) : null}
                  </div>
                )
              },
              {
                key: "actor",
                label: "Actor",
                render: (event) => getActorName(event.actor)
              },
              {
                key: "resource",
                label: "Target",
                render: (event) =>
                  event.resource?.name ||
                  event.resource?.type ||
                  "Target unavailable"
              },
              {
                key: "category",
                label: "Category",
                render: (event) => humanize(event.category)
              },
              {
                key: "status",
                label: "Outcome",
                render: (event) => (
                  <Badge tone={getStatusTone(event.status)}>
                    {humanize(event.status)}
                  </Badge>
                )
              },
              {
                key: "severity",
                label: "Severity",
                render: (event) => (
                  <Badge tone={getSeverityTone(event.severity)}>
                    {humanize(event.severity)}
                  </Badge>
                )
              }
            ]}
          />
        )}

        {/* Pagination */}
        {!query.isPending && !query.isError && (
          <div className="border-border border-t pt-4">
            <Pagination
              {...query.data.pagination}
              busy={query.isFetching || queryFilters !== filters}
              onChange={(page) =>
                setFilters((current) => ({ ...current, page }))
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
