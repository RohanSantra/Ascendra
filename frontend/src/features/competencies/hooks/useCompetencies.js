import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getCompetencies,
  getCompetency,
  createCompetency,
  updateCompetency,
  archiveCompetency
} from "@/features/competencies/api/competencies.api.js";

export const competencyKeys = {
  all: ["competencies"],
  organization: (organizationId) => [...competencyKeys.all, organizationId],
  lists: (organizationId) => [
    ...competencyKeys.organization(organizationId),
    "list"
  ],
  list: (organizationId, filters) => [
    ...competencyKeys.lists(organizationId),
    filters
  ],
  detail: (organizationId, competencyId) => [
    ...competencyKeys.organization(organizationId),
    "detail",
    competencyId
  ]
};

export function useCompetencies({
  organizationId,
  page = 1,
  limit = 20,
  search = "",
  category,
  status = "active",
  enabled = true
}) {
  return useQuery({
    queryKey: competencyKeys.list(organizationId, {
      page,
      limit,
      search,
      category,
      status
    }),
    queryFn: () =>
      getCompetencies({
        organizationId,
        page,
        limit,
        search,
        category,
        status
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

export function useCompetency(organizationId, competencyId) {
  return useQuery({
    queryKey: competencyKeys.detail(organizationId, competencyId),
    queryFn: () => getCompetency({ organizationId, competencyId }),
    enabled: Boolean(organizationId && competencyId)
  });
}

function useCompetencyMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: competencyKeys.organization(variables.organizationId)
      });
    }
  });
}

export function useCreateCompetency() {
  return useCompetencyMutation(createCompetency);
}

export function useUpdateCompetency() {
  return useCompetencyMutation(updateCompetency);
}

export function useArchiveCompetency() {
  return useCompetencyMutation(archiveCompetency);
}
