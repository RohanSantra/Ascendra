import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getSkills,
  getSkill,
  createSkill,
  updateSkill,
  archiveSkill
} from "@/features/skills/api/skills.api.js";

export const skillKeys = {
  all: ["skills"],
  organization: (organizationId) => [...skillKeys.all, organizationId],
  lists: (organizationId) => [
    ...skillKeys.organization(organizationId),
    "list"
  ],
  list: (organizationId, filters) => [
    ...skillKeys.lists(organizationId),
    filters
  ],
  detail: (organizationId, skillId) => [
    ...skillKeys.organization(organizationId),
    "detail",
    skillId
  ]
};

export function useSkills({
  organizationId,
  page = 1,
  limit = 20,
  search = "",
  category,
  competencyId,
  status = "active",
  enabled = true
}) {
  return useQuery({
    queryKey: skillKeys.list(organizationId, {
      page,
      limit,
      search,
      category,
      competencyId,
      status
    }),
    queryFn: () =>
      getSkills({
        organizationId,
        page,
        limit,
        search,
        category,
        competencyId,
        status
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

export function useSkill(organizationId, skillId) {
  return useQuery({
    queryKey: skillKeys.detail(organizationId, skillId),
    queryFn: () => getSkill({ organizationId, skillId }),
    enabled: Boolean(organizationId && skillId)
  });
}

function useSkillMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: skillKeys.organization(variables.organizationId)
      });
    }
  });
}

export function useCreateSkill() {
  return useSkillMutation(createSkill);
}

export function useUpdateSkill() {
  return useSkillMutation(updateSkill);
}

export function useArchiveSkill() {
  return useSkillMutation(archiveSkill);
}
