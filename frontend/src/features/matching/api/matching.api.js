import { apiClient } from "@/lib/api/apiClient.js";
import {
  executeTrainerMatchingSchema,
  matchingHistoryQuerySchema,
  matchingRunDetailsSchema
} from "@/features/matching/schemas/matching.schema.js";

/**
 * Executes trainer matching for a requirement in the selected organization.
 *
 * The backend derives the organization and executing administrator from
 * the authenticated request. The response contains an immutable MatchRun.
 */
export async function executeTrainerMatching({
  organizationId,
  requirementId
}) {
  const validatedParams = executeTrainerMatchingSchema.parse({ requirementId });
  const response = await apiClient.post(
    `/matching/requirements/${validatedParams.requirementId}/execute`,
    {},
    { organizationId }
  );

  const matchRun = response.data?.data?.matchRun;

  if (!matchRun) {
    throw new Error("The server returned an invalid matching result.");
  }

  return normalizeMatchRun(matchRun);
}

/**
 * Retrieves paginated matching execution history for an organization.
 */
export async function getMatchingHistory({
  organizationId,
  page = 1,
  limit = 20
}) {
  const query = matchingHistoryQuerySchema.parse({ page, limit });
  const response = await apiClient.get("/matching/history", {
    organizationId,
    params: query
  });

  const matchRuns = response.data?.data?.matchRuns;

  if (!Array.isArray(matchRuns)) {
    throw new Error("The server returned an invalid matching history.");
  }

  const pagination = response.data?.meta?.pagination ?? {};

  return {
    items: matchRuns.map(normalizeMatchRun),
    pagination: {
      page: pagination.page ?? query.page,
      limit: pagination.limit ?? query.limit,
      total: pagination.total ?? 0,
      totalPages: pagination.totalPages ?? 1
    }
  };
}

/**
 * Retrieves one immutable matching run, including its snapshots and
 * full candidate scoring explanations.
 */
export async function getMatchingRunDetails({ organizationId, matchRunId }) {
  const validatedParams = matchingRunDetailsSchema.parse({ matchRunId });
  const response = await apiClient.get(
    `/matching/history/${validatedParams.matchRunId}`,
    { organizationId }
  );

  const matchRun = response.data?.data?.matchRun;

  if (!matchRun) {
    throw new Error("The server returned an invalid matching run.");
  }

  return normalizeMatchRun(matchRun);
}

/**
 * Normalizes MongoDB identifiers while retaining all backend fields.
 */
function normalizeMatchRun(matchRun) {
  return {
    ...matchRun,
    id: matchRun.id ?? matchRun._id,
    requirementId:
      matchRun.requirement?.id ??
      matchRun.requirement?._id ??
      matchRun.requirement,
    results: (matchRun.results ?? []).map((result) => ({
      ...result,
      trainerId: result.trainer?.id ?? result.trainer?._id ?? result.trainer,
      trainerProfileId:
        result.trainerProfile?.id ??
        result.trainerProfile?._id ??
        result.trainerProfile
    }))
  };
}
