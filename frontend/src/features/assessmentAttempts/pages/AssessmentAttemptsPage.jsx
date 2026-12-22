import { useMemo, useState } from "react";

import {
  OrganizationMemberPicker,
  MemberIdentity
} from "@/components/shared/MemberIdentity.jsx";
import {
  AlertCircle,
  CheckCircle2,
  CheckCheck,
  ClipboardCheck,
  Clock3,
  RefreshCw,
  Send
} from "@/components/ui/icons.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourses } from "@/features/courses/hooks/useCourses.js";

import {
  useAssessmentAttempts,
  useAssessmentAttempt
} from "@/features/assessmentAttempts/hooks/useAssessmentAttempts.js";
import { assessmentAttemptObjectIdSchema } from "@/features/assessmentAttempts/schemas/assessmentAttempt.schema.js";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "in_progress", label: "In progress" },
  { value: "submitted", label: "Submitted" },
  { value: "evaluated", label: "Evaluated" },
  { value: "expired", label: "Expired" }
];

/**
 * Converts API errors into a readable message for the page.
 */
function getErrorMessage(error) {
  return (
    error?.response?.data?.message ??
    error?.message ??
    "Unable to load assessment attempts."
  );
}

/**
 * Formats API date values consistently across attempt records.
 */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Returns the semantic badge tone for an attempt status.
 */
function getStatusTone(status) {
  switch (status) {
    case "evaluated":
      return "success";
    case "expired":
      return "danger";
    case "submitted":
      return "warning";
    default:
      return "neutral";
  }
}

/**
 * Converts API status values into readable labels.
 */
function formatStatus(status) {
  if (!status) return "Unknown";

  return status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Displays status using both its label and a consistent visual cue. */
function AttemptStatusBadge({ status }) {
  const presentation = {
    evaluated: { Icon: CheckCheck },
    submitted: { Icon: Send },
    in_progress: { Icon: Clock3 },
    expired: { Icon: AlertCircle }
  }[status] ?? { Icon: AlertCircle };
  const { Icon } = presentation;

  return (
    <Badge
      tone={getStatusTone(status)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon size={13} aria-hidden="true" />
      {formatStatus(status)}
    </Badge>
  );
}

/**
 * Shared section heading used to keep the page visually consistent.
 */
function SectionHeading({ title, description, action }) {
  return (
    <div className="section-heading flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="text-muted-foreground mt-1 text-sm">{description}</p>
        )}
      </div>

      {action}
    </div>
  );
}

/**
 * Displays a compact metadata value with a consistent label.
 */
function MetadataItem({ label, value, className = "" }) {
  return (
    <div className={className}>
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="mt-1 text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

/**
 * Displays assessment attempt history and the sanitised attempt detail
 * response permitted by the backend.
 *
 * Access remains role-scoped:
 * - Trainees can view their own attempts.
 * - Trainers must filter by a course or assessment.
 * - Organisation administrators can browse organisation-wide history.
 */
export function AssessmentAttemptsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const { role, isPending: membershipLoading } =
    useCurrentOrganizationMembership();

  if (membershipLoading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <div className="bg-muted h-7 w-48 animate-pulse rounded-md" />
          <div className="bg-muted h-4 w-72 max-w-full animate-pulse rounded-md" />
        </div>
        <Card className="space-y-4">
          <div className="bg-muted h-5 w-32 animate-pulse rounded-md" />
          <div className="bg-muted h-10 w-full animate-pulse rounded-lg" />
          <div className="bg-muted h-10 w-full animate-pulse rounded-lg" />
        </Card>
      </div>
    );
  }

  return (
    <AssessmentAttemptsWorkspace
      key={`${organizationId ?? "none"}:${role ?? "none"}`}
      organizationId={organizationId}
      role={role}
    />
  );
}

