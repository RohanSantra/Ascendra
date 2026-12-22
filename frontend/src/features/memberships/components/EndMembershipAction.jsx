import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useEndOrganizationMembership } from "@/features/memberships/hooks/useMyMemberships.js";
import { useAuthStore } from "@/stores/auth.store.js";

/** Organization administrators close a membership through the existing scoped API. */
export function EndMembershipAction({ organizationId, member }) {
  const { role } = useCurrentOrganizationMembership();
  const viewer = useAuthStore((state) => state.user?.id || state.user?._id);
  const mutation = useEndOrganizationMembership();
  const [open, setOpen] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const submitting = useRef(false);
  if (
    role !== "admin" ||
    !organizationId ||
    member.endedAt ||
    member.status !== "approved" ||
    member.user.id === viewer
  )
    return null;

  async function endMembership() {
    if (submitting.current || mutation.isPending) return;
    submitting.current = true;
    try {
      await mutation.mutateAsync({
        organizationId,
        membershipId: member.id,
        reason: reason.trim()
      });
      setConfirm(false);
      setOpen(false);
      setReason("");
      toast.success("Membership ended.", {
        description:
          "Organization access has been removed and the member's records remain available in history."
      });
    } catch (failure) {
      setConfirm(false);
      setError(
        failure.message || "The membership could not be ended. Try again."
      );
      toast.error("Unable to end membership", { description: failure.message });
    } finally {
      submitting.current = false;
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        End membership
      </Button>
      <ResponsivePanel
        open={open}
        onOpenChange={setOpen}
        title="End organization membership"
        description={`Review the consequences of ending ${member.user.name}'s membership.`}
        busy={mutation.isPending}
        protectChanges
        size="md"
      >
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim().length < 10) {
              setError("Enter a meaningful reason of at least 10 characters.");
              return;
            }
            setError("");
            setConfirm(true);
          }}
        >
          <div className="bg-muted/40 space-y-2 rounded-lg p-4 text-sm">
            <p>
              The member will lose organization access. Their courses, learning
              progress, certificates, and membership history will be retained.
            </p>
            <p>
              They can apply again later or request membership in another
              organization, subject to its approval.
            </p>
            {member.role === "trainer" && (
              <p>
                Trainer eligibility will be suspended. Review any outstanding
                teaching assignments separately.
              </p>
            )}
          </div>
          <label className="grid gap-2 text-sm font-medium">
            Reason for ending membership
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={4}
              value={reason}
              disabled={mutation.isPending}
              onChange={(event) => setReason(event.target.value)}
              className="border-input bg-background rounded-lg border px-3 py-2 font-normal"
              aria-describedby="end-membership-reason-help"
            />
          </label>
          <p
            id="end-membership-reason-help"
            className="text-muted-foreground text-xs"
          >
            Use at least 10 characters. This reason and your decision will
            appear in the membership history.
          </p>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending || reason.trim().length < 10}
            >
              Review ending membership
            </Button>
          </div>
        </form>
      </ResponsivePanel>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`End ${member.user.name}'s membership?`}
        description="Confirm that organization access should end now. Historical records will remain available, and a new application will be required to rejoin."
        confirmLabel="Confirm end membership"
        destructive
        pending={mutation.isPending}
        onConfirm={endMembership}
      />
    </>
  );
}
