import { apiClient } from "@/lib/api/apiClient.js";
import {
  createTrainingRequirementSchema,
  trainingRequirementIdSchema,
  trainingRequirementsQuerySchema,
  updateTrainingRequirementSchema
} from "@/features/trainingRequirements/schemas/trainingRequirement.schema.js";

/**
 * Normalizes backend pagination metadata into the frontend's
 * consistent list response shape.
 */
function normalizePagination(meta, fallbackPage, fallbackLimit) {
  const pagination = meta?.pagination ?? meta ?? {};

  return {
    page: pagination.page ?? fallbackPage,
    limit: pagination.limit ?? fallbackLimit,
    total: pagination.total ?? 0,
    totalPages: pagination.totalPages ?? 1
  };
}

/**
 * Normalizes requirement identifiers without changing the rest of
 * the backend's serialized requirement contract.
 */
function normalizeRequirement(requirement) {
  if (!requirement) return null;

  return {
    ...requirement,
    id: requirement.id ?? requirement._id
  };
}

/**
 * Retrieves the selected organization's paginated requirements.
 *
 * The API client converts organizationId into X-Organization-Id.
 * This header must only be used for organization-scoped endpoints.
 */
export async function getTrainingRequirements({
  organizationId,
  page = 1,
  limit = 10,
  status,
  search
}) {
  const query = trainingRequirementsQuerySchema.parse({
    page,
    limit,
    ...(status ? { status } : {}),
    ...(search ? { search } : {})
  });
  const response = await apiClient.get("/training-requirements", {
    organizationId,
    params: query
  });

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The server returned an invalid requirements list.");
  }

  return {
    items: items.map(normalizeRequirement),
    pagination: normalizePagination(
      response.data?.meta,
      query.page,
      query.limit
    )
  };
}

/**
 * Retrieves a single requirement belonging to the selected organization.
 */
export async function getTrainingRequirement({
  organizationId,
  requirementId
}) {
  const validatedId = trainingRequirementIdSchema.parse(requirementId);
  const response = await apiClient.get(
    `/training-requirements/${validatedId}`,
    { organizationId }
  );

  return normalizeRequirement(response.data?.data?.requirement);
}

/**
 * Creates a requirement for the selected organization.
 *
 * The backend derives the creator and organization from the
 * authenticated request context.
 */
export async function createTrainingRequirement({ organizationId, payload }) {
  const validatedPayload = createTrainingRequirementSchema.parse(payload);
  const response = await apiClient.post(
    "/training-requirements",
    validatedPayload,
    { organizationId }
  );

  return normalizeRequirement(response.data?.data?.requirement);
}

/**
 * Updates an editable requirement.
 *
 * The backend rejects updates after matching or assignment lifecycle
 * transitions have occurred.
 */
export async function updateTrainingRequirement({
  organizationId,
  requirementId,
  payload
}) {
  const validatedId = trainingRequirementIdSchema.parse(requirementId);
  const validatedPayload = updateTrainingRequirementSchema.parse(payload);
  const response = await apiClient.patch(
    `/training-requirements/${validatedId}`,
    validatedPayload,
    { organizationId }
  );

  return normalizeRequirement(response.data?.data?.requirement);
}

/**
 * Archives a requirement without permanently deleting its history.
 */
export async function archiveTrainingRequirement({
  organizationId,
  requirementId
}) {
  const validatedId = trainingRequirementIdSchema.parse(requirementId);
  const response = await apiClient.patch(
    `/training-requirements/${validatedId}/archive`,
    {},
    { organizationId }
  );

  return normalizeRequirement(response.data?.data?.requirement);
}
