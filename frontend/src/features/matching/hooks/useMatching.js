import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  executeTrainerMatching,
  getMatchingHistory,
  getMatchingRunDetails
} from "@/features/matching/api/matching.api.js";

import {
  activateMatchingConfigVersion,
  createInitialMatchingConfig,
  createMatchingConfigVersion,
  getActiveMatchingConfig,
  getMatchingConfigVersions
} from "@/features/matching/api/matchingConfig.api.js";

/**
 * Shared query keys keep matching results and configuration caches
 * isolated by organization.
 */
export const matchingKeys = {
  all: ["matching"],
  history: (organizationId) => [...matchingKeys.all, "history", organizationId],
  historyPage: (organizationId, page, limit) => [
    ...matchingKeys.history(organizationId),
    page,
    limit
  ],
  run: (organizationId, matchRunId) => [
    ...matchingKeys.all,
    "run",
    organizationId,
    matchRunId
  ],
  config: (organizationId) => [...matchingKeys.all, "config", organizationId],
  configVersions: (organizationId, page, limit) => [
    ...matchingKeys.config(organizationId),
    "versions",
    page,
    limit
  ]
};

/**
 * Loads paginated matching history.
 */
export function useMatchingHistory(
  organizationId,
  { page = 1, limit = 20, enabled = true } = {}
) {
  return useQuery({
    queryKey: matchingKeys.historyPage(organizationId, page, limit),
    queryFn: () => getMatchingHistory({ organizationId, page, limit }),
    enabled: Boolean(organizationId) && enabled
  });
}

/**
 * Loads the complete details of an immutable matching run.
 */
export function useMatchingRunDetails(
  organizationId,
  matchRunId,
  { enabled = true } = {}
) {
  return useQuery({
    queryKey: matchingKeys.run(organizationId, matchRunId),
    queryFn: () => getMatchingRunDetails({ organizationId, matchRunId }),
    enabled: Boolean(organizationId && matchRunId) && enabled
  });
}

/**
 * Executes matching and refreshes the affected history and
 * active requirement data after a successful run.
 */
export function useExecuteTrainerMatching() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: executeTrainerMatching,
    onSuccess: async (matchRun, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: matchingKeys.history(variables.organizationId)
        }),
        queryClient.invalidateQueries({
          queryKey: ["training-requirements"]
        })
      ]);

      if (matchRun?.id) {
        queryClient.setQueryData(
          matchingKeys.run(variables.organizationId, matchRun.id),
          matchRun
        );
      }
    }
  });
}

/**
 * Loads the active scoring configuration.
 */
export function useActiveMatchingConfig(
  organizationId,
  { enabled = true } = {}
) {
  return useQuery({
    queryKey: matchingKeys.config(organizationId),
    queryFn: () => getActiveMatchingConfig({ organizationId }),
    enabled: Boolean(organizationId) && enabled,
    retry: (failureCount, error) =>
      error?.status === 404 ? false : failureCount < 1
  });
}

/**
 * Loads historical configuration versions.
 */
export function useMatchingConfigVersions(
  organizationId,
  { page = 1, limit = 20, enabled = true } = {}
) {
  return useQuery({
    queryKey: matchingKeys.configVersions(organizationId, page, limit),
    queryFn: () => getMatchingConfigVersions({ organizationId, page, limit }),
    enabled: Boolean(organizationId) && enabled
  });
}

/**
 * Creates the initial configuration for an organization.
 */
export function useCreateInitialMatchingConfig() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createInitialMatchingConfig,
    onSuccess: async (_config, variables) => {
      await queryClient.invalidateQueries({
        queryKey: matchingKeys.config(variables.organizationId)
      });
    }
  });
}

/**
 * Creates an inactive configuration version.
 */
export function useCreateMatchingConfigVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createMatchingConfigVersion,
    onSuccess: async (_config, variables) => {
      await queryClient.invalidateQueries({
        queryKey: matchingKeys.config(variables.organizationId)
      });
    }
  });
}

/**
 * Activates a configuration version and refreshes the active settings.
 */
export function useActivateMatchingConfigVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: activateMatchingConfigVersion,
    onSuccess: async (_config, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: matchingKeys.config(variables.organizationId)
        }),
        queryClient.invalidateQueries({
          queryKey: matchingKeys.history(variables.organizationId)
        })
      ]);
    }
  });
}
