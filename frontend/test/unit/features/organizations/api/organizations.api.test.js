import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import { getPendingOrganizationApplications } from "@/features/organizations/api/organizations.api.js";

vi.mock("@/lib/api/apiClient.js", () => ({ apiClient: { get: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());

describe("pending application API selection", () => {
  it("forwards the exact application ID while retaining pagination", async () => {
    const id = "123456789012345678901234";
    apiClient.get.mockResolvedValue({
      data: {
        data: [
          {
            _id: id,
            name: "Selected organization",
            slug: "selected-organization",
            status: "pending",
            createdBy: {},
            createdAt: "2026-11-24T00:00:00Z"
          }
        ],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
      }
    });
    const result = await getPendingOrganizationApplications({
      applicationId: id,
      page: 1,
      limit: 10
    });
    expect(apiClient.get).toHaveBeenCalledWith(
      "/organizations/applications/pending",
      { params: { applicationId: id, page: 1, limit: 10 } }
    );
    expect(result.applications[0].id).toBe(id);
  });

  it("rejects invalid application IDs before making a request", async () => {
    await expect(
      getPendingOrganizationApplications({ applicationId: "invalid" })
    ).rejects.toThrow();
    expect(apiClient.get).not.toHaveBeenCalled();
  });
});
