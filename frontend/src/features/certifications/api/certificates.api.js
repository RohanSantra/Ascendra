import { apiClient } from "@/lib/api/apiClient.js";
import {
  certificateListFiltersSchema,
  certificatePaginationSchema,
  certificateRecordSchema,
  certificateVerificationSchema,
  issueCertificateInputSchema,
  revokeCertificateInputSchema
} from "@/features/certifications/schemas/certificate.schema.js";

function normalizeCertificate(item) {
  return certificateRecordSchema.parse({
    ...item,
    id: item?.id ?? item?._id
  });
}

export async function getCertificates(filters) {
  const query = certificateListFiltersSchema.parse(filters);
  const response = await apiClient.get("/certificates", {
    organizationId: query.organizationId,
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(query.status ? { status: query.status } : {})
    }
  });
  const items = response.data?.data;
  if (!Array.isArray(items)) {
    throw new Error("The server returned an invalid certificates list.");
  }
  const pagination = certificatePaginationSchema.parse(
    response.data?.meta ?? {
      page: query.page,
      limit: query.limit,
      total: items.length,
      totalPages: 1
    }
  );
  return { items: items.map(normalizeCertificate), pagination };
}

export async function issueCertificate(input) {
  const payload = issueCertificateInputSchema.parse(input);
  const response = await apiClient.post(
    "/certificates",
    {
      courseId: payload.courseId,
      ...(payload.traineeId ? { traineeId: payload.traineeId } : {})
    },
    { organizationId: payload.organizationId }
  );
  return normalizeCertificate(response.data?.data);
}

export async function revokeCertificate(input) {
  const payload = revokeCertificateInputSchema.parse(input);
  const response = await apiClient.patch(
    `/certificates/${payload.certificateId}/revoke`,
    { reason: payload.reason },
    { organizationId: payload.organizationId }
  );
  return normalizeCertificate(response.data?.data);
}

export async function verifyCertificate(reference) {
  const response = await apiClient.get(
    `/certificates/verify/${encodeURIComponent(reference)}`,
    { organizationId: null }
  );
  return certificateVerificationSchema.parse(response.data?.data);
}
