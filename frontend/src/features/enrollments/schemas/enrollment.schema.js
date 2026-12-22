import { z } from "zod";

/**
 * Lifecycle states supported by the backend enrollment model.
 * Keep this list aligned with the backend enum.
 */
export const ENROLLMENT_STATUSES = [
  "enrolled",
  "in_progress",
  "completed",
  "withdrawn",
  "cancelled"
];

/**
 * Statuses that the backend accepts as transition targets.
 * The service still decides whether a transition is valid from
 * the enrollment's current state and the requester's role.
 */
export const ENROLLMENT_TRANSITION_STATUSES = [
  "in_progress",
  "completed",
  "withdrawn",
  "cancelled"
];

export const ENROLLMENT_SORT_FIELDS = [
  "enrolledAt",
  "createdAt",
  "updatedAt",
  "startedAt",
  "completedAt"
];

/**
 * Validates an optional trainee identifier supplied by an
 * organisation administrator when creating an enrollment.
 *
 * Trainees must not send traineeId; the backend derives their
 * identity from the authenticated session.
 */
const traineeIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid trainee ID");

/** Validates the course identifier in enrollment creation routes. */
export const courseEnrollmentParamsSchema = z
  .object({
    courseId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid course ID")
  })
  .strict();

/** Validates enrollment identifier routes. */
export const enrollmentIdParamsSchema = z
  .object({
    enrollmentId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid enrollment ID")
  })
  .strict();

/** Validates the payload for creating a course enrollment. */
export const createEnrollmentSchema = z
  .object({
    traineeId: traineeIdSchema.optional()
  })
  .strict();

/** Administrator enrollment creation requires an explicit trainee ID. */
export const adminCreateEnrollmentSchema = z
  .object({
    traineeId: traineeIdSchema
  })
  .strict();

/**
 * Validates enrollment lifecycle status updates.
 * Transition permissions and current-state checks remain server-side.
 */
export const updateEnrollmentStatusSchema = z
  .object({
    status: z.enum(ENROLLMENT_TRANSITION_STATUSES)
  })
  .strict();

/** Validates supported enrollment-list filters. */
export const enrollmentFiltersSchema = z
  .object({
    courseId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    traineeId: traineeIdSchema.optional(),
    status: z.enum(ENROLLMENT_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(ENROLLMENT_SORT_FIELDS).default("enrolledAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();
