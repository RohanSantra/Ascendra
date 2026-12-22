import { z } from "zod";

const matchingWeightsSchema = z
  .object({
    competency: z.number().finite().min(0).optional(),
    skills: z.number().finite().min(0).optional(),
    qualification: z.number().finite().min(0).optional(),
    experience: z.number().finite().min(0).optional(),
    teaching: z.number().finite().min(0).optional(),
    certification: z.number().finite().min(0).optional()
  })
  .strict()
  .refine(
    (weights) => {
      const values = Object.values(weights);

      return values.length < 6 || values.some((weight) => weight > 0);
    },
    { message: "At least one matching factor must have a positive weight." }
  );

const matchingThresholdsSchema = z
  .object({
    strong: z.number().finite().min(0).max(1).optional(),
    partial: z.number().finite().min(0).max(1).optional()
  })
  .strict()
  .refine(
    (thresholds) =>
      thresholds.strong === undefined ||
      thresholds.partial === undefined ||
      thresholds.strong > thresholds.partial,
    {
      message:
        "The strong threshold must be greater than the partial threshold."
    }
  );

const matchingEvidenceRulesSchema = z
  .object({
    qualificationBasePoints: z.number().finite().min(0).optional(),
    certificationBasePoints: z.number().finite().min(0).optional(),
    experiencePointsPerYear: z.number().finite().min(0).optional(),
    experiencePointsCap: z.number().finite().min(0).optional(),
    teachingPointsPerYear: z.number().finite().min(0).optional(),
    teachingPointsCap: z.number().finite().min(0).optional(),
    assessmentScoreDivisor: z.number().finite().gt(0).optional(),
    assessmentPointsCap: z.number().finite().min(0).optional(),
    halfLifeYears: z.number().finite().gt(0).optional(),
    diminishingReturnFactor: z.number().finite().min(0).max(1).optional(),
    verifiedTrust: z.number().finite().min(0).max(1).optional(),
    selfReportedTrust: z.number().finite().min(0).max(1).optional()
  })
  .strict();

const proficiencyLevelsSchema = z
  .object({
    beginner: z.number().finite().min(0).optional(),
    intermediate: z.number().finite().min(0).optional(),
    advanced: z.number().finite().min(0).optional(),
    expert: z.number().finite().min(0).optional()
  })
  .strict()
  .refine(
    (levels) => {
      const orderedLevels = [
        levels.beginner,
        levels.intermediate,
        levels.advanced,
        levels.expert
      ];

      if (orderedLevels.some((level) => level === undefined)) {
        return true;
      }

      return orderedLevels.every(
        (level, index) => index === 0 || level > orderedLevels[index - 1]
      );
    },
    { message: "Proficiency thresholds must increase from beginner to expert." }
  );

const tieBreakOrderSchema = z
  .array(z.enum(["verifiedRatio", "recency", "load", "profileCompletedAt"]))
  .max(4)
  .refine((values) => values.length === new Set(values).size, {
    message: "Tie-break criteria must not contain duplicates."
  });

/**
 * Validates partial configuration payloads accepted by the initial and
 * version creation endpoints. The backend applies defaults or inherits
 * omitted values, then validates the completed configuration.
 */
export const matchingConfigPayloadSchema = z
  .object({
    weights: matchingWeightsSchema.optional(),
    thresholds: matchingThresholdsSchema.optional(),
    evidenceRules: matchingEvidenceRulesSchema.optional(),
    proficiencyLevels: proficiencyLevelsSchema.optional(),
    tieBreakOrder: tieBreakOrderSchema.optional(),
    defaultResultLimit: z.number().int().min(1).max(100).optional(),
    algorithmVersion: z.string().trim().min(1).max(50).optional()
  })
  .strict()
  .refine((payload) => Object.keys(payload).length > 0, {
    message: "Provide at least one matching configuration setting."
  });

export const createInitialMatchingConfigSchema = matchingConfigPayloadSchema;
export const createMatchingConfigVersionSchema = matchingConfigPayloadSchema;

export const matchingConfigVersionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .strict();

export const activateMatchingConfigVersionSchema = z
  .object({
    configId: z.string().regex(/^[a-f\d]{24}$/i, "A valid ID is required.")
  })
  .strict();
