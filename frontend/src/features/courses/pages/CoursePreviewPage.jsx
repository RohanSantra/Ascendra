import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Layers,
  Target,
  UserRound
} from "@/components/ui/icons.jsx";
import { getCoursePreview } from "../api/curriculum.api.js";
import { PublishedCurriculumPreview } from "../components/PublishedCurriculumPreview.jsx";
import { curriculumTotals } from "../utils/curriculumPreview.js";
import { useCreateEnrollment } from "@/features/enrollments/hooks/useEnrollments.js";
import {
  useCreateCourseEnrollmentRequest,
  useRespondToCourseInvitation
} from "@/features/enrollments/hooks/useCourseAdmissions.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { Badge } from "@/components/ui/Badge.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";

const dateLabel = (value) =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date(value)
      )
    : "To be announced";

/** One preview route supports the workspace catalogue and the dedicated learning space. */
export function CoursePreviewPage() {
  const { organizationId } = useCurrentOrganizationMembership();
  const { courseId } = useParams();
  return (
    <Preview
      key={`${organizationId}:${courseId}`}
      organizationId={organizationId}
      courseId={courseId}
    />
  );
}

function LearningGoals({ title, items, icon: Icon }) {
  if (!items?.length) return null;
  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-2">
        <Icon size={18} className="text-primary shrink-0" aria-hidden="true" />
        <h2 className="text-foreground font-semibold">{title}</h2>
      </div>
      <ul className="space-y-3">
        {items.map((item, index) => (
          <li key={index} className="flex items-start gap-2.5">
            <span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
            <p className="text-muted-foreground min-w-0 text-sm leading-6 break-words">
              {item}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Published course information and an explorable curriculum, with enrollment kept authoritative on the server. */
function Preview({ organizationId, courseId }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const query = useQuery({
    queryKey: ["course-preview", organizationId, viewer, courseId],
    queryFn: ({ signal }) =>
      getCoursePreview({ organizationId, courseId, signal }),
    enabled: Boolean(organizationId && courseId)
  });
  const enroll = useCreateEnrollment();
  const requestEnrollment = useCreateCourseEnrollmentRequest();
  const respondInvitation = useRespondToCourseInvitation();
  const actionPending =
    enroll.isPending ||
    requestEnrollment.isPending ||
    respondInvitation.isPending;
  const course = query.data;
  const canStudy =
    enroll.isSuccess ||
    ["enrolled", "in_progress", "completed"].includes(course?.enrollmentStatus);
  const totals = curriculumTotals(course?.sections ?? []);
  const statistics = [
    ["Sections", totals.sections],
    ["Modules", totals.modules],
    ["Lessons", totals.lessons],
    Number.isInteger(course?.resourceCount)
      ? ["Learning resources", course.resourceCount]
      : ["Required lessons", totals.required]
  ];
  const availability = course?.enrollmentAvailability;
  const canRequestWhenFull =
    course?.enrollmentMode === "approval_required" &&
    availability?.state === "full";
  const actionError =
    enroll.error ?? requestEnrollment.error ?? respondInvitation.error;

  async function joinCourse() {
    if (course?.enrollmentMode === "approval_required") {
      await requestEnrollment.mutateAsync({ organizationId, courseId });
    } else if (course?.enrollmentMode === "invitation_only") {
      await respondInvitation.mutateAsync({
        organizationId,
        invitationId: course.enrollmentInvitationId,
        response: "accept"
      });
    } else {
      await enroll.mutateAsync({ organizationId, courseId, payload: {} });
    }
  }
  const versionDiffers =
    course?.enrollmentCurriculumVersion > 0 &&
    course?.curriculumVersion > 0 &&
    course.enrollmentCurriculumVersion !== course.curriculumVersion;
  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10 [overflow-wrap:anywhere]">
      {!organizationId ? (
        <Card className="flex flex-col items-center px-5 py-12 text-center sm:py-14">
          <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
            <BookOpen size={23} aria-hidden="true" />
          </span>
          <h1 className="text-foreground mt-4 text-lg font-semibold tracking-tight">
            Choose an organisation
          </h1>
          <p className="text-muted-foreground mt-2 max-w-md text-sm leading-6">
            Select an organisation to preview this course.
          </p>
        </Card>
      ) : (
        <QueryState
          query={query}
          label="Loading published course..."
          variant="publishedCoursePreview"
        >
          {course && (
            <>
              <Card className="border-primary/15 from-primary/10 via-card to-card overflow-hidden bg-gradient-to-br p-0">
                <div className="space-y-5 p-5 sm:p-7">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      {course.category || "Course preview"}
                    </Badge>
                    {canStudy && (
                      <Badge tone="success">
                        {course.enrollmentStatus === "completed"
                          ? "Completed"
                          : "Enrolled"}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="max-w-3xl min-w-0">
                      <h1 className="text-foreground text-2xl font-semibold tracking-tight break-words sm:text-3xl">
                        {course.title}
                      </h1>
                      {course.description && (
                        <p className="text-muted-foreground mt-3 text-sm leading-7 break-words whitespace-pre-line">
                          {course.description}
                        </p>
                      )}
                      {course.trainerName && (
                        <p className="text-muted-foreground mt-4 flex items-center gap-2 text-sm">
                          <UserRound size={16} aria-hidden="true" />
                          Taught by{" "}
                          <span className="text-foreground font-medium">
                            {course.trainerName}
                          </span>
                        </p>
                      )}
                    </div>
                    <div className="w-full space-y-2 lg:max-w-56 lg:shrink-0">
                      {canStudy ? (
                        <Button asChild className="w-full">
                          <Link to={`/workspace/study/${courseId}`}>
                            Open course study
                          </Link>
                        </Button>
                      ) : course.enrollmentStatus ? (
                        <p
                          role="status"
                          className="text-muted-foreground text-sm leading-6"
                        >
                          Your enrollment is{" "}
                          {course.enrollmentStatus.replaceAll("_", " ")}.
                          Contact your organisation to review access.
                        </p>
                      ) : course.enrollmentRequestStatus === "pending" ? (
                        <p
                          role="status"
                          className="text-muted-foreground text-sm"
                        >
                          Your request is awaiting organization approval.
                        </p>
                      ) : (
                        <Button
                          className="w-full"
                          loading={actionPending}
                          disabled={Boolean(
                            (availability &&
                              availability.state !== "open" &&
                              !canRequestWhenFull) ||
                            (course.enrollmentMode === "invitation_only" &&
                              !course.enrollmentInvitationId)
                          )}
                          onClick={() =>
                            joinCourse().catch(() => query.refetch())
                          }
                        >
                          {course.enrollmentMode === "approval_required"
                            ? "Request to enroll"
                            : availability?.state === "full"
                              ? "Course full"
                              : availability?.state === "closed"
                                ? "Enrollment closed"
                                : course.enrollmentInvitationId
                                  ? "Accept invitation"
                                  : course.enrollmentMode === "invitation_only"
                                    ? "Invitation required"
                                    : course.enrollmentMode ===
                                        "approval_required"
                                      ? "Request to enroll"
                                      : "Enroll in course"}
                        </Button>
                      )}
                      <p className="text-muted-foreground text-xs leading-5">
                        {canStudy
                          ? "Continue your lessons and saved learning progress."
                          : "Explore the plan below. Enrol to access lesson files and assessments."}
                      </p>
                      {actionError && (
                        <div
                          role="alert"
                          className="border-destructive/20 bg-destructive/5 text-destructive flex items-start gap-2.5 rounded-xl border p-3 text-sm leading-6"
                        >
                          <CircleAlert
                            size={16}
                            className="mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <p className="min-w-0 break-words">
                            {actionError.message}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <dl className="border-border bg-border grid grid-cols-2 gap-px border-t sm:grid-cols-4">
                  {statistics.map(([label, value]) => (
                    <div key={label} className="bg-card px-5 py-4 sm:px-6">
                      <dt className="text-muted-foreground text-xs">{label}</dt>
                      <dd className="text-foreground mt-1 text-2xl font-semibold tabular-nums">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>

              <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
                <PublishedCurriculumPreview
                  course={{ ...course, id: course.id ?? courseId }}
                  canStudy={canStudy}
                />
                <aside
                  className="min-w-0 space-y-5 xl:sticky xl:top-24"
                  aria-label="Course information and learning goals"
                >
                  <Card className="space-y-4">
                    <div className="flex items-center gap-2">
                      <BookOpen
                        size={18}
                        className="text-primary"
                        aria-hidden="true"
                      />
                      <h2 className="text-foreground font-semibold">
                        Course information
                      </h2>
                    </div>
                    <dl className="space-y-4 text-sm">
                      <div className="flex items-start gap-3">
                        <CalendarDays
                          size={16}
                          className="text-muted-foreground mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Course schedule
                          </dt>
                          <dd className="text-foreground mt-1 leading-6">
                            {dateLabel(course.startDate)}
                            <span className="text-muted-foreground block text-xs">
                              to {dateLabel(course.endDate)}
                            </span>
                          </dd>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <Layers
                          size={16}
                          className="text-muted-foreground mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Lesson requirements
                          </dt>
                          <dd className="text-foreground mt-1">
                            {totals.required} required /{" "}
                            {totals.lessons - totals.required} optional
                          </dd>
                        </div>
                      </div>
                      {Number.isInteger(course.requiredAssessmentCount) && (
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Required assessments
                          </dt>
                          <dd className="text-foreground mt-1">
                            {course.requiredAssessmentCount}
                          </dd>
                        </div>
                      )}
                      {availability && (
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Course enrolment
                          </dt>
                          <dd className="text-foreground mt-1">
                            {availability.state === "open"
                              ? "Open for enrolment"
                              : availability.state === "full"
                                ? "All seats filled"
                                : "Enrolment unavailable"}
                            {Number.isInteger(availability.remainingSeats) && (
                              <span className="text-muted-foreground mt-1 block text-xs">
                                {availability.remainingSeats} seats remaining
                              </span>
                            )}
                          </dd>
                        </div>
                      )}
                      {course.curriculumPublishedAt && (
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Curriculum published
                          </dt>
                          <dd className="text-foreground mt-1">
                            {dateLabel(course.curriculumPublishedAt)}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {versionDiffers && (
                      <p className="border-border text-muted-foreground border-t pt-3 text-xs leading-6">
                        Your enrolment follows version{" "}
                        {course.enrollmentCurriculumVersion}. This preview shows
                        the currently published version{" "}
                        {course.curriculumVersion}.
                      </p>
                    )}
                  </Card>
                  <LearningGoals
                    title="Learning objectives"
                    items={course.objectives}
                    icon={Target}
                  />
                  <LearningGoals
                    title="Learning outcomes"
                    items={course.learningOutcomes}
                    icon={CheckCircle2}
                  />
                </aside>
              </div>
            </>
          )}
        </QueryState>
      )}
    </div>
  );
}
