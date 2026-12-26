import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { Link, useParams } from "react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Copy,
  Eye,
  FileText,
  Folder,
  GraduationCap,
  GripVertical,
  Layers3,
  ListChecks,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Redo2,
  Save,
  Search,
  Trash2,
  Undo2,
  Video,
  X
} from "@/components/ui/icons.jsx";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";

import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourse } from "@/features/courses/hooks/useCourses.js";
import {
  useCurriculum,
  useCurriculumMutation
} from "@/features/courses/hooks/useCurriculum.js";
import { useCourseMaterials } from "@/features/courseMaterials/hooks/useCourseMaterials.js";
import { useAssessments } from "@/features/assessments/hooks/useAssessments.js";
import { CourseResourceDialog } from "@/features/courses/components/CourseResourceDialog.jsx";

import { updateCourse } from "../api/courses.api.js";
import { refreshVideoMetadata } from "../api/curriculum.api.js";
import { CurriculumPreview } from "../components/CurriculumPreview.jsx";
import { useCurriculumDraft } from "../hooks/useCurriculumDraft.js";
import { useCurriculumDrag } from "../hooks/useCurriculumDrag.js";
import {
  duplicateCurriculumItem,
  moveCurriculumItem
} from "../utils/curriculumStructure.js";
import "./curriculum-builder.css";

/* -------------------------------------------------------------------------- */
/* Shared styles and helpers                                                   */
/* -------------------------------------------------------------------------- */

const field =
  "curriculum-field w-full rounded-xl border border-input bg-background px-3.5 py-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

const fieldLabel = "block space-y-1.5 text-sm font-medium";

const iconButton =
  "curriculum-icon-button inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35";

const sectionPanel =
  "curriculum-structure rounded-2xl border border-border bg-card";

const statusStyles = {
  draft: "border-border bg-muted text-muted-foreground",
  published: "border-primary/20 bg-primary/10 text-primary",
  ongoing: "border-primary/20 bg-primary/10 text-primary",
  completed: "border-primary/20 bg-primary/10 text-primary",
  cancelled: "border-destructive/20 bg-destructive/10 text-destructive",
  archived: "border-border bg-muted text-muted-foreground"
};

/**
 * Safely creates a new local curriculum identifier.
 * UUIDs are generated client-side because the curriculum API accepts stable
 * identifiers for sections, modules and lessons.
 */
function newId() {
  return crypto.randomUUID();
}

/**
 * Moves an item only when the destination index is valid.
 * This prevents accidental array corruption at the beginning or end.
 */
function moveItem(items, index, delta) {
  const destination = index + delta;

  if (
    index < 0 ||
    index >= items.length ||
    destination < 0 ||
    destination >= items.length
  ) {
    return items;
  }

  const result = [...items];

  [result[index], result[destination]] = [result[destination], result[index]];

  return result;
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getLessonCount(sections = []) {
  return sections.reduce(
    (total, section) =>
      total +
      (section.modules ?? []).reduce(
        (moduleTotal, module) => moduleTotal + (module.lessons ?? []).length,
        0
      ),
    0
  );
}

function getModuleCount(sections = []) {
  return sections.reduce(
    (total, section) => total + (section.modules ?? []).length,
    0
  );
}

function getRequiredLessonCount(sections = []) {
  return sections.reduce(
    (total, section) =>
      total +
      (section.modules ?? []).reduce(
        (moduleTotal, module) =>
          moduleTotal +
          (module.lessons ?? []).filter((lesson) => lesson.required).length,
        0
      ),
    0
  );
}

function getAssignedResourceCount(sections = []) {
  return sections.reduce(
    (total, section) =>
      total +
      (section.modules ?? []).reduce(
        (moduleTotal, module) =>
          moduleTotal +
          (module.lessons ?? []).reduce(
            (lessonTotal, lesson) =>
              lessonTotal + (lesson.materials ?? []).length,
            0
          ),
        0
      ),
    0
  );
}

function getSectionLessonIds(section) {
  return (section.modules ?? []).flatMap((module) =>
    (module.lessons ?? []).map((lesson) => lesson.id)
  );
}

function getModuleLessonIds(module) {
  return (module.lessons ?? []).map((lesson) => lesson.id);
}

function getCourseStatusClass(status) {
  return statusStyles[status] ?? statusStyles.draft;
}

/**
 * Calculates editor-only completeness.
 * This is a helpful authoring indicator, not a backend validation result.
 */
function getCurriculumCompleteness(sections = []) {
  const lessons = sections.flatMap((section) =>
    (section.modules ?? []).flatMap((module) => module.lessons ?? [])
  );

  if (!lessons.length) return 0;

  const completed = lessons.filter(
    (lesson) =>
      normalizeText(lesson.title).length >= 2 &&
      normalizeText(lesson.description).length > 0
  ).length;

  return Math.round((completed / lessons.length) * 100);
}

/* -------------------------------------------------------------------------- */
/* Main page                                                                   */
/* -------------------------------------------------------------------------- */

export function CurriculumBuilderPage() {
  const { courseId } = useParams();
  const { organizationId } = useCurrentOrganizationMembership();

  const course = useCourse(organizationId, courseId);
  const query = useCurriculum(organizationId, courseId);

  return (
    <QueryState
      query={course}
      label="Loading curriculum workspace"
      variant="curriculumWorkspace"
    >
      <QueryState
        query={{
          ...query,
          isError: query.isError && query.data === undefined
        }}
        label="Loading curriculum sections"
        variant="curriculumSections"
      >
        <CurriculumEditor
          key={`${organizationId}:${courseId}`}
          organizationId={organizationId}
          courseId={courseId}
          course={course.data}
          initial={query.data}
          reload={async () =>
            (await query.refetch({ throwOnError: true })).data
          }
        />
      </QueryState>
    </QueryState>
  );
}

/* -------------------------------------------------------------------------- */
/* Curriculum editor                                                           */
/* -------------------------------------------------------------------------- */

/** Wide layouts keep the editor beside the tree; mobile uses a focused drawer. */
function CurriculumEditorSurface({
  open,
  onOpenChange,
  title,
  children,
  onSave,
  canSave,
  saving
}) {
  const [wide, setWide] = useState(
    () => window.matchMedia("(min-width: 1280px)").matches
  );
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return wide ? (
    children
  ) : (
    <ResponsivePanel
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Edit the lesson and its learning resources. Changes stay in your draft until you save."
      size="lg"
      busy={saving}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            className="w-full"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Done editing
          </Button>
          <Button
            onClick={onSave}
            disabled={!canSave || saving}
            loading={saving}
          >
            Save draft
          </Button>
        </div>
      }
    >
      {children}
    </ResponsivePanel>
  );
}

