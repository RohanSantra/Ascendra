import { apiClient } from "@/lib/api/apiClient.js";
import {
  cancelTrainerAssignmentSchema,
  createTrainerAssignmentSchema,
  trainerAssignmentIdParamsSchema,
  trainerAssignmentListQuerySchema,
  trainerAssignmentRequirementParamsSchema
} from "@/features/assignments/schemas/trainerAssignment.schema.js";

/**
 * Normalizes populated and unpopulated MongoDB references.
 * Populated trainer, profile and requirement data are preserved.
 */
function normalizeReference(value) {
  if (!value) return null;

  if (typeof value === "string") {
    return { id: value };
  }

  return {
    ...value,
    id: value.id ?? value._id
  };
}

/** Normalizes a trainer assignment returned by the backend. */
function normalizeAssignment(assignment) {
  return {
    ...assignment,
    id: assignment.id ?? assignment._id,
    trainer: normalizeReference(assignment.trainer),
    trainerProfile: normalizeReference(assignment.trainerProfile),
    requirement: normalizeReference(assignment.requirement),
    matchRun: normalizeReference(assignment.matchRun)
  };
}

/**
 * Retrieves the selected organization's paginated trainer assignments.
 * This endpoint is organization-admin-only on the backend.
 */
export async function getTrainerAssignments({
  organizationId,
  page = 1,
  limit = 20,
  status,
  search,
  requirementId
}) {
  const query = trainerAssignmentListQuerySchema.parse({
    page,
    limit,
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
    ...(requirementId ? { requirementId } : {})
  });
  const response = await apiClient.get("/trainer-assignments", {
    organizationId,
    params: query
  });

  const assignments = response.data?.data?.assignments;

  if (!Array.isArray(assignments)) {
    throw new Error("The server returned an invalid assignment list.");
  }

  const pagination = response.data?.meta?.pagination ?? {};

  return {
    items: assignments.map(normalizeAssignment),
    pagination: {
      page: pagination.page ?? query.page,
      limit: pagination.limit ?? query.limit,
      total: pagination.total ?? 0,
      totalPages: pagination.totalPages ?? 1
    }
  };
}

/** Retrieves one assignment and its populated display information. */
export async function getTrainerAssignment({ organizationId, assignmentId }) {
  const validatedParams = trainerAssignmentIdParamsSchema.parse({
    assignmentId
  });
  const response = await apiClient.get(
    `/trainer-assignments/${validatedParams.assignmentId}`,
    { organizationId }
  );

  const assignment = response.data?.data?.assignment;

  if (!assignment) {
    throw new Error("The server returned an invalid assignment.");
  }

  return normalizeAssignment(assignment);
}

/**
 * Assigns a trainer selected from a persisted matching run.
 * The backend verifies the run, requirement, trainer approval and capacity.
 */
export async function createTrainerAssignment({
  organizationId,
  requirementId,
  payload
}) {
  const validatedParams = trainerAssignmentRequirementParamsSchema.parse({
    requirementId
  });
  const validatedPayload = createTrainerAssignmentSchema.parse(payload);
  const response = await apiClient.post(
    `/trainer-assignments/requirements/${validatedParams.requirementId}`,
    validatedPayload,
    { organizationId }
  );

  const assignment = response.data?.data?.assignment;

  if (!assignment) {
    throw new Error("The server returned an invalid assignment.");
  }

  return normalizeAssignment(assignment);
}

/** Starts an assigned training engagement. */
export async function startTrainerAssignment({ organizationId, assignmentId }) {
  const validatedParams = trainerAssignmentIdParamsSchema.parse({
    assignmentId
  });
  const response = await apiClient.patch(
    `/trainer-assignments/${validatedParams.assignmentId}/start`,
    {},
    { organizationId }
  );

  return normalizeAssignment(response.data?.data?.assignment);
}

/** Completes an in-progress engagement and releases trainer capacity. */
export async function completeTrainerAssignment({
  organizationId,
  assignmentId
}) {
  const validatedParams = trainerAssignmentIdParamsSchema.parse({
    assignmentId
  });
  const response = await apiClient.patch(
    `/trainer-assignments/${validatedParams.assignmentId}/complete`,
    {},
    { organizationId }
  );

  return normalizeAssignment(response.data?.data?.assignment);
}

/**
 * Cancels an assigned or in-progress engagement.
 * The backend releases the trainer's reserved capacity transactionally.
 */
export async function cancelTrainerAssignment({
  organizationId,
  assignmentId,
  cancellationReason
}) {
  const validatedParams = trainerAssignmentIdParamsSchema.parse({
    assignmentId
  });
  const normalizedReason =
    cancellationReason === undefined || cancellationReason === ""
      ? null
      : cancellationReason;
  const validatedPayload = cancelTrainerAssignmentSchema.parse({
    cancellationReason: normalizedReason
  });
  const response = await apiClient.patch(
    `/trainer-assignments/${validatedParams.assignmentId}/cancel`,
    validatedPayload,
    { organizationId }
  );

  return normalizeAssignment(response.data?.data?.assignment);
}
