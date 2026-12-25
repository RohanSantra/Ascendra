import { apiClient } from "@/lib/api/apiClient.js";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";

const data = (response) => response?.data?.data;

export const organizationApplicationDocumentKeys = {
  all: ["organization-application-documents"],
  list: (organizationId) => [
    ...organizationApplicationDocumentKeys.all,
    organizationId
  ]
};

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

export async function deleteOrganizationApplicationDocument(
  organizationId,
  documentId
) {
  return data(
    await apiClient.delete(
      `/organizations/applications/${organizationId}/documents/${documentId}`
    )
  );
}
