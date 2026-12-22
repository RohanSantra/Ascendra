import { apiClient } from "@/lib/api/apiClient.js";

import {
  assessmentAttemptFiltersSchema,
  assessmentAttemptObjectIdSchema,
  assessmentAttemptRecordSchema,
  saveAssessmentAnswersSchema
} from "@/features/assessmentAttempts/schemas/assessmentAttempt.schema.js";

/**
 * Normalizes attempt identifiers while retaining backend-provided fields.
 *
 * The backend controls which attempt fields are visible to each role.
 * In particular, trainee responses must not expose the answer-key snapshot.
 */
function normalizeAttempt(attempt) {
  if (!attempt || typeof attempt !== "object") {
    throw new Error("The assessment attempt response was invalid.");
  }

  const safeAttempt = { ...attempt };
  if (safeAttempt.status !== "evaluated") delete safeAttempt.review;

  if (safeAttempt.assessmentSnapshot?.questions) {
    safeAttempt.assessmentSnapshot = {
      ...safeAttempt.assessmentSnapshot,
      questions: safeAttempt.assessmentSnapshot.questions.map((question) => {
        const safeQuestion = { ...question };
        delete safeQuestion.correctOptionId;
        delete safeQuestion.explanation;
        return safeQuestion;
      })
    };
  }

  return assessmentAttemptRecordSchema.parse({
    ...safeAttempt,
    id: attempt.id ?? attempt._id
  });
}

/** Starts or resumes the authenticated trainee's assessment attempt. */
export async function startAssessmentAttempt({ organizationId, assessmentId }) {
  const id = assessmentAttemptObjectIdSchema.parse(assessmentId);
  const response = await apiClient.post(
    `/assessments/${id}/attempts`,
    {},
    { organizationId }
  );

  return normalizeAttempt(response.data?.data);
}

/** Retrieves one assessment attempt. */
export async function getAssessmentAttempt({ organizationId, attemptId }) {
  const id = assessmentAttemptObjectIdSchema.parse(attemptId);
  const response = await apiClient.get(`/assessment-attempts/${id}`, {
    organizationId
  });

  return normalizeAttempt(response.data?.data);
}

/**
 * Saves or replaces answer records for an active attempt.
 * The backend validates question and option IDs against its stored snapshot.
 */
export async function saveAssessmentAnswers({
  organizationId,
  attemptId,
  answers,
  expectedRevision
}) {
  const id = assessmentAttemptObjectIdSchema.parse(attemptId);
  const body = saveAssessmentAnswersSchema.parse({ answers, expectedRevision });
  const response = await apiClient.patch(
    `/assessment-attempts/${id}/answers`,
    body,
    { organizationId }
  );

  return normalizeAttempt(response.data?.data);
}

/**
 * Submits an attempt for server-side evaluation.
 * No score or percentage is sent by the client.
 */
export async function submitAssessmentAttempt({ organizationId, attemptId }) {
  const id = assessmentAttemptObjectIdSchema.parse(attemptId);
  const response = await apiClient.post(
    `/assessment-attempts/${id}/submit`,
    {},
    { organizationId }
  );

  return normalizeAttempt(response.data?.data);
}

/** Retrieves paginated assessment attempt history. */
export async function getAssessmentAttempts({
  organizationId,
  assessmentId,
  courseId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "createdAt",
  sortOrder = "desc"
}) {
  const query = assessmentAttemptFiltersSchema.parse({
    assessmentId,
    courseId,
    traineeId,
    status,
    page,
    limit,
    sortBy,
    sortOrder
  });
  const response = await apiClient.get("/assessment-attempts", {
    organizationId,
    params: {
      assessmentId: query.assessmentId,
      courseId: query.courseId,
      traineeId: query.traineeId,
      status: query.status,
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder
    }
  });

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The assessment attempts response was invalid.");
  }

  const meta = response.data?.meta;

  return {
    items: items.map(normalizeAttempt),
    pagination: meta?.pagination ?? meta ?? null
  };
}
