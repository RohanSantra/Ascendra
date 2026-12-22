import { describe, expect, it, vi, beforeEach } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  updateCourse,
  createCourse
} from "@/features/courses/api/courses.api.js";
vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: { patch: vi.fn(), post: vi.fn() }
}));
const courseId = "111111111111111111111111",
  organizationId = "222222222222222222222222";
beforeEach(() => vi.clearAllMocks());
describe("course authoring API", () => {
  it("sends supported overview metadata without losing objectives or outcomes", async () => {
    const payload = {
      category: "Engineering",
      objectives: ["Practice safely"],
      learningOutcomes: ["Explain the procedure"]
    };
    apiClient.patch.mockResolvedValue({
      data: { data: { _id: courseId, ...payload } }
    });
    const result = await updateCourse({ organizationId, courseId, payload });
    expect(apiClient.patch).toHaveBeenCalledWith(
      `/courses/${courseId}`,
      payload,
      { organizationId }
    );
    expect(result).toEqual(
      expect.objectContaining({ id: courseId, ...payload })
    );
  });
  it("creates from an assignment and prevents client-supplied ownership fields", async () => {
    const payload = {
      trainerAssignmentId: courseId,
      title: "Safety training",
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      category: "Safety"
    };
    apiClient.post.mockResolvedValue({
      data: { data: { _id: courseId, ...payload } }
    });
    await createCourse({ organizationId, payload });
    expect(apiClient.post).toHaveBeenCalledWith("/courses", payload, {
      organizationId
    });
    await expect(
      createCourse({
        organizationId,
        payload: { ...payload, trainer: courseId }
      })
    ).rejects.toThrow();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
  });
  it("rejects metadata beyond backend limits before making an HTTP request", async () => {
    await expect(
      updateCourse({
        organizationId,
        courseId,
        payload: { objectives: Array(21).fill("Objective") }
      })
    ).rejects.toThrow();
    await expect(
      updateCourse({
        organizationId,
        courseId,
        payload: { learningOutcomes: [""] }
      })
    ).rejects.toThrow();
    expect(apiClient.patch).not.toHaveBeenCalled();
  });
});
