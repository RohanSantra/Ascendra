import { useQuery } from "@tanstack/react-query";

import { getCourses } from "@/features/courses/api/courses.api.js";
import { courseKeys } from "@/features/courses/hooks/useCourses.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/** Loads course choices only for roles allowed to use the course list API. */
export function useEnrollmentCourses({ organizationId, enabled }) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  const filters = {
    page: 1,
    limit: 100,
    sortBy: "createdAt",
    sortOrder: "desc"
  };

  return useQuery({
    queryKey: courseKeys.list(organizationId, filters, viewerId, viewerRole),
    queryFn: () =>
      getCourses({
        organizationId,
        ...filters
      }),
    enabled: Boolean(organizationId && enabled)
  });
}
