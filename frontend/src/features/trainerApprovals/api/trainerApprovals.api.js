import { apiClient } from "@/lib/api/apiClient.js";
import {
  pendingTrainerApprovalsResultSchema,
  trainerApprovalListQuerySchema,
  trainerApprovalProfileResponseSchema,
  trainerApprovalProfileIdSchema,
  trainerApprovalRejectionSchema,
  trainerApprovalSuspensionSchema
} from "@/features/trainerApprovals/schemas/trainerApproval.schema.js";

function readTrainerProfile(response) {
  const result = trainerApprovalProfileResponseSchema.safeParse(
    response.data?.data?.trainerProfile
  );

  if (!result.success) {
    throw new Error("The trainer approval response was invalid.");
  }

  return result.data;
}

/**
 * Retrieves trainers whose organization membership is approved
 * and whose trainer eligibility is still pending.
 */
export async function getPendingTrainerApprovals({
  organizationId,
  page = 1,
  limit = 20
}) {
  const query = trainerApprovalListQuerySchema.parse({ page, limit });
  const response = await apiClient.get("/trainer-approvals/pending", {
    organizationId,
    params: query
  });

  const result = pendingTrainerApprovalsResultSchema.safeParse({
    items: response.data?.data,
    pagination: response.data?.meta?.pagination
  });

  if (!result.success) {
    throw new Error("The trainer approval response was invalid.");
  }

  return result.data;
}

/**
 * Approves a trainer's eligibility in the selected organization.
 */
export async function approveTrainerEligibility({ organizationId, profileId }) {
  const id = trainerApprovalProfileIdSchema.parse(profileId);
  const response = await apiClient.patch(
    `/trainer-approvals/${id}/approve`,
    {},
    { organizationId }
  );

  return readTrainerProfile(response);
}

/**
 * Rejects a pending trainer's eligibility.
 */
export async function rejectTrainerEligibility({
  organizationId,
  profileId,
  reason
}) {
  const id = trainerApprovalProfileIdSchema.parse(profileId);
  const request = trainerApprovalRejectionSchema.parse({ reason });
  const response = await apiClient.patch(
    `/trainer-approvals/${id}/reject`,
    request,
    { organizationId }
  );

  return readTrainerProfile(response);
}

/**
 * Suspends an already-approved trainer's eligibility.
 *
 * The backend also suspends the trainer's organization membership
 * transactionally. This operation is exposed for the future
 * approved-trainer management screen.
 */
export async function suspendTrainerEligibility({
  organizationId,
  profileId,
  reason
}) {
  const id = trainerApprovalProfileIdSchema.parse(profileId);
  const request = trainerApprovalSuspensionSchema.parse({ reason });
  const response = await apiClient.patch(
    `/trainer-approvals/${id}/suspend`,
    request,
    { organizationId }
  );

  return readTrainerProfile(response);
}
