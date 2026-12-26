import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { StatCard } from "@/components/ui/StatCard.jsx";
import { Link } from "react-router";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileStack,
  Layers3,
  Plus,
  Settings2,
  Users
} from "@/components/ui/icons.jsx";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import {
  useCourses,
  useCourseStatusCounts
} from "@/features/courses/hooks/useCourses.js";

/**
 * Course lifecycle states displayed in the operational overview.
 * Keep these keys aligned with the backend course status values.
 */
const COURSE_STATUSES = [
  {
    key: "draft",
    label: "Draft",
    description: "Being prepared",
    icon: FileStack
  },
  {
    key: "published",
    label: "Published",
    description: "Available to learners",
    icon: BookOpen
  },
  {
    key: "ongoing",
    label: "In progress",
    description: "Currently running",
    icon: Clock3
  },
  {
    key: "completed",
    label: "Completed",
    description: "Successfully finished",
    icon: CheckCircle2
  }
];

/**
 * Management destinations available from the course workspace.
 */
const MANAGEMENT_TOOLS = [
  {
    label: "Course materials",
    description: "Organise documents, videos and learning resources.",
    href: "/workspace/course-materials",
    icon: FileStack
  },
  {
    label: "Curriculum builder",
    description: "Create and maintain your learning catalogue.",
    href: "/workspace/courses",
    icon: Layers3
  }
];

/**
 * Converts backend status values into readable labels.
 */
