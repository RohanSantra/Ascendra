import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";

/** Best-effort browser-exit checkpoint; ordinary navigation awaits the normal API. */
export function updateMaterialProgressOnExit({
  organizationId,
  courseId,
  materialId,
  ...payload
}) {
  const token = useAuthStore.getState().accessToken;
  if (!token || !Number.isFinite(payload.positionSeconds)) return;
  const base = apiClient.defaults.baseURL.replace(/\/$/, "");
  void fetch(`${base}/courses/${courseId}/materials/${materialId}/progress`, {
    method: "PATCH",
    keepalive: true,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Organization-Id": organizationId
    },
    body: JSON.stringify(payload)
  }).catch(() => {});
}
import {
  courseLearningProgressParamsSchema,
  learningProgressFiltersSchema,
  materialLearningProgressParamsSchema,
  updateLearningProgressSchema
} from "@/features/learningProgress/schemas/learningProgress.schema.js";

/**
 * Normalizes a learning-progress record while preserving
 * all backend-managed lifecycle and relationship fields.
 */
function normalizeLearningProgress(progress) {
  if (!progress || typeof progress !== "object") {
    throw new Error("The learning progress response was invalid.");
  }

  return {
    ...progress,
    id: progress.id ?? progress._id
  };
}

/**
 * Retrieves or initializes the signed-in trainee's progress
 * for a specific course material.
 */
export async function getMaterialProgress({
  organizationId,
  courseId,
  materialId
}) {
  materialLearningProgressParamsSchema.parse({ courseId, materialId });
  const response = await apiClient.get(
    `/courses/${courseId}/materials/${materialId}/progress`,
    { organizationId }
  );

  return normalizeLearningProgress(response.data?.data);
}

/**
 * Updates material progress.
 *
 * Only in_progress and completed are accepted by the backend.
 * The backend owns all timestamps and completion rules.
 */
export async function updateMaterialProgress({
  organizationId,
  courseId,
  materialId,
  status,
  positionSeconds,
  playbackRevision
}) {
  materialLearningProgressParamsSchema.parse({ courseId, materialId });
  const validatedPayload = updateLearningProgressSchema.parse({
    status,
    ...(positionSeconds !== undefined && { positionSeconds }),
    ...(playbackRevision !== undefined && { playbackRevision })
  });
  const response = await apiClient.patch(
    `/courses/${courseId}/materials/${materialId}/progress`,
    validatedPayload,
    { organizationId }
  );

  return normalizeLearningProgress(response.data?.data);
}

/**
 * Retrieves the signed-in trainee's course-level progress summary.
 *
 * The backend calculates counts and completion percentage using
 * active course materials. The frontend must not recalculate them.
 */
export async function getCourseLearningProgressSummary({
  organizationId,
  courseId
}) {
  courseLearningProgressParamsSchema.parse({ courseId });
  const response = await apiClient.get(
    `/courses/${courseId}/learning-progress/summary`,
    { organizationId }
  );

  const summary = response.data?.data;

  if (!summary || typeof summary !== "object") {
    throw new Error("The learning progress summary was invalid.");
  }

  return summary;
}

/**
 * Retrieves paginated progress records for a course.
 *
 * Trainees are automatically restricted to their own records
 * by the backend, regardless of the supplied traineeId filter.
 */
export async function getCourseLearningProgress({
  organizationId,
  courseId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "updatedAt",
  sortOrder = "desc"
}) {
  courseLearningProgressParamsSchema.parse({ courseId });
  const filters = learningProgressFiltersSchema.parse({
    traineeId,
    status,
    page,
    limit,
    sortBy,
    sortOrder
  });
  const response = await apiClient.get(
    `/courses/${courseId}/learning-progress`,
    {
      organizationId,
      params: filters
    }
  );

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The learning progress records response was invalid.");
  }

  const meta = response.data?.meta;

  return {
    items: items.map(normalizeLearningProgress),
    pagination: meta?.pagination ?? meta ?? null
  };
}
