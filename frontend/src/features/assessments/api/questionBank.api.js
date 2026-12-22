import { apiClient } from "@/lib/api/apiClient.js";

export async function getBankQuestion({ organizationId, courseId, id }) {
  return (
    await apiClient.get(`/courses/${courseId}/question-bank/${id}`, {
      organizationId
    })
  ).data.data;
}

export async function getBankQuestions({
  organizationId,
  courseId,
  signal,
  ...params
}) {
  const response = await apiClient.get(`/courses/${courseId}/question-bank`, {
    organizationId,
    signal,
    params
  });
  return { items: response.data.data, pagination: response.data.meta };
}
export async function writeBankQuestion({
  organizationId,
  courseId,
  id,
  payload
}) {
  return (
    await apiClient[id ? "put" : "post"](
      `/courses/${courseId}/question-bank${id ? `/${id}` : ""}`,
      payload,
      { organizationId }
    )
  ).data.data;
}
export async function archiveBankQuestion({ organizationId, courseId, id }) {
  return (
    await apiClient.post(
      `/courses/${courseId}/question-bank/${id}/archive`,
      {},
      { organizationId }
    )
  ).data.data;
}
