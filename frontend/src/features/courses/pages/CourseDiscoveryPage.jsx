import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { CalendarDays, UserRound, RefreshCw } from "@/components/ui/icons.jsx";

import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { CourseCard, CourseFact } from "../components/CourseCard.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarInput,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourses } from "@/features/courses/hooks/useCourses.js";
import { useCreateEnrollment } from "@/features/enrollments/hooks/useEnrollments.js";
import {
  useCreateCourseEnrollmentRequest,
  useRespondToCourseInvitation
} from "@/features/enrollments/hooks/useCourseAdmissions.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

/**
 * Formats a course start date for catalogue display.
 *
 * @param {string | Date} value - Course start date.
 * @returns {string}
 */
function formatCourseDate(value) {
  if (!value) return "Date to be announced";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date to be announced";
  }

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

/**
 * Returns a readable label for a course's enrollment state.
 *
 * @param {object} course - Course record.
 * @returns {string}
 */
function getEnrollmentLabel(course) {
  if (course.enrollmentStatus) {
    return `Enrollment ${course.enrollmentStatus.replaceAll("_", " ")}`;
  }

  if (course.enrollmentRequestStatus === "pending") {
    return "Request pending";
  }

  if (course.enrollmentInvitationId) {
    return "Accept invitation";
  }

  if (course.enrollmentMode === "invitation_only") {
    return "Invitation required";
  }

  if (course.enrollmentMode === "approval_required") {
    return "Request to enroll";
  }

  if (course.enrollmentAvailability?.state === "full") {
    return "Course full";
  }

  if (course.enrollmentAvailability?.state === "closed") {
    return "Enrollment closed";
  }

  return "Enroll in course";
}

/**
 * Displays course learning details and outcomes.
 *
 * @param {{ course: object }} props - Course record.
 * @returns {JSX.Element}
 */
function CourseDetails({ course }) {
  return (
    <PanelDisclosure title="Course details & outcomes">
      <div className="mt-3 space-y-3 text-sm">
        {course.description && (
          <div>
            <h4 className="text-foreground mb-1 font-medium">
              About this course
            </h4>
            <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {course.description}
            </p>
          </div>
        )}

        {course.objectives?.length > 0 && (
          <div>
            <h4 className="text-foreground mb-1 font-medium">
              Course objectives
            </h4>
            <ul className="text-muted-foreground list-disc space-y-1 pl-5">
              {course.objectives.map((objective, index) => (
                <li key={index}>{objective}</li>
              ))}
            </ul>
          </div>
        )}

        {course.learningOutcomes?.length > 0 && (
          <div>
            <h4 className="text-foreground mb-1 font-medium">
              Learning outcomes
            </h4>
            <ul className="text-muted-foreground list-disc space-y-1 pl-5">
              {course.learningOutcomes.map((outcome, index) => (
                <li key={index}>{outcome}</li>
              ))}
            </ul>
          </div>
        )}

        {!course.description &&
          !course.objectives?.length &&
          !course.learningOutcomes?.length && (
            <p className="text-muted-foreground">
              Detailed course information will be shared by your trainer.
            </p>
          )}
      </div>
    </PanelDisclosure>
  );
}

/**
 * Displays the enrollment action and any course-specific enrollment feedback.
 *
 * @param {{ course: object, enroll: object, rowError?: string, onJoin: Function }} props
 * @returns {JSX.Element}
 */
function CourseEnrollmentAction({ course, actionPending, rowError, onJoin }) {
  const alreadyEnrolled = ["enrolled", "in_progress", "completed"].includes(
    course.enrollmentStatus
  );

  const canRequestWhenFull =
    course.enrollmentMode === "approval_required" &&
    course.enrollmentAvailability?.state === "full";
  const unavailable = Boolean(
    course.enrollmentAvailability &&
    course.enrollmentAvailability.state !== "open" &&
    !canRequestWhenFull
  );

  return (
    <div className="space-y-2">
      {alreadyEnrolled ? (
        <Button asChild className="w-full">
          <Link to={`/workspace/study/${course.id}`}>Open course study</Link>
        </Button>
      ) : (
        <Button
          className="w-full"
          disabled={
            actionPending ||
            Boolean(course.enrollmentStatus) ||
            course.enrollmentRequestStatus === "pending" ||
            unavailable
          }
          onClick={() => onJoin(course.id)}
        >
          {getEnrollmentLabel(course)}
        </Button>
      )}

      {rowError && (
        <p className="text-destructive text-sm" role="alert">
          {rowError}
        </p>
      )}
    </div>
  );
}

