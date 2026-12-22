import { useCallback, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock3,
  FileText,
  GraduationCap,
  ListChecks,
  PlayCircle,
  Target,
  Trophy
} from "@/components/ui/icons.jsx";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";

import { completeAndCertify } from "@/features/courses/api/curriculum.api.js";
import { StudyResource } from "../components/StudyResource.jsx";
import { StudyNavigationGuard } from "../components/StudyNavigationGuard.jsx";
import { CurriculumOutline } from "@/features/courses/components/CurriculumOutline.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourse } from "@/features/courses/hooks/useCourses.js";
import {
  useCurriculum,
  useCompletion
} from "@/features/courses/hooks/useCurriculum.js";
import {
  useCourseMaterials,
  useCourseMaterial
} from "@/features/courseMaterials/hooks/useCourseMaterials.js";

/**
 * Resolves a resource or lesson identifier from supported API shapes.
 *
 * @param {string|object|null|undefined} value
 * @returns {string}
 */
const refId = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id ?? "");

/**
 * Clamps a completion percentage to a valid progress range.
 *
 * @param {number|string|null|undefined} value
 * @returns {number}
 */
function getPercentage(value) {
  return Math.min(100, Math.max(0, Number(value) || 0));
}

/**
 * Displays a compact progress indicator.
 *
 * @param {{
 *   value: number,
 *   label: string,
 *   showValue?: boolean
 * }} props
 * @returns {JSX.Element}
 */
