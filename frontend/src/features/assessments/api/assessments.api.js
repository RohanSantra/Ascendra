import { apiClient } from "@/lib/api/apiClient.js";

import {
  assessmentFiltersSchema,
  assessmentObjectIdSchema,
  assessmentRecordSchema,
  createAssessmentSchema,
  updateAssessmentSchema
} from "@/features/assessments/schemas/assessment.schema.js";

/**
 * Normalizes backend assessment identifiers without changing the original
 * document fields or exposing additional data to the client.
 */
function normalizeAssessment(assessment) {
  if (!assessment || typeof assessment !== "object") {
    throw new Error("The assessment response was invalid.");
  }

  return assessmentRecordSchema.parse({
    ...assessment,
    id: assessment.id ?? assessment._id
  });
}

/**
 * Retrieves assessments belonging to one course.
 *
 * Trainee visibility is enforced by the backend, which returns published
 * assessments regardless of a requested status filter.
 */
export async function getAssessments({
  organizationId,
  courseId,
  page = 1,
  limit = 20,
  status,
  sortBy = "createdAt",
  sortOrder = "desc"
}) {
  const courseIdentifier = assessmentObjectIdSchema.parse(courseId);
  const query = assessmentFiltersSchema.parse({
    page,
    limit,
    status,
    sortBy,
    sortOrder
  });

  const response = await apiClient.get(
    `/courses/${courseIdentifier}/assessments`,
    {
      organizationId,
      params: {
        page: query.page,
        limit: query.limit,
        status: query.status,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder
      }
    }
  );

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The assessments response was invalid.");
  }

  const meta = response.data?.meta;

  return {
    items: items.map(normalizeAssessment),
    pagination: meta?.pagination ?? meta ?? null
  };
}

/** Retrieves one assessment by its identifier. */
export async function getAssessment({ organizationId, assessmentId }) {
  const id = assessmentObjectIdSchema.parse(assessmentId);
  const response = await apiClient.get(`/assessments/${id}`, {
    organizationId
  });

  return normalizeAssessment(response.data?.data);
}

/** Creates a new draft assessment for a course. */
export async function createAssessment({ organizationId, courseId, payload }) {
  const id = assessmentObjectIdSchema.parse(courseId);
  const body = createAssessmentSchema.parse(payload);
  const response = await apiClient.post(`/courses/${id}/assessments`, body, {
    organizationId
  });

  return normalizeAssessment(response.data?.data);
}

/** Updates an existing draft assessment. */
export async function updateAssessment({
  organizationId,
  assessmentId,
  payload
}) {
  const id = assessmentObjectIdSchema.parse(assessmentId);
  const body = updateAssessmentSchema.parse(payload);
  const response = await apiClient.patch(`/assessments/${id}`, body, {
    organizationId
  });

  return normalizeAssessment(response.data?.data);
}

/** Publishes a draft assessment. */
export async function publishAssessment({ organizationId, assessmentId }) {
  const id = assessmentObjectIdSchema.parse(assessmentId);
  const response = await apiClient.patch(
    `/assessments/${id}/publish`,
    {},
    { organizationId }
  );

  return normalizeAssessment(response.data?.data);
}

/**
 * Creates a new draft version from an existing published assessment.
 * The backend preserves the assessment series and version history.
 */
export async function createAssessmentVersion({
  organizationId,
  assessmentId
}) {
  const id = assessmentObjectIdSchema.parse(assessmentId);
  const response = await apiClient.post(
    `/assessments/${id}/versions`,
    {},
    { organizationId }
  );

  return normalizeAssessment(response.data?.data);
}

/** Archives a published assessment without deleting its historical record. */
export async function archiveAssessment({ organizationId, assessmentId }) {
  const id = assessmentObjectIdSchema.parse(assessmentId);
  const response = await apiClient.patch(
    `/assessments/${id}/archive`,
    {},
    { organizationId }
  );

  return normalizeAssessment(response.data?.data);
}