function CourseGridItem({
  course,
  cataloguePath,
  actionPending,
  rowError,
  onJoin
}) {
  const trainerName = [course.trainer?.firstName, course.trainer?.lastName]
    .filter(Boolean)
    .join(" ");
  const seats = course.enrollmentAvailability?.remainingSeats;

  return (
    <CourseCard
      label={course.category || "Organization training"}
      status={
        seats != null && (
          <Badge tone={seats ? "secondary" : "warning"}>
            {seats} {seats === 1 ? "seat" : "seats"} remaining
          </Badge>
        )
      }
      title={course.title}
      description={
        course.description ||
        "Your trainer will introduce the course objectives during training."
      }
      actions={
        <div className="grid w-full min-w-0 gap-2">
          <CourseEnrollmentAction
            course={course}
            actionPending={actionPending}
            onJoin={onJoin}
            rowError={rowError}
          />
          <div className="flex min-w-0 flex-wrap gap-2 [&>*]:flex-auto">
            <CourseDetails course={course} />
            <Button asChild variant="outline">
              <Link to={`${cataloguePath}/${course.id}`}>
                Preview curriculum
              </Link>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-2.5">
        {trainerName && (
          <CourseFact icon={UserRound}>Trainer: {trainerName}</CourseFact>
        )}
        <CourseFact icon={CalendarDays}>
          {course.startDate && "Starts "}
          {formatCourseDate(course.startDate)}
        </CourseFact>
      </div>
    </CourseCard>
  );
}

/**
 * Course discovery page entry point.
 *
 * @returns {JSX.Element}
 */
export function CourseDiscoveryPage() {
  const { organizationId } = useCurrentOrganizationMembership();

  return <Discovery key={organizationId} organizationId={organizationId} />;
}

/**
 * Loads and displays the published course catalogue.
 *
 * @param {{ organizationId: string }} props - Active organization context.
 * @returns {JSX.Element}
 */
function Discovery({ organizationId }) {
  const cataloguePath = "/workspace/course-catalogue";

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [draftSearch, setDraftSearch] = useState("");
  const [category, setCategory] = useState("");
  const [draftCategory, setDraftCategory] = useState("");
  const [sort, setSort] = useState("startDate:asc");
  const [view, setView] = useCollectionViewMode("course-discovery", "grid");
  const [rowErrors, setRowErrors] = useState({});

  const query = useCourses({
    organizationId,
    page,
    limit: 12,
    search: search || undefined,
    category: category || undefined,
    sortBy: sort.split(":")[0],
    sortOrder: sort.split(":")[1]
  });

  const enroll = useCreateEnrollment();
  const requestEnrollment = useCreateCourseEnrollmentRequest();
  const respondInvitation = useRespondToCourseInvitation();
  const actionPending =
    enroll.isPending ||
    requestEnrollment.isPending ||
    respondInvitation.isPending;

  /**
   * Creates an enrollment and keeps any course-specific failure visible.
   *
   * @param {string} courseId - Course to enroll in.
   * @returns {Promise<void>}
   */
  async function join(courseId) {
    const course = query.data?.items?.find((item) => item.id === courseId);
    try {
      if (course?.enrollmentMode === "approval_required") {
        await requestEnrollment.mutateAsync({ organizationId, courseId });
      } else if (course?.enrollmentMode === "invitation_only") {
        if (!course.enrollmentInvitationId) {
          throw new Error("A course invitation is required to join.");
        }
        await respondInvitation.mutateAsync({
          organizationId,
          invitationId: course.enrollmentInvitationId,
          response: "accept"
        });
      } else {
        await enroll.mutateAsync({
          organizationId,
          courseId,
          payload: {}
        });
      }

      setRowErrors((errors) => ({
        ...errors,
        [courseId]: null
      }));

      toast.success(
        course?.enrollmentMode === "approval_required"
          ? "Your enrollment request was sent."
          : "You are enrolled. Open My courses to begin."
      );
    } catch (error) {
      setRowErrors((errors) => ({
        ...errors,
        [courseId]: error.message
      }));

      await query.refetch();
      toast.error(error.message);
    }
  }

  function applyFilters(event) {
    event?.preventDefault();
    setSearch(draftSearch.trim());
    setCategory(draftCategory.trim());
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setDraftSearch("");
    setCategory("");
    setDraftCategory("");
    setSort("startDate:asc");
    setPage(1);
  }

  const hasActiveFilters = Boolean(
    search || category || sort !== "startDate:asc"
  );
  const courses = query.data?.items ?? [];

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Learning catalogue"
        title="Discover your next course"
        description="Explore published training, review learning outcomes, and find your next learning opportunity."
        help={{
          title: "Find training that fits your goals",
          content:
            "Browse the published courses available to your organization. Search, filter and sort the catalogue, then open a course to review its outcomes and schedule. Enrollment availability is controlled by your organization."
        }}
        actions={
          <Button asChild variant="outline">
            <Link to={"/workspace/my-learning"}>My courses</Link>
          </Button>
        }
      />

      <DataToolbar
        searchId="discover-search"
        searchLabel="Search courses by title"
        searchPlaceholder="Search courses..."
        searchSubmitLabel="Search"
        searchValue={draftSearch}
        onSearchChange={(value) => setDraftSearch(value.slice(0, 100))}
        onSearchSubmit={() => applyFilters()}
        filters={
          <>
            <DataToolbarInput
              id="discover-category"
              label="Filter courses by category"
              maxLength={100}
              onChange={(event) => setDraftCategory(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") applyFilters(event);
              }}
              placeholder="All categories"
              value={draftCategory}
            />
            <DataToolbarSelect
              id="discover-sort"
              label="Sort courses"
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
              value={sort}
            >
              <option value="startDate:asc">Starting soon</option>
              <option value="title:asc">Title A to Z</option>
              <option value="title:desc">Title Z to A</option>
              <option value="createdAt:desc">Newest courses</option>
            </DataToolbarSelect>
          </>
        }
        resultCount={courses.length}
        totalCount={query.data?.pagination?.total ?? courses.length}
        resultLabel="courses"
        isBusy={query.isFetching}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        view={view}
        onViewChange={setView}
        viewLabel="Course catalogue layout"
        actions={
          <Button
            type="button"
            variant="outline"
            aria-label={
              query.isFetching ? "Refreshing courses" : "Refresh courses"
            }
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw
              className={`size-4 ${query.isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        }
      />

      <div className="min-w-0 space-y-4">
        <QueryState
          query={query}
          label="Loading course catalogue"
          variant="table"
          view={view}
          gridVariant="courseCatalogueCards"
          columns={5}
          rows={4}
        >
          {courses.length > 0 ? (
            view === "grid" ? (
              <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                {courses.map((course) => (
                  <CourseGridItem
                    cataloguePath={cataloguePath}
                    course={course}
                    actionPending={actionPending}
                    key={course.id}
                    onJoin={join}
                    rowError={rowErrors[course.id]}
                  />
                ))}
              </div>
            ) : (
              <DataTable
                caption="Available courses"
                minWidth="68rem"
                rows={courses}
                getRowKey={(course) => course.id}
                columns={[
                  {
                    key: "course",
                    label: "Course",
                    rowHeader: true,
                    cellClassName: "min-w-64",
                    render: (course) => (
                      <div className="max-w-md min-w-0 space-y-1">
                        <p className="font-semibold">{course.title}</p>
                        <p className="text-muted-foreground line-clamp-2 text-xs font-normal">
                          {course.description ||
                            "Course outcomes will be shared by your trainer."}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "category",
                    label: "Category",
                    cellClassName: "min-w-36",
                    render: (course) =>
                      course.category || "Organization training"
                  },
                  {
                    key: "trainer",
                    label: "Trainer",
                    cellClassName: "min-w-40",
                    render: (course) =>
                      [course.trainer?.firstName, course.trainer?.lastName]
                        .filter(Boolean)
                        .join(" ") || "Not assigned"
                  },
                  {
                    key: "startDate",
                    label: "Starts",
                    cellClassName: "min-w-32",
                    render: (course) => formatCourseDate(course.startDate)
                  },
                  {
                    key: "availability",
                    label: "Availability",
                    cellClassName: "min-w-36",
                    render: (course) => {
                      const state =
                        course.enrollmentStatus ||
                        course.enrollmentAvailability?.state ||
                        "open";
                      const enrolled = [
                        "enrolled",
                        "in_progress",
                        "completed"
                      ].includes(state);
                      const label = state.replaceAll("_", " ");
                      return (
                        <div className="space-y-1">
                          <Badge
                            tone={
                              enrolled
                                ? "success"
                                : state === "open"
                                  ? "neutral"
                                  : "warning"
                            }
                          >
                            {label.charAt(0).toUpperCase() + label.slice(1)}
                          </Badge>
                          {course.enrollmentAvailability?.remainingSeats !=
                            null && (
                            <p className="text-muted-foreground text-xs">
                              {course.enrollmentAvailability.remainingSeats}{" "}
                              seats left
                            </p>
                          )}
                        </div>
                      );
                    }
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "10rem",
                    actionMenu: false,
                    render: (course) => (
                      <TableActionsMenu
                        label={`Actions for ${course.title}`}
                        primary={
                          <CourseEnrollmentAction
                            course={course}
                            actionPending={actionPending}
                            onJoin={join}
                            rowError={rowErrors[course.id]}
                          />
                        }
                        actions={[
                          {
                            label: "Preview curriculum",
                            to: `${cataloguePath}/${course.id}`
                          }
                        ]}
                      />
                    )
                  }
                ]}
              />
            )
          ) : (
            <EmptyState
              title="No courses found"
              description={
                hasActiveFilters
                  ? "Try changing your search or category filters to find available courses."
                  : "Check back when your organization publishes new training."
              }
            />
          )}

          <Pagination
            page={page}
            {...query.data?.pagination}
            onChange={setPage}
            busy={query.isFetching}
          />
        </QueryState>
      </div>
    </div>
  );
}
