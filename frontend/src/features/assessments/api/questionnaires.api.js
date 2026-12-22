import { apiClient } from "@/lib/api/apiClient.js";
const path = ({ courseId, questionnaireId }) =>
  `/courses/${courseId}/questionnaires${questionnaireId ? `/${questionnaireId}` : ""}`;

export async function getQuestionnaires({
  organizationId,
  courseId,
  page = 1,
  signal
}) {
  const response = await apiClient.get(path({ courseId }), {
    organizationId,
    signal,
    params: { page, limit: 10 }
  });
  return { items: response.data.data, pagination: response.data.meta };
}
export async function getQuestionnaire({ organizationId, signal, ...ids }) {
  return (await apiClient.get(path(ids), { organizationId, signal })).data.data;
}
export async function writeQuestionnaire({ organizationId, payload, ...ids }) {
  return (
    await apiClient[ids.questionnaireId ? "put" : "post"](path(ids), payload, {
      organizationId
    })
  ).data.data;
}
export async function changeQuestionnaireStatus({
  organizationId,
  action,
  expectedRevision,
  ...ids
}) {
  return (
    await apiClient.post(
      `${path(ids)}/${action}`,
      { expectedRevision },
      { organizationId }
    )
  ).data.data;
}
export async function getQuestionnaireResponse({
  organizationId,
  signal,
  ...ids
}) {
  return (
    await apiClient.get(`${path(ids)}/my-response`, { organizationId, signal })
  ).data.data;
}
export async function writeQuestionnaireResponse({
  organizationId,
  payload,
  submit,
  ...ids
}) {
  return (
    await apiClient[submit ? "post" : "put"](
      `${path(ids)}/my-response${submit ? "/submit" : ""}`,
      payload,
      { organizationId }
    )
  ).data.data;
}
export async function getQuestionnaireResponses({
  organizationId,
  page = 1,
  signal,
  ...ids
}) {
  const response = await apiClient.get(`${path(ids)}/responses`, {
    organizationId,
    signal,
    params: { page, limit: 10 }
  });
  return {
    items: response.data.data,
    pagination: response.data.meta,
    summary: response.data.meta.summary
  };
}