function AssessmentAttemptsWorkspace({ organizationId, role }) {
  const isTrainee = role === "trainee";
  const isTrainer = role === "trainer";
  const isAdmin = role === "admin";

  const [courseId, setCourseId] = useState("");
  const [assessmentId, setAssessmentId] = useState("");
  const [traineeId, setTraineeId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedAttemptId, setSelectedAttemptId] = useState("");
  const [view, setView] = useCollectionViewMode("assessment-attempts");

  const canBrowseCourses = isTrainer || isAdmin;

  const coursesQuery = useCourses({
    organizationId,
    page: 1,
    limit: 100,
    sortBy: "createdAt",
    sortOrder: "desc",
    enabled: Boolean(organizationId && canBrowseCourses)
  });

  const trimmedAssessmentId = assessmentId.trim();
  const hasValidAssessmentId =
    assessmentAttemptObjectIdSchema.safeParse(trimmedAssessmentId).success;
  const hasInvalidAssessmentId = Boolean(assessmentId && !hasValidAssessmentId);

  // Trainers need a valid assessment ID or an authorised course scope.
  const hasTrainerScope = Boolean(courseId || hasValidAssessmentId);
  const hasActiveFilters = Boolean(
    courseId || assessmentId || traineeId || status
  );

  const canLoadHistory =
    Boolean(organizationId) &&
    !hasInvalidAssessmentId &&
    (isTrainee || isAdmin || (isTrainer && hasTrainerScope));

  const historyQuery = useAssessmentAttempts({
    organizationId,
    courseId: courseId || undefined,
    assessmentId: hasValidAssessmentId ? trimmedAssessmentId : undefined,
    traineeId: isAdmin ? traineeId.trim() || undefined : undefined,
    status: status || undefined,
    page,
    limit: PAGE_SIZE,
    sortBy: "createdAt",
    sortOrder: "desc",
    enabled: canLoadHistory
  });

  const detailQuery = useAssessmentAttempt({
    organizationId,
    attemptId: selectedAttemptId,
    enabled: Boolean(organizationId && selectedAttemptId)
  });

  const attempts = useMemo(
    () => historyQuery.data?.items ?? historyQuery.data?.data ?? [],
    [historyQuery.data]
  );

  const pagination = historyQuery.data?.pagination ??
    historyQuery.data?.meta ?? {
      page,
      totalPages: 1,
      total: attempts.length
    };

  const courses = coursesQuery.data?.items ?? [];

  const currentPage = pagination.page ?? page;
  const totalPages = Math.max(1, pagination.totalPages ?? 1);
  const totalRecords = pagination.total ?? attempts.length;

  /**
   * Resets pagination and closes the selected detail panel when filters
   * change, preventing a stale attempt from remaining selected.
   */
  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
    setSelectedAttemptId("");
  }

  function clearFilters() {
    setCourseId("");
    setAssessmentId("");
    setTraineeId("");
    setStatus("");
    setPage(1);
    setSelectedAttemptId("");
  }

  if (!organizationId) {
    return (
      <Card className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div className="bg-muted mb-4 flex size-12 items-center justify-center rounded-xl">
          <span className="text-xl" aria-hidden="true">
            —
          </span>
        </div>
        <h2 className="font-semibold">No organisation selected</h2>
        <p className="text-muted-foreground mt-1 max-w-sm text-sm">
          Select an organisation to access its assessment attempt history.
        </p>
      </Card>
    );
  }

  if (!isTrainee && !isTrainer && !isAdmin) {
    return (
      <Card className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <h2 className="font-semibold">Access unavailable</h2>
        <p className="text-muted-foreground mt-1 max-w-sm text-sm">
          Your organisation role does not have permission to view assessment
          attempt history.
        </p>
      </Card>
    );
  }

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Assessments"
        title="Attempt history"
        description={
          isTrainee
            ? "Track your assessment attempts, review submitted responses and follow your results."
            : "Explore assessment activity, review trainee submissions and inspect evaluation results within your authorised scope."
        }
        help={{
          title: "Finding an assessment attempt",
          content: isTrainer
            ? "Trainer history is limited to the courses you deliver. Choose a course or enter a valid 24-character assessment ID before the attempt list loads."
            : isTrainee
              ? "Your history contains only your own submissions. Open a record to review its saved responses and result."
              : "Use the filters to narrow activity by course, learner, assessment ID, or status. Open a record to inspect its submitted responses."
        }}
      />

      <DataToolbar
        searchId="attempt-assessment-search"
        searchLabel="Search by assessment ID"
        searchPlaceholder="Enter assessment ID"
        searchValue={assessmentId}
        searchMaxLength={24}
        onSearchChange={(value) => updateFilter(setAssessmentId, value)}
        resultCount={canLoadHistory ? attempts.length : undefined}
        totalCount={canLoadHistory ? totalRecords : undefined}
        resultLabel="attempts"
        view={canLoadHistory ? view : undefined}
        onViewChange={canLoadHistory ? setView : undefined}
        viewLabel="Attempt history layout"
        isBusy={historyQuery.isFetching}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        actions={
          canLoadHistory && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => historyQuery.refetch()}
              disabled={historyQuery.isFetching}
            >
              <RefreshCw
                size={15}
                className={
                  historyQuery.isFetching
                    ? "animate-spin motion-reduce:animate-none"
                    : ""
                }
                aria-hidden="true"
              />
              {historyQuery.isFetching ? "Refreshing…" : "Refresh"}
            </Button>
          )
        }
      >
        <div className="space-y-3">
          <div>
            <h2 className="text-foreground text-sm font-semibold">
              Refine attempt history
            </h2>
            <p className="text-muted-foreground mt-1 text-xs">
              Narrow results by course, learner, and attempt status.
            </p>
          </div>
          <div
            className={`assessment-attempt-filter-grid grid min-w-0 grid-cols-1 gap-3 ${
              isAdmin
                ? "sm:grid-cols-2 xl:grid-cols-3"
                : canBrowseCourses
                  ? "sm:grid-cols-2"
                  : "sm:grid-cols-1"
            }`}
          >
            {canBrowseCourses && (
              <DataToolbarSelect
                id="attempt-course-filter"
                label="Filter by course"
                visibleLabel="Course"
                value={courseId}
                disabled={coursesQuery.isPending || coursesQuery.isError}
                onChange={(event) =>
                  updateFilter(setCourseId, event.target.value)
                }
              >
                <option value="">
                  {coursesQuery.isPending
                    ? "Loading courses..."
                    : isTrainer
                      ? "Choose a course"
                      : "All accessible courses"}
                </option>
                {courses.map((course) => {
                  const id = course._id ?? course.id;
                  return (
                    <option key={id} value={id}>
                      {course.title ?? course.name ?? "Untitled course"}
                    </option>
                  );
                })}
              </DataToolbarSelect>
            )}
            {isAdmin && (
              <div className="data-toolbar-filter-field min-w-0 space-y-1.5">
                <span className="text-muted-foreground text-xs font-medium">
                  Trainee
                </span>
                <OrganizationMemberPicker
                  id="attempt-trainee-filter"
                  value={traineeId}
                  onChange={(value) => updateFilter(setTraineeId, value)}
                  placeholder="All trainees"
                  className="border-input bg-background text-foreground h-10 w-full min-w-0 rounded-xl border px-3 text-sm"
                />
              </div>
            )}
            <DataToolbarSelect
              id="attempt-status-filter"
              label="Filter by attempt status"
              visibleLabel="Status"
              value={status}
              onChange={(event) => updateFilter(setStatus, event.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </DataToolbarSelect>
          </div>
        </div>
        {hasInvalidAssessmentId ? (
          <p
            role="status"
            className="border-warning-border bg-warning-surface text-warning-foreground mt-3 rounded-lg border px-3 py-2 text-sm"
          >
            Enter a valid 24-character hexadecimal assessment ID. Results are
            paused while the ID is incomplete or invalid.
          </p>
        ) : null}
        {!hasInvalidAssessmentId && isTrainer && !hasTrainerScope ? (
          <p className="text-muted-foreground mt-3 text-sm">
            Choose a course or enter a complete assessment ID to load your
            authorised attempt history.
          </p>
        ) : null}
        {canBrowseCourses && coursesQuery.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="text-destructive text-sm">
              Unable to load courses. Retry to refresh the course filter.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => coursesQuery.refetch()}
            >
              Retry courses
            </Button>
          </div>
        ) : null}
      </DataToolbar>

      {/* Attempt history */}
      {canLoadHistory && (
        <div className="min-w-0 space-y-5">
          <SectionHeading
            title="Assessment attempts"
            description="Review submission activity and open an attempt to inspect its recorded responses."
          />

          {historyQuery.isError ? (
            <div className="border-destructive/30 bg-destructive/5 rounded-xl border px-5 py-8 text-center">
              <h3 className="font-medium">Unable to load attempt history</h3>
              <p role="alert" className="text-destructive mt-2 text-sm">
                {getErrorMessage(historyQuery.error)}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => historyQuery.refetch()}
                disabled={historyQuery.isFetching}
              >
                Try again
              </Button>
            </div>
          ) : historyQuery.isLoading ? (
            view === "list" ? (
              <TableSkeleton
                label="Loading attempt history"
                rows={5}
                columns={5}
              />
            ) : (
              <SectionSkeleton
                label="Loading attempt history"
                variant="attemptCards"
              />
            )
          ) : attempts.length === 0 ? (
            <div className="border-border flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center">
              <div className="bg-muted mb-4 flex size-12 items-center justify-center rounded-xl">
                <ClipboardCheck
                  size={22}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="sr-only" aria-hidden="true">
                  —
                </span>
              </div>
              <h3 className="font-semibold">
                {hasActiveFilters
                  ? "No attempts match these filters"
                  : "No assessment attempts yet"}
              </h3>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                {hasActiveFilters
                  ? "Try changing your search criteria or clearing the filters."
                  : "Assessment submissions will appear here once learners have started an attempt."}
              </p>
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : view === "list" ? (
            <DataTable
              caption="Assessment attempts"
              minWidth={isTrainee ? "64rem" : "78rem"}
              rows={attempts}
              getRowKey={(attempt) => attempt._id ?? attempt.id}
              columns={[
                {
                  key: "assessment",
                  label: "Assessment",
                  rowHeader: true,
                  cellClassName: "min-w-48",
                  render: (attempt) => (
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {attempt.assessment?.title ||
                          "Assessment name unavailable"}
                      </p>
                      <p className="text-muted-foreground text-xs font-normal">
                        Attempt {attempt.attemptNumber ?? "—"} · Version{" "}
                        {attempt.assessmentVersion ?? "—"}
                      </p>
                    </div>
                  )
                },
                ...(!isTrainee
                  ? [
                      {
                        key: "trainee",
                        label: "Trainee",
                        render: (attempt) => (
                          <MemberIdentity
                            member={attempt.trainee}
                            fallback="Trainee name unavailable"
                          />
                        )
                      }
                    ]
                  : []),
                {
                  key: "status",
                  label: "Status",
                  render: (attempt) => (
                    <AttemptStatusBadge status={attempt.status} />
                  )
                },
                {
                  key: "score",
                  label: "Result",
                  render: (attempt) => (
                    <div className="space-y-1 tabular-nums">
                      <p className="font-semibold">
                        {attempt.percentage != null
                          ? `${attempt.percentage}%`
                          : "Not graded"}
                      </p>
                      {attempt.score != null ? (
                        <p className="text-muted-foreground text-xs font-normal">
                          {attempt.score} / {attempt.totalMarks ?? "—"} marks
                        </p>
                      ) : null}
                    </div>
                  )
                },
                {
                  key: "submittedAt",
                  label: "Submitted",
                  render: (attempt) => formatDate(attempt.submittedAt)
                },
                {
                  key: "evaluatedAt",
                  label: "Evaluated",
                  render: (attempt) => formatDate(attempt.evaluatedAt)
                },
                {
                  key: "actions",
                  label: "Actions",
                  render: (attempt) => (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSelectedAttemptId(attempt._id ?? attempt.id)
                      }
                    >
                      View details
                    </Button>
                  )
                }
              ]}
            />
          ) : (
            <div
              className="collection-grid grid min-w-0"
              role="region"
              aria-label="Assessment attempt cards"
            >
              {attempts.map((attempt) => (
                <AttemptCard
                  key={attempt._id ?? attempt.id}
                  attempt={attempt}
                  isTrainee={isTrainee}
                  isSelected={selectedAttemptId === (attempt._id ?? attempt.id)}
                  onSelect={() =>
                    setSelectedAttemptId(attempt._id ?? attempt.id)
                  }
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!historyQuery.isError && attempts.length > 0 && totalPages > 1 ? (
            <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-muted-foreground text-sm">
                Page{" "}
                <span className="text-foreground font-medium">
                  {currentPage}
                </span>{" "}
                of{" "}
                <span className="text-foreground font-medium">
                  {totalPages}
                </span>
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || historyQuery.isFetching}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || historyQuery.isFetching}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Attempt detail panel */}
      {selectedAttemptId && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setSelectedAttemptId("");
          }}
          title="Attempt details"
          description="Review the assessment snapshot, result, and responses recorded for this attempt."
          busy={false}
          protectChanges={false}
          size="lg"
        >
          <div className="space-y-5">
            {detailQuery.isLoading ? (
              <Card className="space-y-4">
                <div className="bg-muted h-5 w-40 animate-pulse rounded-md" />
                <div className="grid gap-4 sm:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="space-y-2">
                      <div className="bg-muted h-3 w-16 animate-pulse rounded" />
                      <div className="bg-muted h-5 w-24 animate-pulse rounded" />
                    </div>
                  ))}
                </div>
                <div className="bg-muted h-28 animate-pulse rounded-xl" />
              </Card>
            ) : detailQuery.error ? (
              <Card className="space-y-3">
                <p role="alert" className="text-destructive text-sm">
                  {getErrorMessage(detailQuery.error)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => detailQuery.refetch()}
                  disabled={detailQuery.isFetching}
                >
                  Retry loading details
                </Button>
              </Card>
            ) : detailQuery.data ? (
              <AttemptDetail attempt={detailQuery.data} isTrainee={isTrainee} />
            ) : (
              <Card>
                <p className="text-muted-foreground text-sm">
                  No attempt details are available.
                </p>
              </Card>
            )}
          </div>
        </ResponsivePanel>
      )}
    </div>
  );
}

