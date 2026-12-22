import { apiClient } from "@/lib/api/apiClient.js";

/**
 * Retrieves enrollments for the authenticated trainee in the selected
 * organization. The backend forces traineeId to the authenticated user, so
 * this endpoint cannot be used to retrieve another trainee's enrollments.
 * The current backend does not populate the course reference in this response.
 */
export async function getMyCourseEnrollments({ organizationId }) {
  if (!organizationId) {
    throw new Error("An active organization is required to load enrollments.");
  }

  const response = await apiClient.get("/enrollments", {
    organizationId,
    params: {
      page: 1,
      limit: 100,
      sortBy: "enrolledAt",
      sortOrder: "desc"
    }
  });

  if (!Array.isArray(response.data?.data)) {
    throw new Error("The server returned an invalid enrollment list.");
  }

  const meta = response.data?.meta ?? {};

  return {
    items: response.data.data.map((enrollment) => ({
      ...enrollment,
      id: enrollment.id ?? enrollment._id
    })),
    pagination: {
      page: meta.page ?? 1,
      limit: meta.limit ?? 100,
      total: meta.total ?? response.data.data.length,
      totalPages: meta.totalPages ?? 1
    }
  };
}
