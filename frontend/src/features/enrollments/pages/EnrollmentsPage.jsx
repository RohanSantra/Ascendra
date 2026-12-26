import {
  OrganizationMemberPicker,
  MemberIdentity
} from "@/components/shared/MemberIdentity.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useMemo, useState } from "react";

import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  GraduationCap,
  RefreshCw,
  UserRound,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useEnrollmentCourses } from "@/features/enrollments/hooks/useEnrollmentCourses.js";
import { CourseAdmissionManager } from "@/features/enrollments/components/CourseAdmissionManager.jsx";

import {
  useEnrollments,
  useCreateEnrollment,
  useUpdateEnrollmentStatus
} from "@/features/enrollments/hooks/useEnrollments.js";

import {
  ENROLLMENT_STATUSES,
  createEnrollmentSchema
} from "@/features/enrollments/schemas/enrollment.schema.js";

/* -------------------------------------------------------------------------- */
/* Shared styles and utilities                                                 */
/* -------------------------------------------------------------------------- */

const fieldClassName =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

const labelClassName = "mb-1.5 block text-sm font-medium text-foreground";

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric"
});

/** Converts API and validation errors into a user-readable message. */
function getErrorMessage(error) {
  return (
    error?.response?.data?.message ??
    error?.message ??
    "Something went wrong. Please try again."
  );
}

/** Formats lifecycle timestamps without assuming they are valid. */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return dateFormatter.format(date);
}

