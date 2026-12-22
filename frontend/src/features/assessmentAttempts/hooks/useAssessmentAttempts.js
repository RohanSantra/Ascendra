import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  startAssessmentAttempt,
  getAssessmentAttempt,
  saveAssessmentAnswers,
  submitAssessmentAttempt,
  getAssessmentAttempts
} from "@/features/assessmentAttempts/api/assessmentAttempts.api.js";

import { assessmentKeys } from "@/features/assessments/hooks/useAssessments.js";

/**
 * Attempt query keys are scoped by organisation and filter set.
 * This keeps attempt history isolated between selected organisations.
 */
export const assessmentAttemptKeys = {
  all: ["assessment-attempts"],

  organization: (organizationId) => [
    ...assessmentAttemptKeys.all,
    organizationId
  ],

  lists: (organizationId) => [
    ...assessmentAttemptKeys.organization(organizationId),
    "list"
  ],

  list: (organizationId, filters) => [
    ...assessmentAttemptKeys.lists(organizationId),
    filters
  ],

  detail: (organizationId, attemptId) => [
    ...assessmentAttemptKeys.organization(organizationId),
    "detail",
    attemptId
  ]
};

/** Retrieves paginated attempt history with backend-supported filters. */
export function useAssessmentAttempts({
  organizationId,
  assessmentId,
  courseId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "createdAt",
  sortOrder = "desc",
  enabled = true
}) {
  return useQuery({
    queryKey: assessmentAttemptKeys.list(organizationId, {
      assessmentId,
      courseId,
      traineeId,
      status,
      page,
      limit,
      sortBy,
      sortOrder
    }),
    queryFn: () =>
      getAssessmentAttempts({
        organizationId,
        assessmentId,
        courseId,
        traineeId,
        status,
        page,
        limit,
        sortBy,
        sortOrder
      }),
    enabled: Boolean(organizationId) && enabled
  });
}

/** Retrieves one attempt, including only fields allowed by backend policy. */
export function useAssessmentAttempt({
  organizationId,
  attemptId,
  enabled = true
}) {
  return useQuery({
    queryKey: assessmentAttemptKeys.detail(organizationId, attemptId),
    queryFn: () => getAssessmentAttempt({ organizationId, attemptId }),
    enabled: Boolean(organizationId && attemptId) && enabled
  });
}

/** Invalidates attempt history and the affected attempt detail. */
function useAttemptMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (result, variables) => {
      if (result?.id)
        queryClient.setQueryData(
          assessmentAttemptKeys.detail(variables.organizationId, result.id),
          result
        );
      queryClient.invalidateQueries({
        queryKey: assessmentAttemptKeys.organization(variables.organizationId)
      });

      if (result?.id) {
        queryClient.invalidateQueries({
          queryKey: ["learning-home", variables.organizationId]
        });
        queryClient.invalidateQueries({
          queryKey: ["course-completion", variables.organizationId]
        });
        queryClient.invalidateQueries({
          queryKey: assessmentAttemptKeys.detail(
            variables.organizationId,
            result.id
          )
        });
      }
    }
  });
}

/** Starts or resumes an assessment attempt. */
export function useStartAssessmentAttempt() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: startAssessmentAttempt,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: assessmentAttemptKeys.organization(variables.organizationId)
      });

      queryClient.invalidateQueries({
        queryKey: assessmentKeys.organization(variables.organizationId)
      });
    }
  });
}

/** Saves trainee answers to an active attempt. */
export function useSaveAssessmentAnswers() {
  return useAttemptMutation(saveAssessmentAnswers);
}

/** Submits an attempt for backend evaluation. */
export function useSubmitAssessmentAttempt() {
  return useAttemptMutation(submitAssessmentAttempt);
}
