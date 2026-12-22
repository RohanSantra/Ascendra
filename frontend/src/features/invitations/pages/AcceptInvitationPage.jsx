import { ApplicationReadiness } from "@/features/users/components/ApplicationReadiness.jsx";
import { useProfessionalReadiness } from "@/features/users/hooks/useProfessionalReadiness.js";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";

import { useAcceptOrganizationInvitation } from "@/features/invitations/hooks/useInvitations.js";
import { acceptInvitationSchema } from "@/features/invitations/schemas/invitation.schema.js";
import { useAuthStore } from "@/stores/auth.store.js";

/**
 * Accepts an organization invitation for the currently authenticated user.
 *
 * The backend validates token authenticity, expiry, organization status,
 * recipient email and membership lifecycle inside a transaction.
 */
export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const readiness = useProfessionalReadiness();
  const user = useAuthStore((state) => state.user);
  const authStatus = useAuthStore((state) => state.status);

  const [submissionError, setSubmissionError] = useState("");

  const acceptInvitation = useAcceptOrganizationInvitation();

  const token = searchParams.get("token") ?? "";
  const tokenValidation = acceptInvitationSchema.safeParse({ token });

  async function handleAccept() {
    setSubmissionError("");

    if (!tokenValidation.success) {
      setSubmissionError("This invitation link is invalid or incomplete.");
      return;
    }

    try {
      if (!readiness.ready) {
        setSubmissionError(
          "Upload your resume and qualification certificate before accepting this invitation."
        );
        return;
      }
      await acceptInvitation.mutateAsync(token);

      toast.success("Organization invitation accepted.");

      navigate("/workspace", {
        replace: true
      });
    } catch (error) {
      setSubmissionError(error?.message || "Unable to accept this invitation.");
    }
  }

  if (!tokenValidation.success) {
    return (
      <main className="mx-auto grid min-h-[65vh] w-full max-w-xl content-center px-4 py-10 sm:px-6 sm:py-14">
        <Card className="space-y-5">
          <h1 className="text-xl font-semibold">Invalid invitation link</h1>

          <p className="text-muted-foreground text-sm">
            The invitation link is missing a valid token. Open the complete
            invitation link from the email you received, or contact the
            organization administrator for a new invitation.
          </p>

          <Button asChild variant="outline">
            <Link to="/">Return to Ascendra</Link>
          </Button>
        </Card>
      </main>
    );
  }

  if (authStatus === "unknown" || authStatus === "initializing") {
    return (
      <main className="mx-auto grid min-h-[65vh] w-full max-w-xl content-center px-4 py-10 sm:px-6 sm:py-14">
        <p role="status" className="text-muted-foreground text-center text-sm">
          Checking your account session...
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto grid min-h-[65vh] w-full max-w-xl content-center px-4 py-10 sm:px-6 sm:py-14">
        <Card className="space-y-6">
          <div className="space-y-2">
            <p className="text-primary text-sm font-medium">
              Organization invitation
            </p>

            <h1 className="text-xl font-semibold">
              Sign in to accept your invitation
            </h1>

            <p className="text-muted-foreground text-sm">
              Sign in using the email address to which this invitation was sent.
              If you do not have an Ascendra account yet, register with that
              same email address first.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild>
              <Link
                to="/sign-in"
                state={{
                  from: {
                    pathname: "/accept-invitation",
                    search: `?token=${encodeURIComponent(token)}`
                  }
                }}
              >
                Sign in
              </Link>
            </Button>

            <Button asChild variant="outline">
              <Link
                to="/register"
                state={{
                  from: {
                    pathname: "/accept-invitation",
                    search: `?token=${encodeURIComponent(token)}`
                  }
                }}
              >
                Create an account
              </Link>
            </Button>
          </div>

          <p className="text-muted-foreground text-xs">
            After signing in or registering, you will return here to complete
            acceptance.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto grid min-h-[65vh] w-full max-w-xl content-center px-4 py-10 sm:px-6 sm:py-14">
      <Card className="space-y-6">
        <ApplicationReadiness />
        <div className="space-y-2">
          <p className="text-primary text-sm font-medium">
            Organization invitation
          </p>

          <h1 className="text-xl font-semibold">Accept your invitation</h1>

          <p className="text-muted-foreground text-sm">
            You are signed in as{" "}
            <span className="text-foreground font-medium">{user.email}</span>.
            Continue to accept the invitation.
          </p>
        </div>

        <div className="border-border bg-muted/40 rounded-xl border p-4 sm:p-5">
          <p className="text-muted-foreground text-sm">
            For security, the backend verifies that your account email matches
            the email address to which the invitation was sent.
          </p>
        </div>

        {submissionError ? (
          <p
            role="alert"
            className="border-destructive/30 bg-destructive/10 text-destructive rounded-xl border p-3.5 text-sm leading-6"
          >
            {submissionError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button asChild variant="outline">
            <Link to="/workspace">Cancel</Link>
          </Button>

          <Button
            type="button"
            onClick={handleAccept}
            disabled={acceptInvitation.isPending}
            loading={acceptInvitation.isPending}
          >
            {acceptInvitation.isPending
              ? "Accepting invitation..."
              : "Accept invitation"}
          </Button>
        </div>
      </Card>
    </main>
  );
}