function CurriculumEditor({
  organizationId,
  courseId,
  course,
  initial,
  reload
}) {
  const [revision, setRevision] = useState(initial?.revision ?? 0);

  const {
    sections,
    requiredAssessments,
    dirty,
    canUndo,
    canRedo,
    setSections,
    setRequiredAssessments,
    undo,
    redo,
    markSaved,
    resetDraft
  } = useCurriculumDraft(initial);

  const [selectedId, setSelectedId] = useState("");
  const [lessonPanelOpen, setLessonPanelOpen] = useState(false);

  const [overviewDirty, setOverviewDirty] = useState(false);
  const [lessonFilter, setLessonFilter] = useState("all");
  const [focusMode, setFocusMode] = useState(false);
  const builderRef = useRef(null);
  const focusExitRef = useRef(null);
  const focusTriggerRef = useRef(null);
  const pagePositionRef = useRef({ x: 0, y: 0 });
  const [compact, setCompact] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [savedAt, setSavedAt] = useState(null);

  const [preview, setPreview] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const [reloadError, setReloadError] = useState("");
  const [remove, setRemove] = useState(null);

  const enterFocusMode = useCallback(() => {
    pagePositionRef.current = { x: window.scrollX, y: window.scrollY };
    focusTriggerRef.current = document.activeElement;
    setFocusMode(true);
  }, []);

  const exitFocusMode = useCallback(() => setFocusMode(false), []);

  useEffect(() => {
    if (!focusMode) return;
    const builder = builderRef.current;
    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => {
      focusExitRef.current?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
      // A mode switch keeps the same mounted draft and restores the original page position.
      if (builder?.isConnected) {
        requestAnimationFrame(() => {
          if (!builder?.isConnected || builder.dataset.focus === "true") return;
          window.scrollTo(pagePositionRef.current.x, pagePositionRef.current.y);
          focusTriggerRef.current?.focus({ preventScroll: true });
        });
      }
    };
  }, [focusMode]);

  const [resourcePage, setResourcePage] = useState(1);
  const [assessmentPage, setAssessmentPage] = useState(1);

  const [resourceSearch, setResourceSearch] = useState("");
  const [lessonSearch, setLessonSearch] = useState("");
  const deferredLessonSearch = useDeferredValue(lessonSearch);

  const [expandedSections, setExpandedSections] = useState(
    () => new Set((initial?.sections ?? []).map((section) => section.id))
  );

  const [expandedModules, setExpandedModules] = useState(
    () =>
      new Set(
        (initial?.sections ?? []).flatMap((section) =>
          (section.modules ?? []).map((module) => module.id)
        )
      )
  );

  const mutation = useCurriculumMutation(organizationId, courseId);

  const materials = useCourseMaterials({
    organizationId,
    courseId,
    page: resourcePage,
    limit: 15,
    status: "active"
  });

  const assessments = useAssessments({
    organizationId,
    courseId,
    page: assessmentPage,
    limit: 10,
    status: "published"
  });

  const editable =
    ["draft", "published", "ongoing"].includes(course?.status) &&
    !mutation.isPending;

  const selectedLocation =
    sections
      .flatMap((section) =>
        (section.modules ?? []).flatMap((module) =>
          (module.lessons ?? []).map((lesson) => ({ section, module, lesson }))
        )
      )
      .find((item) => item.lesson.id === selectedId) ?? null;

  const selected = selectedLocation?.lesson ?? null;

  const stats = useMemo(() => {
    const subjectCount = sections.length;
    const moduleCount = getModuleCount(sections);
    const lessonCount = getLessonCount(sections);
    const requiredLessonCount = getRequiredLessonCount(sections);
    const resourceCount = getAssignedResourceCount(sections);
    const completeness = getCurriculumCompleteness(sections);

    return {
      subjectCount,
      moduleCount,
      lessonCount,
      requiredLessonCount,
      resourceCount,
      completeness
    };
  }, [sections]);

  const serverRevision = initial?.revision ?? 0;
  const hasNewerServerRevision = serverRevision > revision;

  const hasUnsavedChanges = dirty || overviewDirty;

  const canPublish =
    editable &&
    !dirty &&
    !overviewDirty &&
    !mutation.isPending &&
    revision > 0 &&
    sections.length > 0;

  const change = (value, group) => {
    if (!editable) return;
    setSections(value, group);
  };

  const isFiltering = Boolean(lessonSearch.trim()) || lessonFilter !== "all";

  const duplicateItem = (source) => {
    if (!editable) return;
    try {
      const result = duplicateCurriculumItem(sections, source);
      if (!result?.copy) return;
      setLessonSearch("");
      setLessonFilter("all");
      change(result.sections);
      if (source.kind === "section") {
        setExpandedSections((current) => new Set([...current, result.copy.id]));
        setExpandedModules(
          (current) =>
            new Set([
              ...current,
              ...(result.copy.modules ?? []).map((module) => module.id)
            ])
        );
      } else if (source.kind === "module") {
        setExpandedModules((current) => new Set([...current, result.copy.id]));
      } else {
        setSelectedId(result.copy.id);
        setLessonPanelOpen(true);
      }
      setAnnouncement(
        `${source.title || "Item"} duplicated. Save your draft to keep the copy.`
      );
      toast.success("Copy added to your draft.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const dropItem = (source, target) => {
    if (!editable) return;
    try {
      const next = moveCurriculumItem(sections, source, target);
      if (next === sections) return;
      change(next);
      if (
        source.kind !== "section" &&
        (target.sectionId || source.kind === "module")
      ) {
        setExpandedSections(
          (current) =>
            new Set([...current, target.sectionId || target.parentId])
        );
      }
      if (source.kind === "lesson") {
        setExpandedModules((current) => new Set([...current, target.parentId]));
      }
      setAnnouncement(
        `${source.title || "Item"} moved ${target.position === "inside" ? "into" : target.position} ${target.title || "its new position"}. Save your draft to keep the new order.`
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const stepItem = (source, delta) => {
    const section = sections.find(
      (item) => item.id === (source.sectionId || source.parentId)
    );
    const items =
      source.kind === "section"
        ? sections
        : source.kind === "module"
          ? section?.modules
          : section?.modules?.find((item) => item.id === source.parentId)
              ?.lessons;
    const index = items?.findIndex((item) => item.id === source.id) ?? -1;
    const target = items?.[index + delta];
    if (index < 0 || !target) return;
    dropItem(source, {
      ...source,
      id: target.id,
      position: delta < 0 ? "before" : "after"
    });
  };

  const { drag, handleProps, dropPosition, dropInside } = useCurriculumDrag({
    disabled: !editable || isFiltering || preview,
    onDrop: dropItem,
    onStep: stepItem
  });

  const renderDragHandle = (source) => (
    <button
      type="button"
      className="curriculum-drag-handle"
      aria-label={`Reorder ${source.title || source.kind}`}
      aria-describedby="curriculum-drag-help"
      title={
        isFiltering
          ? "Clear filters to drag items"
          : "Drag to move · Alt + ↑ / ↓ to reorder"
      }
      disabled={!editable || isFiltering}
      {...handleProps(source)}
    >
      <GripVertical size={16} aria-hidden="true" />
    </button>
  );

  /**
   * Updates a selected lesson without changing its stable identifier.
   */
  const updateLesson = (updates) => {
    if (!selectedId) return;

    change(
      sections.map((section) => ({
        ...section,
        modules: (section.modules ?? []).map((module) => ({
          ...module,
          lessons: (module.lessons ?? []).map((lesson) =>
            lesson.id === selectedId ? { ...lesson, ...updates } : lesson
          )
        }))
      })),
      Object.keys(updates).length === 1 &&
        ("title" in updates || "description" in updates)
        ? `lesson:${selectedId}:${Object.keys(updates).join(",")}`
        : undefined
    );
  };

  const toggleSection = (sectionId) => {
    setExpandedSections((current) => {
      const next = new Set(current);

      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }

      return next;
    });
  };

  const toggleModule = (moduleId) => {
    setExpandedModules((current) => {
      const next = new Set(current);

      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }

      return next;
    });
  };

  const expandAll = () => {
    setExpandedSections(new Set(sections.map((section) => section.id)));

    setExpandedModules(
      new Set(
        sections.flatMap((section) =>
          (section.modules ?? []).map((module) => module.id)
        )
      )
    );
  };

  const collapseAll = () => {
    setExpandedSections(new Set());
    setExpandedModules(new Set());
  };

  /**
   * Opens the confirmation dialog for removing a hierarchy item.
   * The selected lesson is cleared when its parent is removed.
   */
  const requestRemove = ({ label, lessonIds, onConfirm }) => {
    setRemove({
      label,
      lessonIds: lessonIds ?? [],
      onConfirm
    });
  };

  const confirmRemove = () => {
    if (!remove) return;

    remove.onConfirm();

    if (remove.lessonIds.includes(selectedId)) {
      setSelectedId("");
    }

    setRemove(null);
  };

  /**
   * Reusable reorder/remove controls for sections, modules and lessons.
   * Each operation receives the original collection and its update handler.
   */
  const renderItemTools = (
    items,
    index,
    onChange,
    description,
    lessonIds,
    source
  ) => (
    <div className="curriculum-item-tools flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        className={iconButton}
        aria-label={`Move ${description} up`}
        title="Move up"
        disabled={index === 0 || !editable}
        onClick={() => onChange(moveItem(items, index, -1))}
      >
        <ArrowUp size={15} />
      </button>

      <button
        type="button"
        className={iconButton}
        aria-label={`Move ${description} down`}
        title="Move down"
        disabled={index === items.length - 1 || !editable}
        onClick={() => onChange(moveItem(items, index, 1))}
      >
        <ArrowDown size={15} />
      </button>

      <button
        type="button"
        className={iconButton}
        aria-label={`Duplicate ${description}`}
        title="Duplicate"
        disabled={!editable}
        onClick={() => duplicateItem(source)}
      >
        <Copy size={14} aria-hidden="true" />
      </button>

      <button
        type="button"
        className={`${iconButton} hover:text-destructive`}
        aria-label={`Remove ${description}`}
        title="Remove"
        disabled={!editable}
        onClick={() =>
          requestRemove({
            label: description,
            lessonIds,
            onConfirm: () =>
              onChange(items.filter((_, itemIndex) => itemIndex !== index))
          })
        }
      >
        <Trash2 size={15} />
      </button>
    </div>
  );

  /**
   * Builds the exact content shape expected by the existing curriculum API.
   * UI-only state is deliberately excluded from the request payload.
   */
  const buildCurriculumPayload = useCallback(
    () => ({
      sections: sections.map(({ id, title, modules }) => ({
        id,
        title,
        modules: (modules ?? []).map(
          ({ id: moduleId, title: moduleTitle, lessons }) => ({
            id: moduleId,
            title: moduleTitle,
            lessons: (lessons ?? []).map(
              ({
                id: lessonId,
                title,
                description,
                required,
                materials: lessonMaterials
              }) => ({
                id: lessonId,
                title,
                description,
                required,
                materials: lessonMaterials ?? []
              })
            )
          })
        )
      })),
      requiredAssessments
    }),
    [sections, requiredAssessments]
  );

  const { mutateAsync } = mutation;
  const save = useCallback(
    async (publish = false) => {
      if (publish && (dirty || overviewDirty)) {
        toast.error("Save all outstanding changes before publishing.");
        return;
      }

      if (publish && !revision) {
        toast.error("Save the curriculum draft before publishing it.");
        return;
      }

      try {
        const saved = await mutateAsync(
          publish
            ? {
                publish: true,
                expectedRevision: revision
              }
            : {
                expectedRevision: revision,
                content: buildCurriculumPayload()
              }
        );

        const nextRevision =
          saved?.revision ?? (publish ? revision + 1 : revision);

        setRevision(nextRevision);
        markSaved();
        setSavedAt(new Date());

        toast.success(
          publish
            ? "Curriculum published. Existing learners retain their original version."
            : "Curriculum draft saved."
        );
      } catch (error) {
        toast.error(error.message);
      } finally {
        setConfirmPublish(false);
      }
    },
    [
      dirty,
      overviewDirty,
      revision,
      mutateAsync,
      buildCurriculumPayload,
      markSaved
    ]
  );

  const addSection = () => {
    if (!editable) return;
    if (sections.length >= 50)
      return toast.error("A curriculum can contain up to 50 subjects.");
    setLessonSearch("");
    setLessonFilter("all");
    const section = {
      id: newId(),
      title: "New subject",
      modules: []
    };

    change([...sections, section]);
    setExpandedSections((current) => new Set([...current, section.id]));
  };

  const addModule = (sectionId) => {
    if (!editable) return;
    if (
      (sections.find((section) => section.id === sectionId)?.modules?.length ??
        0) >= 50
    ) {
      return toast.error("A subject can contain up to 50 modules.");
    }
    setLessonSearch("");
    setLessonFilter("all");
    const module = {
      id: newId(),
      title: "New module",
      lessons: []
    };

    change(
      sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              modules: [...(section.modules ?? []), module]
            }
          : section
      )
    );

    setExpandedSections((current) => new Set([...current, sectionId]));
    setExpandedModules((current) => new Set([...current, module.id]));
  };

  const addLesson = (sectionId, moduleId) => {
    if (!editable) return;
    const parent = sections
      .find((section) => section.id === sectionId)
      ?.modules?.find((module) => module.id === moduleId);
    if ((parent?.lessons?.length ?? 0) >= 100 || stats.lessonCount >= 500) {
      return toast.error(
        "Use up to 100 lessons per module and 500 lessons per curriculum."
      );
    }
    setLessonSearch("");
    setLessonFilter("all");
    const lesson = {
      id: newId(),
      title: "New lesson",
      description: "",
      required: true,
      materials: []
    };

    change(
      sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              modules: (section.modules ?? []).map((module) =>
                module.id === moduleId
                  ? {
                      ...module,
                      lessons: [...(module.lessons ?? []), lesson]
                    }
                  : module
              )
            }
          : section
      )
    );

    setExpandedSections((current) => new Set([...current, sectionId]));
    setExpandedModules((current) => new Set([...current, moduleId]));
    setSelectedId(lesson.id);
    setLessonPanelOpen(true);
  };

  const updateSectionTitle = (sectionId, title) => {
    change(
      sections.map((section) =>
        section.id === sectionId ? { ...section, title } : section
      ),
      `section-title:${sectionId}`
    );
  };

  const updateModuleTitle = (sectionId, moduleId, title) => {
    change(
      sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              modules: (section.modules ?? []).map((module) =>
                module.id === moduleId ? { ...module, title } : module
              )
            }
          : section
      ),
      `module-title:${moduleId}`
    );
  };

  const updateSectionOrder = (nextSections) => change(nextSections);

  const updateModuleOrder = (sectionId, nextModules) => {
    change(
      sections.map((section) =>
        section.id === sectionId
          ? { ...section, modules: nextModules }
          : section
      )
    );
  };

  const updateLessonOrder = (sectionId, moduleId, nextLessons) => {
    change(
      sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              modules: (section.modules ?? []).map((module) =>
                module.id === moduleId
                  ? { ...module, lessons: nextLessons }
                  : module
              )
            }
          : section
      )
    );
  };

  const visibility = useMemo(() => {
    const term = deferredLessonSearch.trim().toLowerCase();
    const sectionIds = new Set();
    const moduleIds = new Set();
    const lessonIds = new Set();
    sections.forEach((section) => {
      const sectionMatch =
        !term || (section.title ?? "").toLowerCase().includes(term);
      (section.modules ?? []).forEach((module) => {
        const parentMatch =
          sectionMatch || (module.title ?? "").toLowerCase().includes(term);
        (module.lessons ?? []).forEach((lesson) => {
          const textMatch =
            parentMatch ||
            `${lesson.title ?? ""} ${lesson.description ?? ""}`
              .toLowerCase()
              .includes(term);
          const filterMatch =
            lessonFilter === "all" ||
            (lessonFilter === "required" && lesson.required) ||
            (lessonFilter === "optional" && !lesson.required) ||
            (lessonFilter === "incomplete" &&
              (!normalizeText(lesson.description) ||
                normalizeText(lesson.title).length < 2)) ||
            (lessonFilter === "resources" && !(lesson.materials ?? []).length);
          if (textMatch && filterMatch) {
            lessonIds.add(lesson.id);
            moduleIds.add(module.id);
            sectionIds.add(section.id);
          }
        });
        if (lessonFilter === "all" && parentMatch) {
          moduleIds.add(module.id);
          sectionIds.add(section.id);
        }
      });
      if (lessonFilter === "all" && sectionMatch) sectionIds.add(section.id);
    });
    return { sectionIds, moduleIds, lessonIds };
  }, [sections, deferredLessonSearch, lessonFilter]);

  const filteredSections = sections.filter((section) =>
    visibility.sectionIds.has(section.id)
  );
  const allLessons = sections.flatMap((section) =>
    (section.modules ?? []).flatMap((module) => module.lessons ?? [])
  );
  const selectedIndex = allLessons.findIndex(
    (lesson) => lesson.id === selectedId
  );

  const navigateLesson = (delta) => {
    const lesson = allLessons[selectedIndex + delta];
    if (!lesson) return;
    setSelectedId(lesson.id);
    setLessonPanelOpen(true);
    const parent = sections.find((section) =>
      section.modules?.some((module) =>
        module.lessons?.some((item) => item.id === lesson.id)
      )
    );
    const module = parent?.modules?.find((item) =>
      item.lessons?.some((entry) => entry.id === lesson.id)
    );
    if (parent)
      setExpandedSections((current) => new Set([...current, parent.id]));
    if (module)
      setExpandedModules((current) => new Set([...current, module.id]));
  };

  useEffect(() => {
    const handleShortcut = (event) => {
      if (event.defaultPrevented) return;
      if (
        event.key === "Escape" &&
        focusMode &&
        !drag &&
        !preview &&
        !confirmPublish &&
        !confirmReload &&
        !remove &&
        !event.target.closest?.('[role="dialog"], [role="alertdialog"]')
      ) {
        event.preventDefault();
        exitFocusMode();
        return;
      }
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        preview ||
        confirmPublish ||
        confirmReload ||
        remove
      )
        return;
      const key = event.key.toLowerCase();
      if (key === "s" && !event.shiftKey) {
        event.preventDefault();
        if (editable && dirty) save();
      } else if (
        key === "z" &&
        editable &&
        !drag &&
        !event.target.closest?.(
          "input, textarea, select, [contenteditable=true], [role=dialog]"
        )
      ) {
        event.preventDefault();
        if (event.shiftKey ? canRedo : canUndo) {
          if (event.shiftKey) redo();
          else undo();
          setAnnouncement(
            event.shiftKey
              ? "Curriculum change redone."
              : "Curriculum change undone."
          );
        }
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [
    editable,
    dirty,
    preview,
    confirmPublish,
    confirmReload,
    remove,
    drag,
    canUndo,
    canRedo,
    save,
    undo,
    redo,
    focusMode,
    exitFocusMode
  ]);

  const filteredMaterialItems = useMemo(() => {
    const items = materials.data?.items ?? [];
    const term = resourceSearch.trim().toLowerCase();

    if (!term) return items;

    return items.filter((material) =>
      material.title.toLowerCase().includes(term)
    );
  }, [materials.data?.items, resourceSearch]);

  return (
    <div
      ref={builderRef}
      className="curriculum-builder page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10"
      data-focus={focusMode}
      data-compact={compact}
      data-dragging={Boolean(drag)}
    >
      <UnsavedChangesGuard dirty={hasUnsavedChanges} />
      <p
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </p>

      {focusMode && (
        <header
          className="curriculum-focus-header"
          aria-label="Full-screen curriculum editor"
        >
          <div className="curriculum-focus-identity">
            <span className="curriculum-focus-mark">
              <Layers3 size={21} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="curriculum-focus-eyebrow">Curriculum studio</p>
              <h1 className="truncate">
                {course?.title || "Curriculum builder"}
              </h1>
            </div>
            <span className="curriculum-focus-revision">
              Revision {revision}
            </span>
          </div>
          <div className="curriculum-focus-actions">
            <Button
              variant="ghost"
              size="sm"
              className="xl:hidden"
              onClick={() => setLessonPanelOpen(true)}
            >
              <FileText size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Lesson editor</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!sections.length}
              onClick={() => setPreview(true)}
            >
              <Eye size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Preview</span>
            </Button>
            <Button
              ref={focusExitRef}
              variant="outline"
              size="sm"
              onClick={exitFocusMode}
              aria-label="Exit full-screen curriculum editor"
            >
              <Minimize2 size={15} aria-hidden="true" />
              <span>Exit full screen</span>
              <kbd className="curriculum-key-hint hidden md:inline">Esc</kbd>
            </Button>
          </div>
        </header>
      )}

      {/* Page heading */}
      <PageHeader
        className="curriculum-page-heading"
        eyebrow="Curriculum studio"
        icon={Layers3}
        title={course?.title || "Curriculum workspace"}
        description="Build a structured course from subjects, modules and lessons. Changes remain in your draft until you save and publish them."
        badges={
          <>
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${getCourseStatusClass(course?.status)}`}
            >
              {course?.status ?? "Draft"}
            </span>
            <span className="border-border bg-muted text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs">
              <Layers3 size={13} aria-hidden="true" />
              Curriculum revision {revision}
            </span>
          </>
        }
        meta={
          <span>
            Published version:{" "}
            <strong className="text-foreground font-medium">
              {initial?.publishedVersion ?? 0}
            </strong>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            Last known server revision:{" "}
            <strong className="text-foreground font-medium">
              {serverRevision}
            </strong>
          </span>
        }
        footer={
          <>
            <div className="flex items-center gap-2 text-sm">
              <span
                className={`size-2 shrink-0 rounded-full ${dirty || overviewDirty ? "bg-warning" : "bg-success"}`}
              />
              <span className="text-muted-foreground">
                {dirty || overviewDirty
                  ? "Draft has local changes"
                  : revision > 0
                    ? "All curriculum draft changes are saved"
                    : "Ready to start building"}
              </span>
            </div>
            <p className="text-muted-foreground text-xs">
              Publishing creates a new immutable curriculum version.
            </p>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="xl:hidden"
              onClick={() => setLessonPanelOpen(true)}
            >
              <ListChecks size={15} aria-hidden="true" />
              Lesson content & assessments
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/workspace/courses/${courseId}`}>
                <ArrowLeft size={15} />
                Course details
              </Link>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setPreview(true)}
              disabled={!sections.length}
            >
              <Eye size={15} />
              Preview
            </Button>
          </div>
        }
      />

      {(dirty || overviewDirty) && (
        <div className="border-warning/30 bg-warning/5 flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center">
          <AlertTriangle
            size={17}
            className="text-warning-foreground shrink-0"
            aria-hidden="true"
          />
          <p className="text-muted-foreground flex-1 text-sm">
            You have unsaved changes. Save the curriculum and course overview
            before publishing.
          </p>
          {overviewDirty ? (
            <span className="text-warning-foreground text-xs font-medium">
              Overview needs saving
            </span>
          ) : null}
        </div>
      )}
      {/* Curriculum statistics */}
      <section
        aria-label="Curriculum summary"
        className="curriculum-metrics grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
      >
        <MetricCard
          icon={BookOpen}
          label="Subjects"
          value={stats.subjectCount}
          description="Top-level learning areas"
        />

        <MetricCard
          icon={Folder}
          label="Modules"
          value={stats.moduleCount}
          description="Organized within subjects"
        />

        <MetricCard
          icon={FileText}
          label="Lessons"
          value={stats.lessonCount}
          description={`${stats.requiredLessonCount} required`}
        />

        <MetricCard
          icon={Video}
          label="Assigned resources"
          value={stats.resourceCount}
          description="Resource references in lessons"
        />

        <MetricCard
          icon={ListChecks}
          label="Completeness"
          value={`${stats.completeness}%`}
          description="Lessons with title and description"
          progress={stats.completeness}
        />
      </section>

      {/* Server revision conflict */}
      {!mutation.isPending && hasNewerServerRevision && (
        <div
          role="status"
          className="border-warning/30 bg-warning/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
        >
          <AlertTriangle
            size={18}
            className="text-warning-foreground shrink-0"
          />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              A newer curriculum draft is available
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              The server is on revision {serverRevision}, while this editor is
              based on revision {revision}. Your local edits have been
              preserved.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmReload(true)}
          >
            <RefreshCw size={14} />
            Review server draft
          </Button>
        </div>
      )}

      {mutation.isError && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
        >
          <AlertCircle size={18} className="text-destructive shrink-0" />

          <div className="min-w-0 flex-1">
            <p className="text-destructive text-sm font-semibold">
              The last curriculum operation failed
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {mutation.error?.message ??
                "The server could not complete the operation."}{" "}
              Your local curriculum edits are still available.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmReload(true)}
          >
            Reload server draft
          </Button>
        </div>
      )}

      {/* Course overview editor */}
      <details className="curriculum-overview group/overview">
        <summary>
          <span className="curriculum-overview-icon">
            <BookOpen size={19} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">
              Course overview & learning outcomes
            </span>
            <span className="text-muted-foreground mt-1 block text-xs">
              Set the direction, then bring it to life in your curriculum.
            </span>
          </span>
          {overviewDirty && (
            <span className="curriculum-status-pill">Unsaved</span>
          )}
          <ChevronDown
            size={17}
            className="shrink-0 transition-transform group-open/overview:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <CourseOverviewEditor
          organizationId={organizationId}
          courseId={courseId}
          course={course}
          onDirtyChange={setOverviewDirty}
        />
      </details>

      {/* Course edit restrictions */}
      {!editable && (
        <div
          role="status"
          className="border-border bg-muted/40 flex items-start gap-3 rounded-xl border p-4"
        >
          <AlertCircle
            size={18}
            className="text-muted-foreground mt-0.5 shrink-0"
          />

          <div>
            <p className="text-sm font-semibold">
              Curriculum editing is unavailable
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              This course is currently in the{" "}
              <span className="text-foreground font-medium capitalize">
                {course?.status ?? "current"}
              </span>{" "}
              state and cannot accept curriculum changes.
            </p>
          </div>
        </div>
      )}

      {/* Main authoring workspace */}
      <div className="curriculum-authoring-toolbar">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="curriculum-toolbar-icon">
            <Layers3 size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">
              Design your learning journey
            </h2>
            <p
              id="curriculum-drag-help"
              className="text-muted-foreground mt-0.5 text-xs leading-5"
            >
              {isFiltering
                ? "Clear filters to drag and reorder items."
                : "Drag the grip to move items. On a focused grip, use Alt + Up or Down."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="curriculum-history-controls"
            role="group"
            aria-label="Curriculum edit history"
          >
            <button
              type="button"
              aria-label="Undo curriculum change"
              title="Undo (Ctrl/Cmd + Z outside text fields)"
              disabled={!editable || !canUndo || Boolean(drag)}
              onClick={() => {
                undo();
                setAnnouncement("Curriculum change undone.");
              }}
            >
              <Undo2 size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Redo curriculum change"
              title="Redo (Ctrl/Cmd + Shift + Z outside text fields)"
              disabled={!editable || !canRedo || Boolean(drag)}
              onClick={() => {
                redo();
                setAnnouncement("Curriculum change redone.");
              }}
            >
              <Redo2 size={16} aria-hidden="true" />
            </button>
          </div>
          <Button
            size="sm"
            variant="outline"
            aria-pressed={compact}
            onClick={() => setCompact((current) => !current)}
          >
            <ListChecks size={15} aria-hidden="true" />{" "}
            {compact ? "Comfortable view" : "Compact view"}
          </Button>
          {!focusMode && (
            <Button
              size="sm"
              variant="outline"
              onClick={enterFocusMode}
              title="Open a full-screen editor without the app navigation"
            >
              <Maximize2 size={15} aria-hidden="true" />
              Full-screen editor
            </Button>
          )}
        </div>
      </div>
      <div
        className={
          preview
            ? "hidden"
            : "curriculum-workspace grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(21rem,0.85fr)]"
        }
      >
        {/* Left: curriculum structure */}
        <section
          className="curriculum-outline-pane min-w-0 space-y-4"
          data-curriculum-scroll
          aria-label="Curriculum structure workspace"
        >
          <div className={`${sectionPanel} overflow-hidden`}>
            <div className="curriculum-structure-heading border-border flex flex-col justify-between gap-4 border-b px-4 py-5 sm:flex-row sm:items-center sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="curriculum-structure-heading-icon"
                  aria-hidden="true"
                >
                  <Layers3 size={18} />
                </span>
                <div className="min-w-0">
                  <h2 className="font-semibold tracking-tight">
                    Curriculum structure
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Arrange subjects, modules, and lessons into a clear learning
                    path.
                  </p>
                </div>
              </div>

              <Button
                size="sm"
                variant="outline"
                className="min-h-11 shrink-0"
                disabled={!editable}
                onClick={addSection}
              >
                <Plus size={15} />
                Add subject
              </Button>
            </div>

            <DataToolbar
              surface={false}
              className="curriculum-structure-toolbar"
              searchId="curriculum-structure-search"
              searchLabel="Search the curriculum"
              searchPlaceholder="Search subjects, modules, and lessons"
              searchValue={lessonSearch}
              onSearchChange={setLessonSearch}
              filters={
                <DataToolbarSelect
                  id="curriculum-lesson-filter"
                  label="Filter lessons by status"
                  visibleLabel="Lesson status"
                  value={lessonFilter}
                  onChange={(event) => setLessonFilter(event.target.value)}
                >
                  <option value="all">All lessons</option>
                  <option value="required">Required lessons</option>
                  <option value="optional">Optional lessons</option>
                  <option value="incomplete">Needs title or description</option>
                  <option value="resources">No resources attached</option>
                </DataToolbarSelect>
              }
              filterTitle="Narrow the course outline"
              filterDescription="Choose which lessons to show in this curriculum."
              defaultFiltersOpen
              resultCount={visibility.lessonIds.size}
              totalCount={stats.lessonCount}
              resultLabel="lessons"
              hasActiveFilters={isFiltering}
              onClearFilters={() => {
                setLessonSearch("");
                setLessonFilter("all");
              }}
            >
              <div className="curriculum-toolbar-footer">
                <p>
                  Search checks subject, module, and lesson titles plus lesson
                  descriptions. Filtering only changes what is shown; clear
                  filters to drag items.
                </p>
                <div className="curriculum-toolbar-tree-actions">
                  <Button size="sm" variant="ghost" onClick={expandAll}>
                    Expand all
                  </Button>
                  <Button size="sm" variant="ghost" onClick={collapseAll}>
                    Collapse all
                  </Button>
                </div>
              </div>
            </DataToolbar>
            <div className="curriculum-tree" data-curriculum-zone="section">
              {!sections.length ? (
                <EmptyStructureState onAdd={addSection} disabled={!editable} />
              ) : !filteredSections.length ? (
                <div className="p-8 text-center">
                  <Search size={22} className="text-muted-foreground mx-auto" />
                  <p className="mt-3 text-sm font-medium">
                    No matching curriculum items
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Try another search term or clear the current search.
                  </p>
                  <Button
                    className="mt-3"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setLessonSearch("");
                      setLessonFilter("all");
                    }}
                  >
                    Clear search
                  </Button>
                </div>
              ) : (
                filteredSections.map((section) => {
                  const sectionIndex = sections.findIndex(
                    (item) => item.id === section.id
                  );

                  const expanded =
                    isFiltering || expandedSections.has(section.id);

                  return (
                    <div
                      key={section.id}
                      className="curriculum-subject min-w-0"
                      data-curriculum-kind="section"
                      data-curriculum-id={section.id}
                      data-curriculum-label={section.title}
                      data-curriculum-section={section.id}
                      data-curriculum-zone="module"
                      data-curriculum-zone-parent={section.id}
                      data-curriculum-zone-section={section.id}
                      data-curriculum-zone-label={section.title}
                      data-drop-position={dropPosition("section", section.id)}
                      data-drop-inside={dropInside("module", section.id)}
                      data-drag-source={
                        drag?.source.id === section.id || undefined
                      }
                    >
                      <div className="curriculum-subject-header flex min-w-0 flex-wrap items-center gap-2 px-3 py-4 sm:px-5">
                        {renderDragHandle({
                          kind: "section",
                          id: section.id,
                          title: section.title
                        })}
                        <button
                          type="button"
                          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring flex size-10 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 sm:size-8"
                          aria-label={`${expanded ? "Collapse" : "Expand"} ${section.title}`}
                          aria-expanded={expanded}
                          onClick={() => toggleSection(section.id)}
                        >
                          {expanded ? (
                            <ChevronDown size={16} />
                          ) : (
                            <ChevronRight size={16} />
                          )}
                        </button>

                        <div className="border-border bg-background text-primary flex size-8 shrink-0 items-center justify-center rounded-lg border">
                          <BookOpen size={16} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <input
                            aria-label={`Subject ${sectionIndex + 1} title`}
                            maxLength={200}
                            minLength={2}
                            className="placeholder:text-muted-foreground focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md bg-transparent px-1 text-sm font-semibold outline-none focus-visible:ring-2 disabled:opacity-70"
                            value={section.title}
                            disabled={!editable}
                            onChange={(event) =>
                              updateSectionTitle(section.id, event.target.value)
                            }
                            placeholder="Subject title"
                          />

                          <p className="text-muted-foreground mt-0.5 text-xs">
                            {(section.modules ?? []).length} modules ·{" "}
                            {(section.modules ?? []).reduce(
                              (total, module) =>
                                total + (module.lessons ?? []).length,
                              0
                            )}{" "}
                            lessons
                          </p>
                        </div>

                        {renderItemTools(
                          sections,
                          sectionIndex,
                          updateSectionOrder,
                          `subject ${sectionIndex + 1}`,
                          getSectionLessonIds(section),
                          {
                            kind: "section",
                            id: section.id,
                            title: section.title
                          }
                        )}
                      </div>

                      {expanded && (
                        <div className="curriculum-subject-content space-y-4 px-3 py-4 sm:px-5">
                          {(section.modules ?? []).length === 0 ? (
                            <div className="border-border rounded-lg border border-dashed p-4 text-center">
                              <Folder
                                size={19}
                                className="text-muted-foreground mx-auto"
                              />
                              <p className="mt-2 text-sm font-medium">
                                No modules in this subject
                              </p>
                              <p className="text-muted-foreground mt-1 text-xs">
                                Add a module to begin organizing lessons.
                              </p>
                            </div>
                          ) : (
                            (section.modules ?? [])
                              .filter((module) =>
                                visibility.moduleIds.has(module.id)
                              )
                              .map((module) => {
                                const moduleIndex = (
                                  section.modules ?? []
                                ).findIndex((item) => item.id === module.id);

                                const moduleExpanded =
                                  isFiltering || expandedModules.has(module.id);

                                return (
                                  <div
                                    key={module.id}
                                    className="curriculum-module border-border bg-card min-w-0 rounded-xl border"
                                    data-curriculum-kind="module"
                                    data-curriculum-id={module.id}
                                    data-curriculum-label={module.title}
                                    data-curriculum-parent={section.id}
                                    data-curriculum-section={section.id}
                                    data-curriculum-zone="lesson"
                                    data-curriculum-zone-parent={module.id}
                                    data-curriculum-zone-section={section.id}
                                    data-curriculum-zone-label={module.title}
                                    data-drop-position={dropPosition(
                                      "module",
                                      module.id
                                    )}
                                    data-drop-inside={dropInside(
                                      "lesson",
                                      module.id
                                    )}
                                    data-drag-source={
                                      drag?.source.id === module.id || undefined
                                    }
                                  >
                                    <div className="curriculum-module-header flex min-w-0 flex-wrap items-center gap-2 p-3 sm:p-4">
                                      {renderDragHandle({
                                        kind: "module",
                                        id: module.id,
                                        parentId: section.id,
                                        sectionId: section.id,
                                        title: module.title
                                      })}
                                      <button
                                        type="button"
                                        className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring flex size-10 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 sm:size-8"
                                        aria-label={`${moduleExpanded ? "Collapse" : "Expand"} ${module.title}`}
                                        aria-expanded={moduleExpanded}
                                        onClick={() => toggleModule(module.id)}
                                      >
                                        {moduleExpanded ? (
                                          <ChevronDown size={15} />
                                        ) : (
                                          <ChevronRight size={15} />
                                        )}
                                      </button>

                                      <div className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-md">
                                        <Folder size={15} />
                                      </div>

                                      <div className="min-w-0 flex-1">
                                        <input
                                          aria-label={`Module ${moduleIndex + 1} title in ${section.title}`}
                                          maxLength={200}
                                          className="focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md bg-transparent px-1 text-sm font-medium outline-none focus-visible:ring-2 disabled:opacity-70"
                                          value={module.title}
                                          disabled={!editable}
                                          onChange={(event) =>
                                            updateModuleTitle(
                                              section.id,
                                              module.id,
                                              event.target.value
                                            )
                                          }
                                          placeholder="Module title"
                                        />

                                        <p className="text-muted-foreground mt-0.5 text-xs">
                                          {(module.lessons ?? []).length}{" "}
                                          {(module.lessons ?? []).length === 1
                                            ? "lesson"
                                            : "lessons"}
                                        </p>
                                      </div>

                                      {renderItemTools(
                                        section.modules ?? [],
                                        moduleIndex,
                                        (nextModules) =>
                                          updateModuleOrder(
                                            section.id,
                                            nextModules
                                          ),
                                        `module ${moduleIndex + 1}`,
                                        getModuleLessonIds(module),
                                        {
                                          kind: "module",
                                          id: module.id,
                                          parentId: section.id,
                                          sectionId: section.id,
                                          title: module.title
                                        }
                                      )}
                                    </div>

                                    {moduleExpanded && (
                                      <div className="curriculum-lessons border-border/70 space-y-2 border-t p-3">
                                        {(module.lessons ?? []).length === 0 ? (
                                          <p className="text-muted-foreground px-3 py-3 text-center text-xs">
                                            No lessons yet. Add the first lesson
                                            to this module.
                                          </p>
                                        ) : (
                                          (module.lessons ?? [])
                                            .filter((lesson) =>
                                              visibility.lessonIds.has(
                                                lesson.id
                                              )
                                            )
                                            .map((lesson) => {
                                              const lessonIndex = (
                                                module.lessons ?? []
                                              ).findIndex(
                                                (item) => item.id === lesson.id
                                              );

                                              const isSelected =
                                                selectedId === lesson.id;

                                              return (
                                                <div
                                                  key={lesson.id}
                                                  data-curriculum-kind="lesson"
                                                  data-curriculum-id={lesson.id}
                                                  data-curriculum-label={
                                                    lesson.title
                                                  }
                                                  data-curriculum-parent={
                                                    module.id
                                                  }
                                                  data-curriculum-section={
                                                    section.id
                                                  }
                                                  data-drop-position={dropPosition(
                                                    "lesson",
                                                    lesson.id
                                                  )}
                                                  data-drag-source={
                                                    drag?.source.id ===
                                                      lesson.id || undefined
                                                  }
                                                  data-selected={isSelected}
                                                  className={`curriculum-lesson group flex min-w-0 flex-wrap items-center gap-2 rounded-xl border p-3 transition ${
                                                    isSelected
                                                      ? "border-secondary/35 bg-secondary/5"
                                                      : "hover:border-border hover:bg-background border-transparent"
                                                  }`}
                                                >
                                                  {renderDragHandle({
                                                    kind: "lesson",
                                                    id: lesson.id,
                                                    parentId: module.id,
                                                    sectionId: section.id,
                                                    title: lesson.title
                                                  })}
                                                  <button
                                                    type="button"
                                                    className={`focus-visible:ring-ring flex size-10 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 sm:size-8 ${
                                                      isSelected
                                                        ? "bg-primary/10 text-primary"
                                                        : "bg-muted text-muted-foreground"
                                                    }`}
                                                    aria-label={`Edit ${lesson.title}`}
                                                    onClick={() => {
                                                      setSelectedId(lesson.id);
                                                      setLessonPanelOpen(true);
                                                    }}
                                                  >
                                                    <FileText size={15} />
                                                  </button>

                                                  <button
                                                    type="button"
                                                    className="min-w-0 flex-1 text-left"
                                                    onClick={() => {
                                                      setSelectedId(lesson.id);
                                                      setLessonPanelOpen(true);
                                                    }}
                                                  >
                                                    <span
                                                      className={`block truncate text-sm font-medium ${
                                                        isSelected
                                                          ? "text-primary"
                                                          : "text-foreground"
                                                      }`}
                                                    >
                                                      {lesson.title ||
                                                        "Untitled lesson"}
                                                    </span>

                                                    <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                                      <span>
                                                        {
                                                          (
                                                            lesson.materials ??
                                                            []
                                                          ).length
                                                        }{" "}
                                                        resources
                                                      </span>

                                                      <span aria-hidden="true">
                                                        ·
                                                      </span>

                                                      <span>
                                                        {lesson.required
                                                          ? "Required"
                                                          : "Optional"}
                                                      </span>
                                                    </span>
                                                  </button>

                                                  {isSelected && (
                                                    <span className="text-primary hidden text-xs font-medium sm:inline">
                                                      Editing
                                                    </span>
                                                  )}

                                                  {renderItemTools(
                                                    module.lessons ?? [],
                                                    lessonIndex,
                                                    (nextLessons) =>
                                                      updateLessonOrder(
                                                        section.id,
                                                        module.id,
                                                        nextLessons
                                                      ),
                                                    `lesson ${lessonIndex + 1}`,
                                                    [lesson.id],
                                                    {
                                                      kind: "lesson",
                                                      id: lesson.id,
                                                      parentId: module.id,
                                                      sectionId: section.id,
                                                      title: lesson.title
                                                    }
                                                  )}
                                                </div>
                                              );
                                            })
                                        )}

                                        <div className="pt-1">
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            className="min-h-10"
                                            disabled={!editable}
                                            onClick={() =>
                                              addLesson(section.id, module.id)
                                            }
                                          >
                                            <Plus size={14} />
                                            Add lesson
                                          </Button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                          )}

                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            disabled={!editable}
                            onClick={() => addModule(section.id)}
                          >
                            <Plus size={14} />
                            Add module
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {sections.length > 0 && (
              <div
                className="border-border bg-muted/20 border-t p-3 sm:p-4"
                data-curriculum-zone="section"
              >
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={!editable}
                  onClick={addSection}
                >
                  <Plus size={15} />
                  Add another subject / section
                </Button>
              </div>
            )}
          </div>

          {/* Structure guidance */}
          <div className="curriculum-guidance border-border bg-muted/20 rounded-xl border p-5">
            <div className="flex items-start gap-3">
              <div className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg">
                <GraduationCap size={17} />
              </div>

              <div>
                <h3 className="text-sm font-semibold">
                  How your curriculum is organized
                </h3>

                <p className="text-muted-foreground mt-1 text-sm leading-6">
                  Subjects contain modules, and modules contain lessons. Select
                  a lesson to edit its description, completion requirement and
                  assigned learning resources.
                </p>

                <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="border-border bg-background rounded-md border px-2 py-1">
                    Subject
                  </span>
                  <ChevronRight size={12} />
                  <span className="border-border bg-background rounded-md border px-2 py-1">
                    Module
                  </span>
                  <ChevronRight size={12} />
                  <span className="border-border bg-background rounded-md border px-2 py-1">
                    Lesson
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: lesson and assessment workspace */}
        <CurriculumEditorSurface
          open={lessonPanelOpen}
          onOpenChange={setLessonPanelOpen}
          onSave={() => save()}
          canSave={editable && dirty}
          saving={mutation.isPending}
          title={
            selected
              ? `Edit lesson: ${selected.title || "Untitled lesson"}`
              : "Lesson editor & required assessments"
          }
        >
          <aside className="curriculum-inspector min-w-0 space-y-5">
            {selected && (
              <div className="curriculum-lesson-navigation">
                <div className="min-w-0">
                  <p className="text-xs font-semibold">
                    Lesson {selectedIndex + 1} of {allLessons.length}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    Keep your editing flow moving.
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="size-9 min-h-9 p-0"
                    aria-label="Edit previous lesson"
                    disabled={selectedIndex <= 0}
                    onClick={() => navigateLesson(-1)}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="size-9 min-h-9 p-0"
                    aria-label="Edit next lesson"
                    disabled={selectedIndex >= allLessons.length - 1}
                    onClick={() => navigateLesson(1)}
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
            {selected && selectedLocation ? (
              <LessonEditorPanel
                lesson={selected}
                section={selectedLocation.section}
                module={selectedLocation.module}
                editable={editable}
                onChange={updateLesson}
                materials={materials}
                materialSearch={resourceSearch}
                onMaterialSearchChange={setResourceSearch}
                materialItems={filteredMaterialItems}
                resourcePage={resourcePage}
                onResourcePageChange={setResourcePage}
                organizationId={organizationId}
                courseId={courseId}
              />
            ) : (
              <Card className="overflow-hidden p-0">
                <div className="border-border bg-muted/20 border-b p-4">
                  <div className="flex items-center gap-2">
                    <div className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-lg">
                      <FileText size={17} />
                    </div>

                    <div>
                      <h2 className="font-semibold">Lesson editor</h2>
                      <p className="text-muted-foreground text-xs">
                        Lesson configuration
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-6 text-center">
                  <div className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-full">
                    <BookOpen size={21} />
                  </div>

                  <h3 className="mt-3 text-sm font-semibold">
                    Select a lesson to edit
                  </h3>

                  <p className="text-muted-foreground mx-auto mt-1 max-w-xs text-sm leading-6">
                    Choose a lesson from the curriculum structure to manage its
                    content, completion settings and learning resources.
                  </p>
                </div>
              </Card>
            )}

            <RequiredAssessmentsPanel
              assessments={assessments}
              requiredAssessments={requiredAssessments}
              onChange={setRequiredAssessments}
              editable={editable}
              assessmentPage={assessmentPage}
              onAssessmentPageChange={setAssessmentPage}
              courseId={courseId}
            />
          </aside>
        </CurriculumEditorSurface>
      </div>

      {/* Preview */}
      {preview && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setPreview(false);
          }}
          title="Curriculum preview"
          footer={
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setPreview(false)}>
                Return to editor
              </Button>
            </div>
          }
          busy={false}
          protectChanges={false}
          size="xl"
        >
          <CurriculumPreview
            sections={sections}
            organizationId={organizationId}
            courseId={courseId}
          />
        </ResponsivePanel>
      )}

      {/* Reload server draft */}
      <ConfirmDialog
        open={confirmReload}
        onOpenChange={setConfirmReload}
        title="Reload the server curriculum?"
        description="This discards your local curriculum edits and loads the latest server draft. Course overview edits are kept separately."
        cancelLabel="Back"
        confirmLabel="Discard curriculum edits and reload"
        onConfirm={async () => {
          try {
            const latest = await reload();

            resetDraft(latest);
            setRevision(latest?.revision ?? 0);

            setSavedAt(null);
            setSelectedId("");
            setReloadError("");

            setExpandedSections(
              new Set((latest?.sections ?? []).map((section) => section.id))
            );

            setExpandedModules(
              new Set(
                (latest?.sections ?? []).flatMap((section) =>
                  (section.modules ?? []).map((module) => module.id)
                )
              )
            );

            setConfirmReload(false);
            mutation.reset();
          } catch (error) {
            setReloadError(error.message);
            toast.error(error.message);
          }
        }}
      />

      {reloadError && (
        <p role="alert" className="text-destructive text-sm">
          {reloadError}
        </p>
      )}

      {/* Publish */}
      <ConfirmDialog
        open={confirmPublish}
        onOpenChange={setConfirmPublish}
        title="Publish this curriculum?"
        description="Publishing creates a new immutable curriculum version. Existing learners continue with the version they first studied."
        confirmLabel="Publish curriculum"
        onConfirm={() => save(true)}
        pending={mutation.isPending}
      />

      {/* Remove hierarchy item */}
      <ConfirmDialog
        open={Boolean(remove)}
        onOpenChange={(open) => {
          if (!open) setRemove(null);
        }}
        title="Remove this curriculum item?"
        description={`Remove ${remove?.label ?? "this item"} from the current draft? Published versions and historical learner progress are retained.`}
        cancelLabel="Back"
        confirmLabel="Remove from draft"
        onConfirm={confirmRemove}
      />

      {drag && (
        <div
          className="curriculum-drag-ghost"
          role="presentation"
          style={{
            left: Math.max(
              8,
              Math.min(
                drag.x + 16,
                window.innerWidth - Math.min(280, window.innerWidth - 16) - 8
              )
            ),
            top: Math.max(8, Math.min(drag.y + 16, window.innerHeight - 80))
          }}
        >
          <GripVertical size={18} aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {drag.source.title || "Untitled item"}
            </p>
            <p className="mt-1 text-xs opacity-75">
              {drag.target
                ? "Release to move here"
                : "Move over a matching item or its container"}
            </p>
          </div>
        </div>
      )}

      <footer
        className="curriculum-save-bar"
        aria-label="Curriculum save and publish controls"
      >
        <div className="curriculum-save-bar-content">
          <div
            className="curriculum-save-status"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <span
              className="curriculum-save-indicator"
              data-state={
                mutation.isPending
                  ? "saving"
                  : hasUnsavedChanges
                    ? "unsaved"
                    : "saved"
              }
            >
              {mutation.isPending ? (
                <Clock3 size={16} aria-hidden="true" />
              ) : hasUnsavedChanges ? (
                <AlertCircle size={16} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={16} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="curriculum-save-title">
                {mutation.isPending
                  ? confirmPublish
                    ? "Publishing curriculum…"
                    : "Saving your draft…"
                  : hasUnsavedChanges
                    ? "Unsaved changes"
                    : revision
                      ? "All changes saved"
                      : "New curriculum draft"}
              </p>
              <p className="curriculum-save-description">
                {overviewDirty
                  ? focusMode
                    ? "Exit full screen to save your course overview."
                    : "Save the course overview before publishing."
                  : dirty
                    ? "Save your draft when you're ready."
                    : savedAt
                      ? `Saved at ${savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · Revision ${revision}`
                      : revision
                        ? `Revision ${revision} · Your draft is up to date`
                        : "Add a subject to start your learning journey."}
              </p>
            </div>
          </div>
          <div className="curriculum-save-actions">
            <kbd
              className="curriculum-key-hint curriculum-save-shortcut"
              aria-label="Save draft with Control or Command and S"
            >
              Ctrl / ⌘ S
            </kbd>
            <Button
              size="sm"
              variant="outline"
              className="curriculum-save-button"
              disabled={!editable || !dirty || mutation.isPending}
              loading={mutation.isPending && !confirmPublish}
              onClick={() => save()}
            >
              <Save size={15} />
              Save draft
            </Button>
            <Button
              size="sm"
              className="curriculum-publish-button"
              disabled={!canPublish}
              onClick={() => setConfirmPublish(true)}
            >
              <CheckCircle2 size={15} />
              <span>
                Publish<span className="hidden sm:inline"> curriculum</span>
              </span>
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Summary metric                                                              */
/* -------------------------------------------------------------------------- */

function MetricCard({ icon: Icon, label, value, description, progress }) {
  return (
    <Card className="curriculum-metric min-w-0 space-y-2 p-3 sm:space-y-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs font-medium">
          {label}
        </span>

        <span className="curriculum-metric-icon hidden size-9 shrink-0 items-center justify-center rounded-xl sm:flex">
          <Icon size={16} />
        </span>
      </div>

      <div>
        <p className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </p>

        <p className="text-muted-foreground mt-1 hidden truncate text-xs sm:block">
          {description}
        </p>
      </div>

      {typeof progress === "number" && (
        <div
          className="bg-muted h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Curriculum completeness"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div
            className="bg-primary h-full rounded-full transition-[width]"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty curriculum state                                                      */
/* -------------------------------------------------------------------------- */

function EmptyStructureState({ onAdd, disabled }) {
  return (
    <div className="px-5 py-12 text-center">
      <div className="bg-muted text-muted-foreground mx-auto flex size-14 items-center justify-center rounded-2xl">
        <Layers3 size={24} />
      </div>

      <h3 className="mt-4 text-base font-semibold">
        Start building your curriculum
      </h3>

      <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-6">
        Create your first subject, then organize it into modules and lessons.
        You can attach learning resources and assessments as you build.
      </p>

      <Button className="mt-5" onClick={onAdd} disabled={disabled}>
        <Plus size={15} />
        Create first subject
      </Button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Lesson editor                                                               */
/* -------------------------------------------------------------------------- */

function LessonEditorPanel({
  lesson,
  section,
  module,
  editable,
  onChange,
  materials,
  materialSearch,
  onMaterialSearchChange,
  materialItems,
  resourcePage,
  onResourcePageChange,
  organizationId,
  courseId
}) {
  const [resourceDialogOpen, setResourceDialogOpen] = useState(false);
  const assignedCount = lesson.materials?.length ?? 0;

  const selectedMaterialIds = new Set(lesson.materials ?? []);

  const updateMaterials = (materialId, checked) => {
    const next = checked
      ? [...(lesson.materials ?? []), materialId]
      : (lesson.materials ?? []).filter((id) => id !== materialId);

    onChange({
      materials: [...new Set(next)]
    });
  };

  const attachMaterial = (materialId) => {
    if (selectedMaterialIds.has(materialId)) return;
    onChange({ materials: [...(lesson.materials ?? []), materialId] });
  };

  return (
    <Card className="min-w-0 overflow-hidden p-0">
      <div className="border-border bg-muted/20 border-b p-4">
        <div className="flex items-start gap-3">
          <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
            <FileText size={17} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Lesson editor
            </p>

            <h2 className="mt-1 truncate font-semibold">
              {lesson.title || "Untitled lesson"}
            </h2>

            <p className="text-muted-foreground mt-1 truncate text-xs">
              {section.title} / {module.title}
            </p>
          </div>

          <span
            className={`shrink-0 rounded-full border px-2 py-1 text-xs font-medium ${
              lesson.required
                ? "border-primary/20 bg-primary/10 text-primary"
                : "border-border bg-muted text-muted-foreground"
            }`}
          >
            {lesson.required ? "Required" : "Optional"}
          </span>
        </div>
      </div>

      <div className="space-y-5 p-4">
        <div className="space-y-4">
          <div>
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Lesson information
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              Define what learners will study in this lesson.
            </p>
          </div>

          <label className={fieldLabel}>
            <span>Lesson title</span>
            <input
              className={field}
              value={lesson.title}
              maxLength={200}
              disabled={!editable}
              onChange={(event) => onChange({ title: event.target.value })}
              placeholder="e.g. Introduction to programming"
            />
            <span className="text-muted-foreground text-right text-xs font-normal">
              {lesson.title?.length ?? 0}/200
            </span>
          </label>

          <label className={fieldLabel}>
            <span>Description</span>
            <textarea
              className={`${field} min-h-32 resize-y leading-6`}
              value={lesson.description ?? ""}
              maxLength={3000}
              rows={5}
              disabled={!editable}
              onChange={(event) =>
                onChange({ description: event.target.value })
              }
              placeholder="Describe the concepts, activities and knowledge covered in this lesson..."
            />
            <span className="text-muted-foreground text-right text-xs font-normal">
              {lesson.description?.length ?? 0}/3000
            </span>
          </label>

          <label className="border-border hover:bg-muted/30 flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition">
            <input
              type="checkbox"
              className="border-input accent-primary mt-0.5 size-4 rounded"
              checked={Boolean(lesson.required)}
              disabled={!editable}
              onChange={(event) => onChange({ required: event.target.checked })}
            />

            <span className="min-w-0">
              <span className="block text-sm font-medium">
                Required for completion
              </span>
              <span className="text-muted-foreground mt-0.5 block text-xs leading-5">
                Learners must complete this lesson as part of the course
                learning path.
              </span>
            </span>
          </label>
        </div>

        <div className="border-border border-t pt-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">Learning resources</h3>

                <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                  {assignedCount} assigned
                </span>
              </div>

              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Choose active course materials that belong to this lesson.
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!editable}
              onClick={() => setResourceDialogOpen(true)}
            >
              <Plus size={14} />
              Add or upload resource
            </Button>
          </div>

          <div className="relative mt-4">
            <Search
              size={15}
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            />

            <input
              className={`${field} pl-9`}
              value={materialSearch}
              onChange={(event) => onMaterialSearchChange(event.target.value)}
              placeholder="Find a course resource..."
              aria-label="Search course resources"
            />
          </div>

          <QueryState
            query={materials}
            label="Loading course materials"
            variant="curriculumMaterialRows"
            rows={3}
          >
            <div className="mt-3 space-y-2">
              {materialItems.map((material) => {
                const checked = selectedMaterialIds.has(material.id);

                return (
                  <label
                    key={material.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                      checked
                        ? "border-primary/40 bg-primary/5"
                        : "border-border hover:bg-muted/30"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="border-input accent-primary mt-1 size-4 shrink-0 rounded"
                      disabled={!editable}
                      checked={checked}
                      onChange={(event) =>
                        updateMaterials(material.id, event.target.checked)
                      }
                    />

                    <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md">
                      {material.materialType === "video" ? (
                        <Video size={15} />
                      ) : (
                        <FileText size={15} />
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {material.title}
                      </span>

                      <span className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="capitalize">
                          {material.materialType}
                        </span>

                        {material.file?.durationSeconds ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {Math.ceil(material.file.durationSeconds / 60)}{" "}
                              min
                            </span>
                          </>
                        ) : null}
                      </span>
                    </span>

                    {checked && (
                      <Check size={16} className="text-primary mt-1 shrink-0" />
                    )}
                  </label>
                );
              })}

              {!materialItems.length && (
                <div className="border-border rounded-lg border border-dashed px-4 py-7 text-center">
                  <FileText
                    size={20}
                    className="text-muted-foreground mx-auto"
                  />

                  <p className="mt-2 text-sm font-medium">
                    {materialSearch
                      ? "No matching resources"
                      : "No active course resources"}
                  </p>

                  <p className="text-muted-foreground mt-1 text-xs">
                    {materialSearch
                      ? "Try a different search term."
                      : "Upload learning resources to make them available here."}
                  </p>

                  {!materialSearch && editable && (
                    <Button
                      type="button"
                      className="mt-3"
                      size="sm"
                      variant="outline"
                      onClick={() => setResourceDialogOpen(true)}
                    >
                      Add or upload resource
                    </Button>
                  )}
                </div>
              )}

              <Pagination
                page={resourcePage}
                {...materials.data?.pagination}
                onChange={onResourcePageChange}
                busy={materials.isFetching}
              />
            </div>
          </QueryState>

          <p className="text-muted-foreground mt-3 text-xs leading-5">
            Resource assignments are stored in the curriculum draft. Uploading a
            resource does not automatically attach it to this lesson.
          </p>
        </div>

        <VideoMetadataRecoveryList
          organizationId={organizationId}
          courseId={courseId}
          materials={materials.data?.items ?? []}
        />
        <CourseResourceDialog
          open={resourceDialogOpen}
          onOpenChange={setResourceDialogOpen}
          organizationId={organizationId}
          courseId={courseId}
          selectedMaterialIds={selectedMaterialIds}
          onSelectMaterial={attachMaterial}
        />
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Video metadata recovery                                                     */
/* -------------------------------------------------------------------------- */

function VideoMetadataRecoveryList({ organizationId, courseId, materials }) {
  const videosNeedingMetadata = materials.filter(
    (material) =>
      material.materialType === "video" && !material.file?.durationSeconds
  );

  if (!videosNeedingMetadata.length) return null;

  return (
    <div className="border-border border-t pt-4">
      <div className="flex items-start gap-2">
        <AlertTriangle
          size={16}
          className="text-warning-foreground mt-0.5 shrink-0"
        />

        <div>
          <h3 className="text-sm font-semibold">
            Video metadata needs attention
          </h3>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Some videos do not yet have a verified duration. Verify their
            metadata before learners use playback completion tracking.
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {videosNeedingMetadata.map((material) => (
          <VideoMetadataRecovery
            key={material.id}
            organizationId={organizationId}
            courseId={courseId}
            material={material}
          />
        ))}
      </div>
    </div>
  );
}

function VideoMetadataRecovery({ organizationId, courseId, material }) {
  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: () =>
      refreshVideoMetadata({
        organizationId,
        courseId,
        materialId: material.id
      }),

    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ["course-materials"]
      });

      toast.success("Video duration verified.");
    },

    onError: (error) => {
      toast.error(error.message);
    }
  });

  return (
    <div className="border-border flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Video size={15} className="text-muted-foreground shrink-0" />

        <p className="truncate text-sm font-medium">{material.title}</p>
      </div>

      <Button
        size="sm"
        variant="outline"
        loading={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        <RefreshCw size={13} />
        Verify metadata
      </Button>

      {mutation.isError && (
        <p role="alert" className="text-destructive text-xs">
          {mutation.error.message}
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Required assessments                                                        */
/* -------------------------------------------------------------------------- */

function RequiredAssessmentsPanel({
  assessments,
  requiredAssessments,
  onChange,
  editable,
  assessmentPage,
  onAssessmentPageChange,
  courseId
}) {
  const items = assessments.data?.items ?? [];

  const toggleAssessment = (assessmentId, checked) => {
    const next = checked
      ? [...requiredAssessments, assessmentId]
      : requiredAssessments.filter((id) => id !== assessmentId);

    onChange([...new Set(next)]);
  };

  return (
    <Card className="min-w-0 overflow-hidden p-0">
      <div className="border-border bg-muted/20 border-b p-4">
        <div className="flex items-start gap-3">
          <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
            <ClipboardCheck size={17} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">Required assessments</h2>

              <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                {requiredAssessments.length} selected
              </span>
            </div>

            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Select published assessments learners must pass to satisfy course
              certification requirements.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <QueryState
          query={assessments}
          label="Loading assessment choices"
          variant="curriculumAssessmentRows"
          rows={3}
        >
          {items.length ? (
            <div className="divide-border border-border divide-y rounded-lg border">
              {items.map((assessment) => {
                const checked = requiredAssessments.includes(assessment.id);

                return (
                  <label
                    key={assessment.id}
                    className={`flex cursor-pointer items-start gap-3 p-3 transition ${
                      checked ? "bg-primary/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="border-input accent-primary mt-1 size-4 shrink-0 rounded"
                      checked={checked}
                      disabled={!editable}
                      onChange={(event) =>
                        toggleAssessment(assessment.id, event.target.checked)
                      }
                    />

                    <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md">
                      <ClipboardCheck size={15} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {assessment.title}
                      </span>

                      <span className="text-muted-foreground mt-1 block text-xs">
                        Published assessment
                      </span>
                    </span>

                    {checked && (
                      <Check size={16} className="text-primary mt-1 shrink-0" />
                    )}
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="border-border rounded-lg border border-dashed px-4 py-7 text-center">
              <ClipboardCheck
                size={20}
                className="text-muted-foreground mx-auto"
              />

              <p className="mt-2 text-sm font-medium">
                No published assessments available
              </p>

              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Create and publish an assessment for this course before
                selecting it as a curriculum requirement.
              </p>
            </div>
          )}

          <Pagination
            page={assessmentPage}
            {...assessments.data?.pagination}
            onChange={onAssessmentPageChange}
            busy={assessments.isFetching}
          />
        </QueryState>

        <div className="bg-muted/40 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <AlertCircle
              size={15}
              className="text-muted-foreground mt-0.5 shrink-0"
            />

            <p className="text-muted-foreground text-xs leading-5">
              Required assessments are saved with the curriculum draft. Learners
              must pass the selected published assessment versions to satisfy
              the configured certification requirements.
            </p>
          </div>
        </div>

        <Button asChild size="sm" variant="outline" className="w-full">
          <Link to={`/workspace/assessments?courseId=${courseId}`}>
            <ClipboardCheck size={14} />
            Manage course assessments
          </Link>
        </Button>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Course overview editor                                                      */
/* -------------------------------------------------------------------------- */

function CourseOverviewEditor({
  organizationId,
  courseId,
  course,
  onDirtyChange
}) {
  const [category, setCategory] = useState(course.category ?? "");

  const [objectives, setObjectives] = useState(
    (course.objectives ?? []).join("\n")
  );

  const [outcomes, setOutcomes] = useState(
    (course.learningOutcomes ?? []).join("\n")
  );

  const client = useQueryClient();

  const objectiveItems = useMemo(
    () =>
      objectives
        .split("\n")
        .map((value) => value.trim())
        .filter(Boolean),
    [objectives]
  );

  const outcomeItems = useMemo(
    () =>
      outcomes
        .split("\n")
        .map((value) => value.trim())
        .filter(Boolean),
    [outcomes]
  );

  const mutation = useMutation({
    mutationFn: () =>
      updateCourse({
        organizationId,
        courseId,
        payload: {
          category: category.trim(),
          objectives: objectiveItems,
          learningOutcomes: outcomeItems
        }
      }),

    onSuccess: async () => {
      onDirtyChange(false);

      await client.invalidateQueries({
        queryKey: ["courses"]
      });

      toast.success("Course overview saved.");
    },

    onError: (error) => {
      toast.error(error.message);
    }
  });

  const canEditOverview = course.status === "draft" && !mutation.isPending;

  const hasTooManyObjectives = objectiveItems.length > 20;
  const hasTooManyOutcomes = outcomeItems.length > 20;

  const invalid =
    hasTooManyObjectives || hasTooManyOutcomes || !category.trim();

  return (
    <Card className="overflow-hidden p-0">
      <PanelDisclosure
        title={
          <span className="flex items-center gap-2">
            <BookOpen size={16} />
            Course objectives & learning outcomes
          </span>
        }
        busy={mutation.isPending}
      >
        <form
          className="border-border space-y-5 border-t pt-4"
          onSubmit={(event) => {
            event.preventDefault();

            if (invalid || !canEditOverview) return;

            mutation.mutate();
          }}
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <label className={fieldLabel}>
              <span>Subject / category</span>

              <input
                className={field}
                maxLength={100}
                disabled={!canEditOverview}
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  onDirtyChange(true);
                }}
                placeholder="e.g. Software Engineering"
              />

              <span className="text-muted-foreground text-xs font-normal">
                A short classification for this course.
              </span>
            </label>

            <div className="border-border bg-muted/20 rounded-lg border p-3">
              <p className="text-sm font-medium">Overview guidance</p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Objectives describe what the course intends to achieve. Learning
                outcomes describe what learners should be able to demonstrate
                after completing it.
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <label className={fieldLabel}>
              <span className="flex items-center justify-between gap-2">
                <span>Course objectives</span>
                <span className="text-muted-foreground text-xs font-normal">
                  {objectiveItems.length}/20
                </span>
              </span>

              <textarea
                className={`${field} min-h-36 resize-y leading-6`}
                rows={5}
                disabled={!canEditOverview}
                value={objectives}
                onChange={(event) => {
                  setObjectives(event.target.value);
                  onDirtyChange(true);
                }}
                placeholder={
                  "Introduce the core concepts...\nDevelop practical understanding...\nBuild problem-solving ability..."
                }
              />

              <span className="text-muted-foreground text-xs font-normal">
                Enter one objective per line.
              </span>

              {hasTooManyObjectives && (
                <span className="text-destructive text-xs font-medium">
                  A maximum of 20 objectives is allowed.
                </span>
              )}
            </label>

            <label className={fieldLabel}>
              <span className="flex items-center justify-between gap-2">
                <span>Learning outcomes</span>
                <span className="text-muted-foreground text-xs font-normal">
                  {outcomeItems.length}/20
                </span>
              </span>

              <textarea
                className={`${field} min-h-36 resize-y leading-6`}
                rows={5}
                disabled={!canEditOverview}
                value={outcomes}
                onChange={(event) => {
                  setOutcomes(event.target.value);
                  onDirtyChange(true);
                }}
                placeholder={
                  "Explain the key principles...\nApply the concepts to practical tasks...\nEvaluate possible solutions..."
                }
              />

              <span className="text-muted-foreground text-xs font-normal">
                Enter one learning outcome per line.
              </span>

              {hasTooManyOutcomes && (
                <span className="text-destructive text-xs font-medium">
                  A maximum of 20 learning outcomes is allowed.
                </span>
              )}
            </label>
          </div>

          {mutation.isError && (
            <p role="alert" className="text-destructive text-sm">
              {mutation.error.message}
            </p>
          )}

          <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground text-xs leading-5">
              {course.status === "draft"
                ? "Save the overview separately from the curriculum draft."
                : "General course information is locked after publication."}
            </p>

            <Button
              type="submit"
              loading={mutation.isPending}
              disabled={!canEditOverview || invalid}
            >
              <Save size={15} />
              Save course overview
            </Button>
          </div>

          {course.status !== "draft" && (
            <p className="border-border bg-muted/30 text-muted-foreground rounded-lg border p-3 text-xs leading-5">
              General course information is locked after publication. You can
              continue editing the curriculum where the course status allows it.
            </p>
          )}
        </form>
      </PanelDisclosure>
    </Card>
  );
}
