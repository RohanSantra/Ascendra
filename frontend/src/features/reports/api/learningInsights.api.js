import { apiClient } from "@/lib/api/apiClient.js";
export async function getLearningAnalytics(options) {
  const { data: response } = await apiClient.get("/learning-analytics", {
    organizationId: options.organizationId,
    params: options.params
  });
  const data = response?.data;
  if (
    !data?.summary ||
    !Array.isArray(data.learners) ||
    !Array.isArray(data.activity) ||
    !data.pagination ||
    !data.definitions
  )
    throw new Error("The learning analytics response is invalid.");
  return data;
}

/** Downloads the complete authorized learner set as a streamed CSV response. */
export async function exportLearningAnalyticsCsv(options) {
  const response = await apiClient.get("/learning-analytics/export", {
    organizationId: options.organizationId,
    params: options.params,
    responseType: "blob"
  });
  return response.data;
}
