import { z } from "zod";

/**
 * Course lifecycle states supported by the backend.
 *
 * These states are not freely interchangeable. Permitted transitions
 * are defined separately and enforced by the backend service.
 */
export const courseStatuses = [
  "draft",
  "published",
  "ongoing",
  "completed",
  "cancelled",
  "archived"
];

export const courseStatusLabels = {
  draft: "Draft",
  published: "Published",
  ongoing: "Ongoing",
  completed: "Completed",
  cancelled: "Cancelled",
  archived: "Archived"
};

/** Fields accepted by the backend for course-list sorting. */
export const COURSE_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "startDate",
  "endDate",
  "title"
];

/**
 * Validates the MongoDB identifier of an existing trainer assignment.
 */
const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, "Enter a valid trainer assignment ID.");

/** Accepts both date-only and ISO 8601 date-time values supported by the API. */
const dateSchema = z.string().refine((value) => {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const dateTime =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value
    );

  if (!dateOnly && !dateTime) return false;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return false;

  if (dateOnly) {
    return date.toISOString().slice(0, 10) === value;
  }

  return true;
}, "Enter a valid date or ISO 8601 date-time.");

function isDateRangeValid(data) {
  return new Date(data.endDate).getTime() >= new Date(data.startDate).getTime();
}

/**
 * Validates course creation from an existing trainer assignment.
 *
 * The backend derives organization, trainer, trainer profile and
 * requirement references from the assignment. They must not be sent
 * as client-controlled ownership fields.
 */
export const createCourseSchema = z
  .object({
    trainerAssignmentId: objectIdSchema,
    title: z
      .string()
      .trim()
      .min(3, "Course title must contain at least 3 characters.")
      .max(200, "Course title cannot exceed 200 characters."),
    description: z
      .string()
      .trim()
      .max(3000, "Description cannot exceed 3000 characters.")
      .optional(),
    startDate: dateSchema,
    endDate: dateSchema,
    category: z.string().trim().max(100).optional(),
    objectives: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
    learningOutcomes: z
      .array(z.string().trim().min(1).max(500))
      .max(20)
      .optional()
  })
  .strict()
  .refine(isDateRangeValid, {
    message: "End date cannot be earlier than start date.",
    path: ["endDate"]
  });

/**
 * Validates editable draft-course fields.
 *
 * Assignment references, organization ownership and status are excluded.
 */
export const updateCourseSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(3000).optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    category: z.string().trim().max(100).optional(),
    objectives: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
    learningOutcomes: z
      .array(z.string().trim().min(1).max(500))
      .max(20)
      .optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one course field must be provided."
  })
  .refine(
    (data) => !data.startDate || !data.endDate || isDateRangeValid(data),
    {
      message: "End date cannot be earlier than start date.",
      path: ["endDate"]
    }
  );

/**
 * Validates lifecycle transition requests.
 */
export const updateCourseStatusSchema = z
  .object({
    status: z.enum([
      "published",
      "ongoing",
      "completed",
      "cancelled",
      "archived"
    ])
  })
  .strict();

/** Validates the course-list query supported by GET /courses. */
export const courseListFiltersSchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    category: z.string().trim().max(100).optional(),
    status: z.enum(courseStatuses).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(COURSE_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

/** Validates the organization-scoped course route parameter. */
export const courseIdParamsSchema = z
  .object({
    id: objectIdSchema
  })
  .strict();
