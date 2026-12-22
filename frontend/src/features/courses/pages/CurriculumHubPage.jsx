import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock3,
  CircleDashed,
  CircleX,
  Archive,
  CheckCircle2,
  GraduationCap,
  Search,
  ArrowRight
} from "@/components/ui/icons.jsx";

import { getCourses } from "@/features/courses/api/courses.api.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { CourseCard, CourseFact } from "../components/CourseCard.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const statusTones = {
  draft: "neutral",
  published: "success",
  ongoing: "warning",
  completed: "success",
  cancelled: "danger",
  archived: "neutral"
};

const statusIcons = {
  draft: CircleDashed,
  published: CheckCircle2,
  ongoing: Clock3,
  completed: CheckCircle2,
  cancelled: CircleX,
  archived: Archive
};

function CourseStatusBadge({ status }) {
  const Icon = statusIcons[status] ?? CircleDashed;

  return (
    <Badge
      tone={statusTones[status] ?? "neutral"}
      className="inline-flex items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <span className="inline-flex items-center gap-1.5">
        <Icon size={13} aria-hidden="true" />
        {status}
      </span>
    </Badge>
  );
}

const formatDate = (value) => {
  if (!value) return "Not scheduled";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
};

function formatSchedule(course) {
  if (!course.startDate) return "Schedule not set";
  if (!course.endDate) return `Starts ${formatDate(course.startDate)}`;
  return `${formatDate(course.startDate)} \u2013 ${formatDate(course.endDate)}`;
}

function CurriculumCourse({ course }) {
  return (
    <CourseCard
      label={course.category || "Course"}
      status={<CourseStatusBadge status={course.status} />}
      title={course.title || "Untitled course"}
      description={
        course.description || "No course description has been added."
      }
      actions={
        <>
          <Button asChild size="sm" className="flex-auto">
            <Link to={`/workspace/courses/${course.id}/curriculum`}>
              Build curriculum
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="flex-auto">
            <Link to={`/workspace/courses/${course.id}`}>Course details</Link>
          </Button>
        </>
      }
    >
      <div className="space-y-2.5">
        <CourseFact icon={CalendarDays}>{formatSchedule(course)}</CourseFact>
        <CourseFact icon={GraduationCap}>
          {course.status === "draft"
            ? "Ready to organize"
            : "Manage learning content"}
        </CourseFact>
      </div>
    </CourseCard>
  );
}

export function CurriculumHubPage() {
  const { organizationId } = useCurrentOrganizationMembership();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useCollectionViewMode(
    "curriculum-hub",
    "grid"
  );

  const term = useDeferredValue(search);

  const query = useQuery({
    queryKey: ["curriculum-hub", organizationId, page, term],
    enabled: Boolean(organizationId),
    queryFn: () =>
      getCourses({
        organizationId,
        page,
        limit: 12,
        ...(term.trim() ? { search: term.trim() } : {})
      })
  });

  const courses = query.data?.items ?? [];

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Course studio"
        title="Curriculum builder"
        description="Choose a course to organize its subjects, modules, lessons, learning resources, assessments and published versions."
        help={{
          title: "Build and publish a course curriculum",
          content:
            "Choose a course to edit its learning structure. Add sections, modules, lessons and resources in the course builder. Publishing creates the version learners follow; later edits can be reviewed before publishing."
        }}
      />

      {!organizationId ? (
        <Card className="border-border/75 flex flex-col items-center rounded-2xl px-5 py-12 text-center shadow-xs">
          <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-xl">
            <GraduationCap size={21} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-sm font-semibold">Select an organization</h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Choose an organization to access its course curricula.
          </p>
        </Card>
      ) : (
        <>
          <DataToolbar
            searchId="curriculum-course-search"
            searchLabel="Search courses"
            searchPlaceholder="Search courses by title..."
            searchValue={search}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            resultCount={courses.length}
            totalCount={query.data?.pagination?.total ?? courses.length}
            resultLabel="courses"
            isBusy={query.isFetching}
            hasActiveFilters={Boolean(search.trim())}
            onClearFilters={() => {
              setSearch("");
              setPage(1);
            }}
            view={viewMode}
            onViewChange={setViewMode}
            viewLabel="Course catalogue layout"
            actions={
              <Button asChild variant="outline" size="sm">
                <Link to="/workspace/courses">Create or manage courses</Link>
              </Button>
            }
          />

          <QueryState
            query={query}
            label="Loading course curricula"
            variant={viewMode === "grid" ? "curriculumHubCards" : "table"}
            rows={3}
            columns={5}
          >
            {courses.length > 0 ? (
              viewMode === "grid" ? (
                <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                  {courses.map((course) => (
                    <CurriculumCourse key={course.id} course={course} />
                  ))}
                </div>
              ) : (
                <DataTable
                  caption="Courses with curricula"
                  rows={courses}
                  getRowKey={(course) => course.id}
                  columns={[
                    {
                      key: "title",
                      label: "Course",
                      rowHeader: true,
                      render: (course) => (
                        <div className="min-w-0">
                          <p className="font-medium">
                            {course.title || "Untitled course"}
                          </p>
                          <p className="text-muted-foreground mt-1 line-clamp-2 text-xs font-normal">
                            {course.description ||
                              "No course description has been added."}
                          </p>
                        </div>
                      )
                    },
                    {
                      key: "status",
                      label: "Status",
                      render: (course) => (
                        <CourseStatusBadge status={course.status} />
                      )
                    },
                    {
                      key: "schedule",
                      label: "Schedule",
                      render: formatSchedule
                    },
                    {
                      key: "curriculum",
                      label: "Curriculum",
                      render: (course) =>
                        course.status === "draft"
                          ? "Ready to organize"
                          : "Manage learning content"
                    },
                    {
                      key: "actions",
                      label: "Actions",
                      width: "16rem",
                      actionMenu: false,
                      render: (course) => (
                        <TableActionsMenu
                          label={`Actions for ${course.title}`}
                          primary={
                            <Button asChild size="sm">
                              <Link
                                to={`/workspace/courses/${course.id}/curriculum`}
                              >
                                Build
                                <ArrowRight size={14} aria-hidden="true" />
                              </Link>
                            </Button>
                          }
                          actions={[
                            {
                              label: "View course details",
                              to: `/workspace/courses/${course.id}`
                            }
                          ]}
                        />
                      )
                    }
                  ]}
                />
              )
            ) : (
              <Card className="border-border/75 flex flex-col items-center rounded-2xl px-5 py-12 text-center shadow-xs">
                <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-xl">
                  <Search size={20} aria-hidden="true" />
                </span>

                <h2 className="mt-4 text-sm font-semibold">No courses found</h2>

                <p className="text-muted-foreground mt-1 max-w-sm text-xs leading-5">
                  No courses match your search. Try another search term or
                  create a course to start building its curriculum.
                </p>

                <Button asChild variant="outline" className="mt-5">
                  <Link to="/workspace/courses">Manage courses</Link>
                </Button>
              </Card>
            )}

            {query.data?.pagination && (
              <Pagination
                {...query.data.pagination}
                page={page}
                busy={query.isFetching}
                onChange={setPage}
              />
            )}
          </QueryState>
        </>
      )}
    </div>
  );
}
