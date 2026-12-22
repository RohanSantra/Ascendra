import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  MessageSquare,
  RefreshCw
} from "@/components/ui/icons.jsx";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { CourseFeedbackForm } from "@/features/feedback/components/CourseFeedbackForm.jsx";
import { FeedbackRecordsPanel } from "@/features/feedback/components/FeedbackRecordsPanel.jsx";
import { useFeedbackRecords } from "@/features/feedback/hooks/useFeedback.js";

import { useEnrollments } from "@/features/enrollments/hooks/useEnrollments.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

/**
 * Resolves populated and unpopulated MongoDB references consistently.
 */
function getReferenceId(value) {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  return String(value.id ?? value._id ?? "");
}

/**
 * Returns a readable course title without requiring another course request.
 */
function getCourseLabel(course) {
  if (course && typeof course === "object" && course.title) {
    return course.title;
  }

  const id = getReferenceId(course);

  return id ? `Course · ${id.slice(-6)}` : "Course title unavailable";
}

/**
 * Displays one compact progress metric.
 */
function FeedbackMetric({ label, value, description }) {
  return (
    <div className="min-w-0 px-4 py-4 first:pl-0 last:pr-0 sm:px-5">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>

      <p className="text-foreground mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>

      <p className="text-muted-foreground mt-1 text-xs leading-5">
        {description}
      </p>
    </div>
  );
}

/**
 * Displays a course that is awaiting feedback.
 *
 * The entire row is a button so the course can be selected without
 * introducing a separate action button for every item.
 */
function EligibleCourseRow({ course, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={[
        "flex w-full min-w-0 items-center gap-3 px-4 py-3.5 text-left transition-colors",
        "hover:bg-muted/40 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
        selected ? "bg-primary/5" : "bg-transparent"
      ].join(" ")}
    >
      <span
        className={[
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          selected
            ? "bg-primary/10 text-primary"
            : "bg-muted text-muted-foreground"
        ].join(" ")}
      >
        <BookOpen size={16} aria-hidden="true" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="text-foreground block truncate text-sm font-medium">
          {course.title}
        </span>

        <span className="text-muted-foreground mt-0.5 block text-xs">
          Completed course
        </span>
      </span>

      {selected ? (
        <Badge tone="success" className="shrink-0">
          Selected
        </Badge>
      ) : (
        <span className="text-primary shrink-0 text-xs font-medium">
          Review
        </span>
      )}
    </button>
  );
}

/**
 * Displays a course for which feedback has already been submitted.
 */
function ReviewedCourseRow({ course }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 py-3.5">
      <span className="bg-muted/60 text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <CheckCircle2 size={16} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-foreground truncate text-sm font-medium">
          {course.title}
        </p>

        <p className="text-muted-foreground mt-0.5 text-xs">
          Feedback submitted
        </p>
      </div>

      <Badge tone="success" className="shrink-0">
        Submitted
      </Badge>
    </div>
  );
}

/**
 * Displays the course-selection panel.
 *
 * Eligible and previously reviewed courses share one continuous list,
 * separated by a subtle divider rather than being placed in nested cards.
 */
