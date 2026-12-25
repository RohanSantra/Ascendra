import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  getOrganizationApplication,
  getPendingOrganizationApplications,
  resubmitOrganizationApplication
} from "@/features/organizations/api/organizations.api.js";

vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: { get: vi.fn(), patch: vi.fn() }
}));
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

  it("loads an applicant's review history and submits only editable fields", async () => {
    const id = "123456789012345678901234";
    const logo = {
      url: "https://res.cloudinary.com/test/image/upload/logo.png",
      originalName: "logo.png",
      mimeType: "image/png",
      size: 16,
      uploadedAt: "2026-11-24T00:00:00Z"
    };
    const reviewHistory = [
      {
        id,
        action: "submitted",
        reason: null,
        occurredAt: "2026-11-24T00:00:00Z",
        actor: { id, name: "Applicant" }
      }
    ];
    apiClient.get.mockResolvedValueOnce({
      data: {
        data: {
          organization: {
            id,
            name: "Rejected Organization",
            slug: "rejected-organization",
            logo,
            status: "rejected",
            createdAt: "2026-11-24T00:00:00Z",
            reviewHistory
          },
          membership: {
            id,
            role: "admin",
            status: "rejected",
            rejectionReason: "Update the details.",
            requestedAt: "2026-11-24T00:00:00Z"
          }
        }
      }
    });
    const detail = await getOrganizationApplication(id);
    expect(detail.organization.reviewHistory).toEqual(reviewHistory);
    expect(apiClient.get).toHaveBeenCalledWith(
      `/organizations/applications/${id}`
    );

    apiClient.patch.mockResolvedValueOnce({
      data: {
        data: {
          organization: {
            id,
            name: "Corrected Organization",
            slug: "corrected-organization",
            logo,
            status: "pending",
            createdAt: "2026-11-24T00:00:00Z"
          },
          membership: { id, role: "admin", status: "pending" }
        }
      }
    });
    await resubmitOrganizationApplication({
      organizationId: id,
      application: {
        name: "Corrected Organization",
        slug: "corrected-organization"
      }
    });
    expect(apiClient.patch).toHaveBeenCalledWith(
      `/organizations/applications/${id}/resubmit`,
      { name: "Corrected Organization", slug: "corrected-organization" }
    );
  });
});
