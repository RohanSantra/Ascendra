import { z } from "zod";

/**
 * Defines the lifecycle states exposed by the training requirement API.
 *
 * Matched and assigned are workflow-controlled states. The form only
 * permits draft, ready and cancelled to be submitted manually.
 */
export const requirementStatuses = [
  "draft",
  "ready",
  "matched",
  "assigned",
  "cancelled",
  "archived"
];

export const requirementStatusLabels = {
  draft: "Draft",
  ready: "Ready for matching",
  matched: "Matched",
  assigned: "Assigned",
  cancelled: "Cancelled",
  archived: "Archived"
};

const requirementStatusSchema = z.enum(requirementStatuses);

export const trainingRequirementIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "A valid ID is required.");

export const trainingRequirementsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: requirementStatusSchema.optional(),
    search: z.string().trim().min(1).max(200).optional()
  })
  .strict();

/**
 * Validates an individual competency criterion.
 */
const requiredCompetencySchema = z.object({
  competency: z.string().trim().min(1, "Select a competency."),
  minLevel: z.coerce.number().int().min(1).max(4).default(1),
  weight: z.coerce.number().min(0).default(1),
  mustHave: z.boolean().default(false)
});

/**
 * Validates an individual skill criterion.
 */
const requiredSkillSchema = z.object({
  skill: z.string().trim().min(1, "Select a skill."),
  mustHave: z.boolean().default(false)
});

/**
 * Validates certification requirements.
 */
const requiredCertificationSchema = z.object({
  name: z.string().trim().min(2).max(200),
  mustHave: z.boolean().default(false)
});

/**
 * Shared validation for creating and updating requirements.
 *
 * Object IDs are validated by the backend as MongoDB ObjectIds.
 * The client checks only that a reference has been selected.
 */
const requirementFieldsSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(3000).optional().default(""),
  competencies: z.array(requiredCompetencySchema).max(100).default([]),
  requiredSkills: z.array(requiredSkillSchema).max(100).default([]),
  qualificationKeywords: z
    .array(z.string().trim().min(2).max(200))
    .max(50)
    .default([]),
  qualificationMustHave: z.boolean().default(false),
  requiredCertifications: z
    .array(requiredCertificationSchema)
    .max(50)
    .default([]),
  minimumExperienceYears: z.coerce.number().min(0).max(70).default(0),
  minimumTeachingYears: z.coerce.number().min(0).max(70).default(0)
});

/**
 * Ensures a requirement contains at least one meaningful trainer criterion.
 *
 * A non-zero experience threshold is considered a valid criterion.
 */
function hasAtLeastOneCriterion(data) {
  return (
    data.competencies.length > 0 ||
    data.requiredSkills.length > 0 ||
    data.qualificationKeywords.length > 0 ||
    data.requiredCertifications.length > 0 ||
    data.minimumExperienceYears > 0 ||
    data.minimumTeachingYears > 0
  );
}

/**
 * Validates a new requirement.
 *
 * The initial lifecycle state defaults to draft. The backend still
 * validates all submitted references and lifecycle transitions.
 */
export const createTrainingRequirementSchema = requirementFieldsSchema
  .extend({
    status: z.enum(["draft", "ready", "cancelled"]).default("draft")
  })
  .refine(hasAtLeastOneCriterion, {
    message: "Add at least one trainer requirement before saving.",
    path: ["competencies"]
  });

/**
 * Validates an update payload. The backend accepts any non-empty subset
 * of editable fields and checks the resulting requirement against its
 * existing values, so patches do not need to repeat the title or criteria.
 */
export const updateTrainingRequirementSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(3000).optional(),
    competencies: z.array(requiredCompetencySchema).max(100).optional(),
    requiredSkills: z.array(requiredSkillSchema).max(100).optional(),
    qualificationKeywords: z
      .array(z.string().trim().min(2).max(200))
      .max(50)
      .optional(),
    qualificationMustHave: z.boolean().optional(),
    requiredCertifications: z
      .array(requiredCertificationSchema)
      .max(50)
      .optional(),
    minimumExperienceYears: z.coerce.number().min(0).max(70).optional(),
    minimumTeachingYears: z.coerce.number().min(0).max(70).optional(),
    status: z.enum(["draft", "ready", "cancelled"]).optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided."
  });

/**
 * Converts a form state into the API payload.
 *
 * Empty optional text is omitted where appropriate. Numeric values and
 * boolean flags are preserved so that intentional zero/false values
 * are not lost.
 */
export function normalizeRequirementPayload(values) {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    competencies: values.competencies.map((item) => ({
      competency: item.competency,
      minLevel: Number(item.minLevel),
      weight: Number(item.weight),
      mustHave: Boolean(item.mustHave)
    })),
    requiredSkills: values.requiredSkills.map((item) => ({
      skill: item.skill,
      mustHave: Boolean(item.mustHave)
    })),
    qualificationKeywords: values.qualificationKeywords
      .map((keyword) => keyword.trim())
      .filter(Boolean),
    qualificationMustHave: Boolean(values.qualificationMustHave),
    requiredCertifications: values.requiredCertifications.map((item) => ({
      name: item.name.trim(),
      mustHave: Boolean(item.mustHave)
    })),
    minimumExperienceYears: Number(values.minimumExperienceYears),
    minimumTeachingYears: Number(values.minimumTeachingYears),
    status: values.status
  };
}

/**
 * Provides a predictable initial form state for new requirements.
 */
export function createEmptyRequirement() {
  return {
    title: "",
    description: "",
    competencies: [],
    requiredSkills: [],
    qualificationKeywords: [],
    qualificationMustHave: false,
    requiredCertifications: [],
    minimumExperienceYears: 0,
    minimumTeachingYears: 0,
    status: "draft"
  };
}

/**
 * Converts an API requirement into editable form state.
 */
export function toRequirementFormValues(requirement) {
  return {
    title: requirement.title ?? "",
    description: requirement.description ?? "",
    competencies: (requirement.competencies ?? []).map((item) => ({
      competency:
        typeof item.competency === "string"
          ? item.competency
          : (item.competency?.id ?? item.competency?._id ?? ""),
      minLevel: Number(item.minLevel ?? 1),
      weight: Number(item.weight ?? 1),
      mustHave: Boolean(item.mustHave)
    })),
    requiredSkills: (requirement.requiredSkills ?? []).map((item) => ({
      skill:
        typeof item.skill === "string"
          ? item.skill
          : (item.skill?.id ?? item.skill?._id ?? ""),
      mustHave: Boolean(item.mustHave)
    })),
    qualificationKeywords: [...(requirement.qualificationKeywords ?? [])],
    qualificationMustHave: Boolean(requirement.qualificationMustHave),
    requiredCertifications: (requirement.requiredCertifications ?? []).map(
      (item) => ({
        name: item.name ?? "",
        mustHave: Boolean(item.mustHave)
      })
    ),
    minimumExperienceYears: Number(requirement.minimumExperienceYears ?? 0),
    minimumTeachingYears: Number(requirement.minimumTeachingYears ?? 0),
    status: requirement.status ?? "draft"
  };
}
