import { apiClient } from "@/lib/api/apiClient.js";
import {
  createSkillPayloadSchema,
  skillIdSchema,
  skillListQuerySchema,
  skillResponseSchema,
  skillUpdateSchema,
  skillsResultSchema
} from "@/features/skills/schemas/skill.schema.js";

function readSkill(item, message) {
  const result = skillResponseSchema.safeParse(item);

  if (!result.success) {
    throw new Error(message);
  }

  return result.data;
}

export async function getSkills({
  organizationId,
  page = 1,
  limit = 20,
  search = "",
  category,
  competencyId,
  status = "active"
}) {
  const query = skillListQuerySchema.parse({
    page,
    limit,
    search: search || undefined,
    category,
    competencyId,
    status
  });
  const response = await apiClient.get("/skills", {
    organizationId,
    params: query
  });

  const result = skillsResultSchema.safeParse({
    items: response.data?.data,
    pagination: response.data?.meta?.pagination
  });

  if (!result.success) {
    throw new Error("The skills response was invalid.");
  }

  return result.data;
}

export async function getSkill({ organizationId, skillId }) {
  const id = skillIdSchema.parse(skillId);
  const response = await apiClient.get(`/skills/${id}`, {
    organizationId
  });

  return readSkill(response.data?.data, "The skill response was invalid.");
}

export async function createSkill({ organizationId, ...payload }) {
  const request = createSkillPayloadSchema.parse(payload);
  const response = await apiClient.post("/skills", request, {
    organizationId
  });

  return readSkill(
    response.data?.data,
    "The skill creation response was invalid."
  );
}

export async function updateSkill({ organizationId, skillId, ...payload }) {
  const id = skillIdSchema.parse(skillId);
  const request = skillUpdateSchema.parse(payload);
  const response = await apiClient.patch(`/skills/${id}`, request, {
    organizationId
  });

  return readSkill(
    response.data?.data,
    "The skill update response was invalid."
  );
}

export async function archiveSkill({ organizationId, skillId }) {
  const id = skillIdSchema.parse(skillId);
  const response = await apiClient.patch(
    `/skills/${id}/archive`,
    {},
    { organizationId }
  );

  return readSkill(
    response.data?.data,
    "The skill archive response was invalid."
  );
}
