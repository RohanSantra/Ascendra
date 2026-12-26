import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";

import {
  createCourse,
  getCourse,
  getCourses,
  updateCourse,
  updateCourseStatus
} from "@/features/courses/api/courses.api.js";
import { fetchAllPagesSequentially } from "@/lib/api/pagination.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/**
 * Centralized course query keys.
 *
 * Organization identifiers are part of every organization-scoped key
 * to prevent cached data from one workspace appearing in another.
 */
export const courseKeys = {
  all: ["courses"],
  lists: () => [...courseKeys.all, "list"],
  organizationLists: (organizationId) => [
    ...courseKeys.lists(),
    organizationId
  ],
  list: (organizationId, filters, viewerId = null, viewerRole = null) => [
    ...courseKeys.organizationLists(organizationId),
    viewerId,
    viewerRole,
    filters
  ],
  details: () => [...courseKeys.all, "detail"],
  organizationDetails: (organizationId) => [
    ...courseKeys.details(),
    organizationId
  ],
  detail: (organizationId, courseId, viewerId = null, viewerRole = null) => [
    ...courseKeys.organizationDetails(organizationId),
    viewerId,
    viewerRole,
    courseId
  ]
};

/**
 * Loads a paginated and filterable course list.
 */
export function useCourses({
  organizationId,
  page = 1,
  limit = 10,
  status,
  search,
  category,
  sortBy = "createdAt",
  sortOrder = "desc",
  enabled = true,
  fetchAllPages = false
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  const filters = {
    page,
    limit,
    status,
    ...(search && { search }),
    ...(category && { category }),
    sortBy,
    sortOrder
  };

  return useQuery({
    queryKey: courseKeys.list(
      organizationId,
      fetchAllPages ? { ...filters, fetchAllPages: true } : filters,
      viewerId,
      viewerRole
    ),
    queryFn: () => {
      const fetchPage = (requestedPage) =>
        getCourses({ organizationId, ...filters, page: requestedPage });
      return fetchAllPages
        ? fetchAllPagesSequentially(fetchPage)
        : fetchPage(page);
    },
    enabled: Boolean(organizationId && enabled)
  });
}

/** Loads server-counted course totals without fetching every course record. */
export function useCourseStatusCounts({
  organizationId,
  statuses,
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();

  const queries = useQueries({
    queries: statuses.map((status) => {
      const filters = {
        page: 1,
        limit: 1,
        status,
        sortBy: "createdAt",
        sortOrder: "desc"
      };

      return {
        queryKey: courseKeys.list(
          organizationId,
          filters,
          viewerId,
          viewerRole
        ),
        queryFn: () => getCourses({ organizationId, ...filters }),
        enabled: Boolean(organizationId && enabled)
      };
    })
  });

  return Object.fromEntries(
    statuses.map((status, index) => [status, queries[index]])
  );
}

/**
 * Loads an individual organization-scoped course.
 */
export function useCourse(organizationId, courseId, options = {}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: courseKeys.detail(organizationId, courseId, viewerId, viewerRole),
    queryFn: () =>
      getCourse({
        organizationId,
        courseId
      }),
    enabled: Boolean(organizationId && courseId) && (options.enabled ?? true)
  });
}

/**
 * Invalidates course lists and updates the detail cache after mutations.
 */
function useCourseMutation(mutationFunction) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: mutationFunction,
    onSuccess: async (_course, variables) => {
      const organizationId = variables.organizationId;

      await queryClient.invalidateQueries({
        queryKey: courseKeys.organizationLists(organizationId)
      });

      await queryClient.invalidateQueries({
        queryKey: courseKeys.organizationDetails(organizationId)
      });
    }
  });
}

/** Creates a course from an existing trainer assignment. */
export function useCreateCourse() {
  return useCourseMutation(createCourse);
}

/** Updates editable draft-course information. */
export function useUpdateCourse() {
  return useCourseMutation(updateCourse);
}

/** Changes a course through a permitted backend lifecycle transition. */
export function useUpdateCourseStatus() {
  return useCourseMutation(updateCourseStatus);
}
