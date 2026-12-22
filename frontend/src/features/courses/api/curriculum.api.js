import { apiClient } from "@/lib/api/apiClient.js";

/** Reads and updates the server-enforced enrollment policy. */
export async function getEnrollmentPolicy({
  organizationId,
  courseId,
  signal
}) {
  return (
    await apiClient.get(`/courses/${courseId}/enrollment-policy`, {
      organizationId,
      signal
    })
  ).data.data;
}
export async function updateEnrollmentPolicy({
  organizationId,
  courseId,
  payload
}) {
  return (
    await apiClient.put(`/courses/${courseId}/enrollment-policy`, payload, {
      organizationId
    })
  ).data.data;
}

export async function getCurriculum({ organizationId, courseId, signal }) {
  return (
    await apiClient.get(`/courses/${courseId}/curriculum`, {
      organizationId,
      signal
    })
  ).data.data;
}
export async function getCompletion({ organizationId, courseId, signal }) {
  return (
    await apiClient.get(`/courses/${courseId}/completion`, {
      organizationId,
      signal
    })
  ).data.data;
}
export async function writeCurriculum({
  organizationId,
  courseId,
  publish,
  ...payload
}) {
  const path = `/courses/${courseId}/curriculum${publish ? "/publish" : ""}`;
  return (
    await apiClient[publish ? "post" : "put"](path, payload, { organizationId })
  ).data.data;
}
export async function completeAndCertify({ organizationId, courseId }) {
  await apiClient.post(`/courses/${courseId}/complete`, {}, { organizationId });
  return (
    await apiClient.post("/certificates", { courseId }, { organizationId })
  ).data.data;
}
export async function refreshVideoMetadata({
  organizationId,
  courseId,
  materialId
}) {
  return (
    await apiClient.post(
      `/courses/${courseId}/materials/${materialId}/refresh-metadata`,
      {},
      { organizationId }
    )
  ).data.data;
}
export async function getCoursePreview({ organizationId, courseId, signal }) {
  return (
    await apiClient.get(`/courses/${courseId}/preview`, {
      organizationId,
      signal
    })
  ).data.data;
}
