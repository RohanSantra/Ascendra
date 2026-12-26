import { apiClient } from "@/lib/api/apiClient.js";

const courseIdPattern = /^[a-f\d]{24}$/i;

function assertId(value, label) {
  if (typeof value !== "string" || !courseIdPattern.test(value)) {
    throw new Error(`A valid ${label} is required.`);
  }
}

export async function getMyCourseEnrollmentRequests({
  organizationId,
  signal
}) {
  return (
    await apiClient.get("/courses/enrollment-requests/me", {
      organizationId,
      signal
    })
  ).data.data;
}

export async function getCourseEnrollmentRequests({
  organizationId,
  courseId,
  signal
}) {
  assertId(courseId, "course ID");
  return (
    await apiClient.get(`/courses/${courseId}/enrollment-requests`, {
      organizationId,
      signal
    })
  ).data.data;
}

export async function createCourseEnrollmentRequest({
  organizationId,
  courseId
}) {
  assertId(courseId, "course ID");
  return (
    await apiClient.post(
      `/courses/${courseId}/enrollment-requests`,
      {},
      { organizationId }
    )
  ).data.data;
}

export async function decideCourseEnrollmentRequest({
  organizationId,
  requestId,
  decision
}) {
  assertId(requestId, "request ID");
  return (
    await apiClient.patch(
      `/courses/enrollment-requests/${requestId}/decision`,
      { decision },
      { organizationId }
    )
  ).data.data;
}

export async function getMyCourseInvitations({ organizationId, signal }) {
  return (
    await apiClient.get("/courses/enrollment-invitations/me", {
      organizationId,
      signal
    })
  ).data.data;
}

export async function getCourseInvitations({
  organizationId,
  courseId,
  signal
}) {
  assertId(courseId, "course ID");
  return (
    await apiClient.get(`/courses/${courseId}/enrollment-invitations`, {
      organizationId,
      signal
    })
  ).data.data;
}

export async function createCourseInvitation({
  organizationId,
  courseId,
  traineeId
}) {
  assertId(courseId, "course ID");
  assertId(traineeId, "trainee ID");
  return (
    await apiClient.post(
      `/courses/${courseId}/enrollment-invitations`,
      { traineeId },
      { organizationId }
    )
  ).data.data;
}

export async function respondToCourseInvitation({
  organizationId,
  invitationId,
  response
}) {
  assertId(invitationId, "invitation ID");
  return (
    await apiClient.patch(
      `/courses/enrollment-invitations/${invitationId}/respond`,
      { response },
      { organizationId }
    )
  ).data.data;
}

export async function revokeCourseInvitation({
  organizationId,
  invitationId,
  reason
}) {
  assertId(invitationId, "invitation ID");
  return (
    await apiClient.patch(
      `/courses/enrollment-invitations/${invitationId}/revoke`,
      { reason },
      { organizationId }
    )
  ).data.data;
}
