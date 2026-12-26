import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import {
  createCourseEnrollmentRequest,
  createCourseInvitation,
  decideCourseEnrollmentRequest,
  getCourseEnrollmentRequests,
  getCourseInvitations,
  getMyCourseEnrollmentRequests,
  getMyCourseInvitations,
  respondToCourseInvitation,
  revokeCourseInvitation
} from "@/features/enrollments/api/courseAdmissions.api.js";

const viewerId = (state) =>
  state.user?.id ?? state.user?._id ?? state.user?.userId ?? null;

export const courseAdmissionKeys = {
  organization: (organizationId) => ["course-admissions", organizationId],
  mine: (organizationId, id, role, kind) => [
    ...courseAdmissionKeys.organization(organizationId),
    "mine",
    id,
    role,
    kind
  ],
  course: (organizationId, courseId, id, role, kind) => [
    ...courseAdmissionKeys.organization(organizationId),
    "course",
    courseId,
    id,
    role,
    kind
  ]
};

function useAdmissionMutation(mutationFn) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (_result, variables) => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: courseAdmissionKeys.organization(variables.organizationId)
        }),
        client.invalidateQueries({ queryKey: ["courses"] }),
        client.invalidateQueries({
          queryKey: ["course-preview", variables.organizationId]
        }),
        client.invalidateQueries({
          queryKey: ["course-enrollment-policy", variables.organizationId]
        }),
        client.invalidateQueries({
          queryKey: ["learning-home", variables.organizationId]
        }),
        client.invalidateQueries({
          queryKey: ["enrollments", variables.organizationId]
        })
      ]);
    }
  });
}

export function useMyCourseEnrollmentRequests(organizationId) {
  const id = useAuthStore(viewerId);
  const { role } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: courseAdmissionKeys.mine(organizationId, id, role, "requests"),
    queryFn: ({ signal }) =>
      getMyCourseEnrollmentRequests({ organizationId, signal }),
    enabled: Boolean(organizationId && id && role === "trainee")
  });
}

export function useCourseEnrollmentRequests(organizationId, courseId) {
  const id = useAuthStore(viewerId);
  const { role } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: courseAdmissionKeys.course(
      organizationId,
      courseId,
      id,
      role,
      "requests"
    ),
    queryFn: ({ signal }) =>
      getCourseEnrollmentRequests({ organizationId, courseId, signal }),
    enabled: Boolean(
      organizationId && courseId && ["admin", "trainer"].includes(role)
    )
  });
}

export function useMyCourseInvitations(organizationId) {
  const id = useAuthStore(viewerId);
  const { role } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: courseAdmissionKeys.mine(organizationId, id, role, "invitations"),
    queryFn: ({ signal }) => getMyCourseInvitations({ organizationId, signal }),
    enabled: Boolean(organizationId && id && role === "trainee")
  });
}

export function useCourseInvitations(organizationId, courseId) {
  const id = useAuthStore(viewerId);
  const { role } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: courseAdmissionKeys.course(
      organizationId,
      courseId,
      id,
      role,
      "invitations"
    ),
    queryFn: ({ signal }) =>
      getCourseInvitations({ organizationId, courseId, signal }),
    enabled: Boolean(
      organizationId && courseId && ["admin", "trainer"].includes(role)
    )
  });
}

export const useCreateCourseEnrollmentRequest = () =>
  useAdmissionMutation(createCourseEnrollmentRequest);
export const useDecideCourseEnrollmentRequest = () =>
  useAdmissionMutation(decideCourseEnrollmentRequest);
export const useCreateCourseInvitation = () =>
  useAdmissionMutation(createCourseInvitation);
export const useRespondToCourseInvitation = () =>
  useAdmissionMutation(respondToCourseInvitation);
export const useRevokeCourseInvitation = () =>
  useAdmissionMutation(revokeCourseInvitation);
