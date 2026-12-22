import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { Link } from "react-router";
import {
  BookOpen,
  FileCheck,
  GraduationCap,
  TrendingUp,
  UsersRound,
  ArrowRight,
  ClipboardCheck,
  Clock3,
  CheckCircle2,
  AlertCircle,
  CalendarDays
} from "@/components/ui/icons.jsx";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { StatCard } from "@/components/ui/StatCard.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

const actionsByRole = {
  trainer: [
    [
      GraduationCap,
      "My trainer profile",
      "Maintain your professional details and availability.",
      "trainer-profiles"
    ],
    [
      FileCheck,
      "My competency evidence",
      "Submit supporting evidence and follow its review status.",
      "competency-evidence"
    ],
    [
      BookOpen,
      "Courses",
      "Manage your courses and deliver training.",
      "courses"
    ],
    [
      ClipboardCheck,
      "Assessments",
      "Create evaluations and review learning outcomes.",
      "assessments"
    ]
  ],
  trainee: [
    [
      BookOpen,
      "Enrollments",
      "Access the training you are enrolled in.",
      "enrollments"
    ],
    [
      FileCheck,
      "Course materials",
      "Find learning resources for your enrolled courses.",
      "course-materials"
    ],
    [
      ClipboardCheck,
      "Assessments",
      "Complete your course evaluations.",
      "assessments"
    ],
    [
      TrendingUp,
      "Learning progress",
      "Track completed materials and your learning progress.",
      "learning-progress"
    ]
  ]
};

const traineeRoutes = {
  enrollments: "/workspace/my-learning",
  "course-materials": "/workspace/course-materials",
  assessments: "/workspace/assessments",
  "learning-progress": "/workspace/learning-progress"
};

const getId = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id ?? "");

const getEnrollmentStatus = (status) => {
  const normalized = status?.toLowerCase();

  if (normalized === "completed") {
    return { label: "Completed", tone: "success", icon: CheckCircle2 };
  }

  if (normalized === "in_progress") {
    return { label: "In progress", tone: "warning", icon: Clock3 };
  }

  if (normalized === "enrolled") {
    return { label: "Enrolled", tone: "neutral", icon: BookOpen };
  }

  if (normalized === "withdrawn" || normalized === "cancelled") {
    return {
      label: normalized === "withdrawn" ? "Withdrawn" : "Cancelled",
      tone: "danger",
      icon: AlertCircle
    };
  }

  return {
    label: status?.replaceAll("_", " ") ?? "Unknown",
    tone: "neutral",
    icon: Clock3
  };
};

const formatDate = (value) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
};

/**
 * Displays a local query loading or error message.
 * Existing data remains visible if a background refetch fails.
 */
function QueryNotice({ query, label }) {
  if (query?.isPending) {
    return (
      <SectionSkeleton
        label={`Loading ${label}`}
        variant="memberActivityRows"
        className="py-1"
      />
    );
  }

  if (query?.isError) {
    return (
      <div
        className="border-destructive/30 bg-destructive/5 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
        role="alert"
      >
        <RequestErrorNotice
          title={"Could not load " + label}
          error={query.error}
          onRetry={query.refetch}
          retrying={query.isFetching}
        />

        <Button
          size="sm"
          variant="outline"
          onClick={() => query.refetch()}
          loading={query.isFetching}
          className="w-full sm:w-auto"
        >
          Retry
        </Button>
      </div>
    );
  }

  return null;
}

/**
 * Lightweight placeholder for dashboard list content.
 */
