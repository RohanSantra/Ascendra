import { useQuery } from "@tanstack/react-query";

import { getMyCourseEnrollments } from "@/features/courseMaterials/api/courseMaterialEnrollments.api.js";
import { enrollmentKeys } from "@/features/enrollments/hooks/useEnrollments.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/**
 * Loads the authenticated trainee's enrollments for course selection.
 * The backend enforces the trainee identity and organization boundary.
 */
export function useMyCourseEnrollments({ organizationId, enabled = true }) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();

  return useQuery({
    queryKey: enrollmentKeys.list(
      organizationId,
      {
        courseId: undefined,
        traineeId: undefined,
        status: undefined,
        page: 1,
        limit: 100,
        sortBy: "enrolledAt",
        sortOrder: "desc"
      },
      viewerId,
      viewerRole
    ),
    queryFn: () => getMyCourseEnrollments({ organizationId }),
    enabled: Boolean(enabled && organizationId),
    staleTime: 30_000
  });
}
