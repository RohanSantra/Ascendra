import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  cancelTrainerAssignment,
  completeTrainerAssignment,
  createTrainerAssignment,
  getTrainerAssignment,
  getTrainerAssignments,
  startTrainerAssignment
} from "@/features/assignments/api/trainerAssignments.api.js";

/**
 * Organization-scoped query keys prevent assignment data from leaking
 * between organization contexts in the client cache.
 */
export const trainerAssignmentKeys = {
  all: ["trainer-assignments"],
  organization: (organizationId) => [
    ...trainerAssignmentKeys.all,
    organizationId
  ],
  lists: (organizationId) => [
    ...trainerAssignmentKeys.organization(organizationId),
    "list"
  ],
  list: (organizationId, filters) => [
    ...trainerAssignmentKeys.lists(organizationId),
    filters
  ],
  detail: (organizationId, assignmentId) => [
    ...trainerAssignmentKeys.organization(organizationId),
    "detail",
    assignmentId
  ]
};

/** Loads paginated assignments for the selected organization. */
export function useTrainerAssignments(params, { enabled = true } = {}) {
  return useQuery({
    queryKey: trainerAssignmentKeys.list(params?.organizationId, params),
    queryFn: () => getTrainerAssignments(params),
    enabled: Boolean(enabled && params?.organizationId)
  });
}

/** Loads one organization-scoped assignment. */
export function useTrainerAssignment(
  { organizationId, assignmentId },
  { enabled = true } = {}
) {
  return useQuery({
    queryKey: trainerAssignmentKeys.detail(organizationId, assignmentId),
    queryFn: () => getTrainerAssignment({ organizationId, assignmentId }),
    enabled: Boolean(enabled && organizationId && assignmentId)
  });
}

/** Shared mutation invalidation for assignment lifecycle changes. */
function useAssignmentMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,

    onSuccess: async (assignment, variables) => {
      const organizationId = variables.organizationId;

      if (assignment?.id) {
        queryClient.setQueryData(
          trainerAssignmentKeys.detail(organizationId, assignment.id),
          assignment
        );
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trainerAssignmentKeys.organization(organizationId)
        }),
        queryClient.invalidateQueries({
          queryKey: ["training-requirements"]
        }),
        queryClient.invalidateQueries({
          queryKey: ["trainer-profile", organizationId]
        })
      ]);
    }
  });
}

/** Creates an assignment from a matching result. */
export function useCreateTrainerAssignment() {
  return useAssignmentMutation(createTrainerAssignment);
}

/** Starts an assigned training engagement. */
export function useStartTrainerAssignment() {
  return useAssignmentMutation(startTrainerAssignment);
}

/** Completes an engagement and refreshes trainer capacity data. */
export function useCompleteTrainerAssignment() {
  return useAssignmentMutation(completeTrainerAssignment);
}

/** Cancels an engagement and refreshes trainer capacity data. */
export function useCancelTrainerAssignment() {
  return useAssignmentMutation(cancelTrainerAssignment);
}
