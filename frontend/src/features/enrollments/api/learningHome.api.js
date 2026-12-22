import { apiClient } from "@/lib/api/apiClient.js";

export async function getLearningHome({
  organizationId,
  page = 1,
  view = "all",
  signal
}) {
  const result = (
    await apiClient.get("/learning-home", {
      organizationId,
      signal,
      params: { page, limit: 6, view }
    })
  ).data.data;
  if (
    !result?.summary ||
    !Array.isArray(result.items) ||
    !Array.isArray(result.certificates) ||
    !Array.isArray(result.discoverable) ||
    !result.pagination
  )
    throw new Error("The learning home response was invalid.");
  return result;
}
