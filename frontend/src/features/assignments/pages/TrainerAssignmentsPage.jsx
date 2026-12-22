import { useDeferredValue, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import {
  CalendarDays,
  Clock3,
  GraduationCap,
  Search,
  UserRound,
  Users
} from "@/components/ui/icons.jsx";

import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";

import {
  useCancelTrainerAssignment,
  useCompleteTrainerAssignment,
  useStartTrainerAssignment,
  useTrainerAssignments
} from "@/features/assignments/hooks/useTrainerAssignments.js";

import { cancelTrainerAssignmentSchema } from "@/features/assignments/schemas/trainerAssignment.schema.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const inputClassName =
  "w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

const EMPTY_ASSIGNMENTS = Object.freeze([]);

const statusTones = {
  assigned: "neutral",
  in_progress: "warning",
  completed: "success",
  cancelled: "danger"
};

/** Formats backend dates using the user's locale. */
function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

/** Returns a readable label for an assignment lifecycle status. */
function getStatusPresentation(status) {
  const statuses = {
    assigned: "Assigned",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled"
  };

  return {
    label: statuses[status] ?? status ?? "Unknown",
    tone: statusTones[status] ?? "neutral"
  };
}

/** Returns a readable trainer name when profile identity is incomplete. */
function getTrainerName(trainer) {
  return [trainer?.firstName, trainer?.lastName].filter(Boolean).join(" ");
}

/** Resolves the stable assignment identifier used by mutation endpoints. */
function getAssignmentId(assignment) {
  return assignment?.id ?? assignment?._id;
}

/** Formats an assignment identifier for compact catalogue display. */
function getAssignmentIdentifier(id) {
  if (!id) return "ASSIGNMENT";

  return `ASN-${String(id).slice(-6).toUpperCase()}`;
}

/** Renders a compact date detail consistently across layouts. */
function DateDetail({ icon: Icon, label, value }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="bg-muted/60 text-muted-foreground mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg">
        <Icon size={14} aria-hidden="true" />
      </span>

      <div className="min-w-0">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {label}
        </p>
        <p className="text-foreground mt-1 truncate text-xs font-semibold">
          {formatDate(value)}
        </p>
      </div>
    </div>
  );
}

/** Displays an overview statistic for the currently loaded page. */
function AssignmentSummary({ label, count, description }) {
  return (
    <div className="border-border bg-card min-w-0 rounded-xl border px-4 py-3.5">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <p className="text-foreground mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">
        {count}
      </p>
      <p className="text-muted-foreground mt-1 text-xs">{description}</p>
    </div>
  );
}

/**
 * Renders the permitted lifecycle actions for an assignment.
 * Mutation state is supplied by the page to prevent duplicate requests.
 */
function AssignmentActions({
  assignment,
  onStart,
  onComplete,
  onRequestCancellation,
  isStarting,
  isCompleting,
  isCancelling,
  compact = false
}) {
  const canStart = assignment.status === "assigned";
  const canComplete = assignment.status === "in_progress";
  const canCancel = ["assigned", "in_progress"].includes(assignment.status);

  const assignmentId = getAssignmentId(assignment);

  if (!canStart && !canComplete && !canCancel) {
    return (
      <p className="text-muted-foreground text-xs">No actions available</p>
    );
  }

  const primaryAction = canStart
    ? {
        label: isStarting ? "Starting…" : "Start training",
        disabled: isStarting,
        onClick: () => onStart(assignmentId)
      }
    : canComplete
      ? {
          label: isCompleting ? "Completing…" : "Complete training",
          disabled: isCompleting,
          onClick: () => onComplete(assignmentId)
        }
      : null;

  return (
    <TableActionsMenu
      label={`Actions for assignment ${assignmentId}`}
      className={compact ? "w-full sm:w-auto" : undefined}
      primary={
        primaryAction ? (
          <Button
            type="button"
            size="sm"
            disabled={primaryAction.disabled}
            onClick={primaryAction.onClick}
          >
            {primaryAction.label}
          </Button>
        ) : null
      }
      actions={
        canCancel
          ? [
              {
                label: "Cancel assignment",
                danger: true,
                disabled: isCancelling,
                onSelect: () => onRequestCancellation(assignment)
              }
            ]
          : []
      }
    />
  );
}

/**
 * Displays one trainer assignment in list or grid presentation.
 *
 * Both layouts expose the same assignment information and lifecycle
 * operations. Layout changes affect presentation only.
 */
