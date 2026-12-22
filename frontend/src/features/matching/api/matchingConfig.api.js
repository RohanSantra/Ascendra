import { apiClient } from "@/lib/api/apiClient.js";
import {
  activateMatchingConfigVersionSchema,
  createInitialMatchingConfigSchema,
  createMatchingConfigVersionSchema,
  matchingConfigVersionsQuerySchema
} from "@/features/matching/schemas/matchingConfig.schema.js";

/**
 * Retrieves the active matching configuration for the selected
 * organization. The backend returns 404 if initial configuration
 * has not yet been created.
 */
export async function getActiveMatchingConfig({ organizationId }) {
  const response = await apiClient.get("/matching-config/active", {
    organizationId
  });

  const config = response.data?.data?.matchingConfig;

  if (!config) {
    throw new Error("The server returned an invalid matching configuration.");
  }

  return normalizeConfig(config);
}

/**
 * Retrieves paginated configuration history.
 *
 * Backend contract:
 * - data.configurations contains the version records.
 * - data.pagination contains pagination metadata.
 *
 * This endpoint does not use the standard response meta.pagination shape.
 */
export async function getMatchingConfigVersions({
  organizationId,
  page = 1,
  limit = 20
}) {
  const query = matchingConfigVersionsQuerySchema.parse({ page, limit });
  const response = await apiClient.get("/matching-config/versions", {
    organizationId,
    params: query
  });

  const data = response.data?.data;
  const configurations = data?.configurations;

  if (!Array.isArray(configurations)) {
    throw new Error("The server returned invalid configuration versions.");
  }

  const pagination = data?.pagination ?? {};

  return {
    items: configurations.map(normalizeConfig),
    pagination: {
      page: pagination.page ?? query.page,
      limit: pagination.limit ?? query.limit,
      total: pagination.total ?? configurations.length,
      totalPages: pagination.totalPages ?? 1
    }
  };
}

/**
 * Creates the first configuration. The backend automatically assigns
 * version 1 and activates it.
 */
export async function createInitialMatchingConfig({ organizationId, payload }) {
  const validatedPayload = createInitialMatchingConfigSchema.parse(payload);
  const response = await apiClient.post("/matching-config", validatedPayload, {
    organizationId
  });

  return normalizeConfig(response.data?.data?.matchingConfig);
}

/**
 * Creates a new inactive configuration version.
 *
 * The backend inherits unspecified values from the latest version.
 */
export async function createMatchingConfigVersion({ organizationId, payload }) {
  const validatedPayload = createMatchingConfigVersionSchema.parse(payload);
  const response = await apiClient.post(
    "/matching-config/versions",
    validatedPayload,
    { organizationId }
  );

  return normalizeConfig(response.data?.data?.matchingConfig);
}

/**
 * Activates an existing configuration version. The backend performs
 * the active-version switch transactionally.
 */
export async function activateMatchingConfigVersion({
  organizationId,
  configId
}) {
  const validatedParams = activateMatchingConfigVersionSchema.parse({
    configId
  });
  const response = await apiClient.patch(
    `/matching-config/versions/${validatedParams.configId}/activate`,
    {},
    { organizationId }
  );

  return normalizeConfig(response.data?.data?.matchingConfig);
}

/**
 * Normalizes configuration identifiers and preserves scoring settings.
 *
 * @param {object} config Backend configuration document.
 * @returns {object} Configuration with a stable frontend ID.
 */
function normalizeConfig(config) {
  if (!config) {
    throw new Error("The server returned an invalid configuration.");
  }

  return {
    ...config,
    id: config.id ?? config._id
  };
}
