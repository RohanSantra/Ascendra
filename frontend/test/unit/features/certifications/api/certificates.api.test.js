import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/apiClient.js";
import { certificateRecordSchema } from "@/features/certifications/schemas/certificate.schema.js";
import {
  getCertificates,
  issueCertificate,
  revokeCertificate,
  verifyCertificate
} from "@/features/certifications/api/certificates.api.js";

vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn()
  }
}));

const organizationId = "111111111111111111111111";
const courseId = "222222222222222222222222";
const traineeId = "333333333333333333333333";
const certificateId = "444444444444444444444444";
const reference = "a".repeat(40);
const certificate = {
  _id: certificateId,
  organizationName: "Ascendra",
  recipientName: "Alex Morgan",
  recipientPublicName: "Alex M.",
  courseTitle: "Safety",
  number: "ASC-2026-ABC",
  verificationRef: reference,
  issuedAt: "2026-01-01T00:00:00.000Z",
  status: "issued"
};

beforeEach(() => vi.clearAllMocks());

describe("certificates API adapter", () => {
  it("loads legacy seeded and current certificates together without rewriting public references", async () => {
    const legacyReference = "ABCDEF0123456789ABCDEF01";
    apiClient.get.mockResolvedValue({
      data: {
        data: [
          certificate,
          {
            ...certificate,
            _id: "555555555555555555555555",
            verificationRef: legacyReference
          }
        ],
        meta: { page: 1, limit: 12, total: 2, totalPages: 1 }
      }
    });
    const result = await getCertificates({ organizationId });
    expect(result.items.map((item) => item.verificationRef)).toEqual([
      reference,
      legacyReference
    ]);
  });

  it("continues rejecting references outside the supported formats", () => {
    for (const verificationRef of [
      "",
      "A".repeat(40),
      "a".repeat(24),
      "g".repeat(40),
      "A".repeat(23),
      "../verify",
      "a".repeat(41)
    ]) {
      expect(
        certificateRecordSchema.safeParse({
          ...certificate,
          id: certificateId,
          verificationRef
        }).success
      ).toBe(false);
    }
  });
  it("lists certificates with organization context and validated pagination", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: [certificate],
        meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
      }
    });

    await expect(
      getCertificates({ organizationId, page: 1, limit: 12, courseId })
    ).resolves.toEqual({
      items: [{ ...certificate, id: certificateId }],
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });
    expect(apiClient.get).toHaveBeenCalledWith("/certificates", {
      organizationId,
      params: { page: 1, limit: 12, courseId }
    });
  });

  it("issues and revokes using backend-supported payloads", async () => {
    apiClient.post.mockResolvedValue({ data: { data: certificate } });
    apiClient.patch.mockResolvedValue({
      data: { data: { ...certificate, status: "revoked" } }
    });

    await issueCertificate({ organizationId, courseId, traineeId });
    await revokeCertificate({
      organizationId,
      certificateId,
      reason: "Eligibility record was corrected."
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/certificates",
      { courseId, traineeId },
      { organizationId }
    );
    expect(apiClient.patch).toHaveBeenCalledWith(
      `/certificates/${certificateId}/revoke`,
      { reason: "Eligibility record was corrected." },
      { organizationId }
    );
  });

  it("keeps public verification requests outside organization context", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        data: {
          number: certificate.number,
          recipientPublicName: certificate.recipientPublicName,
          courseTitle: certificate.courseTitle,
          organizationName: certificate.organizationName,
          issuedAt: certificate.issuedAt,
          status: certificate.status
        }
      }
    });

    await verifyCertificate(reference);

    expect(apiClient.get).toHaveBeenCalledWith(
      `/certificates/verify/${reference}`,
      { organizationId: null }
    );
  });
});
