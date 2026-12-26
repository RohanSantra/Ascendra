import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createEvidence,
  deleteMyEvidence,
  removeEvidenceAttachment,
  submitMyEvidenceDraft,
  updateMyEvidenceDraft,
  getMyEvidence,
  getMyEvidenceById
} from "@/features/competencyEvidence/api/evidence.api.js";

import {
  approveEvidence,
  getPendingEvidence,
  getPendingEvidenceById,
  rejectEvidence
} from "@/features/competencyEvidence/api/evidenceVerification.api.js";

/**
 * Centralized query keys keep trainer evidence and administrator review
 * caches isolated by organization.
 */
export const evidenceKeys = {
  all: ["competency-evidence"],
  organization: (organizationId) => [...evidenceKeys.all, organizationId],
  mine: (organizationId, filters) => [
    ...evidenceKeys.organization(organizationId),
    "mine",
    filters
  ],
  mineDetail: (organizationId, evidenceId) => [
    ...evidenceKeys.organization(organizationId),
    "mine-detail",
    evidenceId
  ],
  pending: (organizationId, filters) => [
    ...evidenceKeys.organization(organizationId),
    "pending",
    filters
  ],
  pendingDetail: (organizationId, evidenceId) => [
    ...evidenceKeys.organization(organizationId),
    "pending-detail",
    evidenceId
  ]
};

/**
 * Loads the authenticated trainer's evidence with server-side
 * pagination and filters.
 */
export function useMyEvidence({
  organizationId,
  page = 1,
  limit = 20,
  type,
  verificationStatus = "all",
  search = "",
  enabled = true
}) {
  const filters = {
    page,
    limit,
    type,
    verificationStatus,
    search
  };

  return useQuery({
    queryKey: evidenceKeys.mine(organizationId, filters),
    queryFn: () =>
      getMyEvidence({
        organizationId,
        ...filters
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

/**
 * Loads one trainer-owned evidence record.
 */
export function useMyEvidenceDetail(organizationId, evidenceId) {
  return useQuery({
    queryKey: evidenceKeys.mineDetail(organizationId, evidenceId),
    queryFn: () =>
      getMyEvidenceById({
        organizationId,
        evidenceId
      }),
    enabled: Boolean(organizationId && evidenceId)
  });
}

/**
 * Creates evidence and refreshes the trainer's evidence and profile
 * summaries because the backend recalculates derived competency data.
 */
export function useCreateEvidence() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createEvidence,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: evidenceKeys.organization(variables.organizationId)
      });

      queryClient.invalidateQueries({
        queryKey: ["trainer-profile", variables.organizationId]
      });
    }
  });
}

/**
 * Soft-deletes trainer-owned evidence and refreshes derived summaries.
 */
export function useDeleteMyEvidence() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteMyEvidence,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: evidenceKeys.organization(variables.organizationId)
      });

      queryClient.invalidateQueries({
        queryKey: ["trainer-profile", variables.organizationId]
      });
    }
  });
}

function useEvidenceDraftMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: evidenceKeys.organization(variables.organizationId)
      });
      queryClient.invalidateQueries({
        queryKey: ["trainer-profile", variables.organizationId]
      });
    }
  });
}

export function useUpdateMyEvidenceDraft() {
  return useEvidenceDraftMutation(updateMyEvidenceDraft);
}

export function useSubmitMyEvidenceDraft() {
  return useEvidenceDraftMutation(submitMyEvidenceDraft);
}

export function useRemoveEvidenceAttachment() {
  return useEvidenceDraftMutation(removeEvidenceAttachment);
}

/**
 * Loads the administrator's pending verification queue.
 */
export function usePendingEvidence({
  organizationId,
  page = 1,
  limit = 20,
  type,
  search = "",
  enabled = true
}) {
  const filters = { page, limit, type, search };

  return useQuery({
    queryKey: evidenceKeys.pending(organizationId, filters),
    queryFn: () =>
      getPendingEvidence({
        organizationId,
        ...filters
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

/**
 * Loads one pending evidence record for administrator inspection.
 */
export function usePendingEvidenceDetail(organizationId, evidenceId) {
  return useQuery({
    queryKey: evidenceKeys.pendingDetail(organizationId, evidenceId),
    queryFn: () =>
      getPendingEvidenceById({
        organizationId,
        evidenceId
      }),
    enabled: Boolean(organizationId && evidenceId)
  });
}

/**
 * Creates a shared verification mutation with consistent cache invalidation.
 * Both approval and rejection update the trainer's derived competency data.
 */
function useEvidenceVerificationMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: evidenceKeys.organization(variables.organizationId)
      });

      queryClient.invalidateQueries({
        queryKey: ["trainer-profile", variables.organizationId]
      });

      queryClient.invalidateQueries({
        queryKey: ["memberships", variables.organizationId]
      });
    }
  });
}

export function useApproveEvidence() {
  return useEvidenceVerificationMutation(approveEvidence);
}

export function useRejectEvidence() {
  return useEvidenceVerificationMutation(rejectEvidence);
}
