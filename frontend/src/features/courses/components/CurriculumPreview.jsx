import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  Sparkles
} from "@/components/ui/icons.jsx";
import { CurriculumOutline } from "./CurriculumOutline.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import {
  useCourseMaterial,
  useCourseMaterialAccess
} from "@/features/courseMaterials/hooks/useCourseMaterials.js";

function getLessons(sections) {
  let ordinal = 0;

  return sections.flatMap((section, sectionIndex) =>
    (section.modules ?? []).flatMap((module, moduleIndex) =>
      (module.lessons ?? []).map((lesson) => ({
        ...lesson,
        ordinal: ++ordinal,
        sectionIndex,
        moduleIndex,
        sectionTitle: section.title,
        moduleTitle: module.title
      }))
    )
  );
}

function SummaryMetric({ icon: Icon, label, value }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 px-3 py-2.5 sm:px-4">
      <span className="bg-background/80 text-primary grid size-8 shrink-0 place-items-center rounded-lg">
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-foreground text-sm font-semibold tabular-nums">
          {value}
        </p>
        <p className="text-muted-foreground truncate text-xs">{label}</p>
      </div>
    </div>
  );
}

export function CurriculumPreview({ sections, organizationId, courseId }) {
  const safeSections = Array.isArray(sections) ? sections : [];
  const lessons = getLessons(safeSections);
  const modules = safeSections.flatMap((section) => section.modules ?? []);
  const resourceCount = lessons.reduce(
    (total, lesson) => total + (lesson.materials?.length ?? 0),
    0
  );
  const [selectedId, setSelectedId] = useState(lessons[0]?.id ?? "");
  const selectedIndex = lessons.findIndex((lesson) => lesson.id === selectedId);
  const selected = lessons[selectedIndex] ?? lessons[0];

  function selectLesson(lesson) {
    setSelectedId(lesson.id);
  }

  return (
    <section
      aria-label="Draft learner preview"
      className="min-w-0 space-y-5 sm:space-y-6"
    >
      <Card className="border-primary/15 from-primary/10 via-card to-card overflow-hidden bg-gradient-to-br p-0 shadow-sm">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
              <Sparkles size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                Learner experience
              </p>
              <h2 className="text-foreground mt-1 text-lg font-semibold tracking-tight sm:text-xl">
                Preview this course as a learner
              </h2>
              <p className="text-muted-foreground mt-1.5 max-w-2xl text-sm leading-6">
                Review the lesson flow and open attached resources. This preview
                includes your current draft and does not publish changes or
                record learning progress.
              </p>
            </div>
          </div>
          <Badge tone="warning" className="self-start">
            Draft preview
          </Badge>
        </div>

        <div className="border-border/80 bg-background/35 grid grid-cols-2 divide-x divide-y border-t sm:grid-cols-4 sm:divide-y-0">
          <SummaryMetric
            icon={BookOpen}
            label="Sections"
            value={safeSections.length}
          />
          <SummaryMetric icon={Layers} label="Modules" value={modules.length} />
          <SummaryMetric
            icon={CheckCircle2}
            label="Lessons"
            value={lessons.length}
          />
          <SummaryMetric
            icon={FileText}
            label="Attached resources"
            value={resourceCount}
          />
        </div>
      </Card>

      {selected ? (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.8fr)]">
          <Card className="min-w-0 overflow-hidden p-0">
            <div className="border-border bg-muted/20 flex items-center justify-between gap-3 border-b px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg">
                  <BookOpen size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-foreground text-sm font-semibold">
                    Course outline
                  </h3>
                  <p className="text-muted-foreground text-xs">
                    {lessons.length} lessons in this draft
                  </p>
                </div>
              </div>
              <span className="text-muted-foreground text-xs tabular-nums">
                {selected.ordinal} / {lessons.length}
              </span>
            </div>

            <div className="p-2.5 sm:p-3">
              <CurriculumOutline
                sections={safeSections}
                renderLesson={(lesson) => {
                  const entry = lessons.find((item) => item.id === lesson.id);
                  const isSelected = selected.id === lesson.id;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      aria-current={isSelected ? "step" : undefined}
                      aria-label={`Preview lesson ${entry?.ordinal ?? ""}: ${lesson.title}`}
                      onClick={() => entry && selectLesson(entry)}
                      className={`focus-visible:ring-ring flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 ${isSelected ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted/70"}`}
                    >
                      <span
                        className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold tabular-nums ${isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                      >
                        {entry?.ordinal ?? "•"}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {lesson.title}
                      </span>
                      {lesson.required === false && (
                        <span className="text-muted-foreground shrink-0 text-xs">
                          Optional
                        </span>
                      )}
                    </button>
                  );
                }}
              />
            </div>
          </Card>

          <Card className="min-w-0 overflow-hidden p-0">
            <div className="from-primary/5 to-card border-border border-b bg-gradient-to-br p-4 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">
                  Lesson {String(selected.ordinal).padStart(2, "0")}
                </Badge>
                <Badge tone={selected.required === false ? "neutral" : "info"}>
                  {selected.required === false ? "Optional" : "Required"}
                </Badge>
                <span className="text-muted-foreground text-xs">
                  {selected.sectionTitle} / {selected.moduleTitle}
                </span>
              </div>
              <h2 className="text-foreground mt-4 text-xl leading-tight font-semibold tracking-tight break-words sm:text-2xl">
                {selected.title}
              </h2>
              {selected.description ? (
                <p className="text-muted-foreground mt-3 max-w-3xl text-sm leading-7 whitespace-pre-wrap">
                  {selected.description}
                </p>
              ) : (
                <p className="text-muted-foreground mt-3 text-sm leading-6">
                  No lesson summary has been added yet.
                </p>
              )}
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-foreground text-sm font-semibold">
                    Learning resources
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {selected.materials?.length
                      ? `${selected.materials.length} resource${selected.materials.length === 1 ? "" : "s"} attached to this lesson`
                      : "Materials attached to this lesson appear here."}
                  </p>
                </div>
              </div>

              {selected.materials?.length ? (
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  {selected.materials.map((id) => (
                    <PreviewResource
                      key={id}
                      organizationId={organizationId}
                      courseId={courseId}
                      materialId={id}
                    />
                  ))}
                </div>
              ) : (
                <div className="border-border bg-muted/20 flex items-start gap-3 rounded-xl border p-4">
                  <span className="bg-background text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
                    <FileText size={17} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-foreground text-sm font-medium">
                      No resources attached
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-5">
                      Learners will see this lesson without a document or video.
                    </p>
                  </div>
                </div>
              )}

              <div className="border-border flex items-center justify-between gap-3 border-t pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedIndex <= 0}
                  onClick={() => selectLesson(lessons[selectedIndex - 1])}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  Previous
                </Button>
                <span className="text-muted-foreground text-xs tabular-nums">
                  Lesson {selected.ordinal} of {lessons.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedIndex >= lessons.length - 1}
                  onClick={() => selectLesson(lessons[selectedIndex + 1])}
                >
                  Next
                  <ChevronRight size={15} aria-hidden="true" />
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <Card className="border-dashed p-6 text-center sm:p-10">
          <span className="bg-primary/10 text-primary mx-auto grid size-12 place-items-center rounded-2xl">
            <BookOpen size={22} aria-hidden="true" />
          </span>
          <h3 className="text-foreground mt-4 font-semibold">
            Your learner preview will appear here
          </h3>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
            Add a section, module, and lesson to see the learning path exactly
            as a learner will explore it.
          </p>
        </Card>
      )}
    </section>
  );
}

