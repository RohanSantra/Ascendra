import { z } from "zod";

/** Feedback visibility states supported by the backend. */
export const FEEDBACK_STATUSES = ["submitted", "hidden"];

/** Backend-supported feedback sort fields. */
export const FEEDBACK_SORT_FIELDS = ["createdAt", "updatedAt", "rating"];

/** Validates MongoDB ObjectId values used by feedback filters. */
const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid identifier.");

/**
 * Validates trainee course-feedback submission.
 *
 * The backend derives trainee, trainer and enrollment references
 * from the authenticated user and course. They must not be sent
 * by the client.
 */
export const createFeedbackSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional()
  })
  .strict();

/** Validates administrator feedback visibility updates. */
export const updateFeedbackStatusSchema = z
  .object({
    status: z.enum(FEEDBACK_STATUSES)
  })
  .strict();

/** Validates supported feedback-list filters and pagination. */
export const feedbackFiltersSchema = z
  .object({
    courseId: objectIdSchema.optional(),
    trainerId: objectIdSchema.optional(),
    traineeId: objectIdSchema.optional(),
    status: z.enum(FEEDBACK_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(FEEDBACK_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

/** Validates a feedback record identifier. */
export const feedbackIdSchema = objectIdSchema;

/** Validates the feedback DTO returned by the backend. */
export const feedbackRecordSchema = z
  .object({
    id: z.string(),
    _id: z.string().optional(),
    org: z.unknown().optional(),
    course: z.unknown().optional(),
    enrollment: z.unknown().optional(),
    trainee: z.unknown().optional(),
    trainer: z.unknown().optional(),
    category: z.enum(["course", "trainer", "material", "general"]),
    rating: z.number().int().min(1).max(5),
    comment: z.string().nullable().optional(),
    status: z.enum(FEEDBACK_STATUSES),
    statusUpdatedBy: z.unknown().nullable().optional(),
    statusUpdatedAt: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional()
  })
  .passthrough();