function CourseSelectionPanel({
  eligibleCourses,
  reviewedCourses,
  selectedCourseId,
  onSelectCourse
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="border-border bg-muted/20 flex items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-foreground text-sm font-semibold">
            Your courses
          </h3>

          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Select a completed course to share your experience.
          </p>
        </div>

        <Badge tone={eligibleCourses.length > 0 ? "warning" : "success"}>
          {eligibleCourses.length} pending
        </Badge>
      </div>

      {eligibleCourses.length > 0 ? (
        <div>
          <div className="border-border border-b px-4 py-2.5 sm:px-5">
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Awaiting your feedback
            </p>
          </div>

          <div className="divide-border divide-y">
            {eligibleCourses.map((course) => (
              <EligibleCourseRow
                key={course.id}
                course={course}
                selected={selectedCourseId === course.id}
                onSelect={() => onSelectCourse(course.id)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="px-5 py-7 text-center">
          <span className="bg-muted text-muted-foreground mx-auto flex size-10 items-center justify-center rounded-lg">
            <CheckCircle2 size={19} aria-hidden="true" />
          </span>

          <p className="text-foreground mt-3 text-sm font-medium">
            No pending feedback
          </p>

          <p className="text-muted-foreground mt-1 text-xs leading-5">
            You have reviewed all completed courses currently available.
          </p>
        </div>
      )}

      {reviewedCourses.length > 0 ? (
        <div className="border-border border-t">
          <div className="border-border bg-muted/20 border-b px-4 py-2.5 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                Previously reviewed
              </p>

              <span className="text-muted-foreground text-xs tabular-nums">
                {reviewedCourses.length}
              </span>
            </div>
          </div>

          <div className="divide-border divide-y">
            {reviewedCourses.map((course) => (
              <ReviewedCourseRow key={course.id} course={course} />
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

/**
 * Displays the feedback form area before and after course selection.
 */
function FeedbackComposer({ course, organizationId, onSubmitted }) {
  if (!course) {
    return (
      <Card className="flex min-h-72 flex-col items-center justify-center px-5 py-10 text-center">
        <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
          <MessageSquare size={21} aria-hidden="true" />
        </span>

        <h3 className="text-foreground mt-4 text-sm font-semibold">
          Select a course to get started
        </h3>

        <p className="text-muted-foreground mt-1.5 max-w-xs text-sm leading-6">
          Choose one of your completed courses from the list to open its
          feedback form.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex min-w-0 items-center gap-3 px-1">
        <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
          <MessageSquare size={17} aria-hidden="true" />
        </span>

        <div className="min-w-0">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Selected course
          </p>

          <h3 className="text-foreground truncate text-sm font-semibold">
            {course.title}
          </h3>
        </div>
      </div>

      <CourseFeedbackForm
        organizationId={organizationId}
        courseId={course.id}
        onSubmitted={onSubmitted}
      />
    </div>
  );
}

/**
 * Loading placeholder for the trainee feedback workspace.
 */
function FeedbackWorkspaceSkeleton() {
  return (
    <Card className="overflow-hidden p-0">
      <div className="border-border bg-muted/20 border-b px-4 py-4 sm:px-5">
        <div className="bg-muted h-4 w-40 animate-pulse rounded" />
        <div className="bg-muted mt-2 h-3 w-64 max-w-full animate-pulse rounded" />
      </div>

      <div className="divide-border grid grid-cols-1 divide-y px-2 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-5">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="space-y-2 px-3 py-5 sm:px-4">
            <div className="bg-muted h-3 w-20 max-w-full animate-pulse rounded" />
            <div className="bg-muted h-7 w-10 animate-pulse rounded" />
            <div className="bg-muted h-3 w-24 max-w-full animate-pulse rounded" />
          </div>
        ))}
      </div>

      <div className="border-border grid gap-5 border-t p-4 sm:p-5 lg:grid-cols-2">
        <div className="bg-muted/60 h-64 animate-pulse rounded-lg" />
        <div className="bg-muted/60 h-64 animate-pulse rounded-lg" />
      </div>
    </Card>
  );
}

/**
 * Displays a recoverable eligibility-loading error.
 */
function FeedbackEligibilityError({ enrollments, traineeFeedback }) {
  const isRetrying = enrollments.isFetching || traineeFeedback.isFetching;

  function handleRetry() {
    enrollments.refetch();
    traineeFeedback.refetch();
  }

  return (
    <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="bg-destructive/10 text-destructive flex size-9 shrink-0 items-center justify-center rounded-lg">
          <RefreshCw size={16} aria-hidden="true" />
        </span>

        <div className="min-w-0">
          <h3 className="text-foreground text-sm font-semibold">
            Unable to load your feedback information
          </h3>

          <p
            role="alert"
            className="text-muted-foreground mt-1 text-sm leading-5"
          >
            Your completed courses or submitted feedback could not be retrieved.
            Please try again.
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleRetry}
        disabled={isRetrying}
      >
        {isRetrying ? "Retrying…" : "Try again"}
      </Button>
    </Card>
  );
}

/**
 * Displays a consistent empty state for organisation and permission errors.
 */
function FeedbackPageState({ title, description, icon: Icon = MessageSquare }) {
  return (
    <Card className="px-5 py-12 text-center sm:px-8">
      <span className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-xl">
        <Icon size={21} aria-hidden="true" />
      </span>

      <h2 className="text-foreground mt-4 text-base font-semibold">{title}</h2>

      <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
        {description}
      </p>
    </Card>
  );
}

/**
 * Main organisation-scoped feedback experience.
 *
 * Trainees can submit one feedback record for each completed course.
 * Trainers and administrators can view feedback permitted by their
 * backend role. Administrators receive moderation controls through
 * FeedbackRecordsPanel.
 */
export function FeedbackPage() {
  const [courseParams] = useSearchParams();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const membership = useCurrentOrganizationMembership();
  const role = membership.role;

  const isTrainee = role === "trainee";
  const isAdmin = role === "admin";
  const canViewFeedback = ["admin", "trainer", "trainee"].includes(role);

  const [courseSelection, setCourseSelection] = useState({
    organizationId: null,
    courseId: ""
  });

  /**
   * Only trainees need completed enrolments to determine eligibility.
   * The backend remains authoritative for feedback submission rules.
   */
  const enrollments = useEnrollments({
    organizationId,
    status: "completed",
    page: 1,
    limit: 100,
    sortBy: "completedAt",
    sortOrder: "desc",
    enabled: isTrainee,
    fetchAllPages: true
  });

  /**
   * The backend restricts trainee feedback records to the current trainee.
   */
  const traineeFeedback = useFeedbackRecords({
    organizationId,
    page: 1,
    limit: 100,
    sortBy: "createdAt",
    sortOrder: "desc",
    enabled: isTrainee,
    fetchAllPages: true
  });

  /**
   * Build a unique list of completed courses from the trainee's enrolments.
   */
  const completedCourses = useMemo(() => {
    const uniqueCourses = new Map();

    for (const enrollment of enrollments.data?.items ?? []) {
      if (enrollment.status !== "completed") {
        continue;
      }

      const id = getReferenceId(enrollment.course);

      if (!id) {
        continue;
      }

      uniqueCourses.set(id, {
        id,
        title: getCourseLabel(enrollment.course)
      });
    }

    return [...uniqueCourses.values()];
  }, [enrollments.data]);

  /**
   * Build a set of course IDs for which the trainee has submitted feedback.
   */
  const submittedCourseIds = useMemo(() => {
    const ids = new Set();

    for (const feedback of traineeFeedback.data?.items ?? []) {
      const id = getReferenceId(feedback.course);

      if (id) {
        ids.add(id);
      }
    }

    return ids;
  }, [traineeFeedback.data]);

  const eligibleCourses = useMemo(
    () =>
      completedCourses.filter((course) => !submittedCourseIds.has(course.id)),
    [completedCourses, submittedCourseIds]
  );

  const reviewedCourses = useMemo(
    () =>
      completedCourses.filter((course) => submittedCourseIds.has(course.id)),
    [completedCourses, submittedCourseIds]
  );

  /**
   * Keep manual selection scoped to the selected organisation.
   * A courseId query parameter can preselect an eligible course.
   */
  const savedCourseId =
    courseSelection.organizationId === organizationId
      ? courseSelection.courseId
      : (courseParams.get("courseId") ?? "");

  const courseId = eligibleCourses.some((course) => course.id === savedCourseId)
    ? savedCourseId
    : eligibleCourses.length === 1
      ? eligibleCourses[0].id
      : "";

  const selectedCourse = eligibleCourses.find(
    (course) => course.id === courseId
  );

  const isEligibilityLoading =
    enrollments.isPending || traineeFeedback.isPending;

  const hasEligibilityError = enrollments.isError || traineeFeedback.isError;

  /**
   * Saves the selection against the current organisation.
   * This prevents a previous organisation's selection from leaking
   * into another organisation's feedback workspace.
   */
  function handleCourseChange(nextCourseId) {
    setCourseSelection({
      organizationId,
      courseId: nextCourseId
    });
  }

  /**
   * Clears the selected course after successful submission.
   * Both queries are refreshed so the course moves into the reviewed list.
   */
  function handleFeedbackSubmitted() {
    setCourseSelection({
      organizationId,
      courseId: ""
    });

    enrollments.refetch();
    traineeFeedback.refetch();
  }

  if (membership.isPending) {
    return (
      <div className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <div className="space-y-2">
          <div className="bg-muted h-7 w-36 animate-pulse rounded-md" />
          <div className="bg-muted h-4 w-72 max-w-full animate-pulse rounded-md" />
        </div>

        <FeedbackWorkspaceSkeleton />
      </div>
    );
  }

  return (
    <div className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
      <PageHeader
        eyebrow="Learning experience"
        title="Feedback"
        description={
          isTrainee
            ? "Share your experience after completing a course and keep track of the feedback you have submitted."
            : isAdmin
              ? "Review learner feedback across your organisation and manage its visibility."
              : "Review feedback submitted for your authorised training courses."
        }
      />

      {membership.isError ? (
        <FeedbackPageState
          title="Unable to verify organisation access"
          description="Your organisation membership could not be loaded. Please refresh your membership information and try again."
        />
      ) : !organizationId ? (
        <FeedbackPageState
          title="No organisation selected"
          description="Select an organisation to access course feedback and your submitted reviews."
        />
      ) : !canViewFeedback ? (
        <FeedbackPageState
          title="Feedback access unavailable"
          description="Your current organisation role does not have permission to access feedback."
        />
      ) : (
        <>
          {isTrainee ? (
            <section className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-foreground text-base font-semibold">
                    Your feedback workspace
                  </h2>

                  <p className="text-muted-foreground mt-1 text-sm leading-6">
                    Choose a completed course and tell us about your learning
                    experience.
                  </p>
                </div>

                {!isEligibilityLoading && !hasEligibilityError ? (
                  <Badge
                    tone={eligibleCourses.length > 0 ? "warning" : "success"}
                  >
                    {eligibleCourses.length} awaiting feedback
                  </Badge>
                ) : null}
              </div>

              {isEligibilityLoading ? (
                <FeedbackWorkspaceSkeleton />
              ) : hasEligibilityError ? (
                <FeedbackEligibilityError
                  enrollments={enrollments}
                  traineeFeedback={traineeFeedback}
                />
              ) : (
                <Card className="overflow-hidden p-0">
                  <div className="border-border bg-muted/20 border-b px-4 py-4 sm:px-5">
                    <div className="flex items-center gap-3">
                      <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                        <ClipboardCheck size={19} aria-hidden="true" />
                      </span>

                      <div className="min-w-0">
                        <h3 className="text-foreground text-sm font-semibold">
                          Feedback progress
                        </h3>

                        <p className="text-muted-foreground mt-0.5 text-xs leading-5">
                          Your completed courses and feedback submission status.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="divide-border grid grid-cols-1 divide-y px-2 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-5">
                    <FeedbackMetric
                      label="Completed"
                      value={completedCourses.length}
                      description="Courses"
                    />

                    <FeedbackMetric
                      label="Awaiting"
                      value={eligibleCourses.length}
                      description="Need your review"
                    />

                    <FeedbackMetric
                      label="Submitted"
                      value={reviewedCourses.length}
                      description="Already reviewed"
                    />
                  </div>

                  <div className="border-border grid gap-5 border-t p-4 sm:p-5 lg:grid-cols-2">
                    {completedCourses.length === 0 ? (
                      <div className="border-border flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed px-5 py-9 text-center lg:col-span-2">
                        <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
                          <GraduationCap size={22} aria-hidden="true" />
                        </span>

                        <h3 className="text-foreground mt-4 text-sm font-semibold">
                          No completed courses yet
                        </h3>

                        <p className="text-muted-foreground mt-1.5 max-w-md text-sm leading-6">
                          Once you complete a course, it will appear here so you
                          can share your experience with the trainer and
                          organisation.
                        </p>
                      </div>
                    ) : (
                      <>
                        <CourseSelectionPanel
                          eligibleCourses={eligibleCourses}
                          reviewedCourses={reviewedCourses}
                          selectedCourseId={courseId}
                          onSelectCourse={handleCourseChange}
                        />

                        <FeedbackComposer
                          course={selectedCourse}
                          organizationId={organizationId}
                          onSubmitted={handleFeedbackSubmitted}
                        />
                      </>
                    )}
                  </div>
                </Card>
              )}
            </section>
          ) : null}

          <section className="space-y-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-foreground text-base font-semibold">
                {isTrainee
                  ? "Your feedback history"
                  : isAdmin
                    ? "Organisation feedback"
                    : "Course feedback"}
              </h2>

              <p className="text-muted-foreground text-sm leading-6">
                {isTrainee
                  ? "Review the feedback you have previously submitted."
                  : isAdmin
                    ? "Explore feedback across your organisation and manage its visibility."
                    : "Review feedback available for your authorised training courses."}
              </p>
            </div>

            <FeedbackRecordsPanel organizationId={organizationId} role={role} />
          </section>
        </>
      )}
    </div>
  );
}
