import { z } from "zod";

/**
 * Validates trainee answer payloads.
 *
 * Correct answers and scores are intentionally absent from this schema:
 * the backend owns evaluation and never accepts client-calculated scores.
 */
const answerSchema = z
  .object({
    questionId: z.string().trim().min(1).max(64),
    selectedOptionId: z.string().trim().min(1).max(64).nullable()
  })
  .strict();

/** Validates an answer-saving request. */
export const saveAssessmentAnswersSchema = z
  .object({
    expectedRevision: z.number().int().min(0).optional(),
    answers: z
      .array(answerSchema)
      .min(1)
      .max(200)
      .superRefine((answers, context) => {
        const questionIds = answers.map((answer) => answer.questionId);

        if (new Set(questionIds).size !== questionIds.length) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: "A question can only have one answer."
          });
        }
      })
  })
  .strict();

/** Supported attempt lifecycle states returned by the backend. */
export const ASSESSMENT_ATTEMPT_STATUSES = Object.freeze([
  "in_progress",
  "submitted",
  "evaluated",
  "expired"
]);

/** Supported attempt-history sort fields. */
export const ASSESSMENT_ATTEMPT_SORT_FIELDS = Object.freeze([
  "createdAt",
  "updatedAt",
  "startedAt",
  "submittedAt",
  "evaluatedAt",
  "attemptNumber",
  "percentage",
  "score"
]);

/** Validates filters accepted by GET /assessment-attempts. */
export const assessmentAttemptFiltersSchema = z
  .object({
    assessmentId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    courseId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    traineeId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    status: z.enum(ASSESSMENT_ATTEMPT_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(ASSESSMENT_ATTEMPT_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

/** Validates assessment attempt route identifiers. */
export const assessmentAttemptObjectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i);

const snapshotQuestionSchema = z.object({
  questionId: z.string(),
  questionText: z.string(),
  options: z.array(
    z.object({
      optionId: z.string(),
      text: z.string()
    })
  ),
  marks: z.number(),
  explanation: z.string().optional()
});

const assessmentSnapshotSchema = z.object({
  title: z.string(),
  description: z.string().nullable().optional(),
  questions: z.array(snapshotQuestionSchema),
  totalMarks: z.number(),
  passingPercentage: z.number(),
  durationMinutes: z.number()
});

/** Validates the attempt DTO and intentionally excludes answer-key fields. */
export const assessmentAttemptRecordSchema = z
  .object({
    id: z.string(),
    _id: z.string().optional(),
    org: z.unknown().optional(),
    assessment: z.unknown().optional(),
    course: z.unknown().optional(),
    trainee: z.unknown().optional(),
    attemptNumber: z.number(),
    assessmentVersion: z.number(),
    answerRevision: z.number().int().min(0).default(0),
    assessmentSnapshot: assessmentSnapshotSchema.optional(),
    review: z
      .object({
        available: z.boolean(),
        questions: z.array(
          z.object({
            questionId: z.string(),
            correctOptionText: z.string().nullable(),
            selectedOptionId: z.string().nullable(),
            isCorrect: z.boolean().nullable(),
            marksAwarded: z.number().nullable(),
            maxMarks: z.number(),
            explanation: z.string()
          })
        )
      })
      .optional(),
    answers: z
      .array(
        z.object({
          questionId: z.string(),
          selectedOptionId: z.string().nullable()
        })
      )
      .optional(),
    score: z.number().nullable().optional(),
    totalMarks: z.number(),
    percentage: z.number().nullable().optional(),
    status: z.enum(ASSESSMENT_ATTEMPT_STATUSES),
    startedAt: z.string().optional(),
    expiresAt: z.string().optional(),
    submittedAt: z.string().nullable().optional(),
    evaluatedAt: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional()
  })
  .passthrough();
