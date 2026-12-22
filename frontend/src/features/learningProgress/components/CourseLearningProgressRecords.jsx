import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { useState } from "react";
import { RefreshCw } from "@/components/ui/icons.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import {
  LEARNING_PROGRESS_STATUSES,
  LEARNING_PROGRESS_SORT_FIELDS
} from "@/features/learningProgress/schemas/learningProgress.schema.js";

import { useCourseLearningProgress } from "@/features/learningProgress/hooks/useLearningProgress.js";

/**
 * Maps backend lifecycle states to readable labels.
 *
 * @param {string|null|undefined} status
 * @returns {string}
 */
function getStatusLabel(status) {
  if (!status) return "Unknown";

  return status
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Resolves the semantic badge tone for a progress lifecycle state.
 *
 * @param {string|null|undefined} status
 * @returns {"success"|"warning"|"neutral"}
 */
function getStatusTone(status) {
  if (status === "completed") return "success";
  if (status === "in_progress") return "warning";

  return "neutral";
}

/**
 * Formats a lifecycle timestamp safely.
 *
 * @param {string|Date|null|undefined} value
 * @returns {string}
 */
function formatDate(value) {
  if (!value) return "Not recorded";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Displays one lifecycle timestamp in a compact metadata block.
 *
 * @param {{label: string, value: string|Date|null|undefined}} props
 */
function ProgressTimestamp({ label, value }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>

      <p className="text-foreground text-sm font-medium">{formatDate(value)}</p>
    </div>
  );
}

/**
 * Displays one course material progress record.
 *
 * Populated names are shown with organization-scoped member links.
 *
 * @param {{record: object, role: string}} props
 */
function seconds(value) {
  return Number.isFinite(value) && value >= 0
    ? `${Math.floor(value / 60)}m ${Math.floor(value % 60)}s`
    : "Not recorded";
}

function ProgressRecordDetails({ record, role, onClose }) {
  const title = record.material?.title || "Resource title unavailable";
  const type = record.material?.materialType ?? record.material?.type;
  return (
    <ResponsivePanel
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Learning activity details"
      description={title}
    >
      <div className="space-y-5">
        <Badge tone={getStatusTone(record.status)}>
          {getStatusLabel(record.status)}
        </Badge>
        {role !== "trainee" && (
          <div>
            <p className="text-muted-foreground text-xs">Learner</p>
            <p className="mt-1 text-sm">
              <MemberIdentity
                member={record.trainee}
                fallback="Learner name unavailable"
              />
            </p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <ProgressTimestamp label="Started" value={record.startedAt} />
          <ProgressTimestamp
            label="Last accessed"
            value={record.lastAccessedAt}
          />
          <ProgressTimestamp label="Completed" value={record.completedAt} />
          <ProgressTimestamp label="Last updated" value={record.updatedAt} />
        </div>
        {type === "video" && (
          <dl className="border-border grid gap-4 border-t pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs">
                Watched coverage
              </dt>
              <dd className="mt-1">{seconds(record.watchedSeconds)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Saved position</dt>
              <dd className="mt-1">{seconds(record.positionSeconds)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">
                Playback verification
              </dt>
              <dd className="mt-1">
                {record.playbackVerified ? "Verified" : "Not yet verified"}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </ResponsivePanel>
  );
}

/**
 * Displays paginated course-level learning progress records.
 *
 * Supports backend-defined status filtering, sorting and pagination.
 * The backend remains responsible for role-based visibility and
 * organization-scoped data access.
 *
 * @param {{
 *   organizationId: string,
 *   courseId: string,
 *   role: string
 * }} props
 */
export function CourseLearningProgressRecords({
  organizationId,
  courseId,
  role
}) {
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("course-learning-activity");
  const [selectedRecordId, setSelectedRecordId] = useState("");

  const query = useCourseLearningProgress({
    organizationId,
    courseId,
    status: status || undefined,
    page,
    limit: 20,
    sortBy,
    sortOrder,
    enabled: Boolean(organizationId && courseId)
  });

  const records = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  const totalPages = Math.max(1, Number(pagination?.totalPages) || 1);

  const totalRecords = Number(pagination?.total);

  const hasTotalRecords = Number.isFinite(totalRecords);
  const selectedRecord = records.find(
    (record) => record.id === selectedRecordId
  );

  /**
   * Changing filters resets pagination to prevent the user
   * remaining on a page that no longer exists.
   *
   * @param {string} nextStatus
   */
  function handleStatusChange(nextStatus) {
    setStatus(nextStatus);
    setPage(1);
  }

  /**
   * Changing sort order resets pagination so the newest
   * ordering starts from its first page.
   *
   * @param {string} nextSortBy
   */
  function handleSortChange(nextSortBy) {
    setSortBy(nextSortBy);
    setPage(1);
  }

  function handleSortOrderChange(nextSortOrder) {
    setSortOrder(nextSortOrder);
    setPage(1);
  }

  if (!courseId) {
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          Select a course to view its learning progress records.
        </p>
      </Card>
    );
  }

  const sortLabels = {
    createdAt: "Date created",
    updatedAt: "Recently updated",
    startedAt: "Date started",
    lastAccessedAt: "Last accessed",
    completedAt: "Date completed"
  };

  return (
    <section className="min-w-0 space-y-3">
      {/* Header and server-supported filtering controls. */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-foreground text-lg font-semibold tracking-tight">
              Learning activity records
            </h2>
          </div>

          <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
            {role === "trainee"
              ? "Review your recorded activity and completion status for this course."
              : "Review learning resource activity for the learners in this course."}
          </p>
        </div>
      </div>

      <DataToolbar
        filters={
          <>
            <DataToolbarSelect
              label="Filter activity by progress status"
              visibleLabel="Progress status"
              value={status}
              onChange={(event) => handleStatusChange(event.target.value)}
            >
              <option value="">All statuses</option>
              {LEARNING_PROGRESS_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {getStatusLabel(value)}
                </option>
              ))}
            </DataToolbarSelect>
            <DataToolbarSelect
              label="Sort activity by"
              visibleLabel="Sort by"
              value={sortBy}
              onChange={(event) => handleSortChange(event.target.value)}
            >
              {LEARNING_PROGRESS_SORT_FIELDS.map((value) => (
                <option key={value} value={value}>
                  {sortLabels[value] ?? getStatusLabel(value)}
                </option>
              ))}
            </DataToolbarSelect>
            <DataToolbarSelect
              label="Sort activity direction"
              visibleLabel="Sort direction"
              value={sortOrder}
              onChange={(event) => handleSortOrderChange(event.target.value)}
            >
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </DataToolbarSelect>
          </>
        }
        resultCount={records.length}
        totalCount={hasTotalRecords ? totalRecords : undefined}
        resultLabel="activity records"
        isBusy={query.isFetching}
        view={view}
        onViewChange={setView}
        viewLabel="Learning activity layout"
        hasActiveFilters={Boolean(status)}
        onClearFilters={() => handleStatusChange("")}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw
              size={15}
              className={query.isFetching ? "animate-spin" : ""}
              aria-hidden="true"
            />
            {query.isFetching ? "Refreshing…" : "Refresh records"}
          </Button>
        }
      />

      {/* Loading state. */}
      {query.isPending && (
        <div
          className="grid gap-3"
          aria-live="polite"
          aria-label="Loading learning progress records"
        >
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="border-border space-y-4 rounded-lg border p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="bg-muted h-4 w-40 animate-pulse rounded" />
                <div className="bg-muted h-6 w-20 animate-pulse rounded-full" />
              </div>

              <div className="bg-muted h-3 w-56 max-w-full animate-pulse rounded" />

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((field) => (
                  <div key={field} className="space-y-2">
                    <div className="bg-muted h-3 w-20 animate-pulse rounded" />
                    <div className="bg-muted h-4 w-28 animate-pulse rounded" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error state. */}
      {query.isError && (
        <div className="border-destructive/30 bg-destructive/5 rounded-lg border p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-foreground font-medium">
                Progress records could not be loaded
              </h3>

              <p role="alert" className="text-destructive mt-1 text-sm">
                {query.error?.response?.data?.message ??
                  query.error?.message ??
                  "An unexpected error occurred while retrieving learning progress."}
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Empty state. */}
      {!query.isPending && !query.isError && records.length === 0 && (
        <div className="border-border rounded-lg border border-dashed px-4 py-10 text-center">
          <div className="bg-muted text-muted-foreground mx-auto flex size-11 items-center justify-center rounded-full">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="size-5"
            >
              <path
                d="M5 4.75A1.75 1.75 0 0 1 6.75 3H20v16H6.75A1.75 1.75 0 0 0 5 20.75v-16Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M5 18.5A2.5 2.5 0 0 1 7.5 16H20"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <h3 className="text-foreground mt-3 font-semibold">
            No progress records found
          </h3>

          <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-6">
            {status
              ? `There are no ${getStatusLabel(status).toLowerCase()} records for the selected course. Try another status filter.`
              : "Progress records will appear here when learning activity is recorded for this course."}
          </p>

          {status && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-4"
              onClick={() => handleStatusChange("")}
            >
              Clear status filter
            </Button>
          )}
        </div>
      )}

      {/* Progress record list. */}
      {!query.isPending && !query.isError && records.length > 0 && (
        <DataTable
          caption="Learning activity records"
          minWidth={role === "trainee" ? "62rem" : "76rem"}
          view={view}
          rows={records}
          getRowKey={(record) => record.id}
          columns={[
            {
              key: "resource",
              label: "Resource",
              rowHeader: true,
              cellClassName: "min-w-48",
              render: (record) => (
                <div className="space-y-1">
                  <p className="font-semibold">
                    {record.material?.title || "Resource title unavailable"}
                  </p>
                  <p className="text-muted-foreground text-xs font-normal">
                    {getStatusLabel(
                      record.material?.materialType ?? record.material?.type
                    )}
                  </p>
                </div>
              )
            },
            ...(role !== "trainee"
              ? [
                  {
                    key: "learner",
                    label: "Learner",
                    render: (record) => (
                      <MemberIdentity
                        member={record.trainee}
                        fallback="Learner name unavailable"
                      />
                    )
                  }
                ]
              : []),
            {
              key: "status",
              label: "Status",
              render: (record) => (
                <Badge tone={getStatusTone(record.status)}>
                  {getStatusLabel(record.status)}
                </Badge>
              )
            },
            {
              key: "startedAt",
              label: "Started",
              render: (record) => formatDate(record.startedAt)
            },
            {
              key: "lastAccessedAt",
              label: "Last accessed",
              render: (record) =>
                formatDate(record.lastAccessedAt ?? record.updatedAt)
            },
            {
              key: "completedAt",
              label: "Completed",
              render: (record) => formatDate(record.completedAt)
            },
            {
              key: "videoProgress",
              label: "Video progress",
              cellClassName: "min-w-40",
              render: (record) => {
                const type =
                  record.material?.materialType ?? record.material?.type;
                return type === "video"
                  ? `${seconds(record.watchedSeconds)} watched · ${seconds(record.positionSeconds)} position`
                  : "Not a video";
              }
            },
            {
              key: "actions",
              label: "Actions",
              actionMenu: false,
              render: (record) => (
                <TableActionsMenu
                  label={`Actions for ${record.material?.title || "learning activity"}`}
                  primary={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => setSelectedRecordId(record.id)}
                    >
                      View activity
                    </Button>
                  }
                />
              )
            }
          ]}
        />
      )}

      {selectedRecord && (
        <ProgressRecordDetails
          record={selectedRecord}
          role={role}
          onClose={() => setSelectedRecordId("")}
        />
      )}

      {/* Server pagination. */}
      {!query.isPending &&
        !query.isError &&
        records.length > 0 &&
        pagination &&
        totalPages > 1 && (
          <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-foreground text-sm font-medium">
                Page {page} of {totalPages}
              </p>

              <p className="text-muted-foreground mt-1 text-xs">
                {hasTotalRecords
                  ? `${totalRecords} total progress records`
                  : "Showing the current page of progress records"}
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1 || query.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page >= totalPages || query.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
    </section>
  );
}
