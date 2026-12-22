import { apiClient } from "@/lib/api/apiClient.js";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";

const data = (response) => response?.data?.data;

export async function uploadOrganizationApplicationDocument(
  organizationId,
  file,
  title,
  options
) {
  return createDirectUploadTask({
    file,
    metadata: { title },
    initiatePath: `/organizations/applications/${organizationId}/documents/upload/initiate`,
    confirmPath: `/organizations/applications/${organizationId}/documents/upload/confirm`
  }).run(options);
}

export async function listOrganizationApplicationDocuments(organizationId) {
  return data(
    await apiClient.get(
      `/organizations/applications/${organizationId}/documents`
    )
  );
}
