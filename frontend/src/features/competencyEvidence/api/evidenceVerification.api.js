import { apiClient } from "@/lib/api/apiClient.js";
import {
  evidenceIdSchema,
  evidenceReviewResponseSchema,
  pendingEvidenceListResultSchema,
  pendingEvidenceQuerySchema,
  rejectEvidenceSchema
} from "@/features/competencyEvidence/schemas/evidence.schema.js";

function readReviewEvidence(value, message) {
  const result = evidenceReviewResponseSchema.safeParse(value);

  if (!result.success) {
    throw new Error(message);
  }

  return result.data;
}

/**
 * Retrieves the selected organization's pending evidence queue.
 * Search is limited by the backend to evidence title and description.
 */
export async function getPendingEvidence({
  organizationId,
  page = 1,
  limit = 20,
  type,
  search = ""
}) {
  const query = pendingEvidenceQuerySchema.parse({
    page,
    limit,
    type,
    search: search || undefined
  });
  const response = await apiClient.get("/evidence/verification/pending", {
    organizationId,
    params: query
  });

  const result = pendingEvidenceListResultSchema.safeParse({
    items: response.data?.data,
    pagination: response.data?.meta?.pagination
  });

  if (!result.success) {
    throw new Error("The pending evidence response was invalid.");
  }

  return result.data;
}

/**
 * Retrieves the details of an individual pending evidence record.
 * Only records that are still eligible for review are returned.
 */
export async function getPendingEvidenceById({ organizationId, evidenceId }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.get(`/evidence/verification/${id}`, {
    organizationId
  });

  return readReviewEvidence(
    response.data?.data,
    "The evidence review response was invalid."
  );
}

/**
 * Verifies pending evidence. The backend recomputes the trainer's
 * competency summary within the same database transaction.
 */
export async function approveEvidence({ organizationId, evidenceId }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.patch(
    `/evidence/verification/${id}/approve`,
    {},
    { organizationId }
  );

  return readReviewEvidence(
    response.data?.data,
    "The approved evidence response was invalid."
  );
}

/**
 * Rejects pending evidence with mandatory administrator feedback.
 * The backend also recomputes the trainer's competency summary.
 */
export async function rejectEvidence({ organizationId, evidenceId, reason }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const request = rejectEvidenceSchema.parse({ reason });
  const response = await apiClient.patch(
    `/evidence/verification/${id}/reject`,
    request,
    { organizationId }
  );

  return readReviewEvidence(
    response.data?.data,
    "The rejected evidence response was invalid."
  );
}
