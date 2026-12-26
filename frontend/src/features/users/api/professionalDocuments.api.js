import { apiClient } from "@/lib/api/apiClient.js";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";

const unwrap = (response) => response?.data?.data;

export async function listProfessionalDocuments() {
  const result = unwrap(
    await apiClient.get("/users/me/professional-profile/documents")
  );
  if (!Array.isArray(result?.documents)) {
    throw new Error("The professional document response is invalid.");
  }
  return result.documents;
}

export function uploadProfessionalDocument(file, metadata, options) {
  return createDirectUploadTask({
    file,
    metadata,
    initiatePath: "/users/me/professional-profile/documents/upload/initiate",
    confirmPath: "/users/me/professional-profile/documents/upload/confirm"
  }).run(options);
}
export function uploadProfileImage(file, options) {
  return createDirectUploadTask({
    file,
    includeResourceType: false,
    initiatePath:
      "/users/me/professional-profile/profile-image/upload/initiate",
    confirmPath: "/users/me/professional-profile/profile-image/upload/confirm"
  }).run(options);
}

export async function removeProfileImage() {
  return unwrap(
    await apiClient.delete("/users/me/professional-profile/profile-image")
  );
}

export async function deleteProfessionalDocument(documentId) {
  return unwrap(
    await apiClient.delete(
      `/users/me/professional-profile/documents/${documentId}`
    )
  );
}
