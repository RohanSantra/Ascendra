import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  getAssessmentAttempt,
  saveAssessmentAnswers
} from "@/features/assessmentAttempts/api/assessmentAttempts.api.js";
import { saveAssessmentAnswersSchema } from "@/features/assessmentAttempts/schemas/assessmentAttempt.schema.js";
vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: { get: vi.fn(), patch: vi.fn() }
}));
const attemptId = "111111111111111111111111",
  organizationId = "222222222222222222222222";
const answer = { questionId: "q1", selectedOptionId: "a" };
const record = (overrides = {}) => ({
  _id: attemptId,
  attemptNumber: 1,
  assessmentVersion: 1,
  status: "in_progress",
  totalMarks: 2,
  answerRevision: 1,
  answers: [answer],
  ...overrides
});
beforeEach(() => vi.clearAllMocks());
describe("assessment attempt API contracts", () => {
  it("keeps evaluated review feedback while dropping review fields from active attempts", async () => {
    const review = {
      available: true,
      questions: [
        {
          questionId: "q1",
          correctOptionText: "First",
          selectedOptionId: "b",
          isCorrect: false,
          marksAwarded: 0,
          maxMarks: 2,
          explanation: "First is correct."
        }
      ]
    };
    apiClient.get.mockResolvedValue({
      data: { data: record({ status: "evaluated", review }) }
    });
    expect(
      (await getAssessmentAttempt({ organizationId, attemptId })).review
    ).toEqual(review);
    apiClient.get.mockResolvedValue({ data: { data: record({ review }) } });
    expect(
      (await getAssessmentAttempt({ organizationId, attemptId })).review
    ).toBeUndefined();
  });
  it("sends the acknowledged revision with answer changes and retains the new revision", async () => {
    apiClient.patch.mockResolvedValue({ data: { data: record() } });
    const result = await saveAssessmentAnswers({
      organizationId,
      attemptId,
      answers: [answer],
      expectedRevision: 0
    });
    expect(apiClient.patch).toHaveBeenCalledWith(
      `/assessment-attempts/${attemptId}/answers`,
      { answers: [answer], expectedRevision: 0 },
      { organizationId }
    );
    expect(result.answerRevision).toBe(1);
  });
  it("removes answer keys and explanations defensively from received snapshots", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: record({
          assessmentSnapshot: {
            title: "Protected quiz",
            durationMinutes: 10,
            passingPercentage: 50,
            totalMarks: 2,
            questions: [
              {
                questionId: "q1",
                questionText: "Which option?",
                options: [
                  { optionId: "a", text: "First" },
                  { optionId: "b", text: "Second" }
                ],
                marks: 2,
                correctOptionId: "a",
                explanation: "Private answer explanation"
              }
            ]
          }
        })
      }
    });
    const result = await getAssessmentAttempt({ organizationId, attemptId });
    expect(result.assessmentSnapshot.questions[0]).not.toHaveProperty(
      "correctOptionId"
    );
    expect(result.assessmentSnapshot.questions[0]).not.toHaveProperty(
      "explanation"
    );
  });
  it("keeps legacy attempt responses compatible with revision zero", async () => {
    const legacy = record();
    delete legacy.answerRevision;
    apiClient.get.mockResolvedValue({ data: { data: legacy } });
    expect(
      (await getAssessmentAttempt({ organizationId, attemptId })).answerRevision
    ).toBe(0);
  });
  it("rejects score injection, duplicate answers and invalid revision values", () => {
    expect(
      saveAssessmentAnswersSchema.safeParse({ answers: [answer], score: 100 })
        .success
    ).toBe(false);
    expect(
      saveAssessmentAnswersSchema.safeParse({
        answers: [answer, answer],
        expectedRevision: 0
      }).success
    ).toBe(false);
    expect(
      saveAssessmentAnswersSchema.safeParse({
        answers: [answer],
        expectedRevision: -1
      }).success
    ).toBe(false);
  });
});
