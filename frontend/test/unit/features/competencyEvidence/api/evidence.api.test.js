import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  getEvidenceAttachmentAccess,
  uploadEvidenceAttachment
} from "@/features/competencyEvidence/api/evidence.api.js";
vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: { get: vi.fn(), post: vi.fn() }
}));
const organizationId = "111111111111111111111111",
  evidenceId = "222222222222222222222222";
beforeEach(() => vi.clearAllMocks());
describe("evidence attachment API", () => {
  it("requests tenant-scoped access only on demand", async () => {
    const data = {
      url: "https://api.cloudinary.com/secure-download",
      expiresAt: new Date(Date.now() + 300000).toISOString()
    };
    apiClient.get.mockResolvedValue({ data: { data } });
    expect(
      await getEvidenceAttachmentAccess({ organizationId, evidenceId })
    ).toEqual(data);
    expect(apiClient.get).toHaveBeenCalledWith(
      `/evidence/${evidenceId}/attachment/access`,
      { organizationId }
    );
  });
  it.each(["javascript:alert(1)", "http://example.test/file.pdf", "invalid"])(
    "rejects unsafe or invalid links: %s",
    async (url) => {
      apiClient.get.mockResolvedValue({
        data: {
          data: { url, expiresAt: new Date(Date.now() + 300000).toISOString() }
        }
      });
      await expect(
        getEvidenceAttachmentAccess({ organizationId, evidenceId })
      ).rejects.toThrow(/invalid|expired/);
    }
  );
  it("rejects expired access and invalid evidence IDs", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: {
          url: "https://api.cloudinary.com/file",
          expiresAt: new Date(0).toISOString()
        }
      }
    });
    await expect(
      getEvidenceAttachmentAccess({ organizationId, evidenceId })
    ).rejects.toThrow(/expired/);
    await expect(
      getEvidenceAttachmentAccess({ organizationId, evidenceId: "foreign" })
    ).rejects.toThrow();
  });
  it("rejects unsupported and oversized files before transmitting bytes", async () => {
    await expect(
      uploadEvidenceAttachment({
        organizationId,
        evidenceId,
        file: new File(["unsafe"], "proof.svg")
      })
    ).rejects.toThrow(/PDF/);
    await expect(
      uploadEvidenceAttachment({
        organizationId,
        evidenceId,
        file: { name: "huge.pdf", size: 11 * 1024 * 1024 }
      })
    ).rejects.toThrow(/10 MB/);
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
