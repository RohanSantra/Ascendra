import { z } from "zod";

/** Lifecycle states maintained by the learning-progress backend. */
export const LEARNING_PROGRESS_STATUSES = [
  "not_started",
  "in_progress",
  "completed"
];

/** States that trainees are allowed to submit as updates. */
export const LEARNING_PROGRESS_UPDATE_STATUSES = ["in_progress", "completed"];

/** Backend-supported progress-list sorting fields. */
export const LEARNING_PROGRESS_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "startedAt",
  "lastAccessedAt",
  "completedAt"
];

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid identifier.");

/** Route parameters for material-level progress operations. */
export const materialLearningProgressParamsSchema = z
  .object({
    courseId: objectIdSchema,
    materialId: objectIdSchema
  })
  .strict();

/** Route parameters for course-level progress operations. */
export const courseLearningProgressParamsSchema = z
  .object({
    courseId: objectIdSchema
  })
  .strict();

/**
 * Validates a material-level progress update.
 *
 * not_started is deliberately excluded because the backend
 * creates that state automatically.
 */
export const updateLearningProgressSchema = z
  .object({
    status: z.enum(LEARNING_PROGRESS_UPDATE_STATUSES),
    positionSeconds: z.number().finite().min(0).max(86400).optional(),
    playbackRevision: z.number().int().min(0).optional()
  })
  .strict();

/** Validates progress-list filters and pagination. */
export const learningProgressFiltersSchema = z
  .object({
    traineeId: objectIdSchema.optional(),
    status: z.enum(LEARNING_PROGRESS_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(LEARNING_PROGRESS_SORT_FIELDS).default("updatedAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();
