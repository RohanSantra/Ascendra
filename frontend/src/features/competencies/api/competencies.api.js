import { apiClient } from "@/lib/api/apiClient.js";
import {
  createCompetencyPayloadSchema,
  competencyIdSchema,
  competencyListQuerySchema,
  competencyResponseSchema,
  competencyUpdateSchema,
  competenciesResultSchema
} from "@/features/competencies/schemas/catalog.schema.js";

function readCompetency(item, message) {
  const result = competencyResponseSchema.safeParse(item);

  if (!result.success) {
    throw new Error(message);
  }

  return result.data;
}

export async function getCompetencies({
  organizationId,
  page = 1,
  limit = 20,
  search = "",
  category,
  status = "active"
}) {
  const query = competencyListQuerySchema.parse({
    page,
    limit,
    search: search || undefined,
    category,
    status
  });
  const response = await apiClient.get("/competencies", {
    organizationId,
    params: query
  });

  const result = competenciesResultSchema.safeParse({
    items: response.data?.data,
    pagination: response.data?.meta?.pagination
  });

  if (!result.success) {
    throw new Error("The competencies response was invalid.");
  }

  return result.data;
}

export async function getCompetency({ organizationId, competencyId }) {
  const id = competencyIdSchema.parse(competencyId);
  const response = await apiClient.get(`/competencies/${id}`, {
    organizationId
  });

  return readCompetency(
    response.data?.data,
    "The competency response was invalid."
  );
}

export async function createCompetency({ organizationId, ...payload }) {
  const request = createCompetencyPayloadSchema.parse(payload);
  const response = await apiClient.post("/competencies", request, {
    organizationId
  });

  return readCompetency(
    response.data?.data,
    "The competency creation response was invalid."
  );
}

export async function updateCompetency({
  organizationId,
  competencyId,
  ...payload
}) {
  const id = competencyIdSchema.parse(competencyId);
  const request = competencyUpdateSchema.parse(payload);
  const response = await apiClient.patch(`/competencies/${id}`, request, {
    organizationId
  });

  return readCompetency(
    response.data?.data,
    "The competency update response was invalid."
  );
}

export async function archiveCompetency({ organizationId, competencyId }) {
  const id = competencyIdSchema.parse(competencyId);
  const response = await apiClient.patch(
    `/competencies/${id}/archive`,
    {},
    { organizationId }
  );

  return readCompetency(
    response.data?.data,
    "The competency archive response was invalid."
  );
}