function statusLabel(status) {
  return String(status ?? "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Displays a course lifecycle status as a compact label.
 */
function CourseStatus({ status }) {
  return (
    <span className="border-border bg-muted/50 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium">
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

/**
 * Individual management navigation item.
 * The entire row is clickable and keyboard accessible.
 */
function ManagementToolLink({ icon: Icon, label, description, href }) {
  return (
    <Link
      to={href}
      className="group hover:bg-muted/60 focus-visible:ring-ring flex items-center gap-3 rounded-xl px-3 py-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      <span className="border-border bg-background text-muted-foreground group-hover:border-primary/30 group-hover:bg-primary/5 group-hover:text-primary flex size-10 shrink-0 items-center justify-center rounded-xl border transition-colors">
        <Icon size={18} aria-hidden="true" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="group-hover:text-primary block text-sm font-semibold transition-colors">
          {label}
        </span>
        <span className="text-muted-foreground mt-1 block text-xs leading-5">
          {description}
        </span>
      </span>

      <ArrowRight
        size={16}
        className="text-muted-foreground group-hover:text-primary shrink-0 transition-all group-hover:translate-x-1"
        aria-hidden="true"
      />
    </Link>
  );
}

/**
 * Course status metric card.
 */
function CourseStatCard({ count, loading, error, ...props }) {
  return (
    <StatCard
      {...props}
      value={
        <span aria-live="polite">
          {loading ? (
            <span className="bg-muted inline-block h-7 w-12 rounded-md motion-safe:animate-pulse" />
          ) : error ? (
            "Unavailable"
          ) : (
            count
          )}
        </span>
      }
    />
  );
}

/**
 * Operational landing page for course administrators and trainers.
 *
 * Composes the existing course APIs and links to established management
 * surfaces without introducing a separate course-management workflow.
 */
export function CourseManagementDashboardPage() {
  const { organizationId, role } = useCurrentOrganizationMembership();

  const isAdmin = role === "admin";

  const coursesQuery = useCourses({
    organizationId,
    page: 1,
    limit: 5,
    enabled: Boolean(organizationId)
  });
  const courseStatusQueries = useCourseStatusCounts({
    organizationId,
    statuses: COURSE_STATUSES.map(({ key }) => key),
    enabled: Boolean(organizationId)
  });

  const courses = coursesQuery.data?.items ?? [];
  const totalCourses = coursesQuery.data?.pagination?.total ?? courses.length;

  const managementTools = isAdmin
    ? [
        ...MANAGEMENT_TOOLS,
        {
          label: "Trainer assignments",
          description: "Manage trainer allocations and active assignments.",
          href: "/workspace/assignments",
          icon: Users
        },
        {
          label: "Organisation settings",
          description: "Configure your organisation's workspace.",
          href: "/workspace/organization-settings",
          icon: Settings2
        }
      ]
    : MANAGEMENT_TOOLS;

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Course operations"
        title="Course management"
        description="Plan, publish, and maintain your organisation's learning catalogue from one workspace."
        icon={BookOpen}
        actions={
          isAdmin ? (
            <Link
              to="/workspace/courses?action=create"
              className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-all hover:shadow-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <Plus size={17} aria-hidden="true" />
              Create course
            </Link>
          ) : null
        }
      />

      {!organizationId ? (
        <Card className="overflow-hidden border-dashed p-6 sm:p-10">
          <div className="mx-auto flex max-w-md flex-col items-center text-center">
            <span className="border-border bg-muted/50 text-muted-foreground flex size-14 items-center justify-center rounded-2xl border">
              <BookOpen size={25} aria-hidden="true" />
            </span>

            <h2 className="mt-5 text-lg font-semibold">
              Select an organisation first
            </h2>

            <p className="text-muted-foreground mt-2 text-sm leading-6">
              Course operations are isolated by organisation. Join or select an
              active organisation to access its learning workspace.
            </p>

            <Link
              to="/workspace/journey"
              className="bg-primary text-primary-foreground hover:bg-primary/90 mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            >
              View My journey
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </Card>
      ) : (
        <>
          {/* Course lifecycle overview */}
          <section
            aria-labelledby="course-overview-heading"
            className="space-y-1"
          >
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="bg-primary size-1.5 rounded-full"
                    aria-hidden="true"
                  />
                  <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    At a glance
                  </p>
                </div>

                <h2
                  id="course-overview-heading"
                  className="mt-1 text-lg font-semibold tracking-tight"
                >
                  Course overview
                </h2>

                <p className="text-muted-foreground mt-1 text-sm">
                  Track the lifecycle of your organisation's courses.
                </p>
              </div>

              <Link
                to="/workspace/courses"
                className="text-primary hover:text-primary/80 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium transition-colors"
              >
                Explore courses
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2 min-[480px]:gap-3 lg:grid-cols-4 lg:gap-4">
              {COURSE_STATUSES.map(({ key, ...status }) => {
                const query = courseStatusQueries[key];
                return (
                  <CourseStatCard
                    key={key}
                    {...status}
                    count={query?.data?.pagination?.total ?? 0}
                    loading={query?.isPending}
                    error={query?.isError}
                  />
                );
              })}
            </div>
          </section>

          {/* Recent courses and management tools */}
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
            <Card className="min-w-0 overflow-hidden p-0">
              {/* Section heading */}
              <div className="border-border flex items-center justify-between gap-4 border-b px-5 py-5 sm:px-6">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold tracking-tight">
                    Recent courses
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Your organisation's recently created courses.
                  </p>
                </div>

                <Link
                  to="/workspace/courses"
                  className="text-primary hover:bg-muted inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-2 text-sm font-medium transition-colors"
                >
                  View all
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              {/* Course list */}
              {coursesQuery.isPending ? (
                <div
                  className="divide-border divide-y px-5 sm:px-6"
                  role="status"
                >
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="flex items-center gap-4 py-4">
                      <div className="bg-muted size-9 shrink-0 animate-pulse rounded-lg" />

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="bg-muted h-4 w-2/5 animate-pulse rounded" />
                        <div className="bg-muted h-3 w-1/4 animate-pulse rounded" />
                      </div>

                      <div className="bg-muted size-4 animate-pulse rounded" />
                    </div>
                  ))}
                  <span className="sr-only">Loading courses...</span>
                </div>
              ) : coursesQuery.isError ? (
                <RequestErrorNotice
                  title="Could not load courses"
                  error={coursesQuery.error}
                  onRetry={coursesQuery.refetch}
                  retrying={coursesQuery.isFetching}
                  className="m-4 sm:m-5"
                />
              ) : courses.length === 0 ? (
                <div className="px-5 py-12 text-center sm:px-6">
                  <div className="bg-muted text-muted-foreground mx-auto flex size-11 items-center justify-center rounded-xl">
                    <BookOpen size={21} aria-hidden="true" />
                  </div>

                  <h3 className="mt-4 text-sm font-semibold">
                    No courses created yet
                  </h3>

                  <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-6">
                    Your organisation's courses will appear here once they have
                    been created.
                  </p>

                  {isAdmin ? (
                    <Link
                      to="/workspace/courses?action=create"
                      className="bg-primary text-primary-foreground hover:bg-primary/90 mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors"
                    >
                      <Plus size={16} aria-hidden="true" />
                      Create course
                    </Link>
                  ) : null}
                </div>
              ) : (
                <div className="divide-border divide-y px-5 sm:px-6">
                  {courses.slice(0, 5).map((course) => (
                    <Link
                      key={course.id}
                      to={`/workspace/courses/${course.id}`}
                      className="group focus-visible:ring-ring flex items-center gap-3 py-4 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:gap-4"
                    >
                      <span className="border-border bg-muted/40 text-muted-foreground group-hover:border-primary/30 group-hover:bg-primary/5 group-hover:text-primary flex size-10 shrink-0 items-center justify-center rounded-lg border transition-colors">
                        <BookOpen size={18} aria-hidden="true" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="group-hover:text-primary block truncate text-sm font-medium transition-colors">
                          {course.title ?? "Untitled course"}
                        </span>

                        <span className="mt-1.5 block">
                          <CourseStatus status={course.status} />
                        </span>
                      </span>

                      <ArrowRight
                        size={17}
                        className="text-muted-foreground group-hover:text-primary shrink-0 transition-all group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              )}

              {/* Footer */}
              {!coursesQuery.isPending &&
              !coursesQuery.isError &&
              totalCourses > courses.length ? (
                <div className="border-border border-t px-5 py-3 sm:px-6">
                  <Link
                    to="/workspace/courses"
                    className="text-muted-foreground hover:text-primary inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
                  >
                    View all {totalCourses} courses
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              ) : null}
            </Card>

            <Card className="min-w-0 overflow-hidden p-0">
              <div className="border-border border-b px-5 py-5 sm:px-6">
                <div className="flex items-center gap-2">
                  <span className="bg-muted/60 text-muted-foreground flex size-8 items-center justify-center rounded-lg">
                    <Settings2 size={16} aria-hidden="true" />
                  </span>

                  <h2 className="text-base font-semibold">Management tools</h2>
                </div>

                <p className="text-muted-foreground mt-2 text-xs leading-5 sm:text-sm">
                  Everything you need to manage course operations.
                </p>
              </div>

              <nav
                aria-label="Course management tools"
                className="space-y-1 p-2 sm:p-3"
              >
                {managementTools.map((tool) => (
                  <ManagementToolLink key={tool.href} {...tool} />
                ))}
              </nav>

              <div className="border-border bg-muted/30 mx-5 mt-2 mb-5 rounded-xl border p-4 sm:mx-6">
                <div className="flex items-start gap-3">
                  <span className="bg-background text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                    <Layers3 size={17} aria-hidden="true" />
                  </span>

                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      Keep learning organised
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-5">
                      Maintain course content and learning resources from one
                      central workspace.
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
