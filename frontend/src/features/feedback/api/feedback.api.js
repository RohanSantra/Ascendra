import { apiClient } from "@/lib/api/apiClient.js";

import {
  createFeedbackSchema,
  feedbackFiltersSchema,
  feedbackIdSchema,
  feedbackRecordSchema,
  updateFeedbackStatusSchema
} from "@/features/feedback/schemas/feedback.schema.js";

/**
 * Normalizes a feedback record identifier while preserving
 * populated course, trainee and trainer references.
 */
function normalizeFeedback(feedback) {
  if (!feedback || typeof feedback !== "object") {
    throw new Error("The feedback response was invalid.");
  }

  return feedbackRecordSchema.parse({
    ...feedback,
    id: feedback.id ?? feedback._id
  });
}

/** Updates the signed-in author's review; the server retains all ownership and moderation fields. */
export async function updateFeedbackContent({
  organizationId,
  feedbackId,
  payload
}) {
  const id = feedbackIdSchema.parse(feedbackId);
  const body = createFeedbackSchema.parse(payload);
  return normalizeFeedback(
    (await apiClient.patch(`/feedback/${id}`, body, { organizationId })).data
      ?.data
  );
}

/**
 * Submits feedback for a completed course.
 *
 * The backend associates the authenticated trainee, completed
 * enrollment and course trainer. The client sends only rating
 * and the optional comment.
 */
export async function submitCourseFeedback({
  organizationId,
  courseId,
  payload
}) {
  const courseIdentifier = feedbackIdSchema.parse(courseId);
  const body = createFeedbackSchema.parse(payload);
  const response = await apiClient.post(
    `/courses/${courseIdentifier}/feedback`,
    body,
    { organizationId }
  );

  return normalizeFeedback(response.data?.data);
}

/** Retrieves one organisation-scoped feedback record. */
export async function getFeedback({ organizationId, feedbackId }) {
  const id = feedbackIdSchema.parse(feedbackId);
  const response = await apiClient.get(`/feedback/${id}`, { organizationId });

  return normalizeFeedback(response.data?.data);
}

/**
 * Retrieves paginated feedback records.
 *
 * The backend overrides trainee and trainer visibility filters
 * according to the authenticated organisation role.
 */
export async function getFeedbackRecords({
  organizationId,
  courseId,
  trainerId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "createdAt",
  sortOrder = "desc"
}) {
  const filters = feedbackFiltersSchema.parse({
    courseId,
    trainerId,
    traineeId,
    status,
    page,
    limit,
    sortBy,
    sortOrder
  });
  const response = await apiClient.get("/feedback", {
    organizationId,
    params: {
      courseId: filters.courseId,
      trainerId: filters.trainerId,
      traineeId: filters.traineeId,
      status: filters.status,
      page: filters.page,
      limit: filters.limit,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder
    }
  });

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The feedback records response was invalid.");
  }

  const meta = response.data?.meta;

  return {
    items: items.map(normalizeFeedback),
    pagination: meta?.pagination ?? meta ?? null
  };
}

/**
 * Hides or restores a feedback record.
 *
 * The backend restricts this operation to organisation admins
 * and retains the original feedback record for moderation history.
 */
export async function updateFeedbackStatus({
  organizationId,
  feedbackId,
  status
}) {
  const id = feedbackIdSchema.parse(feedbackId);
  const body = updateFeedbackStatusSchema.parse({ status });
  const response = await apiClient.patch(`/feedback/${id}/status`, body, {
    organizationId
  });

  return normalizeFeedback(response.data?.data);
}
