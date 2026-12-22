import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "A valid ID is required.");

export const executeTrainerMatchingSchema = z
  .object({
    requirementId: objectIdSchema
  })
  .strict();

export const matchingHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .strict();

export const matchingRunDetailsSchema = z
  .object({
    matchRunId: objectIdSchema
  })
  .strict();
