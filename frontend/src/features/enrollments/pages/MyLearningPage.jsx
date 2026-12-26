import { useState } from "react";
import { Link } from "react-router";

import { UpcomingActivities } from "@/features/calendar/UpcomingActivities.jsx";
import { CalendarDays, RefreshCw } from "@/components/ui/icons.jsx";
import {
  CourseCard,
  CourseFact
} from "@/features/courses/components/CourseCard.jsx";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useEnrollments } from "@/features/enrollments/hooks/useEnrollments.js";
import { CourseAdmissionsPanel } from "@/features/enrollments/components/CourseAdmissionsPanel.jsx";

const ENROLLMENT_STATUSES = [
  "enrolled",
  "in_progress",
  "completed",
  "withdrawn",
  "cancelled"
];

/**
 * Resolves the course ID from either a populated course object or a string ID.
 *
 * @name getCourseId
 */
function getCourseId(enrollment) {
  const course = enrollment?.course;

  if (typeof course === "string") {
    return course;
  }

  return course?.id ?? course?._id ?? "";
}

/**
 * Formats enrollment status for display.
 *
 * @name formatStatus
 */
function formatStatus(status = "") {
  return status.replaceAll("_", " ");
}

/**
 * Displays the enrollment status consistently across both layouts.
 *
 * @name EnrollmentStatus
 */
function EnrollmentStatus({ status }) {
  const tone =
    status === "completed"
      ? "success"
      : ["withdrawn", "cancelled"].includes(status)
        ? "neutral"
        : "warning";

  return (
    <Badge tone={tone} className="capitalize">
      {formatStatus(status)}
    </Badge>
  );
}

function LearningGridItem({ item }) {
  const courseId = getCourseId(item);
  const course = typeof item.course === "object" ? item.course : null;
  const enrolledAt = item.enrolledAt && new Date(item.enrolledAt);

  return (
    <CourseCard
      label={course?.category || "My enrollment"}
      status={<EnrollmentStatus status={item.status} />}
      title={course?.title || "Training course"}
      description={course?.description}
      actions={
        courseId ? (
          <>
            <Button className="flex-auto" asChild size="sm">
              <Link to={`/workspace/study/${courseId}`}>Open course</Link>
            </Button>
            <Button className="flex-auto" asChild size="sm" variant="outline">
              <Link
                to={`/workspace/assessments?courseId=${encodeURIComponent(courseId)}`}
              >
                Assessments
              </Link>
            </Button>
          </>
        ) : (
          <span className="text-muted-foreground text-sm">
            Course details are currently unavailable.
          </span>
        )
      }
    >
      {enrolledAt && !Number.isNaN(enrolledAt.getTime()) && (
        <CourseFact icon={CalendarDays}>
          Enrolled{" "}
          {enrolledAt.toLocaleDateString(undefined, { dateStyle: "medium" })}
        </CourseFact>
      )}
    </CourseCard>
  );
}

/**
 * Member learning page.
 *
 * @name MyLearningPage
 */
export function MyLearningPage() {
  const { organizationId } = useCurrentOrganizationMembership();

  return (
    <LearningContent key={organizationId} organizationId={organizationId} />
  );
}

/**
 * Organization-scoped learning catalogue.
 *
 * @name LearningContent
 */
