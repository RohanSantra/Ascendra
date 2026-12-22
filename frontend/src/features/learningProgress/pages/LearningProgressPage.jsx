import { Link, useSearchParams } from "react-router";
import { useMemo } from "react";
import {
  BookOpen,
  ChartNoAxesCombined,
  History,
  Layers
} from "@/components/ui/icons.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { useCourses } from "@/features/courses/hooks/useCourses.js";
import { useEnrollments } from "@/features/enrollments/hooks/useEnrollments.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { CourseLearningProgressRecords } from "../components/CourseLearningProgressRecords.jsx";
import { CourseProgressSummary } from "../components/CourseProgressSummary.jsx";
import { LearnerCompletionOverview } from "../components/LearnerCompletionOverview.jsx";

const idOf = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id ?? "");
const tabs = [
  { id: "completion", label: "Course completion", icon: ChartNoAxesCombined },
  { id: "resources", label: "Resource activity", icon: Layers },
  { id: "history", label: "Activity history", icon: History }
];

/** Read-only progress reporting, with learning actions routed to the actual course study page. */
export function LearningProgressPage() {
  const membership = useCurrentOrganizationMembership();
  const { organizationId, role } = membership;
  const isTrainee = role === "trainee";
  const canView = ["admin", "trainer", "trainee"].includes(role);
  const [params, setParams] = useSearchParams();
  const enrollments = useEnrollments({
    organizationId,
    enabled: Boolean(organizationId && isTrainee),
    page: 1,
    limit: 100,
    fetchAllPages: true
  });
  const available = useCourses({
    organizationId,
    enabled: Boolean(organizationId && canView && !isTrainee),
    page: 1,
    limit: 100,
    fetchAllPages: true
  });
  const courses = useMemo(() => {
    const unique = new Map();
    if (isTrainee)
      for (const entry of enrollments.data?.items ?? []) {
        if (!["enrolled", "in_progress", "completed"].includes(entry.status))
          continue;
        const id = idOf(entry.course);
        if (id)
          unique.set(id, {
            id,
            title: entry.course?.title || "Course title unavailable",
            enrollmentStatus: entry.status
          });
      }
    else
      for (const course of available.data?.items ?? []) {
        const id = idOf(course);
        if (id)
          unique.set(id, {
            id,
            title: course.title || "Course title unavailable"
          });
      }
    return [...unique.values()];
  }, [isTrainee, enrollments.data, available.data]);
  const requestedCourse = params.get("courseId");
  const selected = requestedCourse
    ? (courses.find((course) => course.id === requestedCourse) ?? null)
    : courses.length === 1
      ? courses[0]
      : null;
  const activeTab = tabs.some((tab) => tab.id === params.get("tab"))
    ? params.get("tab")
    : "completion";
  const query = isTrainee ? enrollments : available;
  function selectCourse(id) {
    const next = new URLSearchParams(params);
    if (id) next.set("courseId", id);
    else next.delete("courseId");
    setParams(next);
  }
  function selectTab(id) {
    const next = new URLSearchParams(params);
    next.set("tab", id);
    if (selected) next.set("courseId", selected.id);
    setParams(next);
  }
  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10 [overflow-wrap:anywhere]">
      <PageHeader
        eyebrow={isTrainee ? "Your learning journey" : "Training oversight"}
        title={isTrainee ? "My learning progress" : "Learning progress"}
        description={
          isTrainee
            ? "See course completion, resource activity and learning history in separate views."
            : role === "admin"
              ? "Review learner activity across your organisation's courses."
              : "Review learner activity in the courses you deliver."
        }
        actions={
          isTrainee && (
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link to="/workspace/my-learning">My learning</Link>
            </Button>
          )
        }
      />
      {!organizationId ? (
        <Card>Select an organisation to view learning progress.</Card>
      ) : membership.isPending ? (
        <Card>
          <SectionSkeleton
            label="Checking your organisation access"
            variant="organizationAccess"
          />
        </Card>
      ) : membership.isError ? (
        <Card>
          <p role="alert" className="text-destructive text-sm">
            {membership.error?.message ||
              "Unable to verify organisation access."}
          </p>
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => membership.refetch()}
          >
            Retry access check
          </Button>
        </Card>
      ) : !canView ? (
        <Card>
          Learning progress is unavailable for your organisation role.
        </Card>
      ) : (
        <>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-foreground font-semibold">
                  Choose a course
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  {isTrainee
                    ? "Your enrolled courses, including completed training."
                    : "Courses available to your organisation role."}
                </p>
              </div>
              {!query.isPending && !query.isError && (
                <Badge tone="neutral">
                  {courses.length} {courses.length === 1 ? "course" : "courses"}
                </Badge>
              )}
            </div>
            {query.isError ? (
              <div className="space-y-3">
                <p role="alert" className="text-destructive text-sm">
                  {query.error?.message || "Courses could not be loaded."}
                </p>
                <Button variant="outline" onClick={() => query.refetch()}>
                  Retry loading courses
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="text-foreground grid min-w-0 flex-1 gap-2 text-sm font-medium">
                  Course
                  <select
                    aria-label="Progress course"
                    className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 min-h-11 w-full min-w-0 rounded-xl border px-3.5 py-2.5 font-normal transition outline-none focus-visible:ring-2"
                    value={selected?.id ?? ""}
                    onChange={(event) => selectCourse(event.target.value)}
                    disabled={query.isPending || !courses.length}
                  >
                    <option value="">
                      {query.isPending
                        ? "Loading courses..."
                        : "Select a course"}
                    </option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.title}
                      </option>
                    ))}
                  </select>
                </label>
                {selected && (
                  <Button
                    asChild
                    variant="outline"
                    className="w-full sm:w-auto"
                  >
                    <Link
                      to={
                        isTrainee
                          ? `/workspace/study/${selected.id}`
                          : `/workspace/courses/${selected.id}`
                      }
                    >
                      {isTrainee ? "Continue course" : "View course"}
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </Card>
          {!query.isPending && !query.isError && !courses.length && (
            <Card className="py-10 text-center">
              <BookOpen
                className="text-primary mx-auto"
                size={28}
                aria-hidden="true"
              />
              <h2 className="text-foreground mt-3 font-semibold">
                {isTrainee
                  ? "Your progress starts with a course"
                  : "No courses available"}
              </h2>
              <p className="text-muted-foreground mt-2 text-sm">
                {isTrainee
                  ? "Browse the catalogue and enrol to begin your learning journey."
                  : "Your accessible course progress will appear here."}
              </p>
              {isTrainee && (
                <Button asChild className="mt-4">
                  <Link to="/workspace/course-catalogue">
                    Browse course catalogue
                  </Link>
                </Button>
              )}
            </Card>
          )}
          {!selected && courses.length > 0 && (
            <Card className="py-10 text-center">
              <p className="text-muted-foreground text-sm">
                {requestedCourse
                  ? "The requested course is not available in this organisation. Choose a course above."
                  : "Select a course above to see its progress."}
              </p>
            </Card>
          )}
          {selected && (
            <div
              key={`${organizationId}:${selected.id}:${role}`}
              className="space-y-5"
            >
              {isTrainee ? (
                <>
                  <div
                    role="tablist"
                    aria-label="Learning progress sections"
                    className="border-border bg-card grid gap-1 rounded-xl border p-1.5 sm:grid-cols-3"
                  >
                    {tabs.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === id}
                        tabIndex={activeTab === id ? 0 : -1}
                        onKeyDown={(event) => {
                          const current = tabs.findIndex(
                            (tab) => tab.id === id
                          );
                          const nextIndex =
                            event.key === "Home"
                              ? 0
                              : event.key === "End"
                                ? tabs.length - 1
                                : event.key === "ArrowRight"
                                  ? (current + 1) % tabs.length
                                  : event.key === "ArrowLeft"
                                    ? (current + tabs.length - 1) % tabs.length
                                    : null;
                          if (nextIndex === null) return;
                          event.preventDefault();
                          selectTab(tabs[nextIndex].id);
                          const buttons =
                            event.currentTarget.parentElement.querySelectorAll(
                              '[role="tab"]'
                            );
                          buttons[nextIndex]?.focus();
                        }}
                        aria-controls="learning-progress-panel"
                        id={`progress-tab-${id}`}
                        onClick={() => selectTab(id)}
                        className={`focus-visible:ring-ring flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 ${activeTab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                      >
                        <Icon size={16} aria-hidden="true" />
                        {label}
                      </button>
                    ))}
                  </div>
                  <section
                    id="learning-progress-panel"
                    role="tabpanel"
                    aria-labelledby={`progress-tab-${activeTab}`}
                    className="space-y-4"
                  >
                    {activeTab === "completion" && (
                      <LearnerCompletionOverview
                        organizationId={organizationId}
                        courseId={selected.id}
                        enrollmentStatus={selected.enrollmentStatus}
                        onViewHistory={() => selectTab("history")}
                      />
                    )}
                    {activeTab === "resources" && (
                      <>
                        <Card className="space-y-3">
                          <h2 className="text-foreground font-semibold">
                            Resource activity
                          </h2>
                          <p className="text-muted-foreground max-w-[65ch] text-sm leading-6">
                            A separate summary of activity across the course's
                            active documents and videos. Assessment requirements
                            and assigned lesson completion are shown in Course
                            completion.
                          </p>
                          <Button
                            asChild
                            variant="outline"
                            className="w-full sm:w-auto"
                          >
                            <Link
                              to={`/workspace/course-materials?courseId=${selected.id}`}
                            >
                              View course resources
                            </Link>
                          </Button>
                        </Card>
                        <CourseProgressSummary
                          organizationId={organizationId}
                          courseId={selected.id}
                        />
                      </>
                    )}
                    {activeTab === "history" && (
                      <CourseLearningProgressRecords
                        organizationId={organizationId}
                        courseId={selected.id}
                        role={role}
                      />
                    )}
                  </section>
                </>
              ) : (
                <CourseLearningProgressRecords
                  organizationId={organizationId}
                  courseId={selected.id}
                  role={role}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
