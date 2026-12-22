import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  FileText,
  Layers,
  LockKeyhole,
  Search
} from "@/components/ui/icons.jsx";
import { Link } from "react-router";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import {
  curriculumTotals,
  outlineWithPositions
} from "../utils/curriculumPreview.js";

const resourceLabel = (count) =>
  `${count} ${count === 1 ? "resource" : "resources"}`;

/** Searchable published outline; complete lesson summaries open in a dialog or mobile drawer. */
export function PublishedCurriculumPreview({ course, canStudy }) {
  const [search, setSearch] = useState("");
  const [requirement, setRequirement] = useState("all");
  const [selectedKey, setSelectedKey] = useState("");
  const detailBody = useRef(null);
  const sections = outlineWithPositions(course.sections ?? []);
  const allLessons = sections.flatMap((section) =>
    section.modules.flatMap((unit) => unit.lessons)
  );
  const term = search.trim().toLowerCase();
  const filtered =
    !term && requirement === "all"
      ? sections
      : sections
          .map((section) => ({
            ...section,
            modules: section.modules
              .map((unit) => ({
                ...unit,
                lessons: unit.lessons.filter((lesson) => {
                  const matchesText = [
                    section.title,
                    unit.title,
                    lesson.title,
                    lesson.description
                  ].some((text) =>
                    String(text ?? "")
                      .toLowerCase()
                      .includes(term)
                  );
                  return (
                    matchesText &&
                    (requirement === "all" ||
                      (requirement === "required"
                        ? lesson.required !== false
                        : lesson.required === false))
                  );
                })
              }))
              .filter((unit) => unit.lessons.length)
          }))
          .filter((section) => section.modules.length);
  const shownLessons = filtered.flatMap((section) =>
    section.modules.flatMap((unit) => unit.lessons)
  ).length;
  const selectedIndex = allLessons.findIndex(
    (lesson) => lesson.key === selectedKey
  );
  const selected = allLessons[selectedIndex];
  const hasFilters = Boolean(term || requirement !== "all");

  useEffect(() => {
    detailBody.current?.parentElement?.scrollTo?.({ top: 0 });
  }, [selectedKey]);

  return (
    <section
      id="published-curriculum"
      aria-labelledby="published-curriculum-heading"
      className="min-w-0 scroll-mt-36 space-y-4"
    >
      <div className="border-primary/15 from-primary/10 via-card to-card overflow-hidden rounded-2xl border bg-gradient-to-br shadow-sm">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
              <BookOpen size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                Your learning path
              </p>
              <h2
                id="published-curriculum-heading"
                className="text-foreground mt-1 text-xl font-semibold tracking-tight sm:text-2xl"
              >
                Published curriculum
              </h2>
              <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
                Follow the course from section to lesson. Open any lesson to
                review its goals and learning resources.
              </p>
            </div>
          </div>
          {course.curriculumVersion != null && (
            <Badge tone="neutral" className="self-start">
              Version {course.curriculumVersion}
            </Badge>
          )}
        </div>
      </div>

      {sections.length === 0 ? (
        <Card className="py-12 text-center">
          <BookOpen
            className="text-primary mx-auto"
            size={30}
            aria-hidden="true"
          />
          <h3 className="text-foreground mt-4 font-semibold">
            The detailed curriculum is not available yet
          </h3>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
            A detailed published outline has not been shared for this course.
            Check back for its sections and lessons.
          </p>
        </Card>
      ) : (
        <>
          <div className="border-border bg-card space-y-3 rounded-xl border p-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-3 left-3"
                  size={17}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search curriculum"
                  placeholder="Search sections, modules or lessons"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-11 w-full rounded-lg border pr-3 pl-10 text-sm outline-none focus-visible:ring-2"
                />
              </div>
              <select
                aria-label="Lesson requirement"
                value={requirement}
                onChange={(event) => setRequirement(event.target.value)}
                className="border-input bg-background text-foreground focus-visible:ring-ring min-h-11 rounded-lg border px-3 text-sm outline-none focus-visible:ring-2 sm:max-w-44"
              >
                <option value="all">All lessons</option>
                <option value="required">Required lessons</option>
                <option value="optional">Optional lessons</option>
              </select>
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
              <p role="status">
                {hasFilters
                  ? `${shownLessons} of ${allLessons.length} lessons shown`
                  : `${allLessons.length} lessons in the published plan`}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setRequirement("all");
                  }}
                  className="text-primary min-h-8 font-medium hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {filtered.length > 1 && (
            <nav
              aria-label="Jump to curriculum section"
              className="flex flex-wrap gap-2"
            >
              {filtered.map((section) => (
                <a
                  key={section.sectionIndex}
                  href={`#curriculum-section-${section.sectionIndex}`}
                  className="border-border bg-card text-muted-foreground hover:text-primary inline-flex max-w-full items-center gap-2 rounded-lg border px-3 py-2 text-xs"
                >
                  <span className="text-primary font-semibold">
                    {String(section.sectionIndex + 1).padStart(2, "0")}
                  </span>
                  <span className="max-w-52 truncate">{section.title}</span>
                </a>
              ))}
            </nav>
          )}

          {filtered.length === 0 && (
            <Card className="py-10 text-center">
              <h3 className="text-foreground font-semibold">
                No lessons match your filters
              </h3>
              <p className="text-muted-foreground mt-2 text-sm">
                Try another topic or choose all lessons.
              </p>
            </Card>
          )}

          {filtered.map((section) => {
            const total = curriculumTotals([section]);
            return (
              <Card
                key={section.sectionIndex}
                className="min-w-0 overflow-hidden p-0"
              >
                <section
                  id={`curriculum-section-${section.sectionIndex}`}
                  aria-labelledby={`curriculum-section-title-${section.sectionIndex}`}
                  className="scroll-mt-36"
                >
                  <header className="from-primary/5 to-card flex items-start gap-3 bg-gradient-to-r p-4 sm:gap-4 sm:p-5">
                    <span className="border-primary/15 bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl border text-lg font-semibold tabular-nums">
                      {String(section.sectionIndex + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                        Section {section.sectionIndex + 1}
                      </p>
                      <h3
                        id={`curriculum-section-title-${section.sectionIndex}`}
                        className="text-foreground mt-1 text-base font-semibold break-words sm:text-lg"
                      >
                        {section.title}
                      </h3>
                      <p className="text-muted-foreground mt-1.5 text-xs">
                        {total.modules}{" "}
                        {total.modules === 1 ? "module" : "modules"} /{" "}
                        {total.lessons}{" "}
                        {total.lessons === 1 ? "lesson" : "lessons"}
                      </p>
                    </div>
                  </header>
                  {section.modules.length === 0 && (
                    <p className="text-muted-foreground border-border border-t p-5 text-sm">
                      No modules have been published in this section.
                    </p>
                  )}
                  {section.modules.map((unit) => (
                    <div
                      key={unit.moduleIndex}
                      className="border-border border-t"
                    >
                      <div className="bg-muted/20 flex items-start gap-3 px-4 py-4 sm:px-5">
                        <Layers
                          size={18}
                          className="text-primary mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-muted-foreground text-xs font-medium">
                            Module {section.sectionIndex + 1}.
                            {unit.moduleIndex + 1}
                          </p>
                          <h4 className="text-foreground mt-0.5 text-sm font-semibold break-words">
                            {unit.title}
                          </h4>
                        </div>
                      </div>
                      {unit.lessons.length === 0 ? (
                        <p className="text-muted-foreground px-5 pb-4 text-sm">
                          No lessons have been published in this module.
                        </p>
                      ) : (
                        <ol className="divide-border divide-y">
                          {unit.lessons.map((lesson) => (
                            <li key={lesson.key}>
                              <button
                                type="button"
                                aria-haspopup="dialog"
                                aria-label={`View lesson ${lesson.position}: ${lesson.title}`}
                                onClick={() => setSelectedKey(lesson.key)}
                                className="hover:bg-primary/5 focus-visible:ring-ring flex w-full min-w-0 items-start gap-3 px-4 py-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset sm:px-5"
                              >
                                <span className="border-border bg-background text-muted-foreground mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums">
                                  {lesson.ordinal}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-foreground text-sm font-medium break-words">
                                      {lesson.title}
                                    </span>
                                    <Badge tone="neutral">
                                      {lesson.required === false
                                        ? "Optional"
                                        : "Required"}
                                    </Badge>
                                  </div>
                                  {lesson.description && (
                                    <p className="text-muted-foreground mt-1.5 line-clamp-2 text-xs leading-5 break-words">
                                      {lesson.description}
                                    </p>
                                  )}
                                  {Number.isInteger(lesson.resourceCount) && (
                                    <span className="text-muted-foreground mt-2 inline-flex items-center gap-1.5 text-xs">
                                      <FileText size={13} aria-hidden="true" />
                                      {resourceLabel(lesson.resourceCount)}
                                    </span>
                                  )}
                                </div>
                                <ChevronRight
                                  size={17}
                                  className="text-muted-foreground mt-1 shrink-0"
                                  aria-hidden="true"
                                />
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  ))}
                </section>
              </Card>
            );
          })}
        </>
      )}

      <ResponsivePanel
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedKey("");
        }}
        title="Lesson details"
        description={
          selected
            ? `${selected.sectionTitle} / ${selected.moduleTitle}`
            : "Explore the published lesson."
        }
        size="lg"
        footer={
          selected && (
            <div className="flex items-center justify-between gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={selectedIndex <= 0}
                onClick={() =>
                  setSelectedKey(allLessons[selectedIndex - 1].key)
                }
              >
                Previous lesson
              </Button>
              <span className="text-muted-foreground text-xs tabular-nums">
                {selected.ordinal} / {allLessons.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={selectedIndex >= allLessons.length - 1}
                onClick={() =>
                  setSelectedKey(allLessons[selectedIndex + 1].key)
                }
              >
                Next lesson
              </Button>
            </div>
          )
        }
      >
        {selected && (
          <div ref={detailBody} className="space-y-5">
            <div>
              <p className="text-primary text-xs font-semibold">
                Lesson {selected.position}
              </p>
              <h2 className="text-foreground mt-2 text-xl font-semibold break-words">
                {selected.title}
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="neutral">
                  {selected.required === false
                    ? "Optional lesson"
                    : "Required lesson"}
                </Badge>
                {Number.isInteger(selected.resourceCount) && (
                  <Badge tone="neutral">
                    {resourceLabel(selected.resourceCount)}
                  </Badge>
                )}
              </div>
            </div>
            <section className="border-border border-t pt-4">
              <h3 className="text-foreground text-sm font-semibold">
                What this lesson covers
              </h3>
              <p className="text-muted-foreground mt-3 text-sm leading-7 break-words whitespace-pre-wrap">
                {selected.description ||
                  "A summary has not been added for this lesson yet."}
              </p>
            </section>
            <div className="border-border bg-muted/20 flex items-start gap-3 rounded-xl border p-4">
              <LockKeyhole
                className="text-primary mt-0.5 shrink-0"
                size={18}
                aria-hidden="true"
              />
              <p className="text-muted-foreground text-xs leading-6">
                {canStudy
                  ? "Open your course to access learning resources and assessments and continue your saved progress."
                  : "Enrol in this course to access lesson files and assessments. This preview shows the published learning plan."}
              </p>
            </div>
            {canStudy && (
              <Button asChild>
                <Link to={`/workspace/study/${course.id}`}>
                  Open course study
                </Link>
              </Button>
            )}
          </div>
        )}
      </ResponsivePanel>
    </section>
  );
}
