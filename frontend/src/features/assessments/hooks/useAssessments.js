import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getAssessments,
  getAssessment,
  createAssessment,
  updateAssessment,
  publishAssessment,
  createAssessmentVersion,
  archiveAssessment
} from "@/features/assessments/api/assessments.api.js";

/**
 * Query keys include organization and course context to prevent cached
 * assessment data from being reused across organisation boundaries.
 */
export const assessmentKeys = {
  all: ["assessments"],

  organization: (organizationId) => [...assessmentKeys.all, organizationId],

  course: (organizationId, courseId) => [
    ...assessmentKeys.organization(organizationId),
    "course",
    courseId
  ],

  lists: (organizationId, courseId) => [
    ...assessmentKeys.course(organizationId, courseId),
    "list"
  ],

  list: (organizationId, courseId, filters) => [
    ...assessmentKeys.lists(organizationId, courseId),
    filters
  ],

  detail: (organizationId, assessmentId) => [
    ...assessmentKeys.organization(organizationId),
    "detail",
    assessmentId
  ]
};

/** Retrieves paginated assessments for the selected course. */
export function useAssessments({
  organizationId,
  courseId,
  page = 1,
  limit = 20,
  status,
  sortBy = "createdAt",
  sortOrder = "desc",
  enabled = true
}) {
  return useQuery({
    queryKey: assessmentKeys.list(organizationId, courseId, {
      page,
      limit,
      status,
      sortBy,
      sortOrder
    }),
    queryFn: () =>
      getAssessments({
        organizationId,
        courseId,
        page,
        limit,
        status,
        sortBy,
        sortOrder
      }),
    enabled: Boolean(organizationId && courseId) && enabled
  });
}

/** Retrieves an individual assessment. */
export function useAssessment({
  organizationId,
  assessmentId,
  enabled = true
}) {
  return useQuery({
    queryKey: assessmentKeys.detail(organizationId, assessmentId),
    queryFn: () => getAssessment({ organizationId, assessmentId }),
    enabled: Boolean(organizationId && assessmentId) && enabled
  });
}

/**
 * Centralizes assessment mutation invalidation.
 * A mutation invalidates only the organisation's assessment cache.
 */
function useAssessmentMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: assessmentKeys.organization(variables.organizationId)
      });
    }
  });
}

export function useCreateAssessment() {
  return useAssessmentMutation(createAssessment);
}

export function useUpdateAssessment() {
  return useAssessmentMutation(updateAssessment);
}

export function usePublishAssessment() {
  return useAssessmentMutation(publishAssessment);
}

export function useCreateAssessmentVersion() {
  return useAssessmentMutation(createAssessmentVersion);
}

export function useArchiveAssessment() {
  return useAssessmentMutation(archiveAssessment);
}
