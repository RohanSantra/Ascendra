import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Link, useSearchParams } from "react-router";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  Archive,
  CheckCircle2,
  CircleAlert,
  FileText,
  Video
} from "@/components/ui/icons.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { useCourses } from "@/features/courses/hooks/useCourses.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

import { useMyCourseEnrollments } from "@/features/courseMaterials/hooks/useMyCourseEnrollments.js";
import {
  useArchiveCourseMaterial,
  useConfirmCourseMaterialUpload,
  useCourseMaterialAccess,
  useCourseMaterials,
  useUpdateCourseMaterial,
  useUploadCourseMaterial
} from "@/features/courseMaterials/hooks/useCourseMaterials.js";

import { useOrganizationStore } from "@/stores/organization.store.js";

const MAX_FILE_BYTES = 500 * 1024 * 1024;
const MAX_PARALLEL_UPLOADS = 2;

const MIME_BY_EXTENSION = Object.freeze({
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  avi: "video/x-msvideo"
});

const ACCEPTED_EXTENSIONS = ".pdf,.doc,.docx,.ppt,.pptx,.mp4,.webm,.mov,.avi";

function extensionOf(name) {
  return String(name).split(".").pop()?.toLowerCase() ?? "";
}

function titleFromFile(name) {
  return String(name)
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

function formatBytes(value) {
  if (!Number.isFinite(value) || value <= 0) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1
  );

  return `${(value / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const value = Math.ceil(seconds);

  if (value < 60) return `${value}s`;
  if (value < 3600) return `${Math.floor(value / 60)}m ${value % 60}s`;

  return `${Math.floor(value / 3600)}h ${Math.floor((value % 3600) / 60)}m`;
}

/**
 * Validates the selected file against the extension/MIME combinations
 * supported by the backend. Normalizes missing or inconsistent browser MIME
 * metadata without modifying the original file contents.
 */
function resolveFile(file) {
  const mimeType = MIME_BY_EXTENSION[extensionOf(file.name)];

  if (!mimeType) {
    throw new Error(
      "Supported formats: PDF, DOC, DOCX, PPT, PPTX, MP4, WEBM, MOV and AVI."
    );
  }

  if (!file.size) {
    throw new Error("Empty files cannot be uploaded.");
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error("The maximum supported file size is 500 MB.");
  }

  if (file.name.trim().length > 255) {
    throw new Error("File names must contain no more than 255 characters.");
  }

  return file.type === mimeType
    ? file
    : new File([file], file.name, {
        type: mimeType,
        lastModified: file.lastModified
      });
}

/**
 * The current enrollment response may contain an unpopulated course ID.
 * Keep a stable fallback label until a trainee-scoped course endpoint exists.
 */
function courseLabel(course) {
  return course?.title ?? course?.name ?? "Enrolled course title unavailable";
}

function toneForStatus(status) {
  if (["active", "completed"].includes(status)) return "success";
  if (["archived", "failed"].includes(status)) return "danger";
  if (["queued", "uploading", "retrying"].includes(status)) return "warning";

  return "neutral";
}

function MaterialStatusBadge({ status }) {
  const Icon =
    status === "active"
      ? CheckCircle2
      : status === "archived"
        ? Archive
        : CircleAlert;

  return (
    <Badge
      tone={toneForStatus(status)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      {status}
    </Badge>
  );
}

/** Returns a short identifier for displaying a queued item's original context. */
function shortId(value) {
  return value ? String(value).slice(-8) : "Unavailable";
}

/** Keeps progress values safe for the progress indicator and its label. */
function clampProgress(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

/**
 * Role-aware course-material workspace.
 *
 * Trainees obtain selectable courses from their own enrollment records because
 * GET /courses is restricted to trainers and organization administrators.
 *
 * Each queued upload captures its original organization/course context.
 * Workers never substitute the currently selected context for that snapshot.
 */
export function CourseMaterialsPage() {
  const [courseParams] = useSearchParams();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const { role, isPending: membershipPending } =
    useCurrentOrganizationMembership();

  const isTrainee = role === "trainee";
  const canManage = role === "admin" || role === "trainer";

  const [courseSelection, setCourseSelection] = useState({
    organizationId: null,
    courseId: ""
  });
  const [status, setStatus] = useState("active");
  const [view, setView] = useCollectionViewMode("course-materials");
  const [queue, setQueue] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [accessLinks, setAccessLinks] = useState({});
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [queueRunning, setQueueRunning] = useState(false);
  const [materialPage, setMaterialPage] = useState({
    context: "",
    page: 1
  });
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    displayOrder: 0
  });

  const controllersRef = useRef(new Map());
  const cancelledRef = useRef(new Set());
  const queueRunningRef = useRef(false);
  const batchControllerRef = useRef(null);
  const previousOrganizationRef = useRef(organizationId);

  // Managers select from their courses; learners select from their enrollments.
  const coursesQuery = useCourses({
    organizationId: canManage ? organizationId : null,
    page: 1,
    limit: 100
  });

  // The backend scopes this enrollment query to the authenticated trainee.
  const enrollmentsQuery = useMyCourseEnrollments({
    organizationId,
    enabled: isTrainee
  });

  const courseOptions = useMemo(() => {
    if (isTrainee) {
      const unique = new Map();

      for (const enrollment of enrollmentsQuery.data?.items ?? []) {
        if (
          !["enrolled", "in_progress", "completed"].includes(enrollment.status)
        ) {
          continue;
        }

        const course = enrollment.course;
        const id = course?.id ?? course?._id ?? course;

        if (id) {
          unique.set(String(id), {
            id: String(id),
            title: courseLabel(course)
          });
        }
      }

      return [...unique.values()];
    }

    return (coursesQuery.data?.items ?? []).map((course) => ({
      ...course,
      id: String(course.id ?? course._id)
    }));
  }, [isTrainee, enrollmentsQuery.data, coursesQuery.data]);

  const savedCourseId =
    courseSelection.organizationId === organizationId
      ? courseSelection.courseId
      : (courseParams.get("courseId") ?? "");

  const courseId = courseOptions.some((course) => course.id === savedCourseId)
    ? savedCourseId
    : courseOptions.length === 1
      ? courseOptions[0].id
      : "";

  function setCourseId(nextCourseId) {
    setCourseSelection({
      organizationId,
      courseId: nextCourseId
    });
  }

  const selectedCourseExists = Boolean(
    courseId && courseOptions.some((course) => course.id === courseId)
  );

  // Clear context-specific UI whenever the organization changes.
  useEffect(() => {
    if (previousOrganizationRef.current === organizationId) return;

    previousOrganizationRef.current = organizationId;

    setAccessLinks({});
    setEditingMaterial(null);
    setCourseSelection({
      organizationId,
      courseId: ""
    });

    batchControllerRef.current?.abort();

    // An active transfer must not continue using an organization context
    // that the user has switched away from.
    for (const [id, controller] of controllersRef.current.entries()) {
      cancelledRef.current.add(id);
      controller.abort();

      setQueue((items) =>
        items.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "cancelled",
                error:
                  "Upload cancelled because the selected organization changed."
              }
            : item
        )
      );
    }
  }, [organizationId]);

  const materialContext = `${organizationId}:${courseId}:${status}`;

  const page = materialPage.context === materialContext ? materialPage.page : 1;

  const materialsQuery = useCourseMaterials({
    organizationId,
    courseId: selectedCourseExists ? courseId : "",
    status: isTrainee ? "active" : status,
    page,
    enabled: Boolean(organizationId && selectedCourseExists)
  });

  const uploadMutation = useUploadCourseMaterial();
  const confirmMutation = useConfirmCourseMaterialUpload();
  const accessMutation = useCourseMaterialAccess();
  const updateMutation = useUpdateCourseMaterial();
  const archiveMutation = useArchiveCourseMaterial();

  const updateQueueItem = useCallback((id, patch) => {
    setQueue((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }, []);

  /**
   * Adds validated files while snapshotting the selected organization/course.
   * Upload intents are deliberately not created until a worker starts.
   */
  const addFiles = useCallback(
    (files) => {
      if (!canManage) return;

      if (!organizationId || !courseId || !selectedCourseExists) {
        toast.error("Select a valid course before adding files.");
        return;
      }

      const additions = [];

      for (const rawFile of Array.from(files ?? [])) {
        try {
          const file = resolveFile(rawFile);

          additions.push({
            id:
              globalThis.crypto?.randomUUID?.() ??
              `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            file,
            organizationId,
            courseId,
            title:
              titleFromFile(file.name).slice(0, 200) || file.name.slice(0, 200),
            description: "",
            displayOrder: 0,
            status: "queued",
            progress: 0,
            speed: 0,
            eta: null,
            retryCount: 0,
            error: null,
            uploadCompleted: false
          });
        } catch (error) {
          toast.error(`${rawFile.name}: ${error.message}`);
        }
      }

      if (additions.length) {
        setQueue((items) => [...items, ...additions]);
      }
    },
    [canManage, organizationId, courseId, selectedCourseExists]
  );

  /**
   * Runs at most two uploads concurrently.
   *
   * Every worker uses the organization/course captured when its file entered
   * the queue. It never reads a different context and silently reassigns work.
   */
  const processUploadQueue = useCallback(async () => {
    if (
      !canManage ||
      !organizationId ||
      !courseId ||
      !selectedCourseExists ||
      queueRunningRef.current
    ) {
      return;
    }

    const pending = queue.filter(
      (item) =>
        item.status === "queued" &&
        item.organizationId === organizationId &&
        item.courseId === courseId
    );

    if (!pending.length) return;

    queueRunningRef.current = true;
    setQueueRunning(true);

    const batchController = new AbortController();
    batchControllerRef.current = batchController;

    let nextIndex = 0;

    const worker = async () => {
      while (!batchController.signal.aborted && nextIndex < pending.length) {
        const item = pending[nextIndex++];

        if (cancelledRef.current.has(item.id)) continue;

        const controller = new AbortController();
        controllersRef.current.set(item.id, controller);

        updateQueueItem(item.id, {
          status: "uploading",
          progress: 0,
          speed: 0,
          eta: null,
          error: null,
          uploadCompleted: false
        });

        try {
          if (item.title.trim().length < 2) {
            throw new Error(
              "Material titles must contain at least 2 characters."
            );
          }

          await uploadMutation.mutateAsync({
            organizationId: item.organizationId,
            courseId: item.courseId,
            file: item.file,
            metadata: {
              title: item.title.trim(),
              description: item.description,
              displayOrder: Math.max(
                0,
                Math.trunc(Number(item.displayOrder) || 0)
              )
            },
            signal: controller.signal,
            onProgress: (progress) =>
              updateQueueItem(item.id, {
                status: "uploading",
                progress: progress.percent ?? 0,
                speed: progress.speed ?? 0,
                eta: progress.eta ?? null
              }),
            onRetry: ({ attempt }) =>
              updateQueueItem(item.id, {
                status: "retrying",
                retryCount: attempt
              })
          });

          updateQueueItem(item.id, {
            status: "completed",
            progress: 100,
            speed: 0,
            eta: 0,
            error: null
          });
        } catch (error) {
          const wasCancelled =
            controller.signal.aborted || cancelledRef.current.has(item.id);

          updateQueueItem(item.id, {
            status: wasCancelled ? "cancelled" : "failed",
            speed: 0,
            eta: null,
            error: error.message || "Upload failed.",
            uploadCompleted: Boolean(error.uploadCompleted),
            confirmationPayload: error.confirmationPayload ?? null
          });
        } finally {
          controllersRef.current.delete(item.id);
          cancelledRef.current.delete(item.id);
        }
      }
    };

    try {
      await Promise.all(
        Array.from(
          {
            length: Math.min(MAX_PARALLEL_UPLOADS, pending.length)
          },
          () => worker()
        )
      );
    } finally {
      queueRunningRef.current = false;
      batchControllerRef.current = null;
      setQueueRunning(false);
    }
  }, [
    canManage,
    organizationId,
    courseId,
    selectedCourseExists,
    queue,
    uploadMutation,
    updateQueueItem
  ]);

  // Abort active transfers when this page unmounts.
  useEffect(
    () => () => {
      batchControllerRef.current?.abort();

      for (const controller of controllersRef.current.values()) {
        controller.abort();
      }

      controllersRef.current.clear();
    },
    []
  );

  /** Cancels an active transfer or removes a queued item from future work. */
  const cancelUpload = useCallback(
    (id) => {
      cancelledRef.current.add(id);
      controllersRef.current.get(id)?.abort();

      updateQueueItem(id, {
        status: "cancelled",
        error: "Upload cancelled."
      });
    },
    [updateQueueItem]
  );

  /**
   * Reuses completed uploads for registration retry; only incomplete
   * transfers go back into the upload queue.
   */
  const retryUpload = useCallback(
    async (id) => {
      const item = queue.find((entry) => entry.id === id);

      if (!item) return;

      if (
        item.organizationId !== organizationId ||
        item.courseId !== courseId ||
        !selectedCourseExists
      ) {
        toast.error(
          `Switch to the original organization and course before retrying this file (course ID ending ${shortId(item.courseId)}).`
        );
        return;
      }

      if (item.uploadCompleted) {
        if (!item.confirmationPayload) {
          toast.error(
            "The storage result is incomplete and needs investigation."
          );
          return;
        }

        updateQueueItem(id, {
          status: "retrying",
          error: null
        });

        try {
          await confirmMutation.mutateAsync({
            organizationId: item.organizationId,
            courseId: item.courseId,
            payload: item.confirmationPayload
          });

          updateQueueItem(id, {
            status: "completed",
            progress: 100,
            error: null,
            confirmationPayload: null
          });
        } catch (error) {
          updateQueueItem(id, {
            status: "failed",
            error: error.message
          });
        }

        return;
      }

      updateQueueItem(id, {
        status: "queued",
        progress: 0,
        speed: 0,
        eta: null,
        error: null,
        retryCount: 0,
        uploadCompleted: false
      });
    },
    [
      queue,
      organizationId,
      courseId,
      selectedCourseExists,
      updateQueueItem,
      confirmMutation
    ]
  );

  const removeQueueItem = useCallback((id) => {
    if (controllersRef.current.has(id)) {
      toast.error("Cancel the active upload before removing it.");
      return;
    }

    cancelledRef.current.delete(id);
    setQueue((items) => items.filter((item) => item.id !== id));
  }, []);

  /** Requests a short-lived access URL only when the user asks to open a file. */
  const openMaterial = async (materialId) => {
    try {
      const result = await accessMutation.mutateAsync({
        organizationId,
        courseId,
        materialId
      });

      if (!result?.access?.url) {
        throw new Error("The server did not return a temporary access URL.");
      }

      setAccessLinks((links) => ({
        ...links,
        [materialId]: {
          url: result.access.url,
          expiresAt: result.access.expiresAt
        }
      }));
    } catch (error) {
      toast.error(
        error.message || "Unable to retrieve the secure access link."
      );
    }
  };

  /** Saves only the metadata fields supported by the backend update contract. */
  const saveMaterial = async (event) => {
    event.preventDefault();

    if (!editingMaterial) return;

    const title = editForm.title.trim();
    const displayOrder = Number(editForm.displayOrder);

    if (title.length < 2) {
      toast.error("Material titles must contain at least 2 characters.");
      return;
    }

    if (!Number.isInteger(displayOrder) || displayOrder < 0) {
      toast.error("Display order must be a whole number of 0 or greater.");
      return;
    }

    try {
      await updateMutation.mutateAsync({
        organizationId,
        courseId,
        materialId: editingMaterial.id,
        payload: {
          title,
          description: editForm.description,
          displayOrder
        }
      });

      setEditingMaterial(null);
      toast.success("Material details updated.");
    } catch (error) {
      toast.error(error.message || "Unable to update material.");
    }
  };

  /** Archives a material without deleting its underlying Cloudinary asset. */
  const archiveMaterial = async (materialId) => {
    if (
      !(await confirmAction(
        "It will no longer appear in the active trainee material list. The stored file itself will not be deleted.",
        {
          title: "Archive this material?",
          confirmLabel: "Archive material",
          destructive: true
        }
      ))
    ) {
      return;
    }

    try {
      await archiveMutation.mutateAsync({
        organizationId,
        courseId,
        materialId
      });

      toast.success("Material archived.");
    } catch (error) {
      toast.error(error.message || "Unable to archive material.");
    }
  };

  const materials = materialsQuery.data?.items ?? [];
  const materialCount =
    materialsQuery.data?.pagination?.total ?? materials.length;

  const isCourseLoading =
    membershipPending ||
    (isTrainee
      ? enrollmentsQuery.isPending
      : canManage && coursesQuery.isPending);

  const courseError = isTrainee ? enrollmentsQuery.error : coursesQuery.error;

  const queuePending = queue.some(
    (item) =>
      item.status === "queued" &&
      item.organizationId === organizationId &&
      item.courseId === courseId
  );

  const queueBlocksCourseChange = queueRunning;

  const hasContextMismatch = queue.some(
    (item) =>
      ["queued", "failed", "cancelled"].includes(item.status) &&
      (item.organizationId !== organizationId || item.courseId !== courseId)
  );

  const canStartQueue =
    Boolean(organizationId && courseId && selectedCourseExists) &&
    queuePending &&
    !queueRunning;

  const queueCounts = useMemo(
    () => ({
      queued: queue.filter((item) => item.status === "queued").length,
      active: queue.filter((item) =>
        ["uploading", "retrying"].includes(item.status)
      ).length,
      completed: queue.filter((item) => item.status === "completed").length,
      failed: queue.filter((item) =>
        ["failed", "cancelled"].includes(item.status)
      ).length
    }),
    [queue]
  );

  const hasFinishedQueueItems = queue.some((item) =>
    ["completed", "failed", "cancelled"].includes(item.status)
  );

  const handleFileDrop = (event) => {
    event.preventDefault();
    setIsDraggingFiles(false);

    if (event.dataTransfer?.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  };

  return (
    <div className="page-tone-sky mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10 [overflow-wrap:anywhere]">
      <PageHeader
        eyebrow="Learning resources"
        title="Course materials"
        description={
          canManage
            ? "Upload course documents and videos, manage their details, and securely access learning resources."
            : "Read course documents and watch videos shared by your trainer. Choose one of your enrolled courses to start learning."
        }
        actions={
          isTrainee && (
            <Button asChild variant="outline">
              <Link to="/workspace/my-learning">My learning</Link>
            </Button>
          )
        }
      />

      {/* Course context and material filters */}
      <Card className="space-y-4">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 sm:items-end">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            <span>Course</span>
            <select
              value={courseId}
              onChange={(event) => {
                setCourseId(event.target.value);
                setAccessLinks({});
                setEditingMaterial(null);
              }}
              disabled={
                isCourseLoading ||
                courseOptions.length === 0 ||
                queueBlocksCourseChange
              }
              className="border-input bg-background focus-visible:ring-ring min-h-11 w-full min-w-0 rounded-xl border px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">
                {isCourseLoading ? "Loading courses…" : "Select a course"}
              </option>

              {courseOptions.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </label>

          {canManage && (
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              <span>Material status</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                disabled={queueRunning}
                className="border-input bg-background focus-visible:ring-ring min-h-11 w-full min-w-0 rounded-xl border px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="active">Active materials</option>
                <option value="archived">Archived materials</option>
              </select>
            </label>
          )}
          {isTrainee && selectedCourseExists && (
            <Button
              asChild
              variant="outline"
              className="w-full sm:w-auto sm:justify-self-end"
            >
              <Link to={`/workspace/study/${courseId}`}>Continue course</Link>
            </Button>
          )}
        </div>

        {isTrainee && (
          <p className="text-muted-foreground border-border border-t pt-3 text-xs leading-relaxed">
            Your enrolled courses appear here. Open a document or watch a video
            below, or continue your course lessons to save learning progress.
          </p>
        )}

        {courseError && (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-destructive min-w-0 text-sm">
              {courseError.message}
            </p>

            <Button
              size="sm"
              variant="outline"
              className="w-full shrink-0 sm:w-auto"
              onClick={() =>
                (isTrainee ? enrollmentsQuery : coursesQuery).refetch()
              }
            >
              Retry loading courses
            </Button>
          </div>
        )}
      </Card>

      {/* Upload workspace */}
      {canManage && status === "active" && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-semibold">Upload resources</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Add documents and videos to the selected course.
              </p>
            </div>

            <Button
              className="w-full sm:w-auto"
              disabled={!selectedCourseExists}
              onClick={() => setUploadOpen(true)}
            >
              Upload materials
            </Button>
          </div>

          <ResponsivePanel
            open={uploadOpen}
            onOpenChange={setUploadOpen}
            title="Upload materials"
            description="Choose files, review their details and track the upload queue."
            size="lg"
          >
            <div className="space-y-5">
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">
                <span>Upload to course</span>
                <select
                  aria-label="Course"
                  aria-describedby="upload-course-help"
                  className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 min-h-11 w-full min-w-0 rounded-xl border px-3.5 py-2.5 font-normal transition outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
                  value={courseId}
                  disabled={isCourseLoading || queueBlocksCourseChange}
                  onChange={(event) => {
                    setCourseId(event.target.value);
                    setAccessLinks({});
                  }}
                >
                  <option value="">Select a course</option>

                  {courseOptions.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>

                <span
                  id="upload-course-help"
                  className="text-muted-foreground text-xs leading-relaxed font-normal"
                >
                  Queued files keep their original course. You can close this
                  panel and return to the queue.
                </span>
              </label>

              <Card className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-semibold">Select files</h2>
                  <p className="text-muted-foreground text-xs leading-relaxed sm:text-sm">
                    PDF, DOC, DOCX, PPT, PPTX, MP4, WEBM, MOV and AVI. Maximum
                    500 MB per file. Up to two files upload at a time.
                  </p>
                </div>

                <label
                  onDragEnter={(event) => {
                    event.preventDefault();
                    setIsDraggingFiles(true);
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                      setIsDraggingFiles(false);
                    }
                  }}
                  onDrop={handleFileDrop}
                  className={`border-border focus-within:ring-ring flex min-h-36 min-w-0 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors focus-within:ring-2 ${
                    isDraggingFiles
                      ? "bg-primary/5 border-primary"
                      : "bg-muted/20 hover:bg-muted/40"
                  } ${
                    !organizationId || !selectedCourseExists
                      ? "cursor-not-allowed opacity-60"
                      : ""
                  }`}
                >
                  <span className="text-sm font-semibold">
                    {isDraggingFiles
                      ? "Drop files to add them"
                      : "Choose files or drag them here"}
                  </span>

                  <span className="text-muted-foreground mt-1 text-xs leading-relaxed">
                    {selectedCourseExists
                      ? "You can select multiple files at once."
                      : "Select a course before adding files."}
                  </span>

                  <span className="text-primary mt-3 text-xs font-medium">
                    Browse files
                  </span>

                  <input
                    type="file"
                    multiple
                    aria-label="Choose files to upload"
                    accept={ACCEPTED_EXTENSIONS}
                    className="sr-only"
                    disabled={!organizationId || !selectedCourseExists}
                    onChange={(event) => {
                      addFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>

                {queue.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3
                          aria-label={`Upload queue (${queue.length})`}
                          className="font-semibold"
                        >
                          Upload queue
                          <span className="text-muted-foreground ml-2 text-xs font-normal">
                            {queue.length}{" "}
                            {queue.length === 1 ? "file" : "files"}
                          </span>
                        </h3>

                        <Badge tone={queueRunning ? "warning" : "neutral"}>
                          {queueRunning ? "Processing" : "Not running"}
                        </Badge>
                      </div>

                      {/* Queue summary */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="bg-muted/40 rounded-md px-3 py-2">
                          <p className="text-muted-foreground text-xs">
                            Queued
                          </p>
                          <p className="mt-0.5 text-lg font-semibold tabular-nums">
                            {queueCounts.queued}
                          </p>
                        </div>

                        <div className="bg-muted/40 rounded-md px-3 py-2">
                          <p className="text-muted-foreground text-xs">
                            In progress
                          </p>
                          <p className="mt-0.5 text-lg font-semibold tabular-nums">
                            {queueCounts.active}
                          </p>
                        </div>

                        <div className="bg-muted/40 rounded-md px-3 py-2">
                          <p className="text-muted-foreground text-xs">
                            Completed
                          </p>
                          <p className="mt-0.5 text-lg font-semibold tabular-nums">
                            {queueCounts.completed}
                          </p>
                        </div>

                        <div className="bg-muted/40 rounded-md px-3 py-2">
                          <p className="text-muted-foreground text-xs">
                            Needs attention
                          </p>
                          <p className="mt-0.5 text-lg font-semibold tabular-nums">
                            {queueCounts.failed}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Button
                          className="w-full"
                          disabled={!canStartQueue}
                          onClick={processUploadQueue}
                        >
                          {queueRunning
                            ? "Uploading files…"
                            : "Upload queued files"}
                        </Button>

                        <Button
                          className="w-full"
                          size="default"
                          variant="outline"
                          disabled={queueRunning || !hasFinishedQueueItems}
                          onClick={() =>
                            setQueue((items) =>
                              items.filter(
                                (item) =>
                                  ![
                                    "completed",
                                    "failed",
                                    "cancelled"
                                  ].includes(item.status)
                              )
                            )
                          }
                        >
                          Clear finished items
                        </Button>
                      </div>
                    </div>

                    {hasContextMismatch && (
                      <p
                        className="text-muted-foreground bg-muted/40 rounded-md p-3 text-xs leading-relaxed"
                        role="status"
                      >
                        Some queued files belong to a different organization or
                        course. Switch to their original context to retry or
                        upload them, or remove them from the queue.
                      </p>
                    )}

                    <div className="divide-border divide-y">
                      {queue.map((item) => {
                        const contextMatches =
                          item.organizationId === organizationId &&
                          item.courseId === courseId;

                        const progress = clampProgress(item.progress);

                        return (
                          <article
                            key={item.id}
                            className="min-w-0 space-y-3 py-4 first:pt-1 last:pb-1"
                          >
                            <div className="flex min-w-0 flex-col gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="min-w-0 flex-1 text-sm font-medium break-all">
                                    {item.file.name}
                                  </p>

                                  <Badge tone={toneForStatus(item.status)}>
                                    {item.status}
                                  </Badge>
                                </div>

                                <p className="text-muted-foreground text-xs">
                                  {formatBytes(item.file.size)}
                                  {item.retryCount
                                    ? ` · ${item.retryCount} retries`
                                    : ""}
                                </p>

                                <p className="text-muted-foreground text-xs leading-relaxed">
                                  Original context: organization{" "}
                                  {shortId(item.organizationId)} · course{" "}
                                  {shortId(item.courseId)}
                                  {!contextMatches
                                    ? " · Switch context to continue"
                                    : ""}
                                </p>

                                {item.error && (
                                  <p
                                    role="alert"
                                    className="text-destructive text-xs leading-relaxed"
                                  >
                                    {item.error}
                                  </p>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
                                {["failed", "cancelled"].includes(
                                  item.status
                                ) &&
                                  (!item.uploadCompleted ||
                                    item.confirmationPayload) && (
                                    <Button
                                      className="w-full sm:w-auto"
                                      size="sm"
                                      variant="outline"
                                      disabled={
                                        !contextMatches ||
                                        queueRunning ||
                                        confirmMutation.isPending
                                      }
                                      onClick={() => retryUpload(item.id)}
                                    >
                                      {item.uploadCompleted
                                        ? "Retry registration"
                                        : "Retry"}
                                    </Button>
                                  )}

                                {[
                                  "queued",
                                  "failed",
                                  "cancelled",
                                  "completed"
                                ].includes(item.status) && (
                                  <Button
                                    className="w-full sm:w-auto"
                                    size="sm"
                                    variant="ghost"
                                    disabled={queueRunning}
                                    onClick={() => removeQueueItem(item.id)}
                                  >
                                    Remove
                                  </Button>
                                )}

                                {["uploading", "retrying"].includes(
                                  item.status
                                ) && (
                                  <Button
                                    className="w-full sm:w-auto"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => cancelUpload(item.id)}
                                  >
                                    Cancel
                                  </Button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div
                                className="bg-muted h-2 overflow-hidden rounded-full"
                                role="progressbar"
                                aria-label={`Upload progress for ${item.file.name}`}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={progress}
                              >
                                <div
                                  className="bg-primary h-full rounded-full transition-[width] duration-200"
                                  style={{
                                    width: `${progress}%`
                                  }}
                                />
                              </div>

                              <div className="text-muted-foreground flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
                                <span>
                                  {Math.round(progress)}% ·{" "}
                                  {item.speed > 0
                                    ? `${formatBytes(item.speed)}/s`
                                    : "—"}
                                </span>

                                <span>
                                  {["uploading", "retrying"].includes(
                                    item.status
                                  )
                                    ? `ETA ${formatDuration(item.eta)}`
                                    : item.status === "completed"
                                      ? "Uploaded and confirmed"
                                      : ""}
                                </span>
                              </div>
                            </div>

                            {["queued", "failed", "cancelled"].includes(
                              item.status
                            ) &&
                              !item.uploadCompleted && (
                                <fieldset
                                  disabled={queueRunning}
                                  className="border-border grid min-w-0 gap-3 rounded-lg border p-3 disabled:opacity-60 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]"
                                >
                                  <legend className="sr-only">
                                    Details for {item.file.name}
                                  </legend>

                                  <label className="grid min-w-0 gap-1.5 text-xs font-medium">
                                    <span>Material title</span>
                                    <input
                                      maxLength={200}
                                      value={item.title}
                                      onChange={(event) =>
                                        updateQueueItem(item.id, {
                                          title: event.target.value
                                        })
                                      }
                                      className="border-input bg-background focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md border px-2 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                                    />
                                  </label>

                                  <label className="grid min-w-0 gap-1.5 text-xs font-medium">
                                    <span>Description</span>
                                    <input
                                      maxLength={1500}
                                      value={item.description}
                                      onChange={(event) =>
                                        updateQueueItem(item.id, {
                                          description: event.target.value
                                        })
                                      }
                                      className="border-input bg-background focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md border px-2 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                                    />
                                  </label>

                                  <label className="grid min-w-0 gap-1.5 text-xs font-medium sm:col-span-2 lg:col-span-1">
                                    <span>Display order</span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={item.displayOrder}
                                      onChange={(event) =>
                                        updateQueueItem(item.id, {
                                          displayOrder: event.target.value
                                        })
                                      }
                                      className="border-input bg-background focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md border px-2 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                                    />
                                  </label>
                                </fieldset>
                              )}
                          </article>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </ResponsivePanel>
        </>
      )}

      {/* Available materials */}
      <section className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-semibold">
              {isTrainee ? "Your learning resources" : "Available materials"}
            </h2>
            <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
              {isTrainee
                ? "Documents and videos shared for your selected course."
                : "Manage material details and archive records without deleting the stored asset."}
            </p>
          </div>

          {(!isTrainee ||
            (selectedCourseExists && materialsQuery.isSuccess)) && (
            <Badge className="w-fit">
              {materialCount}{" "}
              {isTrainee
                ? materialCount === 1
                  ? "resource"
                  : "resources"
                : materialCount === 1
                  ? "material"
                  : "materials"}
            </Badge>
          )}
        </div>

        <DataToolbar
          resultCount={materials.length}
          totalCount={materialsQuery.data?.pagination?.total}
          resultLabel={isTrainee ? "resources" : "materials"}
          isBusy={materialsQuery.isFetching}
          view={view}
          onViewChange={setView}
          viewLabel="Learning resources layout"
          hasActiveFilters={canManage && status !== "active"}
          onClearFilters={() => setStatus("active")}
          actions={
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selectedCourseExists || materialsQuery.isFetching}
              onClick={() => materialsQuery.refetch()}
            >
              {materialsQuery.isFetching ? "Refreshing…" : "Refresh"}
            </Button>
          }
        />

        {!courseId || !selectedCourseExists ? (
          <div className="border-border flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center">
            <p className="text-sm font-medium">
              {isCourseLoading
                ? "Loading your available courses…"
                : courseOptions.length
                  ? "Select a course to view its materials."
                  : isTrainee
                    ? "You have no enrolled courses in this organisation yet."
                    : "No courses are available in this organization yet."}
            </p>

            {!isCourseLoading && courseOptions.length > 0 && (
              <p className="text-muted-foreground mt-1 text-xs">
                Choose a course from the selector above.
              </p>
            )}
            {isTrainee &&
              !isCourseLoading &&
              !courseError &&
              courseOptions.length === 0 && (
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/workspace/course-catalogue">
                    Browse course catalogue
                  </Link>
                </Button>
              )}
          </div>
        ) : materialsQuery.isPending ? (
          view === "list" ? (
            <TableSkeleton
              label="Loading course materials"
              rows={5}
              columns={5}
            />
          ) : (
            <SectionSkeleton
              label="Loading course materials"
              variant="materialCards"
            />
          )
        ) : materialsQuery.isError ? (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg border px-4 py-8 text-center"
          >
            <p className="text-destructive text-sm">
              {materialsQuery.error.message}
            </p>

            <Button
              size="sm"
              variant="outline"
              onClick={() => materialsQuery.refetch()}
            >
              Retry loading materials
            </Button>
          </div>
        ) : materials.length === 0 ? (
          <div className="border-border flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center">
            <p className="text-sm font-medium">
              {isTrainee
                ? "No learning resources yet"
                : `No ${status} materials found`}
            </p>
            <p className="text-muted-foreground mt-1 max-w-sm text-xs leading-relaxed">
              {isTrainee
                ? "Your trainer will share documents and videos here when they are available. You can still open your course to view its lessons."
                : status === "active"
                  ? "Upload course documents or videos to make them available here."
                  : "Archived materials for this course will appear here."}
            </p>
          </div>
        ) : (
          <DataTable
            caption="Course learning resources"
            minWidth="72rem"
            view={view}
            rows={materials}
            getRowKey={(material) => material.id}
            columns={[
              {
                key: "resource",
                label: "Resource",
                rowHeader: true,
                cellClassName: "min-w-56",
                render: (material) => (
                  <div className="max-w-sm min-w-0 space-y-1">
                    <p className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
                      {material.title}
                    </p>
                    <p className="text-muted-foreground line-clamp-2 text-xs font-normal [overflow-wrap:anywhere]">
                      {material.file?.originalName ?? "Course resource"}
                    </p>
                    {material.description && (
                      <p className="text-muted-foreground line-clamp-2 text-xs font-normal">
                        {material.description}
                      </p>
                    )}
                  </div>
                )
              },
              {
                key: "type",
                label: "Type",
                render: (material) => (
                  <Badge className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    {material.materialType === "video" ? (
                      <Video className="size-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <FileText
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {isTrainee
                      ? ({
                          pdf: "PDF",
                          document: "Document",
                          presentation: "Slides",
                          video: "Video",
                          other: "File"
                        }[material.materialType] ?? "File")
                      : (material.materialType ?? "file")}
                  </Badge>
                )
              },
              {
                key: "file",
                label: "File details",
                cellClassName: "min-w-36",
                render: (material) => (
                  <div className="space-y-1 text-xs">
                    <p>{formatBytes(material.file?.size ?? 0)}</p>
                    {canManage && (
                      <p className="text-muted-foreground break-all">
                        {material.file?.mimeType ?? "Unknown type"}
                      </p>
                    )}
                  </div>
                )
              },
              ...(canManage
                ? [
                    {
                      key: "status",
                      label: "Status",
                      render: (material) => (
                        <MaterialStatusBadge status={material.status} />
                      )
                    },
                    {
                      key: "secureFile",
                      label: "Secure file",
                      cellClassName: "min-w-36",
                      render: (material) =>
                        accessLinks[material.id] ? (
                          <a
                            href={accessLinks[material.id].url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary text-sm font-medium underline underline-offset-4"
                          >
                            Open file
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-xs">
                            Access link not requested
                          </span>
                        )
                    }
                  ]
                : []),
              {
                key: "actions",
                label: "Actions",
                actionMenu: false,
                cellClassName: "min-w-56",
                render: (material) => (
                  <TableActionsMenu
                    label={`Actions for ${material.title}`}
                    primary={
                      <Button
                        size="sm"
                        variant={isTrainee ? "primary" : "outline"}
                        asChild
                      >
                        <Link
                          to={`/workspace/${material.materialType === "video" ? "videos" : "documents"}/${material.id}?courseId=${courseId}`}
                        >
                          {material.materialType === "video"
                            ? isTrainee
                              ? "Watch video"
                              : "View video"
                            : "View document"}
                        </Link>
                      </Button>
                    }
                    actions={[
                      canManage && {
                        label: "Get access",
                        disabled: accessMutation.isPending,
                        onSelect: () => openMaterial(material.id)
                      },
                      canManage &&
                        material.status === "active" && {
                          label: "Edit material",
                          onSelect: () => {
                            setEditingMaterial(material);
                            setEditForm({
                              title: material.title ?? "",
                              description: material.description ?? "",
                              displayOrder: material.displayOrder ?? 0
                            });
                          }
                        },
                      canManage &&
                        material.status === "active" && {
                          label: "Archive material",
                          danger: true,
                          disabled: archiveMutation.isPending,
                          onSelect: () => archiveMaterial(material.id)
                        }
                    ]}
                  />
                )
              }
            ]}
          />
        )}

        {selectedCourseExists && materialsQuery.data?.pagination && (
          <div className="border-border border-t pt-4">
            <Pagination
              {...materialsQuery.data.pagination}
              page={page}
              busy={materialsQuery.isFetching}
              onChange={(nextPage) =>
                setMaterialPage({
                  context: materialContext,
                  page: nextPage
                })
              }
            />
          </div>
        )}
      </section>

      {/* Edit material panel */}
      <ResponsivePanel
        open={Boolean(editingMaterial)}
        onOpenChange={(value) => {
          if (!value) setEditingMaterial(null);
        }}
        title="Edit material details"
        description="Update the title, description and order of this material."
        size="md"
        protectChanges
        busy={updateMutation.isPending}
      >
        <form onSubmit={saveMaterial} className="grid min-w-0 gap-4">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            <span>Title</span>
            <input
              required
              minLength={2}
              maxLength={200}
              value={editForm.title}
              onChange={(event) =>
                setEditForm((value) => ({
                  ...value,
                  title: event.target.value
                }))
              }
              className="border-input bg-background focus-visible:ring-ring min-h-11 w-full min-w-0 rounded-md border px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            />
          </label>

          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            <span>Description</span>
            <textarea
              maxLength={1500}
              rows={4}
              value={editForm.description}
              onChange={(event) =>
                setEditForm((value) => ({
                  ...value,
                  description: event.target.value
                }))
              }
              className="border-input bg-background focus-visible:ring-ring w-full min-w-0 resize-y rounded-md border px-3 py-2 font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            />
            <span className="text-muted-foreground text-right text-xs font-normal">
              {editForm.description.length}/1500
            </span>
          </label>

          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            <span>Display order</span>
            <input
              type="number"
              min="0"
              step="1"
              value={editForm.displayOrder}
              onChange={(event) =>
                setEditForm((value) => ({
                  ...value,
                  displayOrder: event.target.value
                }))
              }
              className="border-input bg-background focus-visible:ring-ring min-h-11 w-full min-w-0 rounded-md border px-3 font-normal outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            />
            <span className="text-muted-foreground text-xs font-normal">
              Lower numbers appear earlier in the course material order.
            </span>
          </label>

          <div className="border-border flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button
              className="w-full sm:w-auto"
              type="button"
              variant="outline"
              disabled={updateMutation.isPending}
              onClick={() => setEditingMaterial(null)}
            >
              Cancel
            </Button>

            <Button
              className="w-full sm:w-auto"
              type="submit"
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </ResponsivePanel>
    </div>
  );
}