/** Converts enum values into readable labels. */
function formatStatus(value = "") {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/** Returns a semantic badge tone for an enrollment status. */
function getStatusTone(status) {
  if (status === "completed") return "success";

  if (status === "in_progress") return "warning";

  if (status === "withdrawn" || status === "cancelled") {
    return "danger";
  }

  return "neutral";
}

/** Renders a stable icon for an enrollment lifecycle status. */
function EnrollmentStatusIcon({ status }) {
  switch (status) {
    case "completed":
      return <CheckCircle2 className="size-3" aria-hidden="true" />;
    case "in_progress":
      return <Clock3 className="size-3" aria-hidden="true" />;
    case "withdrawn":
    case "cancelled":
      return <XCircle className="size-3" aria-hidden="true" />;
    default:
      return <BookOpen className="size-3" aria-hidden="true" />;
  }
}

/**
 * Resolves a populated or unpopulated course reference.
 * The enrollment API may return either representation.
 */
function getCourseReference(course) {
  if (course && typeof course === "object") {
    return {
      id: course.id ?? course._id ?? "",
      title: course.title ?? "Course title unavailable"
    };
  }

  return {
    id: course ?? "",
    title: "Course title unavailable"
  };
}

/* -------------------------------------------------------------------------- */
/* Reusable UI components                                                      */
/* -------------------------------------------------------------------------- */

function SectionHeading({ title, description, action }) {
  return (
    <div className="section-heading flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-foreground text-sm font-semibold tracking-tight">
          {title}
        </h2>

        {description && (
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

function EnrollmentStatusBadge({ status }) {
  return (
    <Badge tone={getStatusTone(status)}>
      <span className="inline-flex items-center gap-1.5">
        <EnrollmentStatusIcon status={status} />
        {formatStatus(status)}
      </span>
    </Badge>
  );
}

function EnrollmentStat({ label, value, icon: Icon }) {
  return (
    <div className="border-border bg-card flex min-w-0 items-center gap-3 rounded-xl border p-3 sm:p-4">
      <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" />
      </div>

      <div className="min-w-0">
        <p className="text-xl leading-none font-semibold tabular-nums">
          {value}
        </p>
        <p className="text-muted-foreground mt-1 truncate text-xs sm:text-xs">
          {label}
        </p>
      </div>
    </div>
  );
}

function EnrollmentSummary({ enrollments, isTrainee }) {
  const summary = useMemo(() => {
    return {
      total: enrollments.length,
      active: enrollments.filter((item) => item.status === "in_progress")
        .length,
      completed: enrollments.filter((item) => item.status === "completed")
        .length,
      pending: enrollments.filter((item) => item.status === "enrolled").length
    };
  }, [enrollments]);

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <EnrollmentStat
        label="Current page"
        value={summary.total}
        icon={BookOpen}
      />

      <EnrollmentStat
        label="In progress"
        value={summary.active}
        icon={Clock3}
      />

      <EnrollmentStat
        label="Completed"
        value={summary.completed}
        icon={CheckCircle2}
      />

      <EnrollmentStat
        label={isTrainee ? "Not started" : "Awaiting start"}
        value={summary.pending}
        icon={GraduationCap}
      />
    </div>
  );
}

function EnrollmentEmptyState({ isTrainee, hasFilters }) {
  return (
    <div className="border-border bg-muted/10 rounded-xl border border-dashed px-5 py-12 text-center">
      <div className="border-border bg-background mx-auto flex size-12 items-center justify-center rounded-2xl border shadow-sm">
        <BookOpen className="text-muted-foreground size-5" />
      </div>

      <h3 className="text-foreground mt-4 text-sm font-semibold">
        {hasFilters ? "No matching enrollments" : "No enrollments yet"}
      </h3>

      <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-xs leading-5">
        {hasFilters
          ? "Try changing the selected course or status to see other enrollment records."
          : isTrainee
            ? "Your course enrollments will appear here once you join a course."
            : "Enrollment records will appear here when trainees join courses in your organization."}
      </p>
    </div>
  );
}

function EnrollmentLoadingState({ view }) {
  return view === "list" ? (
    <TableSkeleton label="Loading enrollments" rows={5} columns={5} />
  ) : (
    <SectionSkeleton label="Loading enrollments" variant="enrollmentCards" />
  );
}

function ErrorMessage({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="border-destructive/25 bg-destructive/5 flex flex-col gap-3 rounded-xl border px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertCircle className="text-destructive mt-0.5 size-4 shrink-0" />

        <p className="text-destructive text-sm leading-5">{message}</p>
      </div>

      {onRetry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 self-start sm:self-center"
          onClick={onRetry}
        >
          <RefreshCw className="mr-2 size-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Enrollment lifecycle                                                        */
/* -------------------------------------------------------------------------- */

function EnrollmentLifecycle({ enrollment }) {
  const milestones = [
    {
      label: "Enrolled",
      date: enrollment.enrolledAt,
      active: true
    },
    {
      label: "Started",
      date: enrollment.startedAt,
      active: Boolean(enrollment.startedAt)
    },
    {
      label: "Completed",
      date: enrollment.completedAt,
      active: Boolean(enrollment.completedAt)
    },
    {
      label: "Withdrawn",
      date: enrollment.withdrawnAt,
      active: Boolean(enrollment.withdrawnAt)
    },
    {
      label: "Cancelled",
      date: enrollment.cancelledAt,
      active: Boolean(enrollment.cancelledAt)
    }
  ].filter((item) => item.active);

  return (
    <div className="flex flex-wrap gap-x-5 gap-y-3">
      {milestones.map((item) => (
        <div key={item.label} className="flex min-w-0 items-start gap-2">
          <span className="bg-primary mt-1.5 size-1.5 shrink-0 rounded-full" />

          <div className="min-w-0">
            <p className="text-foreground text-xs font-medium">{item.label}</p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {formatDate(item.date)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Enrollment record                                                           */
/* -------------------------------------------------------------------------- */

function EnrollmentRecord({
  enrollment,
  role,
  courseLabel,
  actions,
  isMutating,
  isUpdatingEnrollment,
  onStatusChange
}) {
  const isAdmin = role === "admin";

  return (
    <article className="group border-border bg-card hover:border-primary/30 min-w-0 overflow-hidden rounded-xl border transition-colors">
      <div className="space-y-4 p-4 sm:p-5">
        {/* Enrollment identity */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
              <BookOpen className="size-4" />
            </div>

            <div className="min-w-0">
              <h3 className="text-foreground text-sm leading-5 font-semibold break-words">
                {courseLabel}
              </h3>

              {isAdmin && (
                <div className="text-muted-foreground mt-1 flex min-w-0 items-center gap-1.5 text-xs">
                  <UserRound className="size-3.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    <MemberIdentity
                      member={enrollment.trainee}
                      fallback="Trainee name unavailable"
                    />
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center sm:pt-0.5">
            <EnrollmentStatusBadge status={enrollment.status} />
          </div>
        </div>

        {/* Lifecycle information */}
        <div className="border-border/70 bg-muted/20 rounded-lg border px-3 py-3 sm:px-4">
          <div className="mb-3 flex items-center gap-2">
            <CalendarDays className="text-muted-foreground size-3.5" />
            <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Enrollment timeline
            </span>
          </div>

          <EnrollmentLifecycle enrollment={enrollment} />
        </div>

        {/* Available actions */}
        {actions.length > 0 && (
          <div className="border-border flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground text-xs">Available actions</p>

            <div className="flex flex-wrap gap-2">
              {actions.map((action) => {
                const isCurrentAction =
                  isUpdatingEnrollment && action.status === undefined;

                return (
                  <Button
                    key={action.status}
                    type="button"
                    size="sm"
                    variant={action.danger ? "danger" : "outline"}
                    className="min-h-10"
                    disabled={isMutating}
                    onClick={() => onStatusChange(action.status)}
                  >
                    {isUpdatingEnrollment && isCurrentAction
                      ? "Updating…"
                      : action.label}
                  </Button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Main page                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Organization-scoped enrollment workspace.
 *
 * The selected organization controls the workspace lifecycle. The backend
 * remains authoritative for enrollment permissions and status transitions.
 */
export function EnrollmentsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  return <EnrollmentWorkspace key={organizationId} />;
}

function EnrollmentWorkspace() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const { role, isPending: membershipLoading } =
    useCurrentOrganizationMembership();

  const isTrainee = role === "trainee";
  const isTrainer = role === "trainer";
  const isAdmin = role === "admin";
  const canManage = isTrainer || isAdmin;

  const [courseSelection, setCourseSelection] = useState("");
  const [selfEnrollmentCourseId, setSelfEnrollmentCourseId] = useState("");
  const [status, setStatusValue] = useState("");
  const [traineeId, setTraineeId] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("organization-enrollments");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");

  const coursesQuery = useEnrollmentCourses({
    organizationId,
    enabled: canManage
  });

  const courseOptions = useMemo(
    () =>
      (coursesQuery.data?.items ?? [])
        .map((course) => ({
          id: course.id ?? course._id,
          title: course.title ?? "Untitled course"
        }))
        .filter((course) => Boolean(course.id)),
    [coursesQuery.data]
  );

  const courseId =
    isTrainer && !courseOptions.some((course) => course.id === courseSelection)
      ? (courseOptions[0]?.id ?? "")
      : courseSelection;

  const selectedCourseExists = courseOptions.some(
    (course) => course.id === courseId
  );

  const publishedCourseOptions = useMemo(
    () =>
      (coursesQuery.data?.items ?? [])
        .filter((course) => course.status === "published")
        .map((course) => ({
          id: course.id ?? course._id,
          title: course.title ?? "Untitled course"
        }))
        .filter((course) => Boolean(course.id)),
    [coursesQuery.data]
  );

  const enrollmentsQuery = useEnrollments({
    organizationId,
    courseId: canManage
      ? selectedCourseExists
        ? courseId
        : isAdmin
          ? undefined
          : ""
      : undefined,
    status: status || undefined,
    page,
    limit: 20,
    sortBy: "enrolledAt",
    sortOrder: "desc",
    enabled: Boolean(organizationId) && (!isTrainer || selectedCourseExists)
  });

  const createMutation = useCreateEnrollment();
  const statusMutation = useUpdateEnrollmentStatus();

  const enrollments = enrollmentsQuery.data?.items ?? [];
  const pagination = enrollmentsQuery.data?.pagination;

  const isMutating = createMutation.isPending || statusMutation.isPending;

  const coursesLoading = canManage && coursesQuery.isPending;

  function setCourseId(value) {
    setCourseSelection(value);
    setPage(1);
    setActionError("");
  }

  function setStatus(value) {
    setStatusValue(value);
    setPage(1);
    setActionError("");
  }

  async function handleSelfEnrollment(event) {
    event.preventDefault();
    setActionError("");

    const targetCourseId = selfEnrollmentCourseId.trim();

    if (!/^[a-f\d]{24}$/i.test(targetCourseId)) {
      setActionError("Enter a valid 24-character course ID.");
      return;
    }

    try {
      await createMutation.mutateAsync({
        organizationId,
        courseId: targetCourseId,
        payload: {}
      });

      setSelfEnrollmentCourseId("");
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  }

  async function handleCreateEnrollment(event) {
    event.preventDefault();
    setFormError("");

    const validation = createEnrollmentSchema.safeParse({
      traineeId: traineeId.trim()
    });

    if (!validation.success) {
      setFormError(
        validation.error.issues[0]?.message ?? "Enter a valid trainee ID."
      );
      return;
    }

    if (!publishedCourseOptions.some((course) => course.id === courseId)) {
      setFormError("Select a published course.");
      return;
    }

    try {
      await createMutation.mutateAsync({
        organizationId,
        courseId,
        payload: validation.data
      });

      setTraineeId("");
      setShowCreateForm(false);
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  }

  async function handleStatusChange(enrollmentId, nextStatus) {
    setActionError("");

    try {
      await statusMutation.mutateAsync({
        organizationId,
        enrollmentId,
        status: nextStatus
      });
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  }

  /**
   * Exposes only the status transitions supported by the existing
   * role-specific enrollment workflow.
   */
  function getAvailableActions(enrollment) {
    if (enrollment.status === "enrolled") {
      if (isTrainee) {
        return [
          { status: "in_progress", label: "Start course" },
          { status: "withdrawn", label: "Withdraw", danger: true }
        ];
      }

      if (isAdmin || isTrainer) {
        return [
          {
            status: "cancelled",
            label: "Cancel enrollment",
            danger: true
          }
        ];
      }
    }

    if (enrollment.status === "in_progress") {
      if (isTrainee) {
        return [{ status: "withdrawn", label: "Withdraw", danger: true }];
      }

      if (isAdmin || isTrainer) {
        return [
          { status: "completed", label: "Mark completed" },
          {
            status: "cancelled",
            label: "Cancel enrollment",
            danger: true
          }
        ];
      }
    }

    return [];
  }

  const hasFilters = Boolean(status || (canManage && courseId));

  /* ------------------------------------------------------------------------ */
  /* Organization and permission states                                       */
  /* ------------------------------------------------------------------------ */

  if (membershipLoading) {
    return (
      <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <div className="bg-muted/40 h-16 animate-pulse rounded-xl" />
        <div className="bg-muted/40 h-28 animate-pulse rounded-xl" />
        <div className="bg-muted/40 h-40 animate-pulse rounded-xl" />
      </div>
    );
  }

  if (!organizationId) {
    return (
      <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Learning"
          title="Enrollments"
          description="Select an organization to access course enrollment records."
        />

        <EnrollmentEmptyState isTrainee={false} hasFilters={false} />
      </div>
    );
  }

  if (!isTrainee && !canManage) {
    return (
      <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Learning"
          title="Enrollments"
          description="Enrollment access is available to administrators, trainers and trainees."
        />

        <Card className="flex items-start gap-3">
          <AlertCircle className="text-muted-foreground mt-0.5 size-5 shrink-0" />

          <div>
            <h2 className="text-sm font-semibold">Access unavailable</h2>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Your current organization role does not have permission to access
              enrollments.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Main workspace                                                            */
  /* ------------------------------------------------------------------------ */

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Learning management"
        title="Enrollments"
        description={
          isTrainee
            ? "View and manage your course participation."
            : isTrainer
              ? "Track enrollment and completion across your courses."
              : "Manage trainee participation and course enrollment across your organization."
        }
        actions={
          isAdmin && publishedCourseOptions.length > 0 ? (
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() => {
                setFormError("");
                setShowCreateForm(true);
              }}
            >
              <Users className="mr-2 size-4" />
              Enroll trainee
            </Button>
          ) : null
        }
      />

      {/* Course and status filters */}
      {canManage && (
        <Card className="space-y-4">
          <SectionHeading
            title="Enrollment filters"
            description="Narrow down enrollment records by course and participation status."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className={labelClassName} htmlFor="enrollment-course">
                Course
              </label>

              <select
                id="enrollment-course"
                className={fieldClassName}
                value={courseId}
                onChange={(event) => setCourseId(event.target.value)}
                disabled={coursesLoading || courseOptions.length === 0}
              >
                {isAdmin && <option value="">All courses</option>}

                {courseOptions.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className={labelClassName} htmlFor="enrollment-status">
                Enrollment status
              </label>

              <select
                id="enrollment-status"
                className={fieldClassName}
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">All statuses</option>

                {ENROLLMENT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {formatStatus(item)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(status || (isAdmin && courseId)) && (
            <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <p className="text-muted-foreground text-xs">
                Filters are currently applied.
              </p>

              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCourseSelection("");
                  setStatusValue("");
                  setPage(1);
                  setActionError("");
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Course loading and errors */}
      {coursesLoading && (
        <div className="border-border bg-muted/20 text-muted-foreground flex items-center gap-2 rounded-lg border px-4 py-3 text-xs">
          <RefreshCw className="size-3.5 animate-spin" />
          Loading available courses…
        </div>
      )}

      {coursesQuery.isError && canManage && (
        <ErrorMessage
          message={getErrorMessage(coursesQuery.error)}
          onRetry={() => coursesQuery.refetch()}
        />
      )}

      {canManage &&
        !coursesLoading &&
        !coursesQuery.isError &&
        courseOptions.length === 0 && (
          <Card className="flex items-start gap-3">
            <BookOpen className="text-muted-foreground mt-0.5 size-5 shrink-0" />

            <div>
              <h3 className="text-sm font-semibold">No courses available</h3>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Courses available for enrollment will appear here.
              </p>
            </div>
          </Card>
        )}

      {canManage &&
        !coursesLoading &&
        !coursesQuery.isError &&
        courseOptions.length > 0 && (
          <CourseAdmissionManager
            organizationId={organizationId}
            courses={coursesQuery.data?.items ?? []}
          />
        )}

      {isTrainer &&
        !selectedCourseExists &&
        courseOptions.length > 0 &&
        !coursesLoading && (
          <Card>
            <p className="text-sm font-medium">Select a course</p>
            <p className="text-muted-foreground mt-1 text-xs">
              Choose one of your courses to view its enrollment records.
            </p>
          </Card>
        )}

      {/* Administrator enrollment form */}
      {isAdmin && showCreateForm && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setShowCreateForm(false);
          }}
          title="Enroll trainee"
          busy={isMutating}
          protectChanges
          size="lg"
        >
          <div className="space-y-5">
            <div className="border-border flex items-start gap-3 border-b pb-4">
              <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                <GraduationCap className="size-5" />
              </div>

              <div>
                <h2 className="text-sm font-semibold">
                  Create a course enrollment
                </h2>
                <p className="text-muted-foreground mt-1 text-xs leading-5">
                  Select an active trainee and enroll them in a published
                  course.
                </p>
              </div>
            </div>

            <div className="border-border bg-muted/20 rounded-lg border px-3 py-3">
              <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                Selected course
              </p>
              <p className="mt-1 text-sm font-semibold break-words">
                {publishedCourseOptions.find((course) => course.id === courseId)
                  ?.title ?? "No published course selected"}
              </p>
            </div>

            <form className="space-y-4" onSubmit={handleCreateEnrollment}>
              <div>
                <label
                  className={labelClassName}
                  htmlFor="enrollment-trainee-id"
                >
                  Trainee
                </label>

                <OrganizationMemberPicker
                  id="enrollment-trainee-id"
                  className={fieldClassName}
                  value={traineeId}
                  onChange={(value) => {
                    setTraineeId(value);
                    setFormError("");
                  }}
                  required
                  placeholder="Select an active trainee"
                />

                <p className="text-muted-foreground mt-1.5 text-xs leading-4">
                  Only eligible organization members should be selected.
                </p>
              </div>

              {formError && <ErrorMessage message={formError} />}

              <div className="border-border flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isMutating}
                  onClick={() => setShowCreateForm(false)}
                >
                  Close
                </Button>

                <Button
                  type="submit"
                  disabled={
                    isMutating ||
                    !publishedCourseOptions.some(
                      (course) => course.id === courseId
                    ) ||
                    !traineeId.trim()
                  }
                  loading={createMutation.isPending}
                >
                  Create enrollment
                </Button>
              </div>
            </form>
          </div>
        </ResponsivePanel>
      )}

      {/* Trainee self-enrollment */}
      {isTrainee && (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
              <GraduationCap className="size-5" />
            </div>

            <div className="min-w-0">
              <h2 className="text-sm font-semibold">Enroll in a course</h2>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Enter the ID of a published course in this organization to
                enroll yourself.
              </p>
            </div>
          </div>

          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={handleSelfEnrollment}
          >
            <div className="min-w-0 flex-1">
              <label
                className={labelClassName}
                htmlFor="self-enrollment-course-id"
              >
                Course ID
              </label>

              <input
                id="self-enrollment-course-id"
                className={fieldClassName}
                value={selfEnrollmentCourseId}
                onChange={(event) => {
                  setSelfEnrollmentCourseId(event.target.value);
                  setActionError("");
                }}
                placeholder="Enter 24-character course ID"
                autoComplete="off"
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full shrink-0 sm:w-auto"
              disabled={isMutating || !selfEnrollmentCourseId.trim()}
              loading={createMutation.isPending}
            >
              Enroll
            </Button>
          </form>
        </Card>
      )}

      {/* Mutation feedback */}
      {actionError && <ErrorMessage message={actionError} />}

      <section
        aria-labelledby="enrollment-records-heading"
        className="space-y-3"
      >
        <div className="space-y-1">
          <h2
            id="enrollment-records-heading"
            className="text-foreground text-base font-semibold tracking-tight"
          >
            Enrollment records
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            {isTrainee
              ? "Review your assigned courses, current status and learning timeline."
              : isTrainer
                ? "Review course participation and update enrollment status when needed."
                : "Review each learner’s course participation, timeline and available actions."}
          </p>
        </div>

        {/* Shared record toolbar. */}
        <DataToolbar
          resultCount={enrollments.length}
          totalCount={pagination?.total}
          resultLabel="enrollments"
          isBusy={enrollmentsQuery.isFetching}
          hasActiveFilters={hasFilters}
          onClearFilters={() => {
            setCourseSelection("");
            setStatusValue("");
            setPage(1);
            setActionError("");
          }}
          view={view}
          onViewChange={setView}
          viewLabel="Enrollment layout"
          actions={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => enrollmentsQuery.refetch()}
              disabled={enrollmentsQuery.isFetching}
            >
              <RefreshCw
                className={
                  enrollmentsQuery.isFetching ? "size-4 animate-spin" : "size-4"
                }
                aria-hidden="true"
              />
              Refresh
            </Button>
          }
        />

        {/* Enrollment query states */}
        {enrollmentsQuery.isPending ? (
          <EnrollmentLoadingState view={view} />
        ) : enrollmentsQuery.isError ? (
          <ErrorMessage
            message={getErrorMessage(enrollmentsQuery.error)}
            onRetry={() => enrollmentsQuery.refetch()}
          />
        ) : !isTrainer || selectedCourseExists ? (
          <>
            {enrollments.length > 0 && (
              <EnrollmentSummary
                enrollments={enrollments}
                isTrainee={isTrainee}
              />
            )}

            {enrollments.length === 0 ? (
              <EnrollmentEmptyState
                isTrainee={isTrainee}
                hasFilters={hasFilters}
              />
            ) : view === "list" ? (
              <DataTable
                caption="Enrollment records"
                minWidth={isAdmin ? "76rem" : "62rem"}
                rows={enrollments}
                getRowKey={(enrollment) => enrollment.id}
                columns={[
                  {
                    key: "course",
                    label: "Course",
                    rowHeader: true,
                    width: "14rem",
                    render: (enrollment) => {
                      const course = getCourseReference(enrollment.course);
                      const title =
                        course.title !== "Course title unavailable"
                          ? course.title
                          : (courseOptions.find(
                              (item) => item.id === String(course.id)
                            )?.title ?? course.title);
                      return <span className="font-semibold">{title}</span>;
                    }
                  },
                  ...(isAdmin
                    ? [
                        {
                          key: "trainee",
                          label: "Trainee",
                          cellClassName: "min-w-44",
                          render: (enrollment) => (
                            <MemberIdentity
                              member={enrollment.trainee}
                              fallback="Trainee name unavailable"
                            />
                          )
                        }
                      ]
                    : []),
                  {
                    key: "status",
                    label: "Status",
                    render: (enrollment) => (
                      <EnrollmentStatusBadge status={enrollment.status} />
                    )
                  },
                  {
                    key: "timeline",
                    label: "Timeline",
                    cellClassName: "min-w-56",
                    render: (enrollment) => (
                      <EnrollmentLifecycle enrollment={enrollment} />
                    )
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    cellClassName: "min-w-52",
                    actionMenu: false,
                    render: (enrollment) => {
                      const actions = getAvailableActions(enrollment);
                      const isUpdatingEnrollment =
                        statusMutation.isPending &&
                        statusMutation.variables?.enrollmentId ===
                          enrollment.id;
                      return actions.length ? (
                        <TableActionsMenu
                          label={`Enrollment actions for ${enrollment.id}`}
                          actions={actions.map((action) => ({
                            key: action.status,
                            label: isUpdatingEnrollment
                              ? "Updating…"
                              : action.label,
                            danger: action.danger,
                            disabled: isMutating,
                            onSelect: () =>
                              handleStatusChange(enrollment.id, action.status)
                          }))}
                        />
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          No actions available
                        </span>
                      );
                    }
                  }
                ]}
              />
            ) : (
              <div
                className={`collection-grid grid transition-opacity ${
                  enrollmentsQuery.isFetching ? "opacity-70" : "opacity-100"
                }`}
                aria-busy={enrollmentsQuery.isFetching}
              >
                {enrollments.map((enrollment) => {
                  const actions = getAvailableActions(enrollment);

                  const isUpdatingEnrollment =
                    statusMutation.isPending &&
                    statusMutation.variables?.enrollmentId === enrollment.id;

                  const course = getCourseReference(enrollment.course);

                  const courseLabel =
                    course.title !== "Course title unavailable"
                      ? course.title
                      : (courseOptions.find(
                          (item) => item.id === String(course.id)
                        )?.title ?? course.title);

                  return (
                    <EnrollmentRecord
                      key={enrollment.id}
                      enrollment={enrollment}
                      role={role}
                      courseLabel={courseLabel}
                      actions={actions}
                      isMutating={isMutating}
                      isUpdatingEnrollment={isUpdatingEnrollment}
                      onStatusChange={(nextStatus) =>
                        handleStatusChange(enrollment.id, nextStatus)
                      }
                    />
                  );
                })}
              </div>
            )}

            {pagination && (
              <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-muted-foreground text-xs">
                  {pagination.total != null
                    ? `${pagination.total} enrollment records`
                    : "Enrollment records"}
                  {pagination.totalPages
                    ? ` · Page ${pagination.page ?? page} of ${pagination.totalPages}`
                    : ""}
                </p>

                <Pagination
                  {...pagination}
                  busy={enrollmentsQuery.isFetching}
                  onChange={setPage}
                />
              </div>
            )}
          </>
        ) : null}
      </section>
    </div>
  );
}
