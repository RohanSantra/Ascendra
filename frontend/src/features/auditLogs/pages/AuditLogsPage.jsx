import { useState } from "react";
import { Link } from "react-router";
import { History, RefreshCw } from "@/components/ui/icons.jsx";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { Badge } from "@/components/ui/Badge.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { useOrganizationAuditLogs } from "@/features/auditLogs/hooks/useAuditLogs.js";
import { objectIdSchema } from "@/features/auditLogs/schemas/auditLog.schema.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

const PAGE_SIZE = 20;

/**
 * Formats an audit event timestamp using the viewer's locale.
 * Invalid or missing timestamps are handled without breaking the event list.
 */
function formatDate(value) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

/**
 * Converts backend enum values into readable labels.
 */
function humanize(value) {
  return String(value ?? "unknown")
    .replaceAll(".", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Maps audit outcomes to the supported semantic badge tones.
 */
function toneForStatus(status) {
  if (status === "success") return "success";
  if (status === "denied" || status === "failure") return "warning";

  return "neutral";
}

/**
 * Returns a readable actor label without assuming every event has a user.
 */
function getActorLabel(actor) {
  if (actor?.name) return actor.name;
  if (actor?.email) return actor.email;
  if (actor?.type === "system") return "System";

  return "Actor unavailable";
}

/**
 * Displays the selected organization's audit history.
 *
 * The organization ID is validated by AuditLogsPage before this component
 * mounts. Filters are passed to the existing organization-scoped query hook.
 */
function AuditLogContent({ organizationId }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [view, setView] = useCollectionViewMode("organization-audit-logs");

  const query = useOrganizationAuditLogs({
    organizationId,
    page,
    limit: PAGE_SIZE,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { status } : {}),
    ...(severity ? { severity } : {})
  });

  const items = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Governance"
        title="Audit logs"
        description="Review administrative activity, monitor security events, and trace important organization decisions."
        icon={History}
        help={{
          title: "Reading the audit trail",
          content:
            "Each event links to its full record. Search by action or description, then narrow the results by outcome or severity. The trail is scoped to the selected organization."
        }}
      />

      <DataToolbar
        searchId="audit-log-search"
        searchLabel="Search audit logs"
        searchPlaceholder="Search actions or descriptions..."
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        filters={
          <>
            <DataToolbarSelect
              id="audit-outcome-filter"
              label="Filter audit logs by outcome"
              visibleLabel="Outcome"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All outcomes</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
              <option value="denied">Denied</option>
            </DataToolbarSelect>
            <DataToolbarSelect
              id="audit-severity-filter"
              label="Filter audit logs by severity"
              visibleLabel="Severity"
              value={severity}
              onChange={(event) => {
                setSeverity(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All severity</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </DataToolbarSelect>
          </>
        }
        resultCount={items.length}
        totalCount={pagination?.totalItems}
        resultLabel="events"
        view={view}
        onViewChange={setView}
        viewLabel="Audit event layout"
        isBusy={query.isFetching}
        hasActiveFilters={Boolean(search || status || severity)}
        onClearFilters={() => {
          setSearch("");
          setStatus("");
          setSeverity("");
          setPage(1);
        }}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={query.isFetching ? "animate-spin" : ""}
            />
            Refresh
          </Button>
        }
      />

      <div className="min-w-0 space-y-3">
        {/* Audit event list */}
        {query.isPending ? (
          <CollectionSkeleton
            label="Loading audit history"
            view={view}
            rows={6}
            columns={6}
            cardVariant="auditCards"
          />
        ) : query.isError ? (
          <Card
            role="alert"
            className="border-destructive/25 bg-destructive/5 space-y-2 p-5 sm:p-6"
          >
            <h2 className="text-foreground text-sm font-semibold">
              Audit history could not be loaded.
            </h2>
            <p className="text-muted-foreground max-w-[65ch] text-sm leading-6">
              {query.error?.message ?? "Please try again later."}
            </p>
          </Card>
        ) : items.length === 0 ? (
          <EmptyState
            title="No audit events found"
            description="No events match your current search and filter criteria."
            icon={History}
          />
        ) : (
          <DataTable
            caption="Organization audit events"
            minWidth="72rem"
            view={view}
            rows={items}
            getRowKey={(item) => item.id}
            columns={[
              {
                key: "occurredAt",
                label: "Time",
                render: (item) => formatDate(item.occurredAt)
              },
              {
                key: "event",
                label: "Event",
                rowHeader: true,
                render: (item) => (
                  <div className="min-w-48 space-y-1">
                    <Link
                      to={`/workspace/audit-logs/${item.id}`}
                      className="text-primary focus-visible:ring-ring font-medium outline-none hover:underline focus-visible:ring-2"
                    >
                      {item.description || humanize(item.action)}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {humanize(item.action)}
                      <span aria-hidden="true"> · </span>
                      {humanize(item.category)}
                    </p>
                  </div>
                )
              },
              {
                key: "actor",
                label: "Actor",
                render: (item) => getActorLabel(item.actor)
              },
              {
                key: "resource",
                label: "Target",
                render: (item) =>
                  item.resource?.name ||
                  item.resource?.type ||
                  "Resource unavailable"
              },
              {
                key: "status",
                label: "Outcome",
                render: (item) => (
                  <Badge tone={toneForStatus(item.status)}>
                    {humanize(item.status)}
                  </Badge>
                )
              },
              {
                key: "severity",
                label: "Severity",
                render: (item) => (
                  <Badge
                    tone={
                      item.severity === "critical" ||
                      item.severity === "warning"
                        ? "warning"
                        : "neutral"
                    }
                  >
                    {humanize(item.severity)}
                  </Badge>
                )
              }
            ]}
          />
        )}

        {!query.isPending && !query.isError && pagination ? (
          <div className="border-border border-t pt-4">
            <Pagination
              page={page}
              total={pagination.totalItems ?? items.length}
              totalPages={pagination.totalPages}
              onChange={setPage}
              busy={query.isFetching}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Validates the selected organization before requesting tenant-scoped logs.
 * Invalid or missing IDs never reach the organization audit-log query.
 */
export function AuditLogsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const validation = objectIdSchema.safeParse(organizationId);

  if (!validation.success) {
    return (
      <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Governance"
          title="Audit logs"
          description="Review administrative activity, monitor security events, and trace important organization decisions."
          icon={History}
        />

        <Card className="border-dashed p-6">
          <div className="flex items-start gap-3">
            <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg">
              <History
                size={18}
                className="text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Select an organization</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Choose an active organization to view its audit history.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return <AuditLogContent organizationId={validation.data} />;
}