/**
 * Presents one attempt as a responsive, scannable history entry.
 */
function AttemptCard({ attempt, isTrainee, isSelected, onSelect }) {
  return (
    <article
      className={`rounded-xl border p-4 transition-colors ${
        isSelected
          ? "border-primary bg-primary/5"
          : "border-border hover:bg-muted/30"
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <AttemptStatusBadge status={attempt.status} />
            <Badge tone="neutral">Attempt {attempt.attemptNumber ?? "—"}</Badge>
            <Badge tone="neutral">
              Version {attempt.assessmentVersion ?? "—"}
            </Badge>
          </div>

          <div className="min-w-0 space-y-1">
            <h3 className="leading-snug font-semibold">
              {attempt.assessment?.title || "Assessment name unavailable"}
            </h3>

            {!isTrainee && (
              <p className="text-muted-foreground flex min-w-0 items-center gap-2 text-sm">
                <MemberIdentity
                  member={attempt.trainee}
                  fallback="Trainee name unavailable"
                />
              </p>
            )}
          </div>

          <div className="grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
            <MetadataItem
              label="Started"
              value={formatDate(attempt.startedAt)}
            />
            <MetadataItem
              label="Submitted"
              value={formatDate(attempt.submittedAt)}
            />
            <MetadataItem
              label="Evaluated"
              value={formatDate(attempt.evaluatedAt)}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t pt-3 sm:min-w-32 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
          <div className="sm:text-right">
            {attempt.percentage != null ? (
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {attempt.percentage}%
              </p>
            ) : (
              <p className="text-muted-foreground text-sm">Not graded</p>
            )}

            {attempt.score != null && (
              <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
                {attempt.score} / {attempt.totalMarks ?? "—"} marks
              </p>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant={isSelected ? "secondary" : "outline"}
            onClick={onSelect}
          >
            View details
          </Button>
        </div>
      </div>
    </article>
  );
}

/**
 * Renders the sanitised assessment snapshot and the answers recorded
 * by the trainee, with server-authorized feedback for evaluated attempts.
 */
function AttemptDetail({ attempt, isTrainee }) {
  const snapshot = attempt.assessmentSnapshot;

  const answersByQuestionId = useMemo(
    () =>
      new Map(
        (attempt.answers ?? []).map((answer) => [
          answer.questionId,
          answer.selectedOptionId
        ])
      ),
    [attempt.answers]
  );

  if (!snapshot) {
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          The assessment snapshot is not available for this attempt.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Attempt summary */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Assessment
            </p>
            <h3 className="mt-1 text-lg font-semibold break-words">
              {snapshot.title || "Untitled assessment"}
            </h3>
            {snapshot.description ? (
              <p className="text-muted-foreground mt-2 text-sm leading-6">
                {snapshot.description}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">Attempt {attempt.attemptNumber ?? "—"}</Badge>
            <Badge tone="neutral">
              Version {attempt.assessmentVersion ?? "—"}
            </Badge>
          </div>
        </div>

        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2 xl:grid-cols-3">
          <MetadataItem
            label="Score"
            value={`${attempt.score ?? "—"} / ${attempt.totalMarks ?? "—"}`}
          />
          <MetadataItem
            label="Percentage"
            value={attempt.percentage == null ? "—" : `${attempt.percentage}%`}
          />
          <MetadataItem
            label="Status"
            value={<AttemptStatusBadge status={attempt.status} />}
          />
          {!isTrainee ? (
            <MetadataItem
              label="Trainee"
              value={
                <MemberIdentity
                  member={attempt.trainee}
                  fallback="Trainee name unavailable"
                />
              }
            />
          ) : null}
          <MetadataItem label="Started" value={formatDate(attempt.startedAt)} />
          <MetadataItem
            label="Submitted"
            value={formatDate(attempt.submittedAt)}
          />
          <MetadataItem
            label="Evaluated"
            value={formatDate(attempt.evaluatedAt)}
          />
        </div>
      </Card>

      {/* Recorded responses */}
      <div className="space-y-3">
        <div>
          <h3 className="font-semibold">Recorded responses</h3>
          <p className="text-muted-foreground mt-1 text-sm">
            These are the responses stored for this attempt.
          </p>
        </div>

        {(snapshot.questions ?? []).length === 0 ? (
          <Card>
            <p className="text-muted-foreground text-sm">
              No question details are available in this assessment snapshot.
            </p>
          </Card>
        ) : (
          snapshot.questions.map((question, index) => {
            const feedback =
              attempt.status === "evaluated" && attempt.review?.available
                ? attempt.review.questions?.find(
                    (item) => item.questionId === question.questionId
                  )
                : null;
            const selectedOptionId = answersByQuestionId.get(
              question.questionId
            );

            const selectedOption = question.options?.find(
              (option) => option.optionId === selectedOptionId
            );

            return (
              <article
                key={question.questionId}
                className="border-border bg-card rounded-xl border p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 gap-3">
                    <span className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
                      {index + 1}
                    </span>

                    <h4 className="min-w-0 pt-1 text-sm leading-relaxed font-medium break-words">
                      {question.questionText}
                    </h4>
                  </div>

                  <Badge tone="neutral">{question.marks ?? "—"} marks</Badge>
                </div>

                <div className="bg-muted/50 mt-4 rounded-lg p-3 sm:ml-10">
                  <p className="text-muted-foreground text-xs font-medium">
                    RECORDED ANSWER
                  </p>
                  <p className="mt-1 text-sm leading-relaxed break-words">
                    {selectedOption?.text ?? "Unanswered"}
                  </p>
                </div>
                {feedback && (
                  <div className="mt-3 space-y-3 sm:ml-10">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          feedback.isCorrect === true
                            ? "success"
                            : feedback.isCorrect === false
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {feedback.isCorrect === true
                          ? "Correct"
                          : feedback.isCorrect === false
                            ? selectedOptionId
                              ? "Incorrect"
                              : "Unanswered"
                            : "Feedback unavailable"}
                      </Badge>
                      {feedback.marksAwarded != null && (
                        <span className="text-muted-foreground text-xs">
                          {feedback.marksAwarded} / {feedback.maxMarks} marks
                          awarded
                        </span>
                      )}
                    </div>
                    <div className="bg-primary/5 rounded-lg border p-3">
                      <p className="text-muted-foreground text-xs font-medium">
                        Correct answer
                      </p>
                      <p className="mt-1 text-sm break-words">
                        {feedback.correctOptionText ??
                          "The answer key was not recorded in this historical attempt."}
                      </p>
                    </div>
                    {feedback.explanation && (
                      <div>
                        <p className="text-muted-foreground text-xs font-medium">
                          Explanation
                        </p>
                        <p className="mt-1 text-sm leading-6 break-words whitespace-pre-wrap">
                          {feedback.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <div className="border-border bg-muted/40 rounded-lg border px-4 py-3">
        <p className="text-muted-foreground text-xs leading-relaxed">
          {attempt.status === "evaluated"
            ? attempt.review?.available
              ? "Feedback uses the assessment version captured when this attempt began."
              : "Detailed feedback was not recorded for this historical attempt. Your recorded answers and result are shown above."
            : "Answer feedback becomes available after this attempt has been evaluated."}
        </p>
      </div>
    </div>
  );
}