function PreviewResource({ organizationId, courseId, materialId }) {
  const material = useCourseMaterial({ organizationId, courseId, materialId });
  const access = useCourseMaterialAccess(organizationId, courseId);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  async function open() {
    try {
      setError("");
      const result = await access.mutateAsync(materialId);
      if (new URL(result.access.url).protocol !== "https:")
        throw new Error("Secure resource access is required.");
      setUrl(result.access.url);
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <QueryState
      query={material}
      label="Loading preview resource..."
      variant="curriculumPreview"
    >
      <Card className="min-w-0 space-y-3 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
            <FileText size={17} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-foreground text-sm font-semibold break-words">
              {material.data?.title}
            </h4>
            <p className="text-muted-foreground mt-1 text-xs capitalize">
              {material.data?.materialType || "Course resource"}
            </p>
          </div>
        </div>
        {url &&
          (material.data?.materialType === "video" ? (
            <video
              controls
              playsInline
              src={url}
              className="aspect-video w-full rounded-lg bg-black"
              onError={() =>
                setError(
                  "Preview playback failed. Refresh resource access to retry."
                )
              }
            >
              <track kind="captions" />
            </video>
          ) : material.data?.materialType === "pdf" ? (
            <iframe
              title={material.data.title}
              src={url}
              sandbox="allow-same-origin"
              referrerPolicy="no-referrer"
              className="h-72 w-full rounded-lg border sm:h-96"
            />
          ) : (
            <a
              className="text-primary text-sm font-medium underline-offset-4 hover:underline"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              Open preview file
            </a>
          ))}
        <Button
          variant="outline"
          size="sm"
          loading={access.isPending}
          onClick={open}
          className="w-full"
        >
          {url ? "Refresh preview access" : "Preview resource"}
        </Button>
        {error && (
          <p role="alert" className="text-destructive text-sm leading-5">
            {error}
          </p>
        )}
      </Card>
    </QueryState>
  );
}
