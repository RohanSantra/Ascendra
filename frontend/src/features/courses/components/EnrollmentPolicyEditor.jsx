import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import {
  getEnrollmentPolicy,
  updateEnrollmentPolicy
} from "@/features/courses/api/curriculum.api.js";

/** Uses a revision to prevent one manager overwriting another manager's changes. */
export function EnrollmentPolicyEditor({ organizationId, courseId, status }) {
  const viewerId = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const queryKey = [
    "course-enrollment-policy",
    organizationId,
    courseId,
    viewerId
  ];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      getEnrollmentPolicy({ organizationId, courseId, signal }),
    enabled: Boolean(organizationId && courseId)
  });
  return query.data ? (
    <PolicyForm
      key={`${organizationId}:${courseId}:${viewerId}`}
      {...{ organizationId, courseId, status, queryKey, query }}
    />
  ) : (
    <QueryState
      query={query}
      label="Loading enrollment policy"
      variant="enrollmentPolicyForm"
      rows={3}
    />
  );
}
function PolicyForm({ organizationId, courseId, status, queryKey, query }) {
  const client = useQueryClient();
  const [capacity, setCapacity] = useState(query.data.capacity ?? "");
  const [enrollmentOpen, setEnrollmentOpen] = useState(
    query.data.enrollmentOpen
  );
  const [enrollmentMode, setEnrollmentMode] = useState(
    query.data.enrollmentMode ?? "open"
  );
  const [revision, setRevision] = useState(query.data.revision);
  const [reason, setReason] = useState("");
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [reloadError, setReloadError] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      updateEnrollmentPolicy({
        organizationId,
        courseId,
        payload: {
          capacity: capacity === "" ? null : Number(capacity),
          enrollmentOpen,
          enrollmentMode,
          expectedRevision: revision,
          reason: reason.trim()
        }
      }),
    onSuccess: async (policy) => {
      setRevision(policy.revision);
      setDirty(false);
      setReason("");
      client.setQueryData(queryKey, policy);
      await Promise.all(
        ["courses", "course-preview", "learning-home"].map((key) =>
          client.invalidateQueries({ queryKey: [key] })
        )
      );
    }
  });
  async function reload() {
    setReloadError("");
    const result = await query.refetch();
    if (result.error) {
      setReloadError(result.error.message);
      return;
    }
    setCapacity(result.data.capacity ?? "");
    setEnrollmentOpen(result.data.enrollmentOpen);
    setEnrollmentMode(result.data.enrollmentMode ?? "open");
    setRevision(result.data.revision);
    setReason("");
    setDirty(false);
    mutation.reset();
    setDiscard(false);
  }
  return (
    <Card className="space-y-4">
      <h2 className="font-semibold">Enrollment availability</h2>
      <p className="text-muted-foreground text-sm">
        {query.data.occupiedSeats} occupied seats. Completed enrollments retain
        their seat; withdrawn and cancelled enrollments release it.
      </p>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
        onChange={() => setDirty(true)}
      >
        <fieldset
          disabled={
            mutation.isPending || !["draft", "published"].includes(status)
          }
          className="space-y-4"
        >
          <label className="block text-sm">
            Capacity (leave blank for unlimited)
            <input
              aria-label="Course capacity"
              type="number"
              min="1"
              max="100000"
              step="1"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 mt-2 block min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-sm transition outline-none focus-visible:ring-2"
            />
          </label>
          <label className="border-border hover:bg-muted/30 has-[:focus-visible]:ring-ring/40 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors has-[:focus-visible]:ring-2">
            <input
              type="checkbox"
              checked={enrollmentOpen}
              onChange={(event) => setEnrollmentOpen(event.target.checked)}
            />
            Accept new enrollments when published
          </label>
          <label className="block text-sm">
            Enrollment access
            <select
              aria-label="Enrollment access mode"
              value={enrollmentMode}
              onChange={(event) => setEnrollmentMode(event.target.value)}
              className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 mt-2 block min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-sm transition outline-none focus-visible:ring-2"
            >
              <option value="open">Open — learners enroll directly</option>
              <option value="approval_required">
                Approval required — learners request access
              </option>
              <option value="invitation_only">
                Invitation only — managers invite learners
              </option>
            </select>
          </label>
          <label className="block text-sm">
            Reason for changing enrollment policy
            <textarea
              required
              minLength={10}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 mt-2 block min-h-28 w-full rounded-xl border px-3.5 py-2.5 text-sm leading-6 transition outline-none focus-visible:ring-2"
            />
          </label>
          <Button
            type="submit"
            disabled={!dirty || reason.trim().length < 10}
            loading={mutation.isPending}
          >
            Save enrollment policy
          </Button>
        </fieldset>
      </form>
      {mutation.isSuccess && !dirty && (
        <p role="status" className="text-sm">
          Enrollment policy saved.
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-destructive text-sm">
          {mutation.error.message}
        </p>
      )}
      {reloadError && (
        <p role="alert" className="text-destructive text-sm">
          {reloadError}
        </p>
      )}
      <Button
        variant="outline"
        disabled={query.isFetching || mutation.isPending}
        onClick={() => (dirty ? setDiscard(true) : reload())}
      >
        Reload policy
      </Button>
      <UnsavedChangesGuard dirty={dirty} />
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard policy edits?"
        description="Reload the latest enrollment policy and discard your unsaved changes."
        confirmLabel="Discard and reload"
        pending={query.isFetching}
        onConfirm={reload}
      />
    </Card>
  );
}
