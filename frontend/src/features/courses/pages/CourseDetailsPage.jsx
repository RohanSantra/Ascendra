import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  FileText,
  GraduationCap,
  MessageSquare,
  UserRound,
  Users
} from "@/components/ui/icons.jsx";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";

import { useCourse } from "@/features/courses/hooks/useCourses.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { courseStatusLabels } from "@/features/courses/schemas/course.schema.js";
import { EnrollmentPolicyEditor } from "@/features/courses/components/EnrollmentPolicyEditor.jsx";

const statusTones = {
  draft: "neutral",
  published: "success",
  ongoing: "warning",
  completed: "success",
  cancelled: "danger",
  archived: "neutral"
};

const COURSE_ID_PATTERN = /^[a-f\d]{24}$/i;

/** Formats backend date values without exposing invalid date strings. */
function formatDate(value) {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not scheduled";
  }

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(date);
}

/** Calculates the inclusive calendar duration between two valid dates. */
function getDuration(startDate, endDate) {
  if (!startDate || !endDate) return "Not scheduled";

  const start = new Date(startDate);
  const end = new Date(endDate);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end < start
  ) {
    return "Not scheduled";
  }

  const days =
    Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** Extracts a readable name from a populated trainer reference. */
function getTrainerName(trainer) {
  if (!trainer || typeof trainer === "string") {
    return "Trainer information unavailable";
  }

  return (
    [trainer.firstName, trainer.lastName].filter(Boolean).join(" ") ||
    "Trainer information unavailable"
  );
}

/** Resolves the display label for a course status. */
function getCourseStatus(status) {
  return courseStatusLabels[status] ?? status ?? "Unknown";
}

/** Displays a consistent course metadata item. */
function CourseMetadata({ icon: Icon, label, value }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="border-border/60 bg-muted/50 text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl border">
        <Icon size={17} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <dt className="text-muted-foreground text-xs font-medium">{label}</dt>

        <dd className="text-foreground mt-1 text-sm font-semibold break-words tabular-nums">
          {value || "Not available"}
        </dd>
      </div>
    </div>
  );
}

/** Displays a workspace destination with a clear navigation affordance. */
function WorkspaceCard({ icon: Icon, title, description, to }) {
  return (
    <Link
      to={to}
      className="group border-border/75 bg-card hover:border-primary/35 focus-visible:ring-ring flex min-h-28 min-w-0 items-start gap-3.5 rounded-2xl border p-4 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <span className="bg-muted/70 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors">
        <Icon size={19} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>

        <p className="text-muted-foreground mt-1 max-w-[65ch] text-xs leading-5">
          {description}
        </p>
      </div>

      <ArrowRight
        size={16}
        className="text-muted-foreground group-hover:text-primary mt-1 shrink-0 transition-transform group-hover:translate-x-1"
        aria-hidden="true"
      />
    </Link>
  );
}

