import { apiClient } from "@/lib/api/apiClient.js";
import {
  courseIdParamsSchema,
  courseListFiltersSchema,
  createCourseSchema,
  updateCourseSchema,
  updateCourseStatusSchema
} from "@/features/courses/schemas/course.schema.js";

function normalizeIdentifier(value) {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value.toHexString === "function") return value.toHexString();
  return String(value);
}

/**
 * Normalizes a populated MongoDB reference without discarding its fields.
 */
function normalizeReference(reference) {
  if (!reference) return null;

  if (typeof reference === "string") {
    return reference;
  }

  // Unpopulated Mongoose references serialize as BSON ObjectIds.
  if (typeof reference.toHexString === "function") {
    return reference.toHexString();
  }

  return {
    ...reference,
    id: normalizeIdentifier(reference.id ?? reference._id)
  };
}

/**
 * Normalizes course identifiers and populated references.
 */
function normalizeCourse(course) {
  if (!course) return null;

  return {
    ...course,
    id: normalizeIdentifier(course.id ?? course._id),
    trainer: normalizeReference(course.trainer),
    trainerProfile: normalizeReference(course.trainerProfile),
    trainerAssignment: normalizeReference(course.trainerAssignment),
    requirement: normalizeReference(course.requirement)
  };
}

/**
 * Normalizes pagination metadata into a consistent frontend contract.
 */
function normalizePagination(meta, page, limit) {
  const pagination = meta?.pagination ?? meta ?? {};

  return {
    page: pagination.page ?? page,
    limit: pagination.limit ?? limit,
    total: pagination.total ?? 0,
    totalPages: pagination.totalPages ?? 1
  };
}

/**
 * Retrieves courses belonging to the selected organization.
 *
 * The backend automatically restricts trainer results to the
 * authenticated trainer's own courses.
 */
export async function getCourses({
  organizationId,
  page = 1,
  limit = 10,
  status,
  search,
  category,
  sortBy = "createdAt",
  sortOrder = "desc"
}) {
  const filters = courseListFiltersSchema.parse({
    page,
    limit,
    status,
    ...(search && { search }),
    ...(category && { category }),
    sortBy,
    sortOrder
  });
  const response = await apiClient.get("/courses", {
    organizationId,
    params: filters
  });

  const courses = response.data?.data;

  if (!Array.isArray(courses)) {
    throw new Error("The server returned an invalid course list.");
  }

  return {
    items: courses.map(normalizeCourse),
    pagination: normalizePagination(response.data?.meta, page, limit)
  };
}

/**
 * Retrieves a course by its organization-scoped identifier.
 */
export async function getCourse({ organizationId, courseId }) {
  courseIdParamsSchema.parse({ id: courseId });
  const response = await apiClient.get(`/courses/${courseId}`, {
    organizationId
  });

  const course = response.data?.data?.course ?? response.data?.data;

  if (!course) {
    throw new Error("The server returned an invalid course.");
  }

  return normalizeCourse(course);
}

/**
 * Creates a course from an existing trainer assignment.
 *
 * Only the assignment ID and editable course details are sent.
 * The backend derives all ownership and organizational references.
 */
export async function createCourse({ organizationId, payload }) {
  const validatedPayload = createCourseSchema.parse(payload);
  const response = await apiClient.post("/courses", validatedPayload, {
    organizationId
  });

  const course = response.data?.data?.course ?? response.data?.data;

  if (!course) {
    throw new Error("The server returned an invalid created course.");
  }

  return normalizeCourse(course);
}

/**
 * Updates editable information on a draft course.
 */
export async function updateCourse({ organizationId, courseId, payload }) {
  courseIdParamsSchema.parse({ id: courseId });
  const validatedPayload = updateCourseSchema.parse(payload);
  const response = await apiClient.patch(
    `/courses/${courseId}`,
    validatedPayload,
    { organizationId }
  );

  const course = response.data?.data?.course ?? response.data?.data;

  if (!course) {
    throw new Error("The server returned an invalid updated course.");
  }

  return normalizeCourse(course);
}

/**
 * Requests a backend-controlled course lifecycle transition.
 *
 * The backend validates whether the requested transition is permitted.
 */
export async function updateCourseStatus({ organizationId, courseId, status }) {
  courseIdParamsSchema.parse({ id: courseId });
  const validatedPayload = updateCourseStatusSchema.parse({ status });
  const response = await apiClient.patch(
    `/courses/${courseId}/status`,
    validatedPayload,
    { organizationId }
  );

  const course = response.data?.data?.course ?? response.data?.data;

  if (!course) {
    throw new Error("The server returned an invalid course status response.");
  }

  return normalizeCourse(course);
}
