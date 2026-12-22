import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCurriculum,
  getCompletion,
  writeCurriculum
} from "../api/curriculum.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

export function useCurriculum(organizationId, courseId) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const { role } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: ["curriculum", organizationId, viewer, role, courseId],
    queryFn: ({ signal }) =>
      getCurriculum({ organizationId, courseId, signal }),
    refetchOnWindowFocus: false,
    enabled: Boolean(organizationId && courseId)
  });
}

export function useCompletion(organizationId, courseId) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  return useQuery({
    queryKey: ["course-completion", organizationId, viewer, courseId],
    queryFn: ({ signal }) =>
      getCompletion({ organizationId, courseId, signal }),
    enabled: Boolean(organizationId && courseId)
  });
}

export function useCurriculumMutation(organizationId, courseId) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ publish, ...payload }) => {
      return writeCurriculum({ organizationId, courseId, publish, ...payload });
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: ["curriculum", organizationId]
      });
      await client.invalidateQueries({ queryKey: ["courses"] });
    }
  });
}
