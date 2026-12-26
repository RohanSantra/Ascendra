import { useMemo, useState } from "react";
import { OrganizationMemberPicker } from "@/components/shared/MemberIdentity.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import {
  useCourseEnrollmentRequests,
  useCourseInvitations,
  useCreateCourseInvitation,
  useDecideCourseEnrollmentRequest,
  useRevokeCourseInvitation
} from "@/features/enrollments/hooks/useCourseAdmissions.js";

const fieldClass =
  "border-input bg-background text-foreground min-h-11 w-full rounded-xl border px-3 py-2.5 text-sm";

export function CourseAdmissionManager({ organizationId, courses }) {
  const options = useMemo(
    () =>
      courses
        .map((course) => ({
          id: String(course.id ?? course._id ?? ""),
          title: course.title ?? "Untitled course",
          mode: course.enrollmentMode ?? "open"
        }))
        .filter((course) => course.id),
    [courses]
  );
  const [courseId, setCourseId] = useState(options[0]?.id ?? "");
  const [traineeId, setTraineeId] = useState("");
  const [error, setError] = useState("");
  const selectedCourse = options.find((course) => course.id === courseId);
  const requests = useCourseEnrollmentRequests(organizationId, courseId);
  const invitations = useCourseInvitations(organizationId, courseId);
  const decide = useDecideCourseEnrollmentRequest();
  const createInvitation = useCreateCourseInvitation();
  const revokeInvitation = useRevokeCourseInvitation();
  const mutationPending =
    decide.isPending ||
    createInvitation.isPending ||
    revokeInvitation.isPending;

  if (!options.length) return null;

  async function run(action) {
    setError("");
    try {
      await action();
    } catch (actionError) {
      setError(actionError.message);
    }
  }

  return (
    <Card className="space-y-5">
      <div>
        <h2 className="text-foreground text-sm font-semibold">
          Enrollment requests and invitations
        </h2>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          Review learner requests or manage invitations for a course. Every
          approval and acceptance is checked against current membership and
          available capacity.
        </p>
      </div>

      <label className="block space-y-1.5 text-sm">
        Course
        <select
          className={fieldClass}
          value={courseId}
          onChange={(event) => {
            setCourseId(event.target.value);
            setError("");
          }}
        >
          {options.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </select>
      </label>

      {selectedCourse?.mode === "approval_required" && (
        <section className="space-y-3">
          <h3 className="text-sm font-medium">Pending requests</h3>
          {requests.isPending ? (
            <p className="text-muted-foreground text-sm">Loading requests…</p>
          ) : requests.isError ? (
            <p role="alert" className="text-destructive text-sm">
              {requests.error.message}
            </p>
          ) : (requests.data ?? []).length ? (
            <div className="space-y-2">
              {requests.data.map((request) => (
                <div
                  key={request._id}
                  className="border-border flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <p className="text-sm">
                    {[request.trainee?.firstName, request.trainee?.lastName]
                      .filter(Boolean)
                      .join(" ") || "Organization learner"}
                    <span className="text-muted-foreground ml-2 text-xs">
                      requested{" "}
                      {request.createdAt
                        ? new Date(request.createdAt).toLocaleDateString()
                        : ""}
                    </span>
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={mutationPending}
                      onClick={() =>
                        run(() =>
                          decide.mutateAsync({
                            organizationId,
                            requestId: request._id,
                            decision: "approve"
                          })
                        )
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={mutationPending}
                      onClick={() =>
                        run(() =>
                          decide.mutateAsync({
                            organizationId,
                            requestId: request._id,
                            decision: "reject"
                          })
                        )
                      }
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              No learners are waiting for approval.
            </p>
          )}
        </section>
      )}

      {selectedCourse?.mode === "invitation_only" && (
        <section className="space-y-3">
          <h3 className="text-sm font-medium">Invite a learner</h3>
          <OrganizationMemberPicker
            id="course-invitation-trainee"
            value={traineeId}
            onChange={setTraineeId}
            placeholder="Choose an approved trainee"
            role="trainee"
          />
          <Button
            disabled={!traineeId || mutationPending}
            loading={createInvitation.isPending}
            onClick={() =>
              run(async () => {
                await createInvitation.mutateAsync({
                  organizationId,
                  courseId,
                  traineeId
                });
                setTraineeId("");
              })
            }
          >
            Send course invitation
          </Button>
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Pending invitations</h3>
            {invitations.isPending ? (
              <p className="text-muted-foreground text-sm">
                Loading invitations…
              </p>
            ) : invitations.isError ? (
              <p role="alert" className="text-destructive text-sm">
                {invitations.error.message}
              </p>
            ) : (invitations.data ?? []).length ? (
              invitations.data.map((invitation) => (
                <div
                  key={invitation._id}
                  className="border-border flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <p className="text-sm">
                    {[
                      invitation.trainee?.firstName,
                      invitation.trainee?.lastName
                    ]
                      .filter(Boolean)
                      .join(" ") || "Organization learner"}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={mutationPending}
                    loading={
                      revokeInvitation.isPending &&
                      revokeInvitation.variables?.invitationId ===
                        invitation._id
                    }
                    onClick={() =>
                      run(() =>
                        revokeInvitation.mutateAsync({
                          organizationId,
                          invitationId: invitation._id
                        })
                      )
                    }
                  >
                    Withdraw invitation
                  </Button>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground text-sm">
                No pending invitations.
              </p>
            )}
          </div>
        </section>
      )}

      {selectedCourse?.mode === "open" && (
        <p className="text-muted-foreground text-sm">
          This course allows direct enrollment. Change its enrollment mode in
          course settings to require approval or invitations.
        </p>
      )}

      {(error || decide.isError || createInvitation.isError) && (
        <p role="alert" className="text-destructive text-sm">
          {error || decide.error?.message || createInvitation.error?.message}
        </p>
      )}
    </Card>
  );
}
