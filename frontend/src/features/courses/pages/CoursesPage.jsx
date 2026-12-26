import { useState } from "react";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router";
import {
  BookOpen,
  CalendarDays,
  Clock3,
  ClipboardList,
  GraduationCap,
  Plus,
  Search,
  UserRound,
  X
} from "@/components/ui/icons.jsx";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { CourseCard, CourseFact } from "../components/CourseCard.jsx";

import {
  courseStatusLabels,
  createCourseSchema,
  updateCourseSchema
} from "@/features/courses/schemas/course.schema.js";

import {
  useCourses,
  useCreateCourse,
  useUpdateCourse,
  useUpdateCourseStatus
} from "@/features/courses/hooks/useCourses.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useTrainerAssignments } from "@/features/assignments/hooks/useTrainerAssignments.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

/**
 * Defines the lifecycle transitions supported by the backend.
 * The backend remains authoritative for every requested transition.
 */
const courseTransitions = {
  draft: ["published", "cancelled"],
  published: ["ongoing", "cancelled"],
  ongoing: ["completed", "cancelled"],
  completed: ["archived"],
  cancelled: ["archived"],
  archived: []
};

const statusTones = {
  draft: "neutral",
  published: "success",
  ongoing: "warning",
  completed: "success",
  cancelled: "danger",
  archived: "neutral"
};

const inputClassName =
  "w-full min-h-11 rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

/** Returns a readable label for a course lifecycle action. */
function getTransitionLabel(status) {
  const labels = {
    published: "Publish course",
    ongoing: "Start course",
    completed: "Complete course",
    cancelled: "Cancel course",
    archived: "Archive course"
  };

  return labels[status] ?? "Update course";
}

function getCourseActions(course, onEdit, onTransition, isBusy) {
  const canEditCurriculum = ["draft", "published", "ongoing"].includes(
    course.status
  );
  const lifecycleActions =
    course.status === "archived" &&
    ["completed", "cancelled"].includes(course.archivedFromStatus)
      ? [course.archivedFromStatus]
      : (courseTransitions[course.status] ?? []);

  return [
    { label: "View course details", to: `/workspace/courses/${course.id}` },
    ...(canEditCurriculum
      ? [
          {
            label: "Build or edit curriculum",
            to: `/workspace/courses/${course.id}/curriculum`
          }
        ]
      : []),
    {
      label: "Manage resources",
      to: `/workspace/course-materials?courseId=${encodeURIComponent(course.id)}`
    },
    {
      label: "Manage assessments",
      to: `/workspace/assessments?courseId=${encodeURIComponent(course.id)}`
    },
    {
      label: "View enrollments",
      to: `/workspace/enrollments?courseId=${encodeURIComponent(course.id)}`
    },
    ...(course.status === "draft"
      ? [{ label: "Edit course", onSelect: onEdit, disabled: isBusy }]
      : []),
    ...lifecycleActions.map((status) => ({
      label:
        course.status === "archived"
          ? `Restore as ${status}`
          : getTransitionLabel(status),
      onSelect: () =>
        onTransition(course.id, status, course.status === "archived"),
      disabled: isBusy,
      danger: status === "cancelled" || status === "archived"
    })),
    ...(course.status === "archived" && !course.archivedFromStatus
      ? [
          {
            label: "Restore unavailable: previous state not recorded",
            disabled: true
          }
        ]
      : [])
  ];
}

/** Formats a valid date for course metadata. */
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