/** Displays a consistent section heading and supporting description. */
function SectionHeading({ title, description, trailing }) {
  return (
    <div className="section-heading flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-foreground text-base font-semibold tracking-tight">
          {title}
        </h2>

        {description ? (
          <p className="text-muted-foreground mt-1 max-w-[65ch] text-sm leading-6">
            {description}
          </p>
        ) : null}
      </div>

      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}

/**
 * Displays a complete course overview and its associated workspace.
 *
 * Course information is loaded through the existing organization-scoped
 * course detail query. Workspace links retain the existing route contracts.
 */
export function CourseDetailsPage() {
  const { courseId } = useParams();
  const { organizationId, role } = useCurrentOrganizationMembership();

  const valid = COURSE_ID_PATTERN.test(courseId ?? "");

  const query = useCourse(organizationId, courseId, {
    enabled: valid
  });

  const course = query.data;

  const trainer = course?.trainer;

  const requirement =
    course?.requirement && typeof course.requirement === "object"
      ? course.requirement
      : null;

  const assignment =
    course?.trainerAssignment && typeof course.trainerAssignment === "object"
      ? course.trainerAssignment
      : null;

  const trainerName = getTrainerName(trainer);

  const workspaceItems = [
    {
      title: "Curriculum builder",
      description:
        "Build subjects, modules and lessons, then publish a learning version.",
      path: `courses/${courseId}/curriculum`,
      icon: BookOpen
    },
    {
      title: "Learning resources",
      description: "Access course materials and learning resources.",
      path: "course-materials",
      icon: BookOpen
    },
    {
      title: "Assessments",
      description: "Manage assessments and evaluate learning outcomes.",
      path: "assessments",
      icon: ClipboardCheck
    },
    {
      title: "Enrollments",
      description: "View and manage learners enrolled in this course.",
      path: "enrollments",
      icon: Users
    },
    {
      title: "Learning progress",
      description: "Review learner progress and course completion.",
      path: "learning-progress",
      icon: ChartNoAxesCombined
    },
    {
      title: "Feedback",
      description: "Review feedback associated with this course.",
      path: "feedback",
      icon: MessageSquare
    }
  ];

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      {/* The workspace breadcrumb supplies the parent destination. */}
      <div>
        <PageHeader
          eyebrow="Learning management / Courses"
          title="Course details"
          description="Explore course information, instructional ownership, schedule and associated learning activities."
        />
      </div>

      {!valid ? (
        <Card className="flex flex-col items-center px-5 py-12 text-center sm:py-14">
          <span className="border-destructive/15 bg-destructive/10 text-destructive flex size-12 items-center justify-center rounded-xl border">
            <CircleAlert size={23} aria-hidden="true" />
          </span>

          <h2 className="text-foreground mt-4 font-semibold">
            Invalid course link
          </h2>

          <p
            role="alert"
            className="text-muted-foreground mt-1 max-w-sm text-sm leading-6"
          >
            This course link is invalid. Return to the course catalog to select
            a valid course.
          </p>

          <Button asChild variant="outline" className="mt-5">
            <Link to="/workspace/courses">Back to courses</Link>
          </Button>
        </Card>
      ) : (
        <QueryState
          query={query}
          label="Loading course details…"
          variant="courseDetails"
        >
          {course && (
            <>
              {/* Course identity and description. */}
              <Card className="border-border/75 overflow-hidden rounded-2xl p-0 shadow-xs">
                <div className="p-5 sm:p-6 lg:p-7">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                      <span className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl sm:size-12">
                        <GraduationCap size={24} aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="text-muted-foreground/80 font-mono text-xs break-all">
                          COURSE / {course.id}
                        </p>

                        <h2 className="text-foreground mt-1 text-xl font-semibold tracking-tight break-words sm:text-2xl">
                          {course.title}
                        </h2>

                        <p className="text-muted-foreground mt-2 text-sm tabular-nums">
                          Created {formatDate(course.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 sm:pt-1">
                      <Badge tone={statusTones[course.status] ?? "neutral"}>
                        <span
                          className="mr-1.5 inline-block size-1.5 rounded-full bg-current"
                          aria-hidden="true"
                        />
                        {getCourseStatus(course.status)}
                      </Badge>
                    </div>
                  </div>

                  <div className="border-border/75 mt-6 border-t pt-5 sm:mt-7 sm:pt-6">
                    <h3 className="text-foreground text-sm font-semibold">
                      About this course
                    </h3>

                    <p className="text-muted-foreground mt-2 max-w-[65ch] text-sm leading-7 whitespace-pre-wrap">
                      {course.description ||
                        "No description has been provided for this course."}
                    </p>
                  </div>
                </div>
              </Card>

              {/* Course schedule and key metadata. */}
              <section className="space-y-3">
                <SectionHeading
                  title="Course overview"
                  description="Key scheduling and delivery information."
                />

                <Card className="border-border/75 rounded-2xl p-5 shadow-xs sm:p-6">
                  <dl className="grid gap-x-6 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
                    <CourseMetadata
                      icon={CalendarDays}
                      label="Start date"
                      value={formatDate(course.startDate)}
                    />

                    <CourseMetadata
                      icon={CalendarDays}
                      label="End date"
                      value={formatDate(course.endDate)}
                    />

                    <CourseMetadata
                      icon={Clock3}
                      label="Planned duration"
                      value={getDuration(course.startDate, course.endDate)}
                    />

                    <CourseMetadata
                      icon={ClipboardList}
                      label="Course status"
                      value={getCourseStatus(course.status)}
                    />
                  </dl>
                </Card>
              </section>

              {/* Trainer and assignment information. */}
              <section className="space-y-3">
                <SectionHeading
                  title="Instructional ownership"
                  description="Trainer assigned to deliver this course."
                />

                <Card className="border-border/75 rounded-2xl p-5 shadow-xs sm:p-6">
                  <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                    <span className="border-border/60 bg-muted/60 text-muted-foreground flex size-11 shrink-0 items-center justify-center rounded-full border">
                      <UserRound size={21} aria-hidden="true" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-foreground text-sm font-semibold sm:text-base">
                        {trainerName}
                      </h3>

                      {trainer?.email ? (
                        <p className="text-muted-foreground mt-1 text-sm break-all">
                          {trainer.email}
                        </p>
                      ) : null}

                      <dl className="border-border mt-5 grid gap-5 border-t pt-5 sm:grid-cols-2">
                        <CourseMetadata
                          icon={UserRound}
                          label="Trainer"
                          value={trainerName}
                        />

                        <CourseMetadata
                          icon={FileText}
                          label="Trainer assignment"
                          value={
                            assignment?.id ??
                            (typeof course.trainerAssignment === "string"
                              ? course.trainerAssignment
                              : null)
                          }
                        />
                      </dl>
                    </div>
                  </div>
                </Card>
              </section>

              {/* Associated training requirement. */}
              <section className="space-y-3">
                <SectionHeading
                  title="Linked training requirement"
                  description="The requirement associated with this course."
                />

                <Card className="border-border/75 rounded-2xl p-5 shadow-xs sm:p-6">
                  {requirement ? (
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
                        <ClipboardList size={19} aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-foreground text-sm font-semibold sm:text-base">
                          {requirement.title || "Training requirement"}
                        </h3>

                        {requirement.status ? (
                          <div className="mt-2">
                            <Badge tone="neutral">{requirement.status}</Badge>
                          </div>
                        ) : null}

                        {requirement.id ? (
                          <p className="text-muted-foreground mt-2 font-mono text-xs break-all">
                            {requirement.id}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
                        <ClipboardList size={19} aria-hidden="true" />
                      </span>

                      <p className="text-muted-foreground py-1 text-sm leading-6">
                        Requirement details are not available in the course
                        response.
                      </p>
                    </div>
                  )}
                </Card>
              </section>

              {/* Existing course workspace destinations. */}
              <section className="space-y-4">
                <SectionHeading
                  title="Course workspace"
                  description="Access the tools and activities associated with this course."
                  trailing={
                    <span className="text-muted-foreground text-xs">
                      {workspaceItems.length} workspace areas
                    </span>
                  }
                />

                <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                  {workspaceItems.map((item) => (
                    <WorkspaceCard
                      key={item.path}
                      icon={item.icon}
                      title={item.title}
                      description={item.description}
                      to={`/workspace/${item.path}?courseId=${encodeURIComponent(courseId)}`}
                    />
                  ))}
                </div>
              </section>

              {/* Enrollment configuration remains available to authorized roles. */}
              {["admin", "trainer"].includes(role) && (
                <EnrollmentPolicyEditor
                  organizationId={organizationId}
                  courseId={courseId}
                  status={course.status}
                />
              )}

              {/* Course record timestamps. */}
              <section className="space-y-3">
                <SectionHeading
                  title="Record information"
                  description="Creation and modification details for this course."
                />

                <Card className="border-border/75 rounded-2xl p-5 shadow-xs sm:p-6">
                  <dl className="grid gap-5 sm:grid-cols-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="border-border/60 bg-muted/50 text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl border">
                        <CalendarDays size={17} aria-hidden="true" />
                      </span>

                      <div className="min-w-0">
                        <dt className="text-muted-foreground text-xs font-medium">
                          Created on
                        </dt>

                        <dd className="text-foreground mt-1 text-sm font-semibold tabular-nums">
                          {formatDate(course.createdAt)}
                        </dd>
                      </div>
                    </div>

                    <div className="flex min-w-0 items-start gap-3">
                      <span className="border-border/60 bg-muted/50 text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl border">
                        <Clock3 size={17} aria-hidden="true" />
                      </span>

                      <div className="min-w-0">
                        <dt className="text-muted-foreground text-xs font-medium">
                          Last updated
                        </dt>

                        <dd className="text-foreground mt-1 text-sm font-semibold tabular-nums">
                          {formatDate(course.updatedAt)}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </Card>
              </section>

              {/* Consistent return navigation. */}
              <div className="border-border flex border-t pt-5">
                <Button asChild variant="outline" className="w-full sm:w-auto">
                  <Link to="/workspace/courses">
                    <ArrowLeft size={15} className="mr-2" aria-hidden="true" />
                    Back to course catalog
                  </Link>
                </Button>
              </div>
            </>
          )}
        </QueryState>
      )}
    </div>
  );
}
