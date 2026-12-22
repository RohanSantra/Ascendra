import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createEnrollment,
  getEnrollment,
  getEnrollments,
  updateEnrollmentStatus
} from "@/features/enrollments/api/enrollments.api.js";
import { fetchAllPagesSequentially } from "@/lib/api/pagination.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/**
 * Organization-scoped query keys prevent enrollment data from
 * one selected organization being reused in another organization.
 */
export const enrollmentKeys = {
  all: ["enrollments"],

  organization: (organizationId) => [...enrollmentKeys.all, organizationId],

  lists: (organizationId, viewerId = null, viewerRole = null) => [
    ...enrollmentKeys.organization(organizationId),
    "list",
    viewerId,
    viewerRole
  ],

  list: (organizationId, filters, viewerId = null, viewerRole = null) => [
    ...enrollmentKeys.lists(organizationId, viewerId, viewerRole),
    filters
  ],

  details: (organizationId, viewerId = null, viewerRole = null) => [
    ...enrollmentKeys.organization(organizationId),
    "detail",
    viewerId,
    viewerRole
  ],

  detail: (
    organizationId,
    enrollmentId,
    viewerId = null,
    viewerRole = null
  ) => [
    ...enrollmentKeys.details(organizationId, viewerId, viewerRole),
    enrollmentId
  ]
};

/**
 * Retrieves enrollment records using backend-supported filters.
 *
 * Pass enabled=false when the caller has not yet established
 * the required course or organization context.
 */
export function useEnrollments({
  organizationId,
  courseId,
  traineeId,
  status,
  page = 1,
  limit = 20,
  sortBy = "enrolledAt",
  sortOrder = "desc",
  enabled = true,
  fetchAllPages = false
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  const hasRequiredContext = Boolean(organizationId && enabled);
  const queryPage = fetchAllPages ? 1 : page;
  const filters = {
    courseId,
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
    queryKey: enrollmentKeys.list(
      organizationId,
      queryFilters,
      viewerId,
      viewerRole
    ),
    queryFn: () => {
      const fetchPage = (requestedPage) =>
        getEnrollments({
          organizationId,
          courseId,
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
    enabled: hasRequiredContext
  });
}

/** Retrieves a single enrollment within the selected organization. */
export function useEnrollment({
  organizationId,
  enrollmentId,
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: enrollmentKeys.detail(
      organizationId,
      enrollmentId,
      viewerId,
      viewerRole
    ),
    queryFn: () =>
      getEnrollment({
        organizationId,
        enrollmentId
      }),
    enabled: Boolean(organizationId && enrollmentId && enabled)
  });
}

/**
 * Invalidates enrollment lists and the affected detail after a
 * successful enrollment mutation.
 */
function useEnrollmentMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,

    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({
        queryKey: ["course-preview", variables.organizationId]
      });
      queryClient.invalidateQueries({
        queryKey: ["course-enrollment-policy", variables.organizationId]
      });
      queryClient.invalidateQueries({
        queryKey: ["learning-home", variables.organizationId]
      });
      queryClient.invalidateQueries({
        queryKey: enrollmentKeys.organization(variables.organizationId)
      });
    }
  });
}

/** Creates an enrollment for the specified course. */
export function useCreateEnrollment() {
  return useEnrollmentMutation(createEnrollment);
}

/** Updates an enrollment through a backend-authorized transition. */
export function useUpdateEnrollmentStatus() {
  return useEnrollmentMutation(updateEnrollmentStatus);
}
