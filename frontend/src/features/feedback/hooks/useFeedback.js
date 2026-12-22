import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  submitCourseFeedback,
  getFeedback,
  getFeedbackRecords,
  updateFeedbackStatus,
  updateFeedbackContent
} from "@/features/feedback/api/feedback.api.js";
import { fetchAllPagesSequentially } from "@/lib/api/pagination.js";

/**
 * Organisation-scoped query keys prevent feedback records from
 * being reused across different selected organisations.
 */
export const feedbackKeys = {
  all: ["feedback"],

  organization: (organizationId) => [...feedbackKeys.all, organizationId],

  lists: (organizationId) => [
    ...feedbackKeys.organization(organizationId),
    "list"
  ],

  list: (organizationId, filters) => [
    ...feedbackKeys.lists(organizationId),
    filters
  ],

  details: (organizationId) => [
    ...feedbackKeys.organization(organizationId),
    "detail"
  ],

  detail: (organizationId, feedbackId) => [
    ...feedbackKeys.details(organizationId),
    feedbackId
  ]
};

/** Retrieves feedback records using backend-supported filters. */
export function useFeedbackRecords({
  organizationId,
  courseId,
  trainerId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "createdAt",
  sortOrder = "desc",
  enabled = true,
  fetchAllPages = false
}) {
  const queryPage = fetchAllPages ? 1 : page;
  const filters = {
    courseId,
    trainerId,
    traineeId,
    status,
    page: queryPage,
    limit,
    sortBy,
    sortOrder
  };
  const queryFilters = fetchAllPages
    ? { ...filters, fetchAllPages: true }
    : filters;

  return useQuery({
    queryKey: feedbackKeys.list(organizationId, queryFilters),
    queryFn: () => {
      const fetchPage = (requestedPage) =>
        getFeedbackRecords({
          organizationId,
          courseId,
          trainerId,
          traineeId,
          status,
          page: requestedPage,
          limit,
          sortBy,
          sortOrder
        });

      return fetchAllPages
        ? fetchAllPagesSequentially(fetchPage)
        : fetchPage(page);
    },
    enabled: Boolean(organizationId && enabled)
  });
}

/** Retrieves one feedback record within the selected organisation. */
export function useFeedback({ organizationId, feedbackId, enabled = true }) {
  return useQuery({
    queryKey: feedbackKeys.detail(organizationId, feedbackId),
    queryFn: () =>
      getFeedback({
        organizationId,
        feedbackId
      }),
    enabled: Boolean(organizationId && feedbackId && enabled)
  });
}

/**
 * Invalidates feedback lists and the affected detail after
 * a successful feedback mutation.
 */
function useFeedbackMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,

    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({
        queryKey: feedbackKeys.lists(variables.organizationId)
      });

      if (result?.id) {
        queryClient.setQueryData(
          feedbackKeys.detail(variables.organizationId, result.id),
          result
        );
      }
    }
  });
}

/** Submits one-time course feedback for the authenticated trainee. */
export function useSubmitCourseFeedback() {
  return useFeedbackMutation(submitCourseFeedback);
}

/** Updates feedback visibility through the admin-only backend route. */
export function useUpdateFeedbackStatus() {
  return useFeedbackMutation(updateFeedbackStatus);
}

/** Updates an author's rating and written review, refreshing history and report caches. */
export function useUpdateFeedbackContent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateFeedbackContent,
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({
        queryKey: feedbackKeys.organization(variables.organizationId)
      });
      queryClient.invalidateQueries({ queryKey: ["dashboards"] });
      if (result?.id)
        queryClient.setQueryData(
          feedbackKeys.detail(variables.organizationId, result.id),
          result
        );
    }
  });
}
