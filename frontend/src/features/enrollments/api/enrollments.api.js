import { apiClient } from "@/lib/api/apiClient.js";
import {
  courseEnrollmentParamsSchema,
  createEnrollmentSchema,
  enrollmentFiltersSchema,
  enrollmentIdParamsSchema,
  updateEnrollmentStatusSchema
} from "@/features/enrollments/schemas/enrollment.schema.js";

/**
 * Normalizes the MongoDB enrollment identifier for consistent
 * frontend usage while preserving the backend response fields.
 *
 * The backend may populate trainee but does not guarantee that
 * every referenced document is populated.
 */
function normalizeEnrollment(enrollment) {
  if (!enrollment || typeof enrollment !== "object") {
    throw new Error("The enrollment response was invalid.");
  }

  const normalizeReference = (reference) => {
    if (!reference) return null;
    if (typeof reference === "string") return reference;
    if (typeof reference.toHexString === "function") {
      return reference.toHexString();
    }

    const referenceId = reference.id ?? reference._id;

    return {
      ...reference,
      id:
        referenceId && typeof referenceId.toHexString === "function"
          ? referenceId.toHexString()
          : referenceId == null
            ? null
            : String(referenceId)
    };
  };

  return {
    ...enrollment,
    id: enrollment.id ?? enrollment._id,
    course: normalizeReference(enrollment.course),
    trainee: normalizeReference(enrollment.trainee)
  };
}

/**
 * Creates an enrollment for a course.
 *
 * Trainees enrol themselves by sending an empty payload.
 * Administrators must supply the traineeId of the eligible trainee.
 */
export async function createEnrollment({
  organizationId,
  courseId,
  payload = {}
}) {
  courseEnrollmentParamsSchema.parse({ courseId });
  const validatedPayload = createEnrollmentSchema.parse(payload);
  const response = await apiClient.post(
    `/courses/${courseId}/enrollments`,
    validatedPayload,
    { organizationId }
  );

  return normalizeEnrollment(response.data?.data);
}

/** Retrieves one enrollment by its identifier. */
export async function getEnrollment({ organizationId, enrollmentId }) {
  enrollmentIdParamsSchema.parse({ enrollmentId });
  const response = await apiClient.get(`/enrollments/${enrollmentId}`, {
    organizationId
  });

  return normalizeEnrollment(response.data?.data);
}

/**
 * Retrieves paginated enrollment records.
 *
 * The backend enforces role-specific visibility:
 * trainees see their own records, trainers must filter by one
 * of their courses, and administrators can inspect the organisation.
 */
export async function getEnrollments({
  organizationId,
  courseId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "enrolledAt",
  sortOrder = "desc"
}) {
  const filters = enrollmentFiltersSchema.parse({
    courseId,
    traineeId,
    status,
    page,
    limit,
    sortBy,
    sortOrder
  });
  const response = await apiClient.get("/enrollments", {
    organizationId,
    params: filters
  });

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The enrollments response was invalid.");
  }

  const meta = response.data?.meta;

  return {
    items: items.map(normalizeEnrollment),
    pagination: meta?.pagination ?? meta ?? null
  };
}

/**
 * Requests an enrollment lifecycle transition.
 *
 * The backend validates whether the current status, target status
 * and authenticated user's role permit the requested transition.
 */
export async function updateEnrollmentStatus({
  organizationId,
  enrollmentId,
  status
}) {
  enrollmentIdParamsSchema.parse({ enrollmentId });
  const validatedPayload = updateEnrollmentStatusSchema.parse({ status });
  const response = await apiClient.patch(
    `/enrollments/${enrollmentId}/status`,
    validatedPayload,
    { organizationId }
  );

  return normalizeEnrollment(response.data?.data);
}
