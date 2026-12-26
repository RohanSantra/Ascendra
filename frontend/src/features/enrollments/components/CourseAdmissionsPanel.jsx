import { Link } from "react-router";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import {
  useMyCourseEnrollmentRequests,
  useMyCourseInvitations,
  useRespondToCourseInvitation
} from "@/features/enrollments/hooks/useCourseAdmissions.js";

function statusLabel(status = "") {
  return status.replaceAll("_", " ");
}

function CourseAdmissionsList({ title, items, kind, onRespond, pendingId }) {
  if (!items.length) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-foreground text-sm font-semibold">{title}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const courseId = item.course?.id ?? item.course?._id;
          const courseTitle = item.course?.title ?? "Course";
          const canRespond = kind === "invitation" && item.status === "pending";
          return (
            <Card key={item._id} className="space-y-3">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">
                    {courseTitle}
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {kind === "request"
                      ? "Enrollment request"
                      : "Course invitation"}
                  </p>
                </div>
                <Badge
                  tone={
                    item.status === "pending"
                      ? "warning"
                      : item.status === "approved" || item.status === "accepted"
                        ? "success"
                        : "neutral"
                  }
                  className="shrink-0 capitalize"
                >
                  {statusLabel(item.status)}
                </Badge>
              </div>
              {canRespond && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={Boolean(pendingId)}
                    loading={pendingId === item._id}
                    onClick={() => onRespond(item._id, "accept")}
                  >
                    Accept invitation
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(pendingId)}
                    onClick={() => onRespond(item._id, "decline")}
                  >
                    Decline
                  </Button>
                </div>
              )}
              {courseId && (
                <Link
                  to={`/workspace/course-catalogue/${courseId}`}
                  className="text-primary text-xs hover:underline"
                >
                  View course details
                </Link>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export function CourseAdmissionsPanel({ organizationId }) {
  const requests = useMyCourseEnrollmentRequests(organizationId);
  const invitations = useMyCourseInvitations(organizationId);
  const respond = useRespondToCourseInvitation();
  const requestItems = requests.data ?? [];
  const invitationItems = invitations.data ?? [];

  async function answerInvitation(invitationId, response) {
    await respond.mutateAsync({ organizationId, invitationId, response });
  }

  if (
    !requestItems.length &&
    !invitationItems.length &&
    !requests.isError &&
    !invitations.isError
  ) {
    return null;
  }

  return (
    <div className="space-y-5">
      {(requests.isError || invitations.isError || respond.isError) && (
        <p role="alert" className="text-destructive text-sm">
          {requests.error?.message ??
            invitations.error?.message ??
            respond.error?.message}
        </p>
      )}
      <CourseAdmissionsList
        title="Enrollment requests"
        items={requestItems}
        kind="request"
      />
      <CourseAdmissionsList
        title="Course invitations"
        items={invitationItems}
        kind="invitation"
        pendingId={respond.isPending ? respond.variables?.invitationId : null}
        onRespond={answerInvitation}
      />
    </div>
  );
}