/** Converts a date into a native date-input value. */
function toDateInput(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/** Returns a populated trainer name without exposing raw references. */
function getTrainerName(trainer) {
  if (!trainer || typeof trainer === "string") {
    return "Trainer information unavailable";
  }

  return (
    [trainer.firstName, trainer.lastName].filter(Boolean).join(" ") ||
    "Trainer information unavailable"
  );
}

/** Produces a compact, human-readable course identifier. */
function getCourseIdentifier(id) {
  if (!id) return "COURSE";

  return `CRS-${String(id).slice(-6).toUpperCase()}`;
}

/** Calculates calendar duration from the actual course dates. */
function getCourseDuration(startDate, endDate) {
  if (!startDate || !endDate) return null;

  const start = new Date(startDate);
  const end = new Date(endDate);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end < start
  ) {
    return null;
  }

  const days =
    Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** Shared form field styling and accessible label association. */
function FormField({ label, htmlFor, children, hint }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-foreground block text-sm font-medium"
      >
        {label}
      </label>

      {children}

      {hint ? (
        <p className="text-muted-foreground text-xs leading-5">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * Course creation form.
 *
 * A course is created from an existing trainer assignment.
 * Ownership and organization references are derived by the backend.
 */
function CreateCourseForm({ onSubmit, isPending, onCancel }) {
  const [params] = useSearchParams();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const [assignmentPage, setAssignmentPage] = useState(1);

  const assignments = useTrainerAssignments({
    organizationId,
    page: assignmentPage,
    limit: 20
  });

  const [form, setForm] = useState({
    trainerAssignmentId: params.get("assignmentId") ?? "",
    title: "",
    description: "",
    startDate: "",
    endDate: ""
  });

  const [error, setError] = useState("");

  const availableAssignments =
    assignments.data?.items?.filter((item) =>
      ["assigned", "in_progress"].includes(item.status)
    ) ?? [];
  const selectedAssignment = availableAssignments.find(
    (item) => item.id === form.trainerAssignmentId
  );
  const showAssignmentIdFallback =
    !assignments.isPending &&
    (!availableAssignments.length ||
      (Boolean(form.trainerAssignmentId) && !selectedAssignment));

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));

    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const parsed = createCourseSchema.safeParse({
      ...form,
      trainerAssignmentId: form.trainerAssignmentId.trim()
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "Check the course details and try again."
      );
      return;
    }

    const succeeded = await onSubmit(parsed.data);

    if (succeeded) {
      setForm({
        trainerAssignmentId: "",
        title: "",
        description: "",
        startDate: "",
        endDate: ""
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-border flex items-start gap-3 border-b pb-5">
        <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <BookOpen size={19} aria-hidden="true" />
        </span>

        <div className="min-w-0">
          <h2 className="text-foreground font-semibold">Course details</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-5">
            Set up a draft course using an active trainer assignment.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="border-border bg-muted/10 space-y-4 rounded-xl border p-4 sm:p-5">
          <div>
            <h3 className="text-foreground text-sm font-semibold">
              Trainer assignment
            </h3>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Select the approved assignment this course will fulfil.
            </p>
          </div>

          <FormField
            label="Available assignments"
            htmlFor="course-assignment-choice"
          >
            <select
              id="course-assignment-choice"
              value={
                availableAssignments.some(
                  (item) => item.id === form.trainerAssignmentId
                )
                  ? form.trainerAssignmentId
                  : ""
              }
              onChange={(event) =>
                updateField("trainerAssignmentId", event.target.value)
              }
              disabled={assignments.isPending || isPending}
              className={inputClassName}
            >
              <option value="">Select an active assignment</option>

              {availableAssignments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.requirement?.title || "Training assignment"} ·{" "}
                  {[item.trainer?.firstName, item.trainer?.lastName]
                    .filter(Boolean)
                    .join(" ") || "Trainer name unavailable"}
                </option>
              ))}
            </select>
          </FormField>

          {assignments.isPending ? (
            <p className="text-muted-foreground text-xs" role="status">
              Loading trainer assignments…
            </p>
          ) : null}

          {assignments.isError ? (
            <div
              role="alert"
              className="border-destructive/20 bg-destructive/5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5"
            >
              <p className="text-destructive text-sm">
                {assignments.error?.message || "Unable to load assignments."}
              </p>

              <button
                type="button"
                onClick={() => assignments.refetch()}
                className="text-foreground text-sm font-medium underline underline-offset-4"
              >
                Retry
              </button>
            </div>
          ) : null}

          {!assignments.isPending &&
          !assignments.isError &&
          availableAssignments.length === 0 ? (
            <div className="border-border bg-muted/30 rounded-lg border px-4 py-3">
              <p className="text-foreground text-sm font-medium">
                No active assignments available
              </p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Create an approved assignment first, or enter its ID below if it
                is not listed.
              </p>
            </div>
          ) : null}

          {assignments.data?.pagination ? (
            <Pagination
              page={assignmentPage}
              {...assignments.data.pagination}
              onChange={setAssignmentPage}
              busy={assignments.isFetching}
            />
          ) : null}

          <details
            className="border-border bg-muted/20 overflow-hidden rounded-lg border"
            open={showAssignmentIdFallback}
          >
            <summary className="text-foreground marker:text-muted-foreground focus-visible:ring-ring min-h-11 cursor-pointer rounded-lg px-4 py-3 text-sm font-medium outline-none focus-visible:ring-2">
              Can't find it? Enter the assignment ID
            </summary>
            <div className="px-4 pb-4">
              <FormField
                label="Trainer assignment ID"
                htmlFor="course-assignment-id"
                hint="Use the 24-character ID only when the assignment is not in the list. The server verifies access."
              >
                <input
                  id="course-assignment-id"
                  value={form.trainerAssignmentId}
                  onChange={(event) =>
                    updateField("trainerAssignmentId", event.target.value)
                  }
                  placeholder="Enter assignment ID"
                  maxLength={24}
                  autoComplete="off"
                  className={`${inputClassName} mt-1 font-mono`}
                />
              </FormField>
            </div>
          </details>
        </section>

        <section className="border-border bg-muted/10 space-y-4 rounded-xl border p-4 sm:p-5">
          <div>
            <h3 className="text-foreground text-sm font-semibold">
              Course information
            </h3>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Provide the title, learning scope, and planned schedule.
            </p>
          </div>

          <FormField label="Course title" htmlFor="course-title">
            <input
              id="course-title"
              required
              minLength={3}
              maxLength={200}
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              placeholder="e.g. Applied Data Analytics"
              className={inputClassName}
            />
          </FormField>

          <FormField label="Description" htmlFor="course-description">
            <textarea
              id="course-description"
              rows={4}
              maxLength={3000}
              value={form.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              placeholder="Describe the course objectives and learning scope."
              className={`${inputClassName} resize-y`}
            />

            <p className="text-muted-foreground mt-1.5 text-right text-xs tabular-nums">
              {form.description.length}/3000
            </p>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Start date" htmlFor="course-start-date">
              <input
                id="course-start-date"
                type="date"
                required
                value={form.startDate}
                onChange={(event) =>
                  updateField("startDate", event.target.value)
                }
                className={inputClassName}
              />
            </FormField>

            <FormField label="End date" htmlFor="course-end-date">
              <input
                id="course-end-date"
                type="date"
                required
                min={form.startDate || undefined}
                value={form.endDate}
                onChange={(event) => updateField("endDate", event.target.value)}
                className={inputClassName}
              />
            </FormField>
          </div>
        </section>

        {error ? (
          <p
            role="alert"
            className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-3 py-2.5 text-sm"
          >
            {error}
          </p>
        ) : null}

        <div className="responsive-panel-actions border-border flex flex-col gap-2 border-t pt-5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={isPending}
            onClick={onCancel}
          >
            Close
          </Button>

          <Button
            type="submit"
            className="w-full sm:w-auto"
            disabled={isPending}
          >
            {isPending ? "Creating…" : "Create draft course"}
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Allows supported fields to be edited while a course is in draft status.
 */
function EditCourseForm({ course, onSave, onCancel, isPending }) {
  const [form, setForm] = useState({
    title: course.title ?? "",
    description: course.description ?? "",
    startDate: toDateInput(course.startDate),
    endDate: toDateInput(course.endDate)
  });

  const [error, setError] = useState("");

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));

    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const parsed = updateCourseSchema.safeParse(form);

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the course details.");
      return;
    }

    const succeeded = await onSave(parsed.data);

    if (succeeded) onCancel();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 pt-4">
      <div>
        <h3 className="text-foreground text-sm font-semibold">
          Edit course details
        </h3>
        <p className="text-muted-foreground mt-1 text-xs">
          Update the information for this draft course.
        </p>
      </div>

      <FormField
        label="Course title"
        htmlFor={`edit-course-title-${course.id}`}
      >
        <input
          id={`edit-course-title-${course.id}`}
          required
          minLength={3}
          maxLength={200}
          value={form.title}
          onChange={(event) => updateField("title", event.target.value)}
          className={inputClassName}
        />
      </FormField>

      <FormField
        label="Description"
        htmlFor={`edit-course-description-${course.id}`}
      >
        <textarea
          id={`edit-course-description-${course.id}`}
          rows={4}
          maxLength={3000}
          value={form.description}
          onChange={(event) => updateField("description", event.target.value)}
          className={`${inputClassName} resize-y`}
        />

        <p className="text-muted-foreground mt-1.5 text-right text-xs tabular-nums">
          {form.description.length}/3000
        </p>
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Start date"
          htmlFor={`edit-course-start-${course.id}`}
        >
          <input
            id={`edit-course-start-${course.id}`}
            type="date"
            required
            value={form.startDate}
            onChange={(event) => updateField("startDate", event.target.value)}
            className={inputClassName}
          />
        </FormField>

        <FormField label="End date" htmlFor={`edit-course-end-${course.id}`}>
          <input
            id={`edit-course-end-${course.id}`}
            type="date"
            required
            min={form.startDate || undefined}
            value={form.endDate}
            onChange={(event) => updateField("endDate", event.target.value)}
            className={inputClassName}
          />
        </FormField>
      </div>

      {error ? (
        <p
          role="alert"
          className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-3 py-2.5 text-sm"
        >
          {error}
        </p>
      ) : null}

      <div className="responsive-panel-actions border-border flex flex-col gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full sm:w-auto"
          disabled={isPending}
          onClick={onCancel}
        >
          Discard
        </Button>

        <Button
          type="submit"
          size="sm"
          className="w-full sm:w-auto"
          disabled={isPending}
        >
          {isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Provides a consistent action menu for every course.
 *
 * The menu always occupies the same place in both catalogue layouts.
 * Only the actions inside it change according to the course lifecycle.
 */
function CourseActions({
  course,
  onEdit,
  onTransition,
  isUpdating,
  isTransitioning
}) {
  const isBusy = isUpdating || isTransitioning;
  const actions = getCourseActions(course, onEdit, onTransition, isBusy);

  return (
    <TableActionsMenu
      label={`Actions for ${course.title || "course"}`}
      actions={actions}
      emptyMessage="No additional actions available."
    />
  );
}

/** Shared edit panel and lifecycle menu for list and grid views. */
function CourseRecordActions({
  course,
  onUpdate,
  onTransition,
  isUpdating,
  isTransitioning
}) {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <>
      <CourseActions
        course={course}
        onEdit={() => setIsEditing(true)}
        onTransition={onTransition}
        isUpdating={isUpdating}
        isTransitioning={isTransitioning}
      />

      {isEditing ? (
        <ResponsivePanel
          open
          onOpenChange={(open) => {
            if (!open) setIsEditing(false);
          }}
          title="Edit course"
          busy={isUpdating}
          protectChanges
          size="lg"
        >
          <EditCourseForm
            course={course}
            onSave={(payload) => onUpdate(course.id, payload)}
            onCancel={() => setIsEditing(false)}
            isPending={isUpdating}
          />
        </ResponsivePanel>
      ) : null}
    </>
  );
}

function CourseItem({ course, ...actions }) {
  const requirementTitle =
    typeof course.requirement === "object" ? course.requirement?.title : null;
  const duration = getCourseDuration(course.startDate, course.endDate);

  return (
    <CourseCard
      label={
        <span className="font-mono">{getCourseIdentifier(course.id)}</span>
      }
      status={
        <Badge tone={statusTones[course.status] ?? "neutral"}>
          {courseStatusLabels[course.status] ?? course.status}
        </Badge>
      }
      title={
        <Link
          to={`/workspace/courses/${course.id}`}
          className="hover:text-primary underline-offset-4 hover:underline"
        >
          {course.title || "Untitled course"}
        </Link>
      }
      description={course.description || "No course description provided."}
      actions={
        <>
          <Button asChild className="flex-auto" size="sm">
            <Link to={`/workspace/courses/${course.id}`}>Course details</Link>
          </Button>
          <CourseRecordActions course={course} {...actions} />
        </>
      }
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-x-5 gap-y-2.5 tabular-nums">
          <CourseFact icon={CalendarDays}>
            <span className="sr-only">Start date: </span>
            {formatDate(course.startDate)}
          </CourseFact>
          <CourseFact icon={Clock3}>
            {duration || "Duration not specified"}
          </CourseFact>
        </div>
        <CourseFact icon={UserRound}>
          <span className="sr-only">Assigned trainer: </span>
          {getTrainerName(course.trainer)}
        </CourseFact>
        <CourseFact icon={ClipboardList}>
          <span className="sr-only">Training requirement: </span>
          {requirementTitle || "No linked requirement"}
        </CourseFact>
      </div>
    </CourseCard>
  );
}

/**
 * Organization-scoped course catalogue.
 *
 * Search, status filtering and pagination continue to use the existing
 * backend API and query hooks. The selected layout is presentation-only.
 */
export function CoursesPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const [page, setPage] = useState(1);
  const [transition, setTransition] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useCollectionViewMode("courses", "list");

  const [params] = useSearchParams();

  const [showCreateForm, setShowCreateForm] = useState(() =>
    Boolean(params.get("assignmentId"))
  );

  const coursesQuery = useCourses({
    organizationId,
    page,
    limit: 10,
    status: statusFilter || undefined,
    search: searchQuery || undefined
  });

  const createMutation = useCreateCourse();
  const updateMutation = useUpdateCourse();
  const statusMutation = useUpdateCourseStatus();

  const courses = coursesQuery.data?.items ?? [];
  const pagination = coursesQuery.data?.pagination;

  async function handleCreate(payload) {
    try {
      await createMutation.mutateAsync({
        organizationId,
        payload
      });

      toast.success("Course created successfully.");
      setShowCreateForm(false);
      setPage(1);
      setSearchQuery("");

      return true;
    } catch (error) {
      toast.error(error?.message || "The course could not be created.");
      return false;
    }
  }

  async function handleUpdate(courseId, payload) {
    try {
      await updateMutation.mutateAsync({
        organizationId,
        courseId,
        payload
      });

      toast.success("Course updated successfully.");
      return true;
    } catch (error) {
      toast.error(error?.message || "The course could not be updated.");
      return false;
    }
  }

  async function confirmTransition() {
    if (!transition) return;

    const { courseId, status } = transition;

    try {
      await statusMutation.mutateAsync({
        organizationId,
        courseId,
        status
      });

      toast.success(
        transition.restoring
          ? `Course restored as ${courseStatusLabels[status]?.toLowerCase() ?? status}.`
          : `Course ${courseStatusLabels[status]?.toLowerCase() ?? "updated"}.`
      );

      setTransition(null);
    } catch (error) {
      toast.error(error?.message || "The course status could not be changed.");
    }
  }

  if (!organizationId) {
    return (
      <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Learning management"
          title="Courses"
          description="Explore and manage organization training courses."
        />

        <Card className="flex flex-col items-center px-5 py-14 text-center">
          <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
            <GraduationCap size={23} aria-hidden="true" />
          </span>

          <h2 className="text-foreground mt-4 font-semibold">
            No organization selected
          </h2>

          <p className="text-muted-foreground mt-1 max-w-md text-sm leading-6">
            Select an organization to view its course catalogue.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Learning management"
        title="Courses"
        description="Manage training courses, schedules, trainer assignments, and course lifecycle."
        help={{
          title: "Create and manage training courses",
          content:
            "Courses are created from an active trainer assignment. Set the schedule and status here, then use the curriculum builder to arrange lessons and materials. Learners access courses assigned to them by your organization."
        }}
        actions={
          <Button onClick={() => setShowCreateForm((current) => !current)}>
            {showCreateForm ? (
              <X size={16} aria-hidden="true" />
            ) : (
              <Plus size={16} aria-hidden="true" />
            )}
            {showCreateForm ? "Close form" : "Create course"}
          </Button>
        }
      />

      {showCreateForm ? (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setShowCreateForm(false);
          }}
          title="Create course"
          busy={createMutation.isPending}
          protectChanges
          size="lg"
        >
          <CreateCourseForm
            onSubmit={handleCreate}
            isPending={createMutation.isPending}
            onCancel={() => setShowCreateForm(false)}
          />
        </ResponsivePanel>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-foreground text-base font-semibold">
              Course catalogue
            </h2>
            <p className="text-muted-foreground mt-1 text-xs">
              Browse and manage courses within this organization.
            </p>
          </div>
        </div>

        <DataToolbar
          searchId="course-catalog-search"
          searchLabel="Search courses"
          searchPlaceholder="Search by title, ID, or trainer..."
          searchValue={searchQuery}
          onSearchChange={(value) => {
            setSearchQuery(value);
            setPage(1);
          }}
          filters={
            <DataToolbarSelect
              id="course-status-filter"
              label="Filter courses by status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {Object.entries(courseStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </DataToolbarSelect>
          }
          resultCount={courses.length}
          totalCount={pagination?.total ?? courses.length}
          resultLabel="courses"
          isBusy={coursesQuery.isFetching}
          hasActiveFilters={Boolean(statusFilter || searchQuery)}
          onClearFilters={() => {
            setSearchQuery("");
            setStatusFilter("");
            setPage(1);
          }}
          view={viewMode}
          onViewChange={setViewMode}
          viewLabel="Course catalogue layout"
        />

        <div className="min-w-0 space-y-3">
          {coursesQuery.isFetching && !coursesQuery.isLoading ? (
            <div
              role="status"
              className="border-border text-muted-foreground border-b px-5 py-2.5 text-xs"
            >
              Updating course catalogue…
            </div>
          ) : null}

          {coursesQuery.isLoading ? (
            viewMode === "grid" ? (
              <div
                className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3"
                role="status"
                aria-label="Loading course cards"
                aria-busy="true"
              >
                {Array.from({ length: 6 }, (_, index) => (
                  <div
                    key={index}
                    className="border-border bg-card min-h-64 animate-pulse space-y-5 rounded-xl border p-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="bg-muted size-9 rounded-lg" />
                      <div className="bg-muted h-6 w-20 rounded-full" />
                    </div>
                    <div className="space-y-2">
                      <div className="bg-muted h-4 w-4/5 rounded" />
                      <div className="bg-muted h-3 w-full rounded" />
                      <div className="bg-muted h-3 w-3/4 rounded" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-muted/60 h-14 rounded-lg" />
                      <div className="bg-muted/60 h-14 rounded-lg" />
                    </div>
                    <div className="bg-muted h-10 rounded-lg" />
                  </div>
                ))}
              </div>
            ) : (
              <TableSkeleton
                label="Loading course catalogue"
                rows={5}
                columns={6}
              />
            )
          ) : null}

          {coursesQuery.isError ? (
            <div className="px-5 py-12 text-center" role="alert">
              <span className="bg-destructive/10 text-destructive mx-auto flex size-11 items-center justify-center rounded-xl">
                <BookOpen size={20} aria-hidden="true" />
              </span>

              <h3 className="text-foreground mt-4 text-sm font-semibold">
                Unable to load courses
              </h3>

              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-6">
                {coursesQuery.error?.message ||
                  "The course catalogue could not be loaded."}
              </p>

              <Button
                size="sm"
                variant="outline"
                className="mt-4"
                onClick={() => coursesQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : null}

          {!coursesQuery.isLoading &&
          !coursesQuery.isError &&
          courses.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <span className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-xl">
                {searchQuery ? (
                  <Search size={21} aria-hidden="true" />
                ) : (
                  <BookOpen size={21} aria-hidden="true" />
                )}
              </span>

              <h3 className="text-foreground mt-4 text-sm font-semibold">
                {searchQuery ? "No matching courses" : "No courses available"}
              </h3>

              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-6">
                {searchQuery
                  ? "Try a different search term or clear your filters."
                  : statusFilter
                    ? "There are no courses with this status. Try another filter."
                    : "Courses created from trainer assignments will appear here."}
              </p>

              {searchQuery || statusFilter ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("");
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : null}

          {!coursesQuery.isLoading &&
          !coursesQuery.isError &&
          courses.length > 0 ? (
            viewMode === "grid" ? (
              <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                {courses.map((course) => (
                  <CourseItem
                    key={course.id}
                    course={course}
                    onUpdate={handleUpdate}
                    onTransition={(courseId, status) =>
                      setTransition({
                        courseId,
                        status,
                        restoring: course.status === "archived"
                      })
                    }
                    isUpdating={
                      updateMutation.isPending &&
                      updateMutation.variables?.courseId === course.id
                    }
                    isTransitioning={
                      statusMutation.isPending &&
                      statusMutation.variables?.courseId === course.id
                    }
                  />
                ))}
              </div>
            ) : (
              <DataTable
                caption="Organization course catalogue"
                rows={courses}
                getRowKey={(course) => course.id}
                columns={[
                  {
                    key: "title",
                    width: "13rem",
                    label: "Course",
                    rowHeader: true,
                    render: (course) => (
                      <div className="min-w-0">
                        <Link
                          to={`/workspace/courses/${course.id}`}
                          className="text-primary font-medium hover:underline"
                        >
                          {course.title || "Untitled course"}
                        </Link>
                        <p className="text-muted-foreground mt-1 font-mono text-xs font-normal">
                          {getCourseIdentifier(course.id)}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "status",
                    label: "Status",
                    render: (course) => (
                      <Badge tone={statusTones[course.status] ?? "neutral"}>
                        {courseStatusLabels[course.status] ?? course.status}
                      </Badge>
                    )
                  },
                  {
                    key: "trainer",
                    width: "11rem",
                    label: "Trainer",
                    render: (course) => getTrainerName(course.trainer)
                  },
                  {
                    key: "schedule",
                    width: "11rem",
                    label: "Schedule",
                    render: (course) => (
                      <div className="space-y-1 tabular-nums">
                        <p>{formatDate(course.startDate)}</p>
                        <p className="text-muted-foreground text-xs">
                          {getCourseDuration(
                            course.startDate,
                            course.endDate
                          ) || "Duration not specified"}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "requirement",
                    label: "Training requirement",
                    render: (course) =>
                      typeof course.requirement === "object"
                        ? course.requirement?.title || "Not linked"
                        : "Not linked"
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "10rem",
                    actionMenu: false,
                    render: (course) => (
                      <CourseRecordActions
                        course={course}
                        onUpdate={handleUpdate}
                        onTransition={(courseId, status) =>
                          setTransition({
                            courseId,
                            status,
                            restoring: course.status === "archived"
                          })
                        }
                        isUpdating={
                          updateMutation.isPending &&
                          updateMutation.variables?.courseId === course.id
                        }
                        isTransitioning={
                          statusMutation.isPending &&
                          statusMutation.variables?.courseId === course.id
                        }
                      />
                    )
                  }
                ]}
              />
            )
          ) : null}
        </div>
      </section>

      {pagination && pagination.totalPages > 1 ? (
        <div className="border-border/75 flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-foreground text-sm font-medium tabular-nums">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
              {pagination.total} courses in this catalogue
            </p>
          </div>

          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1 || coursesQuery.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={
                page >= pagination.totalPages || coursesQuery.isFetching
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

      <ConfirmDialog
        open={Boolean(transition)}
        onOpenChange={(open) => {
          if (!open) setTransition(null);
        }}
        title={
          transition?.restoring
            ? "Restore this course?"
            : transition?.status === "archived"
              ? "Archive this course?"
              : "Update course status?"
        }
        description={
          transition?.restoring
            ? `Restore the course to its recorded ${transition.status} state. This will not publish it or reactivate assignments.`
            : transition?.status === "archived"
              ? "The course will leave active management. Existing learner records and certificates remain intact. You can restore it to its previous completed or cancelled state."
              : `Change this course to ${transition?.status ?? "the selected status"}? The backend validates publication and lifecycle requirements.`
        }
        confirmLabel={
          transition?.restoring ? "Restore course" : "Update status"
        }
        pending={statusMutation.isPending}
        destructive={
          !transition?.restoring &&
          ["cancelled", "archived"].includes(transition?.status)
        }
        onConfirm={confirmTransition}
      />
    </div>
  );
}
