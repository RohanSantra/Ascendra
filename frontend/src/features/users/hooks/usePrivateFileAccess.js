import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store.js";
import { apiClient } from "@/lib/api/apiClient.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { getCourseMaterialAccess } from "@/features/courseMaterials/api/courseMaterials.api.js";

export const isVideoFile = (file) =>
  file?.materialType === "video" || file?.mimeType?.startsWith("video/");

/** Resolves a private file through its original authorization context. URLs stay out of persistent storage. */
export function usePrivateFileAccess(fileId) {
  const viewer = useAuthStore((state) => state.user?.id || state.user?._id);
  const [params] = useSearchParams();
  const memberId = params.get("memberId"),
    applicationId = params.get("applicationId"),
    courseId = params.get("courseId");
  const { organizationId, isPlatformAdmin, role } =
    useCurrentOrganizationMembership();
  const references = [fileId, memberId, applicationId, courseId].filter(
    (value) => value != null
  );
  const invalidContext =
    references.some((value) => !/^[a-f\d]{24}$/i.test(value)) ||
    [memberId, applicationId, courseId].filter(Boolean).length > 1;
  const needsOrganization = Boolean((memberId || courseId) && !organizationId);
  const path = applicationId
    ? `/organizations/applications/${applicationId}/documents/${fileId}/access`
    : memberId
      ? `/memberships/members/${memberId}/documents/${fileId}/access`
      : `/users/me/professional-profile/documents/${fileId}`;
  const query = useQuery({
    queryKey: [
      "private-document-access",
      viewer,
      fileId,
      memberId,
      applicationId,
      courseId,
      organizationId
    ],
    queryFn: async () => {
      if (courseId) {
        const { material, access } = await getCourseMaterialAccess({
          courseId,
          materialId: fileId,
          organizationId
        });
        const file = material.file ?? material;
        return {
          ...material,
          originalName: file.originalName,
          mimeType: file.mimeType,
          size: file.size,
          url: access.url,
          expiresAt: access.expiresAt
        };
      }
      return (
        await apiClient.get(path, {
          organizationId: memberId ? organizationId : null
        })
      ).data.data;
    },
    enabled: Boolean(fileId) && !invalidContext && !needsOrganization,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    // Avoid replacing the resource while a person is reading or watching it.
    refetchOnWindowFocus: false
  });
  const back = courseId
    ? `/workspace/course-materials?courseId=${encodeURIComponent(courseId)}`
    : memberId
      ? `/workspace/members/${memberId}`
      : applicationId
        ? isPlatformAdmin
          ? `/workspace/organization-applications?applicationId=${applicationId}`
          : `/workspace/apply?path=organization&applicationId=${applicationId}`
        : "/workspace/professional-profile";
  return {
    query,
    back,
    courseId,
    role,
    params,
    invalidContext,
    needsOrganization
  };
}
