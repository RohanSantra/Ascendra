import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/apiError.js";
import { queryClient, shouldRetryQuery } from "@/lib/query/queryClient.js";

describe("query retry policy", () => {
  it("does not repeat permanent HTTP errors, including analytics validation failures", () => {
    for (const status of [400, 401, 403, 404, 409, 422]) {
      expect(shouldRetryQuery(0, new ApiError({ status }))).toBe(false);
      expect(shouldRetryQuery(0, { response: { status } })).toBe(false);
    }
    expect(queryClient.getDefaultOptions().queries.retry).toBe(
      shouldRetryQuery
    );
  });

  it("allows two retries for interrupted requests, then stops", () => {
    const error = new ApiError({ status: 0, cause: { code: "ERR_NETWORK" } });
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(true);
    expect(shouldRetryQuery(2, error)).toBe(false);
  });

  it("does not retry cancellation", () => {
    expect(
      shouldRetryQuery(0, new ApiError({ cause: { code: "ERR_CANCELED" } }))
    ).toBe(false);
    expect(shouldRetryQuery(0, { name: "AbortError" })).toBe(false);
  });

  it("keeps one retry for temporary HTTP failures", () => {
    for (const status of [408, 429, 500, 502, 503]) {
      expect(shouldRetryQuery(0, new ApiError({ status }))).toBe(true);
      expect(shouldRetryQuery(1, new ApiError({ status }))).toBe(false);
    }
  });

  it("recovers a query after two network interruptions", async () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          retry: shouldRetryQuery,
          retryDelay: 0,
          gcTime: 0
        }
      }
    });
    const error = new ApiError({ status: 0, cause: { code: "ERR_NETWORK" } });
    const queryFn = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error)
      .mockResolvedValue({ activity: [] });
    try {
      await expect(
        client.fetchQuery({ queryKey: ["activity"], queryFn })
      ).resolves.toEqual({ activity: [] });
      expect(queryFn).toHaveBeenCalledTimes(3);
    } finally {
      client.clear();
    }
  });

  it("sends a rejected analytics query only once", async () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          retry: shouldRetryQuery,
          retryDelay: 0,
          gcTime: 0
        }
      }
    });
    const error = new ApiError({ status: 422, code: "VALIDATION_ERROR" });
    const queryFn = vi.fn().mockRejectedValue(error);
    try {
      await expect(
        client.fetchQuery({ queryKey: ["learning-overview"], queryFn })
      ).rejects.toBe(error);
      expect(queryFn).toHaveBeenCalledTimes(1);
    } finally {
      client.clear();
    }
  });
});
