import { z } from "zod";

/** Validates the reason required by trainer rejection and suspension. */
export const trainerApprovalReasonSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, "Enter a reason of at least 3 characters.")
      .max(1000, "The reason cannot exceed 1,000 characters.")
  })
  .strict();

export const trainerApprovalRejectionSchema = trainerApprovalReasonSchema;
export const trainerApprovalSuspensionSchema = trainerApprovalReasonSchema;

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const trainerApprovalProfileIdSchema = objectIdSchema;
const dateTimeSchema = z.string().datetime();
const nullableDateTimeSchema = dateTimeSchema.nullable();

export const trainerApprovalListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .strict();

const approvalProfileBaseSchema = z.object({
  id: objectIdSchema,
  orgId: objectIdSchema,
  userId: objectIdSchema.nullable(),
  professionalDetails: z.object({
    headline: z.string().nullable().optional(),
    bio: z.string().nullable().optional(),
    specialization: z.string().nullable().optional(),
    currentDesignation: z.string().nullable().optional()
  }),
  approval: z.object({
    status: z.enum(["pending", "approved", "rejected", "suspended"]),
    reviewedBy: objectIdSchema.nullable(),
    reviewedAt: nullableDateTimeSchema,
    suspendedBy: objectIdSchema.nullable(),
    rejectionReason: z.string().nullable(),
    suspendedAt: nullableDateTimeSchema,
    suspensionReason: z.string().nullable()
  }),
  evidenceStats: z.object({
    total: z.number().int().nonnegative(),
    verified: z.number().int().nonnegative(),
    verifiedRatio: z.number().min(0).max(1),
    latestEvidenceAt: nullableDateTimeSchema
  }),
  experience: z.object({
    industryYears: z.number().nonnegative(),
    teachingYears: z.number().nonnegative()
  }),
  completion: z.object({
    percentage: z.number().min(0).max(100),
    profileCompletedAt: nullableDateTimeSchema
  }),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
});

/** DTO returned after an administrator approves, rejects, or suspends a trainer. */
export const trainerApprovalProfileResponseSchema = approvalProfileBaseSchema;

/** A pending approval row includes the populated user summary. */
export const pendingTrainerApprovalResponseSchema =
  approvalProfileBaseSchema.extend({
    user: z
      .object({
        id: objectIdSchema,
        firstName: z.string(),
        lastName: z.string(),
        email: z.string(),
        phone: z.string().nullable()
      })
      .nullable()
  });

export const trainerApprovalPaginationSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative()
});

export const pendingTrainerApprovalsResultSchema = z.object({
  items: z.array(pendingTrainerApprovalResponseSchema),
  pagination: trainerApprovalPaginationSchema
});
