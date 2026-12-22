import { z } from "zod";

export const professionalDetailsSchema = z
  .object({
    headline: z.string().trim().max(200).optional(),
    bio: z.string().trim().max(3000).optional(),
    specialization: z.string().trim().max(200).optional(),
    currentDesignation: z.string().trim().max(150).optional()
  })
  .strict()
  .refine(
    (values) => Object.keys(values).length > 0,
    "Provide at least one professional detail."
  );

export const trainerAvailabilitySchema = z
  .object({
    status: z
      .enum(["available", "limited", "unavailable", "on_leave"])
      .optional(),
    maxConcurrentTrainings: z.coerce.number().int().min(1).max(50).optional()
  })
  .strict()
  .refine(
    (values) => Object.keys(values).length > 0,
    "Provide at least one availability preference."
  );

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);
const dateTimeSchema = z.string().datetime();
const nullableDateTimeSchema = dateTimeSchema.nullable();

const professionalDetailsResponseSchema = z.object({
  headline: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
  specialization: z.string().nullable().optional(),
  currentDesignation: z.string().nullable().optional()
});

const approvalResponseSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "suspended"]),
  reviewedAt: nullableDateTimeSchema,
  rejectionReason: z.string().nullable(),
  suspendedAt: nullableDateTimeSchema,
  suspensionReason: z.string().nullable()
});

const competencySummaryResponseSchema = z.object({
  competency: objectIdSchema,
  competencyName: z.string().nullable().optional(),
  points: z.number().nonnegative(),
  level: z.enum(["beginner", "intermediate", "advanced", "expert"]),
  levelNum: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  evidenceCount: z.number().int().nonnegative(),
  verifiedEvidenceCount: z.number().int().nonnegative()
});

const skillSummaryResponseSchema = z.object({
  skill: objectIdSchema,
  skillName: z.string().nullable().optional(),
  verified: z.boolean(),
  evidenceCount: z.number().int().nonnegative()
});

const evidenceStatsResponseSchema = z.object({
  total: z.number().int().nonnegative(),
  verified: z.number().int().nonnegative(),
  verifiedRatio: z.number().min(0).max(1),
  latestEvidenceAt: nullableDateTimeSchema
});

/** Validates the trainer profile DTO returned by GET and PATCH endpoints. */
export const trainerProfileResponseSchema = z.object({
  id: objectIdSchema,
  orgId: objectIdSchema,
  userId: objectIdSchema,
  professionalDetails: professionalDetailsResponseSchema,
  approval: approvalResponseSchema,
  competencySummary: z.array(competencySummaryResponseSchema),
  skills: z.array(skillSummaryResponseSchema),
  evidenceStats: evidenceStatsResponseSchema,
  experience: z.object({
    industryYears: z.number().nonnegative(),
    teachingYears: z.number().nonnegative()
  }),
  availability: z.object({
    status: z.enum(["available", "limited", "unavailable", "on_leave"]),
    activeTrainings: z.number().int().nonnegative(),
    maxConcurrentTrainings: z.number().int().min(1)
  }),
  completion: z.object({
    percentage: z.number().min(0).max(100),
    profileCompletedAt: nullableDateTimeSchema
  }),
  competencyRecomputedAt: nullableDateTimeSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
});
