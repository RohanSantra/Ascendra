import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Layers3,
  RefreshCw,
  Target
} from "@/components/ui/icons.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const EMPTY_ASSIGNMENTS = [];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Formats assignment lifecycle statuses for display.
 */
function formatStatus(status = "assigned") {
  return status.replaceAll("_", " ");
}

/**
 * Returns consistent semantic styling for each assignment status.
 */
function getStatusStyles(status) {
  const styles = {
    assigned: {
      label: "Assigned",
      icon: Target,
      className: "border-primary/20 bg-primary/10 text-primary"
    },
    in_progress: {
      label: "In progress",
      icon: Clock3,
      className: "border-primary/20 bg-primary/10 text-primary"
    },
    completed: {
      label: "Completed",
      icon: CheckCircle2,
      className: "border-success/20 bg-success/10 text-success"
    },
    cancelled: {
      label: "Cancelled",
      icon: Layers3,
      className: "border-border bg-muted text-muted-foreground"
    }
  };

  return (
    styles[status] ?? {
      label: formatStatus(status),
      icon: Layers3,
      className: "border-border bg-muted text-muted-foreground"
    }
  );
}

/**
 * Formats a date safely without displaying invalid date values.
 */
function formatDate(value) {
  if (!value) return "Not specified";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not specified";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

/**
 * Displays a compact metric in the assignment overview.
 */
function AssignmentMetric({ icon: Icon, label, value, description }) {
  return (
    <div className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-xl border p-4">
      <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
        <Icon className="size-5" aria-hidden="true" />
      </div>

      <div className="min-w-0">
        <p className="text-2xl leading-none font-semibold tracking-tight tabular-nums">
          {value}
        </p>
        <p className="mt-1 text-sm font-medium">{label}</p>
        {description && (
          <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Renders the assignment status and its corresponding visual indicator.
 */
function AssignmentStatus({ status }) {
  const config = getStatusStyles(status);
  const Icon = config.icon;

  return (
    <Badge
      className={`inline-flex items-center gap-1.5 border ${config.className}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="capitalize">{config.label}</span>
    </Badge>
  );
}

/**
 * Displays the date range for an assignment.
 */
function AssignmentDates({ startDate, endDate }) {
  return (
    <div className="bg-muted/50 grid grid-cols-2 gap-3 rounded-xl p-3">
      <div className="min-w-0">
        <div className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs">
          <CalendarDays className="size-3.5" aria-hidden="true" />
          Start date
        </div>
        <p className="text-sm font-medium">{formatDate(startDate)}</p>
      </div>

      <div className="border-border/70 min-w-0 border-l pl-3">
        <div className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs">
          <CalendarDays className="size-3.5" aria-hidden="true" />
          End date
        </div>
        <p className="text-sm font-medium">{formatDate(endDate)}</p>
      </div>
    </div>
  );
}

/**
 * Individual trainer assignment card.
 */
function AssignmentCard({ item }) {
  const canCreateCourse = ["assigned", "in_progress"].includes(item.status);
  const title = item.requirement?.title ?? "Training engagement";

  return (
    <Card className="group border-border/80 hover:border-primary/30 flex h-full flex-col gap-5 overflow-hidden p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="border-border/70 bg-muted/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors">
          <GraduationCap className="size-5" aria-hidden="true" />
        </div>

        <AssignmentStatus status={item.status} />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wider uppercase">
          Training assignment
        </p>

        <h2 className="text-lg leading-snug font-semibold tracking-tight">
          {title}
        </h2>

        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
          Review the assignment schedule and manage its associated training
          course from your workspace.
        </p>
      </div>

      <AssignmentDates startDate={item.startDate} endDate={item.endDate} />

      <div className="border-border/70 flex items-center justify-between gap-3 border-t pt-4">
        <span className="text-muted-foreground text-xs">
          {canCreateCourse ? "Course setup available" : "View assignment"}
        </span>

        {canCreateCourse ? (
          <Button asChild size="sm" className="shrink-0">
            <Link to={`/workspace/courses?assignmentId=${item._id}`}>
              Create course
              <ArrowRight className="ml-2 size-4" aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Badge variant="outline" className="shrink-0 capitalize">
            {formatStatus(item.status)}
          </Badge>
        )}
      </div>
    </Card>
  );
}

/**
 * Empty state shown when the trainer has no assignments.
 */
function EmptyAssignments({ searching = false, onClear }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <div className="border-border bg-muted/60 text-muted-foreground mb-5 flex size-16 items-center justify-center rounded-2xl border">
        <GraduationCap className="size-8" aria-hidden="true" />
      </div>

      <h2 className="text-lg font-semibold tracking-tight">
        {searching ? "No matching assignments" : "No training assignments yet"}
      </h2>

      <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
        {searching
          ? "Try another search or clear it to see this page's assignments."
          : "When your organization assigns a training engagement to you, it will appear here. You can then review its schedule and create the associated course."}
      </p>

      {searching ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-5"
          onClick={onClear}
        >
          Clear search
        </Button>
      ) : (
        <div className="border-border bg-muted/40 text-muted-foreground mt-6 flex items-center gap-2 rounded-full border px-4 py-2 text-xs">
          <Clock3 className="size-3.5" aria-hidden="true" />
          Waiting for an organization assignment
        </div>
      )}
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export function MyAssignmentsPage() {
  const { organizationId } = useCurrentOrganizationMembership();
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [view, setView] = useCollectionViewMode(
    "trainer-my-assignments",
    "grid"
  );

  const query = useQuery({
    queryKey: ["my-assignments", organizationId, viewer, page],
    queryFn: async () => {
      const response = await apiClient.get("/trainer-assignments", {
        organizationId,
        params: { page, limit: 12 }
      });

      return {
        items: response.data.data.assignments,
        pagination: response.data.meta.pagination
      };
    },
    enabled: Boolean(organizationId)
  });

  const summary = useMemo(() => {
    const items = query.data?.items ?? [];

    return {
      total: query.data?.pagination?.total ?? items.length,
      assigned: items.filter((item) => item.status === "assigned").length,
      inProgress: items.filter((item) => item.status === "in_progress").length,
      completed: items.filter((item) => item.status === "completed").length
    };
  }, [query.data]);

  const assignments = query.data?.items ?? EMPTY_ASSIGNMENTS;
  const filteredAssignments = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();

    if (!term) return assignments;

    return assignments.filter((item) => {
      const title = item.requirement?.title ?? "Training engagement";
      const status = formatStatus(item.status);

      return `${title} ${status} ${item._id}`
        .toLocaleLowerCase()
        .includes(term);
    });
  }, [assignments, search]);

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Trainer workspace"
        title="My training assignments"
        description="Manage your assigned training engagements, review their schedules, and create the associated courses. Assignment lifecycle decisions remain with your organization administrator."
      />

      <QueryState
        query={query}
        label="Loading assigned work"
        variant="table"
        view={view}
        gridVariant="assignmentCards"
        rows={5}
        columns={6}
      >
        {query.data && (
          <>
            <section aria-label="Assignment overview" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Assignment overview
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    A snapshot of your training engagements.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => query.refetch()}
                  disabled={query.isFetching}
                >
                  <RefreshCw
                    className={`mr-2 size-4 ${query.isFetching ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Refresh
                </Button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <AssignmentMetric
                  icon={Layers3}
                  label="Total assignments"
                  value={summary.total}
                  description="All your engagements"
                />
                <AssignmentMetric
                  icon={Target}
                  label="Assigned"
                  value={summary.assigned}
                  description="Ready to get started"
                />
                <AssignmentMetric
                  icon={Clock3}
                  label="In progress"
                  value={summary.inProgress}
                  description="Currently underway"
                />
                <AssignmentMetric
                  icon={CheckCircle2}
                  label="Completed"
                  value={summary.completed}
                  description="Finished engagements"
                />
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Your assignments
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Review the details and available actions for each
                    engagement.
                  </p>
                </div>

                {summary.total > 0 && (
                  <p className="text-muted-foreground text-xs">
                    {query.data.items.length} shown
                    {query.data.pagination?.total != null &&
                      ` of ${query.data.pagination.total}`}
                  </p>
                )}
              </div>

              <DataToolbar
                searchId="trainer-assignment-search"
                searchLabel="Search training assignments"
                searchPlaceholder="Search this page by engagement, status or ID..."
                searchValue={search}
                onSearchChange={setSearch}
                resultCount={filteredAssignments.length}
                totalCount={assignments.length}
                resultLabel="assignments on this page"
                isBusy={query.isFetching}
                hasActiveFilters={Boolean(search.trim())}
                onClearFilters={() => setSearch("")}
                view={view}
                onViewChange={setView}
                viewLabel="Assignment layout"
              />

              {assignments.length > 0 ? (
                view === "grid" ? (
                  filteredAssignments.length > 0 ? (
                    <div className="collection-grid grid">
                      {filteredAssignments.map((item) => (
                        <AssignmentCard key={item._id} item={item} />
                      ))}
                    </div>
                  ) : (
                    <EmptyAssignments searching onClear={() => setSearch("")} />
                  )
                ) : (
                  <DataTable
                    caption="My training assignments"
                    rows={filteredAssignments}
                    getRowKey={(item) => item._id}
                    rowHeader="assignment"
                    columns={[
                      {
                        key: "assignment",
                        label: "Assignment",
                        rowHeader: true,
                        render: (item) => (
                          <div className="min-w-0">
                            <p className="font-medium">
                              {item.requirement?.title ?? "Training engagement"}
                            </p>
                            <p className="text-muted-foreground mt-1 text-xs font-normal">
                              Training assignment
                            </p>
                          </div>
                        )
                      },
                      {
                        key: "status",
                        label: "Status",
                        render: (item) => (
                          <AssignmentStatus status={item.status} />
                        )
                      },
                      {
                        key: "startDate",
                        label: "Starts",
                        render: (item) => formatDate(item.startDate)
                      },
                      {
                        key: "endDate",
                        label: "Ends",
                        render: (item) => formatDate(item.endDate)
                      },
                      {
                        key: "actions",
                        label: "Actions",
                        width: "15rem",
                        render: (item) =>
                          ["assigned", "in_progress"].includes(item.status) ? (
                            <Button asChild size="sm">
                              <Link
                                to={`/workspace/courses?assignmentId=${item._id}`}
                              >
                                Create course
                                <ArrowRight
                                  className="ml-2 size-4"
                                  aria-hidden="true"
                                />
                              </Link>
                            </Button>
                          ) : (
                            <AssignmentStatus status={item.status} />
                          )
                      }
                    ]}
                    empty={
                      <div className="px-4 py-9 text-center">
                        <p className="text-foreground text-sm font-medium">
                          No matching assignments
                        </p>
                        <p className="text-muted-foreground mt-1 text-sm">
                          Try another search or clear it to see this page&apos;s
                          assignments.
                        </p>
                      </div>
                    }
                  />
                )
              ) : (
                <EmptyAssignments />
              )}
            </section>

            {query.data.items.length > 0 && (
              <div className="border-border/70 border-t pt-4">
                <Pagination
                  page={page}
                  {...query.data.pagination}
                  onChange={setPage}
                  busy={query.isFetching}
                />
              </div>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
