import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  archiveTrainingRequirement,
  createTrainingRequirement,
  getTrainingRequirement,
  getTrainingRequirements,
  updateTrainingRequirement
} from "@/features/trainingRequirements/api/trainingRequirements.api.js";

/**
 * Centralizes query keys so list, detail and mutation invalidation
 * remain consistent across the feature.
 */
export const trainingRequirementKeys = {
  all: ["training-requirements"],
  lists: () => [...trainingRequirementKeys.all, "list"],
  list: (organizationId, filters) => [
    ...trainingRequirementKeys.lists(),
    organizationId,
    filters
  ],
  details: () => [...trainingRequirementKeys.all, "detail"],
  detail: (organizationId, requirementId) => [
    ...trainingRequirementKeys.details(),
    organizationId,
    requirementId
  ]
};

/**
 * Retrieves a paginated, filterable list of requirements.
 */
export function useTrainingRequirements(
  { organizationId, page = 1, limit = 10, status, search = "" },
  options = {}
) {
  const filters = { page, limit, status, search };

  return useQuery({
    queryKey: trainingRequirementKeys.list(organizationId, filters),
    queryFn: () =>
      getTrainingRequirements({
        organizationId,
        ...filters
      }),
    enabled: Boolean(organizationId) && (options.enabled ?? true),
    placeholderData: (previousData) => previousData
  });
}

/**
 * Retrieves one requirement for editing or detailed inspection.
 */
export function useTrainingRequirement(
  organizationId,
  requirementId,
  options = {}
) {
  return useQuery({
    queryKey: trainingRequirementKeys.detail(organizationId, requirementId),
    queryFn: () => getTrainingRequirement({ organizationId, requirementId }),
    enabled:
      Boolean(organizationId && requirementId) && (options.enabled ?? true)
  });
}

/**
 * Creates a requirement and refreshes the organization's requirement lists.
 */
export function useCreateTrainingRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createTrainingRequirement,
    onSuccess: async (requirement, variables) => {
      await queryClient.invalidateQueries({
        queryKey: trainingRequirementKeys.lists()
      });

      if (requirement?.id) {
        queryClient.setQueryData(
          trainingRequirementKeys.detail(
            variables.organizationId,
            requirement.id
          ),
          requirement
        );
      }
    }
  });
}

/**
 * Updates a requirement and refreshes its cached detail and lists.
 */
export function useUpdateTrainingRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateTrainingRequirement,
    onSuccess: async (requirement, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trainingRequirementKeys.lists()
        }),
        queryClient.invalidateQueries({
          queryKey: trainingRequirementKeys.detail(
            variables.organizationId,
            variables.requirementId
          )
        })
      ]);

      if (requirement) {
        queryClient.setQueryData(
          trainingRequirementKeys.detail(
            variables.organizationId,
            variables.requirementId
          ),
          requirement
        );
      }
    }
  });
}

/**
 * Archives a requirement and refreshes its cached representations.
 */
export function useArchiveTrainingRequirement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: archiveTrainingRequirement,
    onSuccess: async (_requirement, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trainingRequirementKeys.lists()
        }),
        queryClient.invalidateQueries({
          queryKey: trainingRequirementKeys.detail(
            variables.organizationId,
            variables.requirementId
          )
        })
      ]);
    }
  });
}
