import { apiClient } from "@/lib/api/apiClient.js";
import {
  confirmCourseMaterialUploadSchema,
  courseMaterialCourseParamsSchema,
  courseMaterialFiltersSchema,
  courseMaterialParamsSchema,
  courseMaterialUploadIntentSchema,
  initiateCourseMaterialUploadSchema,
  updateCourseMaterialSchema
} from "@/features/courseMaterials/schemas/courseMaterial.schema.js";

/**
 * Normalizes material identifiers returned by Mongoose.
 *
 * @param {object} material Backend material record.
 * @returns {object}
 */
function normalizeMaterial(material) {
  if (!material) {
    throw new Error("The server returned an invalid course material.");
  }

  return {
    ...material,
    id: material.id ?? material._id
  };
}

/**
 * Lists materials belonging to a course.
 *
 * Trainee visibility is restricted by the backend to active materials.
 */
export async function getCourseMaterials({
  courseId,
  organizationId,
  status = "active",
  page = 1,
  limit = 20,
  sortBy = "displayOrder",
  sortOrder = "asc"
}) {
  courseMaterialCourseParamsSchema.parse({ courseId });
  const filters = courseMaterialFiltersSchema.parse({
    status,
    page,
    limit,
    sortBy,
    sortOrder
  });
  const response = await apiClient.get(`/courses/${courseId}/materials`, {
    organizationId,
    params: filters
  });

  const materials = response.data?.data;

  if (!Array.isArray(materials)) {
    throw new Error("The server returned an invalid course material list.");
  }

  return {
    items: materials.map(normalizeMaterial),
    pagination: response.data?.meta?.pagination ?? {
      page,
      limit,
      total: materials.length,
      totalPages: 1
    }
  };
}

/**
 * Retrieves a signed Cloudinary upload intent.
 *
 * The backend binds the intent to the authenticated user, organization,
 * course, file metadata, and a short expiration window.
 */
export async function initiateCourseMaterialUpload({
  courseId,
  organizationId,
  file
}) {
  courseMaterialCourseParamsSchema.parse({ courseId });
  const fileMetadata = initiateCourseMaterialUploadSchema.parse({
    originalName: file?.name,
    mimeType: file?.type,
    size: file?.size
  });
  const response = await apiClient.post(
    `/courses/${courseId}/materials/upload/initiate`,
    fileMetadata,
    { organizationId }
  );

  const parsedResult = courseMaterialUploadIntentSchema.safeParse(
    response.data?.data
  );
  if (!parsedResult.success) {
    throw new Error("The server returned an invalid upload intent.");
  }

  return parsedResult.data;
}

/**
 * Confirms a completed Cloudinary upload with the backend.
 *
 * The backend independently verifies the uploaded Cloudinary asset and
 * consumes the upload intent transactionally before creating the material.
 */
export async function confirmCourseMaterialUpload({
  courseId,
  organizationId,
  payload
}) {
  courseMaterialCourseParamsSchema.parse({ courseId });
  const validatedPayload = confirmCourseMaterialUploadSchema.parse(payload);
  const response = await apiClient.post(
    `/courses/${courseId}/materials/upload/confirm`,
    validatedPayload,
    { organizationId }
  );

  return normalizeMaterial(response.data?.data);
}

/**
 * Retrieves a short-lived access URL for a material.
 *
 * Access URLs expire after five minutes and should not be persisted.
 */
export async function getCourseMaterialAccess({
  courseId,
  materialId,
  organizationId
}) {
  courseMaterialParamsSchema.parse({ courseId, materialId });
  const response = await apiClient.get(
    `/courses/${courseId}/materials/${materialId}/access`,
    { organizationId }
  );

  const result = response.data?.data;

  if (
    !result?.access?.url ||
    !result?.access?.expiresAt ||
    !result?.material?.id
  ) {
    throw new Error("The server returned an invalid material access URL.");
  }

  return result;
}

/**
 * Retrieves a material record.
 */
export async function getCourseMaterial({
  courseId,
  materialId,
  organizationId
}) {
  courseMaterialParamsSchema.parse({ courseId, materialId });
  const response = await apiClient.get(
    `/courses/${courseId}/materials/${materialId}`,
    { organizationId }
  );

  return normalizeMaterial(response.data?.data);
}

/**
 * Updates editable material metadata.
 */
export async function updateCourseMaterial({
  courseId,
  materialId,
  organizationId,
  payload
}) {
  courseMaterialParamsSchema.parse({ courseId, materialId });
  const validatedPayload = updateCourseMaterialSchema.parse(payload);
  const response = await apiClient.patch(
    `/courses/${courseId}/materials/${materialId}`,
    validatedPayload,
    { organizationId }
  );

  return normalizeMaterial(response.data?.data);
}

/**
 * Archives a course material without deleting its stored asset.
 */
export async function archiveCourseMaterial({
  courseId,
  materialId,
  organizationId
}) {
  courseMaterialParamsSchema.parse({ courseId, materialId });
  const response = await apiClient.patch(
    `/courses/${courseId}/materials/${materialId}/archive`,
    {},
    { organizationId }
  );

  return normalizeMaterial(response.data?.data);
}