function AssignmentItem({
  assignment,
  viewMode,
  onStart,
  onComplete,
  onRequestCancellation,
  isStarting,
  isCompleting,
  isCancelling
}) {
  const status = getStatusPresentation(assignment.status);
  const trainerName = getTrainerName(assignment.trainer);
  const requirementTitle =
    assignment.requirement?.title || "Training requirement";
  const assignmentId = getAssignmentId(assignment);

  const isGrid = viewMode === "grid";

  const trainerHeadline =
    assignment.trainerProfile?.professionalDetails?.headline;

  const cancellationReason =
    assignment.status === "cancelled" ? assignment.cancellationReason : null;

  if (isGrid) {
    return (
      <article className="group border-border bg-card hover:border-primary/30 flex h-full min-w-0 flex-col overflow-hidden rounded-xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
        <div className="border-border flex items-center justify-between gap-3 border-b px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
              <GraduationCap size={18} aria-hidden="true" />
            </span>

            <span className="text-muted-foreground truncate font-mono text-xs font-semibold tracking-wide">
              {getAssignmentIdentifier(assignmentId)}
            </span>
          </div>

          <Badge tone={status.tone}>
            <span className="mr-1.5 inline-block size-1.5 rounded-full bg-current" />
            {status.label}
          </Badge>
        </div>

        <div className="flex flex-1 flex-col p-5">
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Training requirement
            </p>

            <h3 className="text-foreground group-hover:text-primary mt-1.5 line-clamp-2 min-h-10 text-[15px] leading-5 font-semibold transition-colors">
              {requirementTitle}
            </h3>

            <p className="text-muted-foreground mt-2 line-clamp-3 min-h-[60px] text-xs leading-5">
              {assignment.requirement?.description ||
                "No additional requirement description provided."}
            </p>
          </div>

          <div className="border-border mt-5 rounded-lg border px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                <UserRound size={16} aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  Assigned trainer
                </p>

                <div className="text-foreground mt-1 truncate text-xs font-semibold">
                  <MemberIdentity
                    member={assignment.trainer}
                    fallback={trainerName || "Trainer information unavailable"}
                  />
                </div>

                {assignment.trainer?.email ? (
                  <p className="text-muted-foreground mt-1 truncate text-xs">
                    {assignment.trainer.email}
                  </p>
                ) : null}
              </div>
            </div>

            {trainerHeadline ? (
              <p className="border-border text-muted-foreground mt-2 line-clamp-2 border-t pt-2 text-xs leading-5">
                {trainerHeadline}
              </p>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="bg-muted/40 rounded-lg p-3">
              <div className="text-muted-foreground flex items-center gap-1.5">
                <CalendarDays size={13} aria-hidden="true" />
                <span className="text-xs font-medium tracking-wide uppercase">
                  Start date
                </span>
              </div>
              <p className="text-foreground mt-1.5 truncate text-xs font-semibold">
                {formatDate(assignment.startDate)}
              </p>
            </div>

            <div className="bg-muted/40 rounded-lg p-3">
              <div className="text-muted-foreground flex items-center gap-1.5">
                <Clock3 size={13} aria-hidden="true" />
                <span className="text-xs font-medium tracking-wide uppercase">
                  End date
                </span>
              </div>
              <p className="text-foreground mt-1.5 truncate text-xs font-semibold">
                {formatDate(assignment.endDate)}
              </p>
            </div>
          </div>

          <div className="border-border/70 mt-3 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
            <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Assigned on
            </span>
            <span className="text-foreground truncate text-xs font-medium">
              {formatDate(assignment.assignedAt)}
            </span>
          </div>

          {cancellationReason ? (
            <div className="border-border bg-muted/30 mt-3 rounded-lg border p-3">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                Cancellation reason
              </p>
              <p className="text-foreground mt-1 text-xs leading-5 whitespace-pre-wrap">
                {cancellationReason}
              </p>
            </div>
          ) : null}
        </div>

        <div className="border-border bg-muted/10 border-t p-4">
          <AssignmentActions
            assignment={assignment}
            onStart={onStart}
            onComplete={onComplete}
            onRequestCancellation={onRequestCancellation}
            isStarting={isStarting}
            isCompleting={isCompleting}
            isCancelling={isCancelling}
            compact
          />
        </div>
      </article>
    );
  }

  return (
    <article className="group hover:bg-muted/20 px-4 py-5 transition-colors sm:px-5 lg:px-6">
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-center">
        <div className="flex min-w-0 flex-1 gap-3.5">
          <span className="border-border bg-muted/40 text-muted-foreground group-hover:border-primary/20 group-hover:bg-primary/5 group-hover:text-primary flex size-10 shrink-0 items-center justify-center rounded-xl border transition-colors">
            <GraduationCap size={19} aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="text-muted-foreground font-mono text-xs font-medium tracking-wide">
                {getAssignmentIdentifier(assignmentId)}
              </span>

              <Badge tone={status.tone}>
                <span className="mr-1.5 inline-block size-1.5 rounded-full bg-current" />
                {status.label}
              </Badge>
            </div>

            <h3 className="text-foreground group-hover:text-primary mt-2 text-sm leading-5 font-semibold break-words transition-colors">
              {requirementTitle}
            </h3>

            <p className="text-muted-foreground mt-1.5 line-clamp-2 max-w-2xl text-xs leading-5">
              {assignment.requirement?.description ||
                "No additional requirement description provided."}
            </p>

            <div className="text-muted-foreground mt-3 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={13} aria-hidden="true" />
                Start: {formatDate(assignment.startDate)}
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Clock3 size={13} aria-hidden="true" />
                End: {formatDate(assignment.endDate)}
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Users size={13} aria-hidden="true" />
                Assigned: {formatDate(assignment.assignedAt)}
              </span>
            </div>

            <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
              <span className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Trainer
              </span>

              <div className="text-foreground min-w-0 text-xs font-medium">
                <MemberIdentity
                  member={assignment.trainer}
                  fallback={trainerName || "Trainer information unavailable"}
                />
              </div>

              {assignment.trainer?.email ? (
                <span className="text-muted-foreground max-w-full truncate text-xs">
                  • {assignment.trainer.email}
                </span>
              ) : null}
            </div>

            {trainerHeadline ? (
              <p className="text-muted-foreground mt-1 line-clamp-1 text-xs">
                {trainerHeadline}
              </p>
            ) : null}

            {cancellationReason ? (
              <div className="border-border bg-muted/30 mt-3 rounded-lg border px-3 py-2.5">
                <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Cancellation reason
                </p>
                <p className="text-foreground mt-1 text-xs leading-5 whitespace-pre-wrap">
                  {cancellationReason}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="border-border flex w-full shrink-0 flex-wrap items-center gap-2 border-t pt-4 xl:w-auto xl:justify-end xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5">
          <AssignmentActions
            assignment={assignment}
            onStart={onStart}
            onComplete={onComplete}
            onRequestCancellation={onRequestCancellation}
            isStarting={isStarting}
            isCompleting={isCompleting}
            isCancelling={isCancelling}
            compact
          />
        </div>
      </div>
    </article>
  );
}

/** Provides a consistent empty state for the assignment register. */
function AssignmentEmptyState({
  statusFilter,
  search,
  onClearFilter,
  onFindTrainers
}) {
  const hasFilters = Boolean(statusFilter || search.trim());

  return (
    <div className="px-5 py-14 text-center">
      <span className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-xl">
        {hasFilters ? (
          <Search size={21} aria-hidden="true" />
        ) : (
          <GraduationCap size={22} aria-hidden="true" />
        )}
      </span>

      <h3 className="text-foreground mt-4 text-sm font-semibold">
        {hasFilters ? "No matching assignments" : "No trainer assignments yet"}
      </h3>

      <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-6">
        {hasFilters
          ? search.trim()
            ? "No trainer or training requirement matches this search. Try another term or clear the filters."
            : "There are no assignments with this status. Try another filter or view all assignments."
          : "When your organization assigns a trainer from the matching results, the engagement will appear here."}
      </p>

      {hasFilters ? (
        <Button
          size="sm"
          variant="outline"
          className="mt-4"
          onClick={onClearFilter}
        >
          Clear filter
        </Button>
      ) : (
        <Button size="sm" className="mt-4" onClick={onFindTrainers}>
          Find trainers
        </Button>
      )}
    </div>
  );
}

/**
 * Organization administrator view of trainer assignments.
 *
 * Backend authorization, trainer eligibility, assignment lifecycle
 * transitions and capacity accounting remain authoritative.
 */
export function TrainerAssignmentsPage() {
  const navigate = useNavigate();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const { role, isPending: membershipLoading } =
    useCurrentOrganizationMembership();

  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const search = useDeferredValue(searchQuery.trim());
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useCollectionViewMode(
    "trainer-assignments",
    "list"
  );

  const [cancellationAssignment, setCancellationAssignment] = useState(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancellationError, setCancellationError] = useState("");

  const assignmentsQuery = useTrainerAssignments(
    {
      organizationId,
      page,
      limit: 10,
      status: statusFilter || undefined,
      search: search || undefined
    },
    { enabled: Boolean(organizationId) && role === "admin" }
  );

  const startMutation = useStartTrainerAssignment();
  const completeMutation = useCompleteTrainerAssignment();
  const cancelMutation = useCancelTrainerAssignment();

  const assignments = assignmentsQuery.data?.items ?? EMPTY_ASSIGNMENTS;
  const pagination = assignmentsQuery.data?.pagination;

  /**
   * These counts describe only the currently loaded page.
   * The backend pagination total is displayed separately.
   */
  const pageSummary = useMemo(
    () => ({
      total: assignments.length,
      assigned: assignments.filter((item) => item.status === "assigned").length,
      inProgress: assignments.filter((item) => item.status === "in_progress")
        .length,
      completed: assignments.filter((item) => item.status === "completed")
        .length
    }),
    [assignments]
  );

  async function runAction(mutation, payload, successMessage) {
    try {
      await mutation.mutateAsync({
        organizationId,
        ...payload
      });

      toast.success(successMessage);
      return true;
    } catch (error) {
      toast.error(error?.message || "The assignment could not be updated.");
      return false;
    }
  }

  async function handleStart(assignmentId) {
    return runAction(
      startMutation,
      { assignmentId },
      "Trainer assignment started."
    );
  }

  async function handleComplete(assignmentId) {
    return runAction(
      completeMutation,
      { assignmentId },
      "Trainer assignment completed."
    );
  }

  function openCancellationPanel(assignment) {
    setCancellationAssignment(assignment);
    setCancellationReason("");
    setCancellationError("");
  }

  function closeCancellationPanel() {
    if (cancelMutation.isPending) return;

    setCancellationAssignment(null);
    setCancellationReason("");
    setCancellationError("");
  }

  async function handleCancellation(event) {
    event.preventDefault();
    setCancellationError("");

    if (!cancellationAssignment) return;

    const parsed = cancelTrainerAssignmentSchema.safeParse({
      cancellationReason: cancellationReason.trim() || null
    });

    if (!parsed.success) {
      setCancellationError(
        parsed.error.issues[0]?.message || "Enter a valid cancellation reason."
      );
      return;
    }

    const succeeded = await runAction(
      cancelMutation,
      {
        assignmentId: getAssignmentId(cancellationAssignment),
        cancellationReason: parsed.data.cancellationReason
      },
      "Trainer assignment cancelled."
    );

    if (succeeded) {
      setCancellationAssignment(null);
      setCancellationReason("");
      setCancellationError("");
    }
  }

  function handleStatusChange(value) {
    setStatusFilter(value);
    setPage(1);
  }

  if (!organizationId) {
    return (
      <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Training delivery"
          title="Trainer assignments"
          description="Review assigned trainers and manage training engagements."
        />

        <Card className="flex flex-col items-center px-5 py-14 text-center">
          <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
            <GraduationCap size={23} aria-hidden="true" />
          </span>

          <h2 className="text-foreground mt-4 font-semibold">
            No organization selected
          </h2>

          <p className="text-muted-foreground mt-1 max-w-md text-sm leading-6">
            Select an organization to view its trainer assignments.
          </p>
        </Card>
      </div>
    );
  }

  if (membershipLoading) {
    return (
      <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Training delivery"
          title="Trainer assignments"
          description="Review assigned trainers and manage training engagements."
        />

        <Card className="p-5">
          <div className="flex items-center gap-3" role="status">
            <span className="bg-primary size-2 animate-pulse rounded-full" />
            <p className="text-muted-foreground text-sm">
              Checking organization access…
            </p>
          </div>
        </Card>
      </div>
    );
  }

  if (role !== "admin") {
    return (
      <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Training delivery"
          title="Trainer assignments"
          description="Manage trainer assignments for your organization."
        />

        <Card className="flex flex-col items-center px-5 py-14 text-center">
          <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
            <Users size={22} aria-hidden="true" />
          </span>

          <h2 className="text-foreground mt-4 font-semibold">
            Access unavailable
          </h2>

          <p className="text-muted-foreground mt-1 max-w-md text-sm leading-6">
            Your current organization role does not have permission to manage
            trainer assignments. Contact your organization administrator if you
            need access.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Training delivery"
        title="Trainer assignments"
        description="Manage trainer engagements from assignment through completion. Track schedules, review progress and handle cancellations."
        help={{
          title: "Manage a trainer engagement",
          content:
            "Assignments begin after a trainer is selected for a requirement. Start an assignment when delivery begins, review its schedule and progress, then mark it complete. You can cancel active work with a recorded reason."
        }}
        actions={
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => navigate("/workspace/matching")}
          >
            <Search size={15} aria-hidden="true" />
            Find trainers
          </Button>
        }
      />

      {!assignmentsQuery.isError ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-foreground text-base font-semibold">
                Assignment overview
              </h2>
              <p className="text-muted-foreground mt-1 text-xs">
                Status breakdown for the currently loaded page.
              </p>
            </div>

            <span className="text-muted-foreground text-xs font-medium">
              {pagination?.total ?? assignments.length} total assignments
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AssignmentSummary
              label="Loaded"
              count={pageSummary.total}
              description="On this page"
            />
            <AssignmentSummary
              label="Assigned"
              count={pageSummary.assigned}
              description="Awaiting start"
            />
            <AssignmentSummary
              label="In progress"
              count={pageSummary.inProgress}
              description="Currently active"
            />
            <AssignmentSummary
              label="Completed"
              count={pageSummary.completed}
              description="Finished training"
            />
          </div>
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-foreground text-base font-semibold">
              Assignment register
            </h2>
            <p className="text-muted-foreground mt-1 text-xs">
              Review trainers, requirements, schedules and engagement status.
            </p>
          </div>
        </div>

        <DataToolbar
          searchId="assignment-search"
          searchLabel="Search trainer assignments"
          searchPlaceholder="Trainer name, email or requirement..."
          searchValue={searchQuery}
          onSearchChange={(value) => {
            setSearchQuery(value.slice(0, 120));
            setPage(1);
          }}
          filters={
            <DataToolbarSelect
              id="assignment-status-filter"
              label="Filter trainer assignments by status"
              visibleLabel="Status"
              value={statusFilter}
              onChange={(event) => handleStatusChange(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </DataToolbarSelect>
          }
          resultCount={assignments.length}
          totalCount={pagination?.total ?? assignments.length}
          resultLabel="assignments"
          isBusy={assignmentsQuery.isFetching}
          hasActiveFilters={Boolean(statusFilter || searchQuery.trim())}
          onClearFilters={() => {
            setSearchQuery("");
            handleStatusChange("");
          }}
          view={viewMode}
          onViewChange={setViewMode}
          viewLabel="Assignment register layout"
        />

        <div className="min-w-0 space-y-3">
          {assignmentsQuery.isFetching && !assignmentsQuery.isLoading ? (
            <div
              role="status"
              className="border-border text-muted-foreground border-b px-5 py-2.5 text-xs"
            >
              Updating assignment register…
            </div>
          ) : null}

          {assignmentsQuery.isLoading ? (
            <div
              className={
                viewMode === "grid"
                  ? "grid gap-4 p-4 sm:grid-cols-2"
                  : "divide-border divide-y"
              }
              role="status"
              aria-live="polite"
            >
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className={
                    viewMode === "grid"
                      ? "border-border min-h-64 animate-pulse rounded-xl border p-5"
                      : "flex items-start gap-3 px-4 py-5 sm:px-5 lg:px-6"
                  }
                >
                  <div className="bg-muted flex size-10 shrink-0 animate-pulse rounded-xl" />
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="bg-muted h-3 w-24 animate-pulse rounded" />
                    <div className="bg-muted h-4 w-2/5 animate-pulse rounded" />
                    <div className="bg-muted h-3 w-3/5 animate-pulse rounded" />
                    <div className="bg-muted h-3 w-1/2 animate-pulse rounded" />
                  </div>
                </div>
              ))}

              <span className="sr-only">Loading trainer assignments…</span>
            </div>
          ) : null}

          {assignmentsQuery.isError ? (
            <div className="px-5 py-12 text-center" role="alert">
              <span className="bg-destructive/10 text-destructive mx-auto flex size-11 items-center justify-center rounded-xl">
                <GraduationCap size={21} aria-hidden="true" />
              </span>

              <h3 className="text-foreground mt-4 text-sm font-semibold">
                Unable to load assignments
              </h3>

              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-6">
                {assignmentsQuery.error?.message ||
                  "Trainer assignments could not be loaded."}
              </p>

              <Button
                size="sm"
                variant="outline"
                className="mt-4"
                onClick={() => assignmentsQuery.refetch()}
                disabled={assignmentsQuery.isFetching}
              >
                {assignmentsQuery.isFetching ? "Retrying…" : "Try again"}
              </Button>
            </div>
          ) : null}

          {!assignmentsQuery.isLoading &&
          !assignmentsQuery.isError &&
          assignments.length === 0 ? (
            <AssignmentEmptyState
              statusFilter={statusFilter}
              search={searchQuery}
              onClearFilter={() => {
                setSearchQuery("");
                handleStatusChange("");
              }}
              onFindTrainers={() => navigate("/workspace/matching")}
            />
          ) : null}

          {!assignmentsQuery.isLoading &&
          !assignmentsQuery.isError &&
          assignments.length > 0 ? (
            viewMode === "list" ? (
              <DataTable
                caption="Trainer assignments"
                minWidth="76rem"
                rows={assignments}
                getRowKey={(assignment) => getAssignmentId(assignment)}
                columns={[
                  {
                    key: "requirement",
                    label: "Training requirement",
                    rowHeader: true,
                    cellClassName: "min-w-60",
                    render: (assignment) => (
                      <div className="max-w-sm min-w-0 space-y-1">
                        <p className="font-semibold">
                          {assignment.requirement?.title ||
                            "Training requirement"}
                        </p>
                        <p className="text-muted-foreground line-clamp-2 text-xs font-normal">
                          {assignment.requirement?.description ||
                            "No additional description provided."}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "trainer",
                    label: "Assigned trainer",
                    cellClassName: "min-w-48",
                    render: (assignment) => (
                      <div className="min-w-0 space-y-1">
                        <MemberIdentity
                          member={assignment.trainer}
                          fallback={
                            getTrainerName(assignment.trainer) ||
                            "Trainer information unavailable"
                          }
                        />
                        {assignment.trainer?.email ? (
                          <p className="text-muted-foreground text-xs">
                            {assignment.trainer.email}
                          </p>
                        ) : null}
                      </div>
                    )
                  },
                  {
                    key: "status",
                    label: "Status",
                    render: (assignment) => {
                      const status = getStatusPresentation(assignment.status);
                      return <Badge tone={status.tone}>{status.label}</Badge>;
                    }
                  },
                  {
                    key: "schedule",
                    label: "Schedule",
                    cellClassName: "min-w-40",
                    render: (assignment) => (
                      <div className="space-y-1 text-xs">
                        <p>Starts {formatDate(assignment.startDate)}</p>
                        <p className="text-muted-foreground">
                          Ends {formatDate(assignment.endDate)}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "assignedAt",
                    label: "Assigned",
                    render: (assignment) => formatDate(assignment.assignedAt)
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "15rem",
                    actionMenu: false,
                    render: (assignment) => {
                      const assignmentId = getAssignmentId(assignment);
                      return (
                        <AssignmentActions
                          assignment={assignment}
                          onStart={handleStart}
                          onComplete={handleComplete}
                          onRequestCancellation={openCancellationPanel}
                          isStarting={
                            startMutation.isPending &&
                            startMutation.variables?.assignmentId ===
                              assignmentId
                          }
                          isCompleting={
                            completeMutation.isPending &&
                            completeMutation.variables?.assignmentId ===
                              assignmentId
                          }
                          isCancelling={
                            cancelMutation.isPending &&
                            cancelMutation.variables?.assignmentId ===
                              assignmentId
                          }
                        />
                      );
                    }
                  }
                ]}
              />
            ) : (
              <div className="collection-grid grid" aria-live="polite">
                {assignments.map((assignment) => {
                  const assignmentId = getAssignmentId(assignment);

                  return (
                    <AssignmentItem
                      key={assignmentId}
                      assignment={assignment}
                      viewMode="grid"
                      onStart={handleStart}
                      onComplete={handleComplete}
                      onRequestCancellation={openCancellationPanel}
                      isStarting={
                        startMutation.isPending &&
                        startMutation.variables?.assignmentId === assignmentId
                      }
                      isCompleting={
                        completeMutation.isPending &&
                        completeMutation.variables?.assignmentId ===
                          assignmentId
                      }
                      isCancelling={
                        cancelMutation.isPending &&
                        cancelMutation.variables?.assignmentId === assignmentId
                      }
                    />
                  );
                })}
              </div>
            )
          ) : null}
        </div>
      </section>

      {pagination && pagination.totalPages > 1 ? (
        <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-foreground text-sm font-medium">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {pagination.total} assignments in this organization
            </p>
          </div>

          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1 || assignmentsQuery.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={
                page >= pagination.totalPages || assignmentsQuery.isFetching
              }
              onClick={() =>
                setPage((current) =>
                  Math.min(pagination.totalPages, current + 1)
                )
              }
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}

      <ResponsivePanel
        open={Boolean(cancellationAssignment)}
        onOpenChange={(open) => {
          if (!open) closeCancellationPanel();
        }}
        title="Cancel trainer assignment"
        description={
          cancellationAssignment?.requirement?.title
            ? `Cancel the assignment for "${cancellationAssignment.requirement.title}". This action changes the assignment lifecycle and may release trainer capacity.`
            : "Review this assignment cancellation before confirming."
        }
        busy={cancelMutation.isPending}
        protectChanges
        size="lg"
      >
        <form onSubmit={handleCancellation} className="space-y-6">
          <div className="border-border flex items-start gap-3 border-b pb-5">
            <span className="bg-destructive/10 text-destructive flex size-10 shrink-0 items-center justify-center rounded-xl">
              <GraduationCap size={19} aria-hidden="true" />
            </span>

            <div className="min-w-0">
              <h2 className="text-foreground font-semibold">
                Assignment cancellation
              </h2>
              <p className="text-muted-foreground mt-1 text-sm leading-5">
                Review the engagement details before confirming this action.
              </p>
            </div>
          </div>

          <div className="border-border bg-muted/30 rounded-xl border p-4">
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Assigned trainer
            </p>

            <div className="mt-2 text-sm">
              <MemberIdentity
                member={cancellationAssignment?.trainer}
                fallback={
                  getTrainerName(cancellationAssignment?.trainer) ||
                  "Trainer information unavailable"
                }
              />
            </div>

            <div className="border-border my-3 border-t" />

            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Training requirement
            </p>

            <p className="text-foreground mt-1 text-sm font-semibold">
              {cancellationAssignment?.requirement?.title ||
                "Training requirement"}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <DateDetail
                icon={CalendarDays}
                label="Start date"
                value={cancellationAssignment?.startDate}
              />
              <DateDetail
                icon={Clock3}
                label="End date"
                value={cancellationAssignment?.endDate}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="assignment-cancellation-reason"
              className="text-foreground block text-sm font-medium"
            >
              Cancellation reason{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </label>

            <textarea
              id="assignment-cancellation-reason"
              rows={5}
              maxLength={1000}
              value={cancellationReason}
              onChange={(event) => {
                setCancellationReason(event.target.value);
                setCancellationError("");
              }}
              placeholder="Explain why this assignment is being cancelled..."
              disabled={cancelMutation.isPending}
              className={`${inputClassName} resize-y leading-6`}
            />

            <div className="flex items-center justify-between gap-3">
              {cancellationError ? (
                <p role="alert" className="text-destructive text-xs">
                  {cancellationError}
                </p>
              ) : (
                <p className="text-muted-foreground text-xs">
                  Add context to keep the assignment history clear.
                </p>
              )}

              <p className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {cancellationReason.length}/1000
              </p>
            </div>
          </div>

          <div className="border-border rounded-lg border p-3">
            <p className="text-foreground text-sm font-medium">
              Before you continue
            </p>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Cancellation is a lifecycle action. Confirm only when the
              organization has decided not to proceed with this assignment.
            </p>
          </div>

          <div className="border-border flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={cancelMutation.isPending}
              onClick={closeCancellationPanel}
            >
              Keep assignment
            </Button>

            <Button
              type="submit"
              variant="danger"
              disabled={cancelMutation.isPending}
            >
              {cancelMutation.isPending
                ? "Cancelling…"
                : "Confirm cancellation"}
            </Button>
          </div>
        </form>
      </ResponsivePanel>
    </div>
  );
}

export default TrainerAssignmentsPage;