function ListSkeleton({ rows = 3 }) {
  return (
    <div className="divide-border divide-y" aria-label="Loading items">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 py-4">
          <div className="bg-muted size-10 shrink-0 animate-pulse rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="bg-muted h-4 w-2/5 animate-pulse rounded" />
            <div className="bg-muted h-3 w-1/4 animate-pulse rounded" />
          </div>
          <div className="bg-muted h-6 w-16 animate-pulse rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Trainer dashboard.
 *
 * Presents trainer-specific course and competency evidence information.
 * Query ownership remains with the parent workspace.
 */
function TrainerDashboard({ courses, pendingEvidence }) {
  const courseItems = courses?.data?.items ?? [];
  const pendingEvidenceCount = pendingEvidence?.data?.pagination?.total ?? 0;
  const totalCourses = courses?.data?.pagination?.total ?? 0;

  const courseCount = courses?.isPending
    ? "..."
    : courses?.isError
      ? "—"
      : totalCourses;

  const evidenceCount = pendingEvidence?.isPending
    ? "..."
    : pendingEvidence?.isError
      ? "—"
      : pendingEvidenceCount;

  return (
    <div className="min-w-0 space-y-7">
      <PageHeader
        eyebrow="Trainer workspace"
        title="Trainer dashboard"
        description="Manage your training responsibilities, maintain your professional profile, and review competency evidence."
      />

      {/* Trainer summary */}
      <section aria-label="Trainer summary" className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Your overview</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            A quick overview of your training activity.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard
            label="My courses"
            value={courseCount}
            description="Courses returned for your trainer account"
          />

          <StatCard
            label="Evidence awaiting review"
            value={evidenceCount}
            description="Your self-reported evidence submissions"
          />
        </div>
      </section>

      {/* Trainer work areas */}
      <section className="grid items-start gap-5 lg:grid-cols-2">
        <Card className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                <BookOpen size={19} aria-hidden="true" />
              </div>

              <div>
                <h2 className="font-semibold">My courses</h2>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Your assigned training courses
                </p>
              </div>
            </div>

            <Button asChild size="sm" variant="outline">
              <Link to="/workspace/courses">
                View courses
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <QueryNotice query={courses} label="your courses" />

          {courses?.isPending ? (
            <ListSkeleton />
          ) : courseItems.length > 0 ? (
            <div className="divide-border divide-y">
              {courseItems.map((course) => (
                <CourseRow key={getId(course)} course={course} />
              ))}
            </div>
          ) : (
            !courses?.isError && (
              <DashboardEmptyState
                icon={BookOpen}
                title="No courses assigned"
                description="Courses assigned to your trainer account will appear here."
                link="/workspace/courses"
                linkLabel="Open courses"
              />
            )
          )}

          {courses?.data?.pagination?.total > courseItems.length && (
            <p className="border-border text-muted-foreground border-t pt-3 text-xs">
              Showing {courseItems.length} courses from{" "}
              {courses.data.pagination.total} total courses.
            </p>
          )}
        </Card>

        <Card className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                <FileCheck size={19} aria-hidden="true" />
              </div>

              <div>
                <h2 className="font-semibold">Competency evidence</h2>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Your evidence submissions
                </p>
              </div>
            </div>

            <Button asChild size="sm" variant="outline">
              <Link to="/workspace/competency-evidence">
                Review evidence
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <QueryNotice query={pendingEvidence} label="your evidence status" />

          {!pendingEvidence?.isPending && !pendingEvidence?.isError && (
            <EvidenceSummary count={pendingEvidenceCount} />
          )}

          <div className="border-border bg-muted/30 rounded-lg border p-3">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Competency evidence verification is separate from organisation
              membership approval. Your evidence review does not change your
              membership status.
            </p>
          </div>
        </Card>
      </section>

      <QuickActions role="trainer" />
    </div>
  );
}

/**
 * Displays a course row with its current lifecycle status.
 */
function CourseRow({ course }) {
  const isAvailable =
    course.status === "published" || course.status === "ongoing";

  return (
    <div className="flex min-w-0 items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
          <BookOpen size={16} aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <Link
            className="hover:text-primary block text-sm font-medium break-words transition-colors"
            to={`/workspace/courses/${getId(course)}`}
          >
            {course.title}
          </Link>

          <p className="text-muted-foreground mt-1 text-xs capitalize">
            {course.status?.replaceAll("_", " ") ?? "Status unavailable"}
          </p>
        </div>
      </div>

      <Badge tone={isAvailable ? "success" : "neutral"}>
        {course.status?.replaceAll("_", " ") ?? "Unknown"}
      </Badge>
    </div>
  );
}

/**
 * Summary of the trainer's pending competency evidence.
 */
function EvidenceSummary({ count }) {
  return (
    <div className="border-border bg-muted/30 flex items-center gap-4 rounded-lg border p-4">
      <div className="bg-background text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
        {count > 0 ? (
          <Clock3 size={21} aria-hidden="true" />
        ) : (
          <CheckCircle2 size={21} aria-hidden="true" />
        )}
      </div>

      <div className="min-w-0">
        <p className="text-2xl font-semibold tabular-nums">{count}</p>
        <p className="text-muted-foreground text-sm">
          {count === 1
            ? "Submission awaiting verification"
            : "Submissions awaiting verification"}
        </p>
      </div>
    </div>
  );
}

/**
 * Trainee dashboard.
 *
 * Shows the learner's organization-scoped enrollment summary and
 * recently returned enrollment records.
 */
function TraineeDashboard({ enrollments }) {
  const items = enrollments?.data?.items ?? [];
  const totalEnrollments = enrollments?.data?.pagination?.total ?? 0;

  const enrollmentCount = enrollments?.isPending
    ? "..."
    : enrollments?.isError
      ? "—"
      : totalEnrollments;

  const inProgressCount = items.filter(
    (item) => item.status === "in_progress"
  ).length;

  const completedCount = items.filter(
    (item) => item.status === "completed"
  ).length;

  return (
    <div className="min-w-0 space-y-7">
      <PageHeader
        eyebrow="Learner workspace"
        title="My learning"
        description="Continue your learning journey, access your enrolled courses, and keep track of your training progress."
      />

      {/* Learner summary */}
      <section aria-label="Trainee summary" className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Learning overview</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Your enrollment activity in this organisation.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard
            label="My enrollments"
            value={enrollmentCount}
            description="Courses enrolled in this organization"
          />

          <Card className="flex min-w-0 flex-col justify-center gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                <TrendingUp size={19} aria-hidden="true" />
              </div>

              <div>
                <p className="text-sm font-medium">Learning activity</p>
                <p className="text-muted-foreground text-xs">
                  Based on the displayed enrollments
                </p>
              </div>
            </div>

            {enrollments?.isPending ? (
              <div className="bg-muted h-6 w-28 animate-pulse rounded" />
            ) : enrollments?.isError ? (
              <p className="text-muted-foreground text-sm">
                Activity summary unavailable.
              </p>
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <span>
                  <strong className="tabular-nums">{inProgressCount}</strong>{" "}
                  <span className="text-muted-foreground">In progress</span>
                </span>

                <span>
                  <strong className="tabular-nums">{completedCount}</strong>{" "}
                  <span className="text-muted-foreground">Completed</span>
                </span>
              </div>
            )}
          </Card>
        </div>
      </section>

      {/* Course discovery information */}
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
            <GraduationCap size={20} aria-hidden="true" />
          </div>

          <div className="min-w-0 space-y-1">
            <h2 className="font-semibold">Looking for a course?</h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Browse published courses and enrol when enrolment is open and
              seats are available. Your organisation administrator can also
              assign courses to you.
            </p>
          </div>
        </div>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link to="/workspace/course-catalogue">Browse course catalogue</Link>
        </Button>
      </Card>

      {/* Recent enrollments */}
      <Card className="min-w-0 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
              <BookOpen size={19} aria-hidden="true" />
            </div>

            <div>
              <h2 className="font-semibold">Recent enrollments</h2>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Your latest course enrollment records
              </p>
            </div>
          </div>

          <Button asChild size="sm" variant="outline">
            <Link to="/workspace/enrollments">
              View all
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <QueryNotice query={enrollments} label="your enrollments" />

        {enrollments?.isPending ? (
          <ListSkeleton />
        ) : items.length > 0 ? (
          <div className="divide-border divide-y">
            {items.map((enrollment) => (
              <EnrollmentRow key={getId(enrollment)} enrollment={enrollment} />
            ))}
          </div>
        ) : (
          !enrollments?.isError && (
            <DashboardEmptyState
              icon={BookOpen}
              title="No enrollments yet"
              description="Courses you are enrolled in will appear here. Contact your organisation administrator to learn about available training."
              link="/workspace/enrollments"
              linkLabel="View enrollments"
            />
          )
        )}

        {enrollments?.data?.pagination?.total > items.length && (
          <p className="border-border text-muted-foreground border-t pt-3 text-xs">
            Showing {items.length} recent enrollments from{" "}
            {enrollments.data.pagination.total} total.
          </p>
        )}
      </Card>

      <QuickActions role="trainee" />
    </div>
  );
}

/**
 * Displays one trainee enrollment and its current learning status.
 */
function EnrollmentRow({ enrollment }) {
  const course = enrollment.course;

  const courseId = typeof course === "string" ? course : getId(course);

  const courseTitle =
    course && typeof course === "object"
      ? (course.title ?? "Course details unavailable")
      : "Course details unavailable";

  const status = getEnrollmentStatus(enrollment.status);
  const StatusIcon = status.icon;
  const enrolledDate = formatDate(enrollment.enrolledAt);

  return (
    <div className="flex min-w-0 flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
          <BookOpen size={17} aria-hidden="true" />
        </div>

        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold break-words">{courseTitle}</p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge tone={status.tone}>
              <StatusIcon size={12} aria-hidden="true" />
              {status.label}
            </Badge>

            {enrolledDate && (
              <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                <CalendarDays size={12} aria-hidden="true" />
                Enrolled {enrolledDate}
              </span>
            )}
          </div>
        </div>
      </div>

      {courseId ? (
        <Button
          asChild
          size="sm"
          variant="outline"
          className="w-full shrink-0 sm:w-auto"
        >
          <Link to={`/workspace/study/${courseId}`}>
            Continue learning
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </Button>
      ) : (
        <span className="text-muted-foreground text-xs">
          Course unavailable
        </span>
      )}
    </div>
  );
}

/**
 * Provides role-specific navigation without duplicating dashboard layouts.
 */
function QuickActions({ role }) {
  const actions = actionsByRole[role] ?? [];

  if (actions.length === 0) return null;

  return (
    <section aria-label="Your workspace actions" className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">Your workspace</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Quick access to the tools and resources you use most.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {actions.map(([Icon, title, description, path]) => (
          <QuickActionCard
            key={path}
            icon={Icon}
            title={title}
            description={description}
            to={role === "trainee" ? traineeRoutes[path] : `/workspace/${path}`}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Reusable navigation card for role-specific workspace actions.
 */
function QuickActionCard({ icon: Icon, title, description, to }) {
  return (
    <Card className="group hover:border-primary/40 flex min-w-0 flex-col gap-3 transition-colors">
      <div className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
        <Icon size={20} aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-muted-foreground text-sm leading-relaxed">
          {description}
        </p>
      </div>

      <Link
        to={to}
        className="text-primary focus-visible:ring-ring inline-flex min-h-9 items-center gap-2 self-start text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
      >
        Open {title.toLowerCase()}
        <ArrowRight
          size={15}
          className="transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    </Card>
  );
}

/**
 * Shared empty state for dashboard list sections.
 */
function DashboardEmptyState({
  icon: Icon,
  title,
  description,
  link,
  linkLabel
}) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center">
      <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
        <Icon size={22} aria-hidden="true" />
      </div>

      <h3 className="mt-3 text-sm font-semibold">{title}</h3>

      <p className="text-muted-foreground mt-1 max-w-sm text-sm leading-relaxed">
        {description}
      </p>

      {link && (
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link to={link}>
            {linkLabel}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </Button>
      )}
    </div>
  );
}

/**
 * Role-aware workspace overview.
 *
 * Trainer and trainee dashboards receive their existing query objects.
 * Other roles retain the lightweight organisation workspace overview.
 */
export function MemberWorkspaceOverview({
  role,
  trainerCourses,
  pendingTrainerEvidence,
  traineeEnrollments
}) {
  const actions = actionsByRole[role];

  if (role === "trainer") {
    return (
      <TrainerDashboard
        courses={trainerCourses}
        pendingEvidence={pendingTrainerEvidence}
      />
    );
  }

  if (role === "trainee") {
    return <TraineeDashboard enrollments={traineeEnrollments} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Workspace overview"
        description={
          actions
            ? "Continue your learning and professional development."
            : "Find an organisation and check your membership status to get started."
        }
      />

      {actions ? (
        <QuickActions role={role} />
      ) : (
        <Card className="space-y-5">
          <div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-xl">
            <UsersRound size={24} aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-semibold">
              Your organisation workspace
            </h2>

            <p className="text-muted-foreground max-w-xl text-sm leading-relaxed">
              Request membership in an organisation or review the status of your
              existing requests to access your organisation workspace.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="w-full sm:w-auto">
              <Link to="/workspace/apply?path=individual">
                Explore organisations
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </Button>

            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link to="/workspace/journey">My journey</Link>
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
