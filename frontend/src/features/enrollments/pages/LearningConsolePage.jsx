import { useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  Clock3,
  GraduationCap,
  PlayCircle,
  Sparkles,
  Target,
  Library,
  ChevronRight
} from "@/components/ui/icons.jsx";

import { DashboardMetricCard } from "@/features/dashboards/components/DashboardMetricCard.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";

import { LearningSidebar } from "../components/LearningSidebar.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useLearningHome } from "../hooks/useLearningHome.js";

/**
 * Formats a date for dashboard metadata.
 *
 * @param {string|Date|null|undefined} value
 * @returns {string}
 */
function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

/**
 * Formats a course status for display.
 *
 * @param {string} status
 * @returns {string}
 */
function formatStatus(status) {
  return String(status ?? "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Returns the appropriate badge tone for a course status.
 *
 * @param {string} status
 * @returns {"success"|"neutral"|"warning"}
 */
function getStatusTone(status) {
  if (status === "completed") return "success";
  if (status === "in_progress") return "warning";
  return "neutral";
}

/**
 * Reusable dashboard section heading.
 *
 * @param {{
 *   id?: string,
 *   title: string,
 *   description?: string,
 *   icon?: import("lucide-react").LucideIcon,
 *   action?: import("react").ReactNode
 * }} props
 * @returns {JSX.Element}
 */
function DashboardSectionHeading({
  id,
  title,
  description,
  icon: Icon,
  action
}) {
  return (
    <div className="section-heading flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <Icon size={19} aria-hidden="true" />
          </div>
        )}

        <div className="min-w-0">
          <h2
            id={id}
            className="text-foreground text-base font-semibold tracking-tight"
          >
            {title}
          </h2>

          {description && (
            <p className="text-muted-foreground mt-1 text-sm leading-5">
              {description}
            </p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

/**
 * Small metadata item for course cards.
 *
 * @param {{icon: import("lucide-react").LucideIcon, children: import("react").ReactNode}} props
 * @returns {JSX.Element}
 */
function CourseMetadata({ icon: Icon, children }) {
  return (
    <div className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs">
      <Icon size={14} className="shrink-0" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </div>
  );
}

/**
 * Course card used in the learning home grid.
 *
 * @param {{item: object}} props
 * @returns {JSX.Element}
 */
function LearningCourseCard({ item }) {
  const isCompleted = item.status === "completed";
  const hasProgress = item.progressAvailable;

  const progress = Math.min(
    100,
    Math.max(0, Number(item.completionPercentage) || 0)
  );

  const actionLabel = isCompleted
    ? "Review course"
    : item.lastStudiedAt
      ? "Resume learning"
      : "Start learning";

  return (
    <Card className="group hover:border-primary/30 flex h-full flex-col gap-0 overflow-hidden p-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="border-border bg-muted/30 border-b p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="bg-background text-primary border-border flex size-11 shrink-0 items-center justify-center rounded-xl border shadow-sm">
            <BookOpen size={20} aria-hidden="true" />
          </div>

          <Badge tone={getStatusTone(item.status)}>
            {formatStatus(item.status)}
          </Badge>
        </div>

        <div className="mt-4 min-w-0">
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            Enrolled course
          </p>

          <h3 className="text-foreground mt-1 line-clamp-2 min-h-12 text-base leading-6 font-semibold">
            {item.course.title}
          </h3>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        {hasProgress ? (
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-muted-foreground text-xs font-medium">
                  Your progress
                </p>

                <p className="text-foreground mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                  {progress}
                  <span className="text-muted-foreground ml-0.5 text-sm font-medium">
                    %
                  </span>
                </p>
              </div>

              <div className="text-right">
                <p className="text-foreground text-sm font-semibold tabular-nums">
                  {item.completedLessons}/{item.totalLessons}
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Lessons completed
                </p>
              </div>
            </div>

            <div
              className="bg-muted h-2.5 overflow-hidden rounded-full"
              role="progressbar"
              aria-label={`${item.course.title} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="bg-primary h-full rounded-full transition-[width] duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs">
                {isCompleted ? "Course completed" : "Keep it going"}
              </span>

              {isCompleted && (
                <span className="text-primary flex items-center gap-1 text-xs font-medium">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  Completed
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-muted/50 flex flex-1 items-start gap-3 rounded-lg p-3">
            <Target
              size={17}
              className="text-muted-foreground mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <div>
              <p className="text-foreground text-sm font-medium">
                Progress not available
              </p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Curriculum progress details are currently unavailable for this
                course.
              </p>
            </div>
          </div>
        )}

        <div className="border-border mt-auto space-y-2.5 border-t pt-3">
          {item.lastStudiedAt ? (
            <CourseMetadata icon={Clock3}>
              Last opened {formatDate(item.lastStudiedAt)}
            </CourseMetadata>
          ) : (
            <CourseMetadata icon={BookOpen}>Not started yet</CourseMetadata>
          )}

          {item.deadlineAt && (
            <CourseMetadata icon={CalendarDays}>
              Deadline {formatDate(item.deadlineAt)}
            </CourseMetadata>
          )}
        </div>

        <Button
          asChild
          variant={isCompleted ? "outline" : "default"}
          size="sm"
          className="min-h-11 w-full justify-between"
        >
          <Link to={item.resumePath}>
            {actionLabel}
            <ArrowRight
              size={15}
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </Button>
      </div>
    </Card>
  );
}

/**
 * Learning console entry point.
 *
 * A courseId query parameter redirects directly to the selected
 * course learning experience.
 */
export function LearningConsolePage() {
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const { organizationId } = useCurrentOrganizationMembership();
  const courseId = params.get("courseId");

  if (courseId) {
    const remaining = new URLSearchParams(params);
    remaining.delete("courseId");
    return (
      <Navigate
        to={`/workspace/study/${encodeURIComponent(courseId)}${remaining.size ? `?${remaining}` : ""}${hash}`}
        replace
      />
    );
  }

  return <LearningHome key={organizationId} organizationId={organizationId} />;
}

/**
 * Main trainee learning dashboard.
 *
 * Displays learning metrics, resume recommendations, enrolled courses,
 * upcoming activities, certificates, and discoverable training.
 */
function LearningHome({ organizationId }) {
  const [page, setPage] = useState(1);
  const [view, setView] = useState("all");

  const query = useLearningHome({
    organizationId,
    page,
    view
  });

  const data = query.data;

  const recent = data?.items?.find(
    (item) => item.lastStudiedAt && item.status !== "completed"
  );

  const metrics = data
    ? [
        {
          label: "Enrolled courses",
          value: data.summary.total,
          icon: BookOpen,
          description: "Courses available to you"
        },
        {
          label: "Active courses",
          value: data.summary.active,
          icon: PlayCircle,
          description: "Training in progress"
        },
        {
          label: "Completed courses",
          value: data.summary.completed,
          icon: GraduationCap,
          description: "Successfully completed"
        },
        {
          label: "Certificates earned",
          value: data.summary.certificates,
          icon: Award,
          description: "Certificates issued to you"
        }
      ]
    : [];

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Learning overview"
        title="Your learning, all in one place"
        description="Pick up where you left off, keep track of your training, and discover what to learn next."
        actions={
          <Button asChild className="w-full sm:w-auto">
            <Link to="/workspace/course-catalogue">
              <Sparkles size={16} aria-hidden="true" />
              Discover courses
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <QueryState
        query={query}
        label="Loading your learning dashboard..."
        variant="learning"
      >
        {data && (
          <>
            <section aria-label="Learning summary" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-foreground text-sm font-semibold">
                    Your learning at a glance
                  </h2>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    An overview of your training activity and achievements
                  </p>
                </div>

                <Badge tone="neutral">Learning overview</Badge>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map((metric) => (
                  <DashboardMetricCard
                    key={metric.label}
                    label={metric.label}
                    value={metric.value}
                    icon={metric.icon}
                    description={metric.description}
                  />
                ))}
              </div>
            </section>

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="min-w-0 space-y-8">
                {recent && (
                  <section aria-label="Continue learning">
                    <Card className="border-primary/25 bg-primary/5 relative isolate overflow-hidden p-0 shadow-sm">
                      <div className="bg-primary/10 pointer-events-none absolute -top-20 -right-16 -z-10 size-64 rounded-full blur-3xl" />

                      <div className="bg-primary/5 pointer-events-none absolute -bottom-24 left-1/3 -z-10 size-48 rounded-full blur-3xl" />

                      <div className="relative flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-start gap-4">
                          <div className="bg-primary text-primary-foreground flex size-12 shrink-0 items-center justify-center rounded-xl shadow-sm sm:size-14">
                            <PlayCircle size={25} aria-hidden="true" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="success">Continue learning</Badge>

                              <span className="text-muted-foreground text-xs">
                                Your recent course
                              </span>
                            </div>

                            <h2 className="text-foreground mt-3 text-lg font-semibold tracking-tight sm:text-xl">
                              {recent.course.title}
                            </h2>

                            <p className="text-muted-foreground mt-1 max-w-[65ch] text-sm leading-6">
                              Pick up from your previous learning session and
                              keep moving towards course completion.
                            </p>

                            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                              {recent.lastStudiedAt && (
                                <span className="text-muted-foreground flex items-center gap-2 text-xs">
                                  <Clock3 size={14} aria-hidden="true" />
                                  Last studied{" "}
                                  {formatDate(recent.lastStudiedAt)}
                                </span>
                              )}

                              {recent.progressAvailable && (
                                <span className="text-foreground flex items-center gap-2 text-xs font-medium tabular-nums">
                                  <Target
                                    size={14}
                                    className="text-primary"
                                    aria-hidden="true"
                                  />
                                  {recent.completionPercentage}% complete
                                </span>
                              )}
                            </div>

                            {recent.progressAvailable && (
                              <div className="mt-4 max-w-md">
                                <div
                                  className="bg-muted h-2 overflow-hidden rounded-full"
                                  role="progressbar"
                                  aria-label={`${recent.course.title} progress`}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-valuenow={Math.min(
                                    100,
                                    Math.max(
                                      0,
                                      Number(recent.completionPercentage) || 0
                                    )
                                  )}
                                >
                                  <div
                                    className="bg-primary h-full rounded-full transition-[width] duration-500"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(
                                          0,
                                          Number(recent.completionPercentage) ||
                                            0
                                        )
                                      )}%`
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
                          <Button asChild className="w-full sm:w-auto">
                            <Link to={recent.resumePath}>
                              Resume learning
                              <ArrowRight size={16} aria-hidden="true" />
                            </Link>
                          </Button>

                          <p className="text-muted-foreground text-center text-xs">
                            Your progress is saved to your account
                          </p>
                        </div>
                      </div>
                    </Card>
                  </section>
                )}

                <section
                  aria-labelledby="learning-courses-heading"
                  className="space-y-5"
                >
                  <DashboardSectionHeading
                    id="learning-courses-heading"
                    icon={Library}
                    title="Your courses"
                    description="Manage your learning journey and continue where you left off."
                    action={
                      <Button asChild variant="ghost" size="sm">
                        <Link to="/workspace/my-learning">
                          View all
                          <ArrowUpRight size={15} aria-hidden="true" />
                        </Link>
                      </Button>
                    }
                  />

                  <div className="border-border bg-card overflow-hidden rounded-xl border">
                    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <div className="bg-muted text-muted-foreground flex size-9 items-center justify-center rounded-lg">
                          <BookMarked size={17} aria-hidden="true" />
                        </div>

                        <div>
                          <p className="text-foreground text-sm font-semibold">
                            Course library
                          </p>

                          <p className="text-muted-foreground mt-0.5 text-xs">
                            Find the training you want to continue
                          </p>
                        </div>
                      </div>

                      <label className="flex w-full items-center gap-2 sm:w-auto">
                        <span className="text-muted-foreground text-xs font-medium">
                          Show
                        </span>

                        <select
                          aria-label="Learning home course filter"
                          className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 min-h-11 w-full min-w-40 rounded-xl border px-3.5 text-sm transition outline-none focus-visible:ring-2 sm:w-auto"
                          value={view}
                          onChange={(event) => {
                            setView(event.target.value);
                            setPage(1);
                          }}
                        >
                          <option value="all">All courses</option>
                          <option value="active">Active courses</option>
                          <option value="completed">Completed courses</option>
                        </select>
                      </label>
                    </div>

                    <div className="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
                      <p className="text-muted-foreground text-xs">
                        {view === "all"
                          ? "All your available enrolled courses"
                          : view === "active"
                            ? "Courses currently in progress"
                            : "Your successfully completed courses"}
                      </p>

                      <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                        <BookOpen size={13} aria-hidden="true" />
                        Sorted by recent activity
                      </span>
                    </div>
                  </div>

                  {data.items.length > 0 ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      {data.items.map((item) => (
                        <LearningCourseCard key={item.id} item={item} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title={
                        view === "completed"
                          ? "No completed courses yet"
                          : "No courses in this view"
                      }
                      description="Explore your organization's available courses or choose another filter to see your training."
                      action={
                        <Button asChild variant="outline">
                          <Link to="/workspace/course-catalogue">
                            Explore courses
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                        </Button>
                      }
                    />
                  )}

                  <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-muted-foreground text-xs">
                      Browse your enrolled courses and their current progress.
                    </p>

                    <Pagination
                      {...data.pagination}
                      busy={query.isFetching}
                      onChange={setPage}
                    />
                  </div>

                  <Link
                    className="group border-border bg-muted/20 hover:border-primary/30 hover:bg-muted/40 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors"
                    to="/workspace/enrollments"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-background text-primary border-border flex size-9 shrink-0 items-center justify-center rounded-lg border">
                        <GraduationCap size={17} aria-hidden="true" />
                      </div>

                      <div className="min-w-0">
                        <p className="text-foreground text-sm font-medium">
                          View enrollment records
                        </p>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          Review your course enrollment history
                        </p>
                      </div>
                    </div>

                    <ChevronRight
                      size={18}
                      className="text-muted-foreground group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                </section>
              </div>

              <LearningSidebar
                certificates={data.certificates}
                discoverable={data.discoverable}
              />
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
