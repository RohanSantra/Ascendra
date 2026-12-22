import { z } from "zod";

/**
 * Frontend validation aligned with the backend assessment request schemas.
 * The backend remains authoritative for all validation and authorization.
 */

const optionSchema = z
  .object({
    optionId: z.string().trim().min(1).max(64),
    text: z.string().trim().min(1).max(1000)
  })
  .strict();

export const questionSchema = z
  .object({
    questionId: z.string().trim().min(1).max(64),
    questionText: z.string().trim().min(1).max(3000),
    options: z
      .array(optionSchema)
      .min(2, "Add at least two options.")
      .max(10, "A question cannot have more than ten options."),
    correctOptionId: z.string().trim().min(1).max(64),
    marks: z.number().finite().min(0.01).default(1),
    explanation: z.string().trim().max(2000).optional().default("")
  })
  .strict()
  .superRefine((question, context) => {
    const optionIds = question.options.map((option) => option.optionId);

    if (new Set(optionIds).size !== optionIds.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "Option identifiers must be unique."
      });
    }

    if (!optionIds.includes(question.correctOptionId)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["correctOptionId"],
        message: "Select a correct option from the available options."
      });
    }
  });

const questionsSchema = z
  .array(questionSchema)
  .min(1, "Add at least one question.")
  .max(200, "An assessment cannot contain more than 200 questions.")
  .superRefine((questions, context) => {
    const questionIds = questions.map((question) => question.questionId);

    if (new Set(questionIds).size !== questionIds.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Question identifiers must be unique."
      });
    }
  });

/** Schema for creating a new draft assessment. */
export const createAssessmentSchema = z
  .object({
    kind: z
      .enum(["course", "subject", "module", "lesson", "final", "questionnaire"])
      .optional(),
    subject: z.string().trim().max(200).optional(),
    opensAt: z.string().datetime({ offset: true }).nullable().optional(),
    closesAt: z.string().datetime({ offset: true }).nullable().optional(),

    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).optional().default(""),
    questions: questionsSchema,
    passingPercentage: z.number().finite().min(0).max(100).default(40),
    durationMinutes: z.number().int().min(1).max(600),
    maxAttempts: z.number().int().min(1).max(100).default(1)
  })
  .strict();

/** Schema for editing an existing draft assessment. */
export const updateAssessmentSchema = z
  .object({
    expectedRevision: z.number().int().min(0).optional(),
    kind: z
      .enum(["course", "subject", "module", "lesson", "final", "questionnaire"])
      .optional(),
    subject: z.string().trim().max(200).optional(),
    opensAt: z.string().datetime({ offset: true }).nullable().optional(),
    closesAt: z.string().datetime({ offset: true }).nullable().optional(),

    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    questions: questionsSchema.optional(),
    passingPercentage: z.number().finite().min(0).max(100).optional(),
    durationMinutes: z.number().int().min(1).max(600).optional(),
    maxAttempts: z.number().int().min(1).max(100).optional()
  })
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== "expectedRevision"),
    {
      message: "Change at least one assessment field."
    }
  );

/** Validates filters accepted by GET /courses/:courseId/assessments. */
export const assessmentFiltersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(["draft", "published", "archived"]).optional(),
    sortBy: z
      .enum(["title", "createdAt", "updatedAt", "publishedAt", "version"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

/** Validates identifiers accepted by the assessment endpoints. */
export const assessmentObjectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid MongoDB ObjectId.");

/** Supported assessment lifecycle states. */
export const ASSESSMENT_STATUSES = Object.freeze([
  "draft",
  "published",
  "archived"
]);

/** Supported assessment listing sort fields. */
export const ASSESSMENT_SORT_FIELDS = Object.freeze([
  "title",
  "createdAt",
  "updatedAt",
  "publishedAt",
  "version"
]);

const assessmentOptionRecordSchema = z
  .object({
    optionId: z.string(),
    text: z.string()
  })
  .passthrough();

const assessmentQuestionRecordSchema = z
  .object({
    questionId: z.string(),
    questionText: z.string(),
    options: z.array(assessmentOptionRecordSchema),
    correctOptionId: z.string().optional(),
    marks: z.number(),
    explanation: z.string().optional()
  })
  .passthrough();

/** Validates the assessment DTO while allowing trainee-safe or trainer DTOs. */
export const assessmentRecordSchema = z
  .object({
    id: z.string(),
    _id: z.string().optional(),
    title: z.string(),
    description: z.string().optional(),
    questions: z.array(assessmentQuestionRecordSchema),
    totalMarks: z.number(),
    passingPercentage: z.number(),
    durationMinutes: z.number(),
    maxAttempts: z.number(),
    assessmentKey: z.unknown().optional(),
    course: z.unknown().optional(),
    org: z.unknown().optional(),
    version: z.number(),
    status: z.enum(ASSESSMENT_STATUSES),
    createdBy: z.unknown().optional(),
    publishedAt: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional()
  })
  .passthrough();
