import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getMaterialProgress,
  updateMaterialProgress,
  getCourseLearningProgressSummary,
  getCourseLearningProgress
} from "@/features/learningProgress/api/learningProgress.api.js";
import { useAuthStore } from "@/stores/auth.store.js";

/**
 * Query keys isolate progress data by organisation and course.
 * Material-level records, summaries and course lists remain separate.
 */
export const learningProgressKeys = {
  all: ["learning-progress"],

  organization: (organizationId, viewerId = null) => [
    ...learningProgressKeys.all,
    organizationId,
    viewerId
  ],

  courses: (organizationId, viewerId = null) => [
    ...learningProgressKeys.organization(organizationId, viewerId),
    "course"
  ],

  material: (organizationId, courseId, materialId, viewerId = null) => [
    ...learningProgressKeys.courses(organizationId, viewerId),
    courseId,
    "material",
    materialId
  ],

  summary: (organizationId, courseId, viewerId = null) => [
    ...learningProgressKeys.courses(organizationId, viewerId),
    courseId,
    "summary"
  ],

  lists: (organizationId, courseId, viewerId = null) => [
    ...learningProgressKeys.courses(organizationId, viewerId),
    courseId,
    "list"
  ],

  list: (organizationId, courseId, filters, viewerId = null) => [
    ...learningProgressKeys.lists(organizationId, courseId, viewerId),
    filters
  ]
};

/** Retrieves or initializes progress for one course material. */
export function useMaterialProgress({
  organizationId,
  courseId,
  materialId,
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  return useQuery({
    queryKey: learningProgressKeys.material(
      organizationId,
      courseId,
      materialId,
      viewerId
    ),
    queryFn: () =>
      getMaterialProgress({
        organizationId,
        courseId,
        materialId
      }),
    enabled: Boolean(organizationId && courseId && materialId && enabled)
  });
}

/** Retrieves the signed-in trainee's course progress summary. */
export function useCourseLearningProgressSummary({
  organizationId,
  courseId,
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  return useQuery({
    queryKey: learningProgressKeys.summary(organizationId, courseId, viewerId),
    queryFn: () =>
      getCourseLearningProgressSummary({
        organizationId,
        courseId
      }),
    enabled: Boolean(organizationId && courseId && enabled)
  });
}

/** Retrieves paginated learning progress records for a course. */
export function useCourseLearningProgress({
  organizationId,
  courseId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "updatedAt",
  sortOrder = "desc",
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const filters = {
    traineeId,
    status,
    page,
    limit,
    sortBy,
    sortOrder
  };

  return useQuery({
    queryKey: learningProgressKeys.list(
      organizationId,
      courseId,
      filters,
      viewerId
    ),
    queryFn: () =>
      getCourseLearningProgress({
        organizationId,
        courseId,
        ...filters
      }),
    enabled: Boolean(organizationId && courseId && enabled)
  });
}

/**
 * Updates a trainee's material progress and invalidates related
 * records so material state, course summaries and progress lists
 * stay consistent.
 */
export function useUpdateMaterialProgress() {
  const queryClient = useQueryClient();
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );

  return useMutation({
    mutationFn: updateMaterialProgress,

    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["learning-home", variables.organizationId]
      });
      queryClient.invalidateQueries({
        queryKey: ["course-completion", variables.organizationId]
      });
      const { organizationId, courseId, materialId } = variables;

      queryClient.setQueryData(
        learningProgressKeys.material(
          organizationId,
          courseId,
          materialId,
          viewerId
        ),
        result
      );

      queryClient.invalidateQueries({
        queryKey: learningProgressKeys.summary(
          organizationId,
          courseId,
          viewerId
        )
      });

      queryClient.invalidateQueries({
        queryKey: learningProgressKeys.lists(organizationId, courseId, viewerId)
      });
    }
  });
}
