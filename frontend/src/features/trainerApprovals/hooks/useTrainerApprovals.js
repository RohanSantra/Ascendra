import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { demoQueryKeys } from "@/features/demo/api/demo.api.js";

import {
  getPendingTrainerApprovals,
  approveTrainerEligibility,
  rejectTrainerEligibility,
  suspendTrainerEligibility
} from "@/features/trainerApprovals/api/trainerApprovals.api.js";

export const trainerApprovalKeys = {
  all: ["trainer-approvals"],
  organization: (organizationId) => [
    ...trainerApprovalKeys.all,
    organizationId
  ],
  pending: (organizationId, page, limit) => [
    ...trainerApprovalKeys.organization(organizationId),
    "pending",
    page,
    limit
  ]
};

export function usePendingTrainerApprovals({
  organizationId,
  page = 1,
  limit = 20,
  enabled = true
}) {
  return useQuery({
    queryKey: trainerApprovalKeys.pending(organizationId, page, limit),
    queryFn: () =>
      getPendingTrainerApprovals({
        organizationId,
        page,
        limit
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

function useTrainerApprovalMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trainerApprovalKeys.organization(variables.organizationId)
        }),
        queryClient.invalidateQueries({
          queryKey: ["trainer-profile", variables.organizationId]
        }),
        queryClient.invalidateQueries({
          queryKey: ["memberships"]
        }),
        queryClient.invalidateQueries({
          queryKey: demoQueryKeys.all
        })
      ]);
    }
  });
}

export function useApproveTrainer() {
  return useTrainerApprovalMutation(approveTrainerEligibility);
}

export function useRejectTrainer() {
  return useTrainerApprovalMutation(rejectTrainerEligibility);
}

export function useSuspendTrainer() {
  return useTrainerApprovalMutation(suspendTrainerEligibility);
}
