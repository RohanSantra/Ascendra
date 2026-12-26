import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { completeAndCertify } from "@/features/courses/api/curriculum.api.js";
import { useCompleteCourse } from "@/features/courses/hooks/useCurriculum.js";

vi.mock("@/features/courses/api/curriculum.api.js", () => ({
  getCurriculum: vi.fn(),
  getCompletion: vi.fn(),
  writeCurriculum: vi.fn(),
  completeAndCertify: vi.fn()
}));

afterEach(cleanup);

describe("useCompleteCourse", () => {
  it("refreshes completion-dependent views if certificate issuance fails after course completion", async () => {
    const organizationId = "org-1";
    const courseId = "course-1";
    const queryKeys = [
      ["enrollments", organizationId],
      ["certificates", organizationId],
      ["learning-home", organizationId],
      ["course-completion", organizationId],
      ["feedback", organizationId]
    ];
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false }
      }
    });
    queryKeys.forEach((key) => client.setQueryData(key, { stale: false }));
    completeAndCertify.mockRejectedValueOnce(
      new Error("Certificate issuance failed.")
    );
    const wrapper = ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => useCompleteCourse(organizationId, courseId),
      { wrapper }
    );

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow(
        "Certificate issuance failed."
      );
    });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(completeAndCertify).toHaveBeenCalledWith({
      organizationId,
      courseId
    });
    queryKeys.forEach((key) => {
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    });
    client.clear();
  });
});
