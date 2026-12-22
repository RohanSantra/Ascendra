import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  getNavigationTotal,
  searchWorkspaceRecords
} from "@/features/navigation/api/workspaceSearch.api.js";
vi.mock("@/lib/api/apiClient.js", () => ({ apiClient: { get: vi.fn() } }));
const id = "aaaaaaaaaaaaaaaaaaaaaaaa",
  org = "bbbbbbbbbbbbbbbbbbbbbbbb";
beforeEach(() => vi.resetAllMocks());
describe("workspace record search transport", () => {
  it("passes cancellation and organisation scope while using a learner preview destination", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: [
          { id, title: "Practical skills", status: "published" },
          { id: "https://evil.test", title: "Unsafe reference" }
        ]
      }
    });
    const signal = new AbortController().signal;
    const result = await searchWorkspaceRecords({
      kind: "courses",
      term: "practical",
      organizationId: org,
      role: "trainee",
      signal
    });
    expect(apiClient.get).toHaveBeenCalledWith(
      "/courses",
      expect.objectContaining({
        organizationId: org,
        signal,
        params: { page: 1, limit: 6, search: "practical" }
      })
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      label: "Practical skills",
      path: `/workspace/course-catalogue/${id}`
    });
  });
  it("opens pending organisation results at their exact application and omits tenant context", async () => {
    apiClient.get.mockResolvedValue({
      data: { data: [{ id, name: "New Academy", status: "pending" }] }
    });
    const result = await searchWorkspaceRecords({
      kind: "organizations",
      term: "academy"
    });
    expect(apiClient.get.mock.calls[0][1]).not.toHaveProperty("organizationId");
    expect(result[0].path).toBe(
      `/workspace/organization-applications?applicationId=${id}`
    );
  });
  it("searches only the account-owned document collection and exposes no private provider URLs", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: {
          documents: [
            {
              id,
              title: "Resume",
              type: "resume",
              url: "https://private.test/file"
            },
            { id: "bbbbbbbbbbbbbbbbbbbbbbbb", title: "Other file" }
          ]
        }
      }
    });
    const result = await searchWorkspaceRecords({
      kind: "documents",
      term: "resume"
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ path: `/workspace/documents/${id}` });
    expect(JSON.stringify(result)).not.toContain("private.test");
    expect(apiClient.get).toHaveBeenCalledWith(
      "/users/me/professional-profile/documents",
      expect.objectContaining({ params: undefined })
    );
  });
  it("shows member names with membership detail routes instead of raw IDs", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: [
          {
            id,
            role: "trainee",
            user: {
              firstName: "Asha",
              lastName: "Rao",
              email: "asha@example.test"
            }
          }
        ]
      }
    });
    expect(
      (
        await searchWorkspaceRecords({
          kind: "people",
          term: "asha",
          organizationId: org
        })
      )[0]
    ).toMatchObject({
      label: "Asha Rao",
      path: `/workspace/members/${id}`,
      description: "Learner · Organisation member"
    });
  });
  it("rejects missing totals instead of treating one returned row as the full collection", async () => {
    apiClient.get.mockResolvedValue({
      data: { data: [{}], meta: { page: 1 } }
    });
    await expect(
      getNavigationTotal({ endpoint: "/courses", organizationId: org })
    ).rejects.toThrow("unavailable");
    apiClient.get.mockResolvedValue({
      data: { data: [{}], meta: { pagination: { total: 102 } } }
    });
    await expect(
      getNavigationTotal({ endpoint: "/courses", organizationId: org })
    ).resolves.toBe(102);
  });
});