function StudyProgressBar({ value, label, showValue = false }) {
  const percentage = getPercentage(value);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground text-xs font-medium">
          {label}
        </span>

        {showValue && (
          <span className="text-foreground text-xs font-semibold tabular-nums">
            {percentage}%
          </span>
        )}
      </div>

      <div
        className="bg-muted h-2.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
      >
        <div
          className="bg-primary h-full rounded-full transition-[width] duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Small metric displayed in the course progress overview.
 *
 * @param {{
 *   icon: import("lucide-react").LucideIcon,
 *   label: string,
 *   value: string|number
 * }} props
 * @returns {JSX.Element}
 */
function StudyMetric({ icon: Icon, label, value }) {
  return (
    <div className="border-border bg-background flex min-w-0 items-center gap-3 rounded-xl border p-3">
      <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon size={17} aria-hidden="true" />
      </div>

      <div className="min-w-0">
        <p className="text-foreground text-sm font-semibold tabular-nums">
          {value}
        </p>
        <p className="text-muted-foreground mt-0.5 truncate text-xs">{label}</p>
      </div>
    </div>
  );
}

/**
 * Reusable heading for course study panels.
 *
 * @param {{
 *   icon: import("lucide-react").LucideIcon,
 *   title: string,
 *   description?: string,
 *   action?: import("react").ReactNode
 * }} props
 * @returns {JSX.Element}
 */
function StudyPanelHeading({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <Icon size={19} aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h2 className="text-foreground text-sm font-semibold">{title}</h2>

          {description && (
            <p className="text-muted-foreground mt-0.5 text-xs leading-5">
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
 * Course lesson navigation entry.
 *
 * @param {{
 *   lesson: object,
 *   selected: boolean,
 *   completed: boolean,
 *   onSelect: () => void
 * }} props
 * @returns {JSX.Element}
 */
function LessonNavigationItem({ lesson, selected, completed, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "step" : undefined}
      className={`group focus-visible:outline-ring flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
        selected
          ? "border-primary/30 bg-primary/10"
          : "hover:border-border hover:bg-muted/60 border-transparent"
      }`}
    >
      <span
        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${
          selected
            ? "bg-primary text-primary-foreground"
            : completed
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground"
        }`}
      >
        {completed ? (
          <CheckCircle2 size={15} aria-hidden="true" />
        ) : (
          <PlayCircle size={15} aria-hidden="true" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={`block text-sm leading-5 font-medium ${
            selected ? "text-primary" : "text-foreground"
          }`}
        >
          {lesson.title}
        </span>

        <span className="mt-1 flex flex-wrap items-center gap-2">
          {lesson.required === false && (
            <span className="text-muted-foreground text-xs">Optional</span>
          )}

          {completed && (
            <span className="text-primary inline-flex items-center gap-1 text-xs font-medium">
              <CheckCircle2 size={11} aria-hidden="true" />
              Completed
            </span>
          )}
        </span>
      </span>

      {selected && (
        <ChevronRight
          size={16}
          className="text-primary mt-1 shrink-0"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

/**
 * Learning console entry point.
 *
 * A courseId route parameter identifies the course being studied.
 */
export function CourseStudyPage() {
  const { courseId } = useParams();
  const { organizationId } = useCurrentOrganizationMembership();

  return (
    <CourseStudy
      key={`${organizationId}:${courseId}`}
      organizationId={organizationId}
      courseId={courseId}
    />
  );
}

/**
 * Main course study experience.
 *
 * Handles curriculum navigation, legacy material fallback, resource
 * restoration, completion tracking, and certificate generation.
 */
function CourseStudy({ organizationId, courseId }) {
  const flush = useRef(null);

  const registerFlush = useCallback((callback) => {
    flush.current = callback;

    return () => {
      if (flush.current === callback) flush.current = null;
    };
  }, []);

  const [params, setParams] = useSearchParams();
  const [legacyPage, setLegacyPage] = useState(1);
  const [contentsOpen, setContentsOpen] = useState(false);

  const course = useCourse(organizationId, courseId);
  const curriculum = useCurriculum(organizationId, courseId);
  const completion = useCompletion(organizationId, courseId);

  const legacy = useCourseMaterials({
    organizationId,
    courseId,
    page: legacyPage,
    limit: 30,
    status: "active",
    enabled: curriculum.isSuccess && !curriculum.data
  });

  const sections = curriculum.data?.sections ?? [];

  const lessons = sections.flatMap((section) =>
    section.modules.flatMap((unit) => unit.lessons)
  );

  const legacyTarget =
    !curriculum.data &&
    completion.data?.lessons?.find(
      (lesson) =>
        lesson.id ===
        (params.get("lesson") ?? completion.data?.resume?.lessonId)
    )?.id;

  const outsidePage = Boolean(
    legacy.isSuccess &&
    legacyTarget &&
    !legacy.data?.items?.some((material) => refId(material) === legacyTarget)
  );

  const resumeMaterial = useCourseMaterial({
    organizationId,
    courseId,
    materialId: legacyTarget,
    enabled: outsidePage
  });

  const allLessons = curriculum.data
    ? lessons
    : (legacy.data?.items ?? [])
        .map((material) => ({
          id: refId(material),
          title: material.title,
          materials: [refId(material)]
        }))
        .concat(
          outsidePage && resumeMaterial.data
            ? [
                {
                  id: refId(resumeMaterial.data),
                  title: resumeMaterial.data.title,
                  materials: [refId(resumeMaterial.data)]
                }
              ]
            : []
        );

  const selected =
    (completion.isSuccess ||
      (completion.data &&
        completion.isError &&
        (!completion.error?.status || completion.error.status >= 500))) &&
    (!outsidePage || resumeMaterial.isSuccess)
      ? (allLessons.find((lesson) => lesson.id === params.get("lesson")) ??
        allLessons.find(
          (lesson) => lesson.id === completion.data?.resume?.lessonId
        ) ??
        allLessons[0])
      : undefined;

  const resourceId =
    selected?.materials
      .map(refId)
      .find(
        (id) =>
          id ===
          (params.get("resource") ??
            (selected?.id === completion.data?.resume?.lessonId
              ? completion.data?.resume?.materialId
              : null))
      ) ?? refId(selected?.materials[0]);

  const index = allLessons.findIndex((lesson) => lesson.id === selected?.id);

  const states = new Map(
    (completion.data?.lessons ?? []).map((lesson) => [
      lesson.id,
      lesson.complete
    ])
  );

  const completedCount = completion.data?.completedLessons ?? 0;
  const totalCount = completion.data?.totalLessons ?? 0;
  const completionPercentage = getPercentage(
    completion.data?.completionPercentage
  );

  const select = (lesson, materialId) => {
    if (!lesson) return;

    setParams(
      {
        lesson: lesson.id,
        ...(materialId && { resource: materialId })
      },
      { replace: true }
    );

    setContentsOpen(false);
    document.getElementById("lesson-heading")?.focus();
  };

  const client = useQueryClient();

  const finish = useMutation({
    mutationFn: () => completeAndCertify({ organizationId, courseId }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["enrollments"] });
      client.invalidateQueries({ queryKey: ["certificates"] });
      client.invalidateQueries({
        queryKey: ["learning-home", organizationId]
      });
    }
  });

  const lessonButton = (lesson) => (
    <LessonNavigationItem
      key={lesson.id}
      lesson={lesson}
      selected={lesson.id === selected?.id}
      completed={Boolean(states.get(lesson.id))}
      onSelect={() => select(lesson)}
    />
  );

  const previousDisabled =
    index <= 0 || (outsidePage && selected?.id === legacyTarget);

  const nextDisabled =
    index >= allLessons.length - 1 ||
    (outsidePage && selected?.id === legacyTarget);

  const courseContents = (
    <Card className="overflow-hidden p-0">
      <div className="border-border bg-muted/30 border-b p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
              <ListChecks size={18} aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <h2 className="text-foreground text-sm font-semibold">
                Course curriculum
              </h2>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Your learning path
              </p>
            </div>
          </div>

          <Badge tone="neutral">{allLessons.length}</Badge>
        </div>

        <div className="mt-4">
          <StudyProgressBar
            value={completionPercentage}
            label={`${completedCount} of ${totalCount} completed`}
            showValue
          />
        </div>
      </div>

      <div className="p-3">
        <details open className="group">
          <summary className="text-muted-foreground hover:bg-muted hover:text-foreground flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-2 py-2 text-xs font-semibold transition-colors [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <BookOpen size={15} aria-hidden="true" />
              Lessons and modules
            </span>

            <ChevronDown
              size={15}
              className="shrink-0 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="mt-2 space-y-1">
            {curriculum.data ? (
              <CurriculumOutline
                sections={sections}
                renderLesson={lessonButton}
              />
            ) : (
              <nav aria-label="Course curriculum" className="space-y-1">
                {allLessons.map(lessonButton)}
              </nav>
            )}
          </div>
        </details>
      </div>

      <div className="border-border bg-muted/20 border-t p-3">
        <div className="flex items-center gap-2 px-1">
          <CheckCircle2
            size={14}
            className="text-primary shrink-0"
            aria-hidden="true"
          />
          <p className="text-muted-foreground text-xs">
            Your completed lessons are saved automatically.
          </p>
        </div>
      </div>
    </Card>
  );

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <StudyNavigationGuard
        flush={flush}
        routePath={`/workspace/study/${courseId}`}
      />

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          variant="outline"
          className="min-h-11 w-full justify-start sm:w-auto lg:hidden"
          onClick={() => setContentsOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={contentsOpen}
          disabled={course.isPending || curriculum.isPending}
        >
          <ListChecks size={16} aria-hidden="true" />
          Course contents
        </Button>
      </div>
      <ResponsivePanel
        open={contentsOpen}
        onOpenChange={setContentsOpen}
        title="Course contents"
        description="Choose a lesson to continue your course."
        size="md"
      >
        {courseContents}
      </ResponsivePanel>

      <QueryState
        query={course}
        label="Loading your course…"
        variant="courseStudyOverview"
      >
        <QueryState
          query={curriculum}
          label="Loading curriculum…"
          variant="curriculumOutline"
        >
          {/* Course heading */}
          <section className="border-border bg-card overflow-hidden rounded-2xl border">
            <div className="bg-muted/30 border-border border-b p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                  <div className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-xl sm:size-14">
                    <BookOpen size={25} aria-hidden="true" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">Course study</Badge>

                      {curriculum.data?.version && (
                        <span className="text-muted-foreground text-xs">
                          Version {curriculum.data.version}
                        </span>
                      )}
                    </div>

                    <h1 className="text-foreground mt-2 text-xl font-semibold tracking-tight sm:text-2xl">
                      {course.data?.title}
                    </h1>

                    <p className="text-muted-foreground mt-1 max-w-[65ch] text-sm leading-6">
                      Continue through your lessons, access course resources,
                      and track your learning progress.
                    </p>
                  </div>
                </div>

                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-11 w-full sm:w-auto"
                >
                  <Link to={`/workspace/assessments?courseId=${courseId}`}>
                    <ListChecks size={16} aria-hidden="true" />
                    Course assessments
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>

            <QueryState
              query={completion}
              label="Loading learning progress…"
              variant="courseStudyProgressMetrics"
            >
              {completion.data && (
                <div className="space-y-5 p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                        Your learning progress
                      </p>

                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-foreground text-3xl font-semibold tracking-tight tabular-nums">
                          {completionPercentage}%
                        </span>

                        <span className="text-muted-foreground text-sm">
                          course completed
                        </span>
                      </div>
                    </div>

                    <Badge
                      tone={
                        completionPercentage === 100 ? "success" : "neutral"
                      }
                    >
                      {completionPercentage === 100
                        ? "All lessons completed"
                        : "In progress"}
                    </Badge>
                  </div>

                  <StudyProgressBar
                    value={completionPercentage}
                    label="Overall course completion"
                  />

                  <div className="grid gap-3 sm:grid-cols-3">
                    <StudyMetric
                      icon={BookOpenCheck}
                      label="Lessons completed"
                      value={`${completedCount} / ${totalCount}`}
                    />

                    <StudyMetric
                      icon={PlayCircle}
                      label="Lessons remaining"
                      value={Math.max(0, totalCount - completedCount)}
                    />

                    <StudyMetric
                      icon={Target}
                      label="Pending assessments"
                      value={completion.data.pendingAssessments?.length ?? 0}
                    />
                  </div>

                  {completion.data.pendingAssessments?.length > 0 && (
                    <div className="border-border bg-muted/40 flex items-start gap-3 rounded-xl border p-3">
                      <div className="bg-background text-muted-foreground border-border flex size-9 shrink-0 items-center justify-center rounded-lg border">
                        <ListChecks size={17} aria-hidden="true" />
                      </div>

                      <div className="min-w-0">
                        <p className="text-foreground text-sm font-medium">
                          Required assessments remaining
                        </p>

                        <p className="text-muted-foreground mt-1 text-xs leading-5">
                          You have {completion.data.pendingAssessments.length}{" "}
                          required assessment(s) to pass before completing your
                          course.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </QueryState>
          </section>

          {/* Legacy resource pagination */}
          {!curriculum.data && (
            <QueryState
              query={legacy}
              label="Loading resources…"
              variant="studyResourceRows"
              rows={4}
            >
              {legacy.data && (
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-foreground text-sm font-semibold">
                        Course resources
                      </h2>
                      <p className="text-muted-foreground mt-1 text-xs">
                        Browse the available course learning materials.
                      </p>
                    </div>

                    <Badge tone="neutral">
                      {legacy.data.items?.length ?? 0} resources
                    </Badge>
                  </div>

                  <div className="border-border border-t pt-3">
                    <Pagination
                      page={legacyPage}
                      {...legacy.data.pagination}
                      onChange={setLegacyPage}
                      busy={legacy.isFetching}
                    />
                  </div>
                </Card>
              )}
            </QueryState>
          )}

          {/* Restore saved legacy resource */}
          {outsidePage && (
            <QueryState
              query={resumeMaterial}
              label="Restoring your saved resource…"
              variant="resumeResource"
            >
              <div className="border-border bg-muted/30 flex items-start gap-3 rounded-xl border p-4">
                <div className="bg-background text-primary border-border flex size-10 shrink-0 items-center justify-center rounded-lg border">
                  <FileText size={18} aria-hidden="true" />
                </div>

                <div className="min-w-0">
                  <p className="text-foreground text-sm font-medium">
                    Restoring your previous learning position
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Your saved resource is outside the current resource page.
                    You can browse other resources using the pagination above.
                  </p>
                </div>
              </div>
            </QueryState>
          )}

          {selected ? (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,19rem)_minmax(0,1fr)]">
              {/* Curriculum sidebar */}
              <aside
                aria-label="Course lessons"
                className="hidden min-w-0 lg:sticky lg:top-24 lg:block"
              >
                {courseContents}
              </aside>

              {/* Main lesson workspace */}
              <section
                aria-label="Lesson workspace"
                className="min-w-0 space-y-5"
              >
                <Card className="overflow-hidden p-0">
                  <div className="border-border bg-muted/20 border-b p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                          <PlayCircle size={18} aria-hidden="true" />
                        </span>

                        <div className="min-w-0">
                          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                            Current lesson
                          </p>
                          <p className="text-foreground mt-0.5 text-xs">
                            Lesson {index + 1} of {allLessons.length}
                          </p>
                        </div>
                      </div>

                      {states.get(selected.id) ? (
                        <Badge tone="success">
                          <CheckCircle2
                            size={13}
                            className="mr-1"
                            aria-hidden="true"
                          />
                          Completed
                        </Badge>
                      ) : (
                        <Badge tone="neutral">In progress</Badge>
                      )}
                    </div>

                    <div className="mt-4">
                      <StudyProgressBar
                        value={
                          allLessons.length > 0
                            ? ((index + 1) / allLessons.length) * 100
                            : 0
                        }
                        label="Position in course"
                      />
                    </div>
                  </div>

                  <div className="p-4 sm:p-6">
                    <div className="max-w-3xl">
                      <h2
                        id="lesson-heading"
                        tabIndex={-1}
                        className="text-foreground text-xl font-semibold tracking-tight outline-none sm:text-2xl"
                      >
                        {selected.title}
                      </h2>

                      {selected.description && (
                        <p className="text-muted-foreground mt-3 text-sm leading-7 whitespace-pre-wrap">
                          {selected.description}
                        </p>
                      )}
                    </div>

                    {selected.materials.length > 1 && (
                      <div className="border-border mt-6 border-t pt-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-foreground text-sm font-semibold">
                              Lesson resources
                            </h3>
                            <p className="text-muted-foreground mt-0.5 text-xs">
                              Select a resource to study
                            </p>
                          </div>

                          <Badge tone="neutral">
                            {selected.materials.length} resources
                          </Badge>
                        </div>

                        <nav
                          aria-label="Lesson resources"
                          className="flex flex-wrap gap-2"
                        >
                          {selected.materials.map((material, i) => (
                            <Button
                              key={refId(material)}
                              size="sm"
                              className="min-h-11 sm:min-h-9"
                              variant={
                                resourceId === refId(material)
                                  ? "primary"
                                  : "outline"
                              }
                              onClick={() => select(selected, refId(material))}
                            >
                              <FileText size={14} aria-hidden="true" />
                              Resource {i + 1}
                            </Button>
                          ))}
                        </nav>
                      </div>
                    )}
                  </div>
                </Card>

                {resourceId ? (
                  <div className="min-w-0">
                    <StudyResource
                      key={`${courseId}:${resourceId}`}
                      organizationId={organizationId}
                      courseId={courseId}
                      materialId={resourceId}
                      registerFlush={registerFlush}
                    />
                  </div>
                ) : (
                  <EmptyState
                    title="No resource selected"
                    description="There is currently no learning resource available for this lesson."
                  />
                )}

                {/* Lesson navigation */}
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-foreground text-sm font-semibold">
                        Keep learning
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {nextDisabled
                          ? "You have reached the end of the available lessons."
                          : "Move through your course at your own pace."}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                        disabled={previousDisabled}
                        onClick={() => select(allLessons[index - 1])}
                      >
                        <ChevronLeft size={16} aria-hidden="true" />
                        Previous
                      </Button>

                      <Button
                        size="sm"
                        className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                        disabled={nextDisabled}
                        onClick={() => select(allLessons[index + 1])}
                      >
                        Next lesson
                        <ChevronRight size={16} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </Card>
              </section>
            </div>
          ) : completion.isSuccess && (curriculum.data || legacy.isSuccess) ? (
            <EmptyState
              title="Your trainer is preparing this course"
              description="Published lessons and resources will appear here when they are available."
            />
          ) : null}

          {/* Course certification */}
          {completion.data?.certificationEnabled && (
            <Card className="border-primary/25 bg-primary/5 relative isolate overflow-hidden p-0">
              <div className="bg-primary/10 pointer-events-none absolute -top-16 -right-12 -z-10 size-48 rounded-full blur-3xl" />

              <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="flex min-w-0 items-start gap-4">
                  <div className="bg-background text-primary border-border flex size-12 shrink-0 items-center justify-center rounded-xl border">
                    <Trophy size={23} aria-hidden="true" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-foreground text-base font-semibold">
                        Complete your learning
                      </h2>

                      <Badge
                        tone={completion.data.eligible ? "success" : "neutral"}
                      >
                        {completion.data.eligible
                          ? "Ready to complete"
                          : "Requirements remaining"}
                      </Badge>
                    </div>

                    <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
                      Finish the required lessons and pass the required
                      assessments to complete your course and earn your
                      certificate.
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                  {finish.isSuccess ? (
                    <Button asChild>
                      <Link to="/workspace/certificates">
                        <Award size={16} aria-hidden="true" />
                        View certificate
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      disabled={!completion.data?.eligible}
                      loading={finish.isPending}
                      onClick={() => finish.mutate()}
                    >
                      <GraduationCap size={16} aria-hidden="true" />
                      Complete course
                    </Button>
                  )}

                  <p className="text-muted-foreground text-xs">
                    Certificate issued after successful completion
                  </p>
                </div>

                {finish.isError && (
                  <p role="alert" className="text-destructive w-full text-sm">
                    {finish.error.message}
                  </p>
                )}
              </div>
            </Card>
          )}

          {/* Required assessments */}
          {completion.data?.pendingAssessments?.length > 0 && (
            <Card className="space-y-4">
              <StudyPanelHeading
                icon={ListChecks}
                title="Required assessments"
                description="Complete these assessments to meet your course requirements."
                action={
                  <Badge tone="warning">
                    {completion.data.pendingAssessments.length} pending
                  </Badge>
                }
              />

              <div className="divide-border border-border divide-y border-y">
                {completion.data.pendingAssessments.map((id, i) => (
                  <div
                    key={id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                        <ListChecks size={17} aria-hidden="true" />
                      </div>

                      <div className="min-w-0">
                        <p className="text-foreground text-sm font-medium">
                          Required assessment {i + 1}
                        </p>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          Pass this assessment to fulfil your curriculum
                          requirements.
                        </p>
                      </div>
                    </div>

                    <Button asChild variant="outline" size="sm">
                      <Link to={`/workspace/assessments/${id}/take`}>
                        Open assessment
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Related course links */}
          <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-foreground text-sm font-semibold">
                More course options
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                Share feedback or catch up on organization updates.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to={`/workspace/feedback?courseId=${courseId}`}
                className="text-primary hover:text-primary/80 inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
              >
                Course feedback
                <ArrowRight size={14} aria-hidden="true" />
              </Link>

              <Link
                to="/workspace/announcements"
                className="text-primary hover:text-primary/80 inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
              >
                Organization announcements
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </QueryState>
      </QueryState>
    </div>
  );
}
