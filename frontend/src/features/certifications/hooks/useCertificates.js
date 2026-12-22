import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCertificates,
  issueCertificate,
  revokeCertificate,
  verifyCertificate
} from "@/features/certifications/api/certificates.api.js";
import { useAuthStore } from "@/stores/auth.store.js";

export const certificateKeys = {
  all: ["certificates"],
  list: (organizationId, viewerId, role, filters) => [
    ...certificateKeys.all,
    organizationId,
    viewerId,
    role,
    filters
  ],
  verification: (reference) => ["certificate-verification", reference]
};

export function useCertificates({
  organizationId,
  role,
  page = 1,
  limit = 12,
  courseId,
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? null
  );
  const filters = { page, limit, ...(courseId ? { courseId } : {}) };
  return useQuery({
    queryKey: certificateKeys.list(organizationId, viewerId, role, filters),
    queryFn: () => getCertificates({ organizationId, ...filters }),
    enabled: Boolean(
      organizationId && enabled && (role !== "trainer" || courseId)
    )
  });
}

export function useIssueCertificate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: issueCertificate,
    onSuccess: (_certificate, variables) => {
      queryClient.invalidateQueries({
        queryKey: [...certificateKeys.all, variables.organizationId]
      });
    }
  });
}

export function useRevokeCertificate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeCertificate,
    onSuccess: (_certificate, variables) => {
      queryClient.invalidateQueries({
        queryKey: [...certificateKeys.all, variables.organizationId]
      });
    }
  });
}

export function useCertificateVerification(reference) {
  return useQuery({
    queryKey: certificateKeys.verification(reference),
    queryFn: () => verifyCertificate(reference),
    enabled: Boolean(reference),
    retry: false
  });
}