function LearningContent({ organizationId }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [view, setView] = useCollectionViewMode("my-learning-table-first");

  const query = useEnrollments({
    organizationId,
    page,
    limit: 12,
    status: status || undefined
  });

  const items = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  const totalRecords = pagination?.total ?? items.length;

  function handleStatusChange(value) {
    setStatus(value);
    setPage(1);
  }

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Learning"
        title="My learning"
        description="Your enrolled training, resources, and next steps."
        help={{
          title: "Continue a course or review your progress",
          content:
            "Open a course to continue its lessons, review learning materials and complete assigned activities. Use the status filter to find current or completed training. Course enrollment is managed by your organization."
        }}
        actions={
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link to="/workspace/course-catalogue">Discover courses</Link>
          </Button>
        }
      />

      <UpcomingActivities />
      <CourseAdmissionsPanel organizationId={organizationId} />

      <section className="min-w-0 space-y-3">
        {/* Catalogue heading */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-foreground text-base font-semibold">
                Your courses
              </h2>

              {query.isFetching && !query.isLoading && (
                <Badge tone="neutral">Updating</Badge>
              )}
            </div>

            <p className="text-muted-foreground mt-1 text-sm">
              Pick up where you left off.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              <RefreshCw
                size={15}
                className={query.isFetching ? "animate-spin" : ""}
                aria-hidden="true"
              />
              {query.isFetching ? "Refreshing…" : "Refresh"}
            </Button>
          </div>
        </div>

        <DataToolbar
          filters={
            <DataToolbarSelect
              id="learning-status"
              label="Filter courses by enrollment status"
              visibleLabel="Status"
              value={status}
              onChange={(event) => handleStatusChange(event.target.value)}
            >
              <option value="">All statuses</option>
              {ENROLLMENT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {formatStatus(value)}
                </option>
              ))}
            </DataToolbarSelect>
          }
          resultCount={items.length}
          totalCount={totalRecords}
          resultLabel="courses"
          isBusy={query.isFetching}
          hasActiveFilters={Boolean(status)}
          onClearFilters={() => handleStatusChange("")}
          view={view === "list" ? "list" : view}
          onViewChange={(nextView) => setView(nextView)}
          viewLabel="My courses layout"
        />

        {/* Results */}
        <QueryState
          query={query}
          label="Loading your courses…"
          variant="table"
          view={view}
          gridVariant="myCourseCards"
          rows={3}
          columns={3}
        >
          {items.length > 0 ? (
            <>
              {view === "grid" ? (
                <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => (
                    <LearningGridItem key={item.id} item={item} />
                  ))}
                </div>
              ) : (
                <DataTable
                  caption="My course enrollments"
                  minWidth="39rem"
                  rows={items}
                  getRowKey={(item) => item.id}
                  columns={[
                    {
                      key: "course",
                      label: "Course",
                      rowHeader: true,
                      render: (item) => {
                        const courseId = getCourseId(item);
                        const title =
                          typeof item.course === "object"
                            ? item.course?.title
                            : null;
                        return courseId ? (
                          <Link
                            className="text-primary font-semibold underline-offset-4 hover:underline"
                            to={`/workspace/study/${courseId}`}
                          >
                            {title || "Training course"}
                          </Link>
                        ) : (
                          <span className="font-semibold">
                            {title || "Training course"}
                          </span>
                        );
                      }
                    },
                    {
                      key: "status",
                      label: "Status",
                      render: (item) => (
                        <EnrollmentStatus status={item.status} />
                      )
                    },
                    {
                      key: "actions",
                      label: "Actions",
                      actionMenu: false,
                      cellClassName: "min-w-52",
                      render: (item) => {
                        const courseId = getCourseId(item);
                        return courseId ? (
                          <TableActionsMenu
                            label={`Actions for ${typeof item.course === "object" ? item.course?.title || "course" : "course"}`}
                            primary={
                              <Button
                                asChild
                                size="sm"
                                className="min-h-11 w-full sm:w-auto"
                              >
                                <Link to={`/workspace/study/${courseId}`}>
                                  Open course
                                </Link>
                              </Button>
                            }
                            actions={[
                              {
                                label: "Assessments",
                                to: `/workspace/assessments?courseId=${encodeURIComponent(courseId)}`
                              }
                            ]}
                          />
                        ) : (
                          <span className="text-muted-foreground text-xs">
                            Course details unavailable
                          </span>
                        );
                      }
                    }
                  ]}
                />
              )}

              <Pagination
                page={page}
                {...pagination}
                busy={query.isFetching}
                onChange={setPage}
              />
            </>
          ) : (
            <Card className="px-4 py-10 sm:px-5">
              <EmptyState
                title="No courses found"
                description={
                  status
                    ? "There are no enrollments with this status. Try another status filter."
                    : "Your assigned training will appear here. Explore available courses to get started."
                }
                action={
                  status ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleStatusChange("")}
                    >
                      Clear filter
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link to="/workspace/course-catalogue">
                        Discover courses
                      </Link>
                    </Button>
                  )
                }
              />
            </Card>
          )}
        </QueryState>
      </section>
    </div>
  );
}
