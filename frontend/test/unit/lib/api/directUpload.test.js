import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";

const mocks = vi.hoisted(() => ({ post: vi.fn(), transfer: vi.fn() }));
vi.mock("@/lib/api/apiClient.js", () => ({ apiClient: { post: mocks.post } }));
vi.mock("@/features/courseMaterials/utils/cloudinaryUpload.js", () => ({
  uploadFileToCloudinary: mocks.transfer
}));

beforeEach(() => vi.resetAllMocks());
const file = new File(["%PDF-1.7"], "resume.pdf", { type: "application/pdf" });
const asset = { public_id: "authorized-asset.pdf", resource_type: "raw" };

describe("direct upload confirmation", () => {
  it("gets a fresh upload identity after cancellation before a provider result is received", async () => {
    mocks.post
      .mockResolvedValueOnce({ data: { data: { publicId: "cancelled.pdf" } } })
      .mockResolvedValueOnce({ data: { data: { publicId: "retry.pdf" } } })
      .mockResolvedValueOnce({ data: { data: { id: "saved" } } });
    mocks.transfer
      .mockRejectedValueOnce(new DOMException("Upload cancelled", "AbortError"))
      .mockResolvedValueOnce({ public_id: "retry.pdf", resource_type: "raw" });
    const task = createDirectUploadTask({
      file,
      initiatePath: "/initiate",
      confirmPath: "/confirm"
    });
    await expect(task.run()).rejects.toThrow("cancelled");
    await expect(task.run()).resolves.toEqual({ id: "saved" });
    expect(
      mocks.post.mock.calls.filter(([path]) => path === "/initiate")
    ).toHaveLength(2);
    expect(mocks.transfer.mock.calls[1][0].upload.publicId).toBe("retry.pdf");
  });

  it("retries confirmation without uploading the bytes or requesting another signature", async () => {
    mocks.post
      .mockResolvedValueOnce({ data: { data: { publicId: asset.public_id } } })
      .mockRejectedValueOnce(new Error("Confirmation connection interrupted"))
      .mockResolvedValueOnce({ data: { data: { id: "saved-document" } } });
    mocks.transfer.mockResolvedValue(asset);
    const task = createDirectUploadTask({
      file,
      metadata: { type: "resume", title: "Resume" },
      initiatePath: "/initiate",
      confirmPath: "/confirm"
    });
    await expect(task.run()).rejects.toThrow("interrupted");
    await expect(task.run()).resolves.toEqual({ id: "saved-document" });
    expect(mocks.transfer).toHaveBeenCalledTimes(1);
    expect(
      mocks.post.mock.calls.filter(([path]) => path === "/initiate")
    ).toHaveLength(1);
    expect(
      mocks.post.mock.calls.filter(([path]) => path === "/confirm")
    ).toHaveLength(2);
  });

  it("omits resourceType from the strict profile image confirmation contract", async () => {
    mocks.post.mockResolvedValue({ data: { data: {} } });
    mocks.transfer.mockResolvedValue({
      public_id: "portrait",
      resource_type: "image"
    });
    await createDirectUploadTask({
      file: new File(["image"], "portrait.png", { type: "image/png" }),
      includeResourceType: false,
      initiatePath: "/image/initiate",
      confirmPath: "/image/confirm"
    }).run();
    expect(mocks.post.mock.calls[1][1]).not.toHaveProperty("resourceType");
    expect(mocks.post.mock.calls[1][1]).toMatchObject({
      publicId: "portrait",
      mimeType: "image/png"
    });
  });

  it("keeps the originating organization and cancellation signal on both API calls", async () => {
    mocks.post.mockResolvedValue({ data: { data: {} } });
    mocks.transfer.mockResolvedValue(asset);
    const controller = new AbortController(),
      progress = vi.fn();
    await createDirectUploadTask({
      file,
      organizationId: "originating-organization",
      initiatePath: "/initiate",
      confirmPath: "/confirm"
    }).run({ signal: controller.signal, onProgress: progress });
    for (const [, , config] of mocks.post.mock.calls)
      expect(config).toMatchObject({
        organizationId: "originating-organization",
        signal: controller.signal
      });
    expect(mocks.transfer).toHaveBeenCalledWith(
      expect.objectContaining({
        signal: controller.signal,
        onProgress: progress
      })
    );
    expect(progress).toHaveBeenCalledWith({
      percent: 100,
      phase: "confirming"
    });
  });
});
