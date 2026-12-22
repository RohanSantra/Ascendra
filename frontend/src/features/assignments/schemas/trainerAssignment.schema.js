import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "A valid ID is required.");

export const trainerAssignmentIdParamsSchema = z
  .object({
    assignmentId: objectIdSchema
  })
  .strict();

export const trainerAssignmentRequirementParamsSchema = z
  .object({
    requirementId: objectIdSchema
  })
  .strict();

export const trainerAssignmentListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z
      .enum(["assigned", "in_progress", "completed", "cancelled"])
      .optional(),
    search: z.string().trim().max(120).optional(),
    requirementId: objectIdSchema.optional()
  })
  .strict();

const assignmentDateSchema = z
  .string()
  .min(1, "A date is required.")
  .refine((value) => !Number.isNaN(new Date(value).getTime()), {
    message: "Provide a valid date."
  });

/**
 * Validates assignment creation data.
 * The organization and assigning administrator are always resolved by
 * the backend from the authenticated request context.
 */
export const createTrainerAssignmentSchema = z
  .object({
    matchRunId: objectIdSchema,
    trainerProfileId: objectIdSchema,
    startDate: assignmentDateSchema,
    endDate: assignmentDateSchema
  })
  .strict()
  .refine((value) => new Date(value.endDate) >= new Date(value.startDate), {
    message: "End date cannot be earlier than start date.",
    path: ["endDate"]
  });

/**
 * Validates the optional cancellation reason accepted by the backend.
 */
export const cancelTrainerAssignmentSchema = z
  .object({
    cancellationReason: z.string().trim().max(1000).nullable().optional()
  })
  .strict();
