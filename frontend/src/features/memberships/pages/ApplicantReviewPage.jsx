import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import {
  ArrowLeft,
  BadgeCheck,
  BriefcaseBusiness,
  CheckCircle2,
  CircleAlert,
  Clock3,
  FileText,
  GraduationCap,
  Mail,
  MessageSquareText,
  Phone,
  RefreshCw,
  UserRound
} from "@/components/ui/icons.jsx";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import {
  useApproveOrganizationMembership,
  usePendingMembershipReview,
  useRejectOrganizationMembership,
  useRequestMembershipCorrection
} from "@/features/memberships/hooks/useMyMemberships.js";

const QUEUE_PATH = "/workspace/membership-requests";

const formatDate = (value) => {
  if (!value || Number.isNaN(new Date(value).getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
};

const formatFileSize = (size) => {
  if (!Number.isFinite(size) || size < 0) return "Size unavailable";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const applicantName = (applicant) =>
  [applicant?.firstName, applicant?.lastName].filter(Boolean).join(" ") ||
  "Applicant";

const initials = (applicant) =>
  [applicant?.firstName, applicant?.lastName]
    .filter(Boolean)
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("") || "A";

const historyLabels = {
  created: "Request created",
  requested: "Application submitted",
  rejoined: "Application resubmitted",
  approved: "Membership approved",
  rejected: "Application declined",
  correction_requested: "Corrections requested",
  suspended: "Membership suspended",
  ended: "Membership ended",
  role_changed: "Membership updated"
};

function ReviewSection({ title, description, icon: Icon, children }) {
  return (
    <Card className="min-w-0 space-y-5 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
          <Icon size={19} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-foreground text-base font-semibold">{title}</h2>
          {description && (
            <p className="text-muted-foreground mt-1 text-sm leading-6">
              {description}
            </p>
          )}
        </div>
      </div>
      {children}
    </Card>
  );
}

function DetailList({ items, emptyMessage }) {
  if (!items?.length) {
    return <p className="text-muted-foreground text-sm">{emptyMessage}</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item, index) => (
        <li
          key={`${item.title ?? item.name ?? item.organization}-${index}`}
          className="border-border bg-muted/20 min-w-0 rounded-lg border p-4"
        >
          <p className="text-foreground text-sm font-semibold">
            {item.title ?? item.name}
          </p>
          {item.institution && (
            <p className="text-muted-foreground mt-1 text-sm">
              {item.institution}
            </p>
          )}
          {item.organization && (
            <p className="text-muted-foreground mt-1 text-sm">
              {item.organization}
            </p>
          )}
          {item.year && (
            <p className="text-muted-foreground mt-1 text-xs">{item.year}</p>
          )}
          {(item.startDate || item.endDate) && (
            <p className="text-muted-foreground mt-1 text-xs">
              {item.startDate} – {item.endDate || "Present"}
            </p>
          )}
          {item.level && (
            <Badge tone="neutral" className="mt-2 capitalize">
              {item.level}
            </Badge>
          )}
          {typeof item.verified === "boolean" && (
            <span className="text-muted-foreground mt-2 inline-flex items-center gap-1.5 text-xs">
              {item.verified ? (
                <BadgeCheck className="text-success size-3.5" />
              ) : (
                <CircleAlert className="size-3.5" />
              )}
              {item.verified ? "Verified" : "Not verified"}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function ChipList({ items, emptyMessage }) {
  if (!items?.length) {
    return <p className="text-muted-foreground text-sm">{emptyMessage}</p>;
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => {
        const label = typeof item === "string" ? item : item.name;
        return (
          <li key={label}>
            <Badge tone="neutral">{label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

function CorrectionPanel({ action, applicant, busy, onOpenChange, onSubmit }) {
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const correction = action === "correction";
  const label = correction ? "Request corrections" : "Decline application";

  async function handleSubmit(event) {
    event.preventDefault();
    const message = feedback.trim();
    if (message.length < 3 || message.length > 1000) {
      setError("Enter feedback between 3 and 1,000 characters.");
      return;
    }

    setError("");
    const succeeded = await onSubmit(message);
    if (succeeded) onOpenChange(false);
  }

  return (
    <ResponsivePanel
      open={Boolean(action)}
      onOpenChange={onOpenChange}
      title={label}
      description={
        correction
          ? `Explain what ${applicantName(applicant)} should update. This feedback is shared with the applicant and the request remains pending.`
          : `Provide a clear reason for declining ${applicantName(applicant)}'s membership request.`
      }
      size="md"
      busy={busy}
      protectChanges
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="applicant-review-feedback"
            variant={correction ? "primary" : "danger"}
            disabled={busy || feedback.trim().length < 3}
          >
            {busy
              ? correction
                ? "Sending…"
                : "Declining…"
              : correction
                ? "Send correction request"
                : "Confirm rejection"}
          </Button>
        </div>
      }
    >
      <form
        id="applicant-review-feedback"
        className="space-y-4"
        onSubmit={handleSubmit}
      >
        <div className="border-border bg-muted/20 flex min-w-0 items-center gap-3 rounded-lg border p-3">
          {applicant?.profileImage?.url ? (
            <img
              src={applicant.profileImage.url}
              alt=""
              className="size-10 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold">
              {initials(applicant)}
            </span>
          )}
          <span className="text-foreground min-w-0 truncate text-sm font-semibold">
            {applicantName(applicant)}
          </span>
        </div>
        <label
          htmlFor="applicant-review-feedback-input"
          className="text-foreground block text-sm font-medium"
        >
          {correction ? "Corrections needed" : "Reason for rejection"}
        </label>
        <textarea
          id="applicant-review-feedback-input"
          value={feedback}
          onChange={(event) => {
            setFeedback(event.target.value);
            setError("");
          }}
          minLength={3}
          maxLength={1000}
          rows={5}
          required
          disabled={busy}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error
              ? "applicant-review-feedback-error"
              : "applicant-review-feedback-help"
          }
          className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring w-full resize-y rounded-lg border px-3 py-2.5 text-sm leading-6 outline-none focus-visible:ring-2 disabled:opacity-50"
          placeholder={
            correction
              ? "Describe the specific information or documents to update..."
              : "Explain why this request cannot be approved..."
          }
        />
        {error ? (
          <p
            id="applicant-review-feedback-error"
            role="alert"
            className="text-destructive text-sm"
          >
            {error}
          </p>
        ) : (
          <p
            id="applicant-review-feedback-help"
            className="text-muted-foreground flex justify-between gap-2 text-xs"
          >
            <span>Required · 3–1,000 characters</span>
            <span className="tabular-nums">{feedback.length}/1000</span>
          </p>
        )}
      </form>
    </ResponsivePanel>
  );
}

function ReviewHistory({ history }) {
  if (!history?.length) {
    return (
      <p className="text-muted-foreground text-sm">
        No previous review activity is recorded for this application.
      </p>
    );
  }

  return (
    <ol className="border-border ml-2 space-y-0 border-l pl-5">
      {history.map((item) => (
        <li key={item.id} className="relative pb-6 last:pb-0">
          <span className="bg-primary ring-card absolute top-1 -left-[1.55rem] grid size-3 place-items-center rounded-full ring-4" />
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <p className="text-foreground text-sm font-semibold">
              {historyLabels[item.action] ?? "Application activity"}
            </p>
            <time
              className="text-muted-foreground text-xs"
              dateTime={item.occurredAt}
            >
              {formatDate(item.occurredAt)}
            </time>
          </div>
          <p className="text-muted-foreground mt-1 text-xs">
            {item.actor.name}
            {item.actor.role ? ` · ${item.actor.role}` : ""}
          </p>
          {item.feedback && (
            <p className="border-border bg-muted/20 text-foreground mt-3 rounded-lg border p-3 text-sm leading-6 whitespace-pre-wrap">
              {item.feedback}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

function ApplicationDocuments({ documents, applicantId }) {
  if (!documents?.length) {
    return (
      <p className="text-muted-foreground text-sm">
        No resume or supporting documents were shared with this application.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {documents.map((document) => (
        <li key={document.id} className="min-w-0">
          <Link
            to={`/workspace/documents/${document.id}?memberId=${encodeURIComponent(applicantId)}`}
            className="border-border bg-background hover:bg-accent focus-visible:ring-ring flex min-h-16 min-w-0 items-center gap-3 rounded-lg border p-3 outline-none focus-visible:ring-2"
          >
            <FileText
              className="text-primary size-5 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="text-foreground block truncate text-sm font-medium">
                {document.title}
              </span>
              <span className="text-muted-foreground mt-1 block truncate text-xs">
                {document.type} · {document.originalName} ·{" "}
                {formatFileSize(document.size)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ApplicantReviewContent({ review, onAction, isBusy, isApproving }) {
  const { applicant, membership, professionalProfile, trainerProfile } = review;
  const trainer = membership.role === "trainer";

  return (
    <>
      <Card className="overflow-hidden p-0">
        <div className="bg-primary/[0.04] flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
          {applicant.profileImage?.url ? (
            <img
              src={applicant.profileImage.url}
              alt={`${applicantName(applicant)} profile`}
              className="border-border size-20 shrink-0 rounded-2xl border object-cover"
            />
          ) : (
            <div
              aria-label={`${applicantName(applicant)} initials`}
              className="border-primary/15 bg-primary/10 text-primary grid size-20 shrink-0 place-items-center rounded-2xl border text-xl font-semibold"
            >
              {initials(applicant)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-foreground text-xl font-semibold">
                {applicantName(applicant)}
              </h2>
              <Badge tone="warning">
                <Clock3 className="mr-1.5 size-3.5" aria-hidden="true" />
                Pending review
              </Badge>
              <Badge tone="neutral" className="capitalize">
                {membership.role}
              </Badge>
            </div>
            <div className="text-muted-foreground mt-3 flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:gap-x-5">
              <a
                href={`mailto:${applicant.email}`}
                className="inline-flex min-w-0 items-center gap-2 break-all hover:underline"
              >
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                {applicant.email}
              </a>
              {applicant.phone && (
                <a
                  href={`tel:${applicant.phone}`}
                  className="inline-flex items-center gap-2 hover:underline"
                >
                  <Phone className="size-4 shrink-0" aria-hidden="true" />
                  {applicant.phone}
                </a>
              )}
            </div>
            <p className="text-muted-foreground mt-3 text-xs">
              Submitted {formatDate(membership.submittedAt)}
            </p>
          </div>
        </div>
        <div className="border-border flex flex-col gap-3 border-t p-4 sm:flex-row sm:justify-end sm:p-5">
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() => onAction("correction")}
          >
            <MessageSquareText size={16} aria-hidden="true" />
            Request corrections
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() => onAction("reject")}
          >
            Reject
          </Button>
          <Button
            type="button"
            disabled={isBusy}
            onClick={() => onAction("approve")}
          >
            {isApproving ? "Approving…" : "Approve membership"}
          </Button>
        </div>
      </Card>

      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <ReviewSection
          title="Applicant summary"
          description="Professional profile information shared by the applicant."
          icon={UserRound}
        >
          {professionalProfile.headline && (
            <p className="text-foreground text-sm font-medium">
              {professionalProfile.headline}
            </p>
          )}
          <p className="text-muted-foreground text-sm leading-7 whitespace-pre-wrap">
            {professionalProfile.bio || "No profile summary was provided."}
          </p>
          <div>
            <h3 className="text-foreground mb-3 text-sm font-semibold">
              Skills
            </h3>
            <ChipList
              items={professionalProfile.skills}
              emptyMessage="No professional skills were provided."
            />
          </div>
        </ReviewSection>

        <ReviewSection
          title={trainer ? "Trainer qualifications" : "Education"}
          description={
            trainer
              ? "Relevant qualifications and trainer-specific experience."
              : "Education and qualifications submitted in the professional profile."
          }
          icon={GraduationCap}
        >
          <DetailList
            items={professionalProfile.qualifications}
            emptyMessage="No qualifications were provided."
          />
          {trainer && trainerProfile && (
            <div className="border-border border-t pt-4">
              {trainerProfile.professionalDetails.headline && (
                <p className="text-foreground mb-4 text-sm font-medium">
                  {trainerProfile.professionalDetails.headline}
                </p>
              )}
              <dl className="grid gap-3 sm:grid-cols-2">
                {trainerProfile.professionalDetails.specialization && (
                  <div>
                    <dt className="text-muted-foreground text-xs">
                      Specialization
                    </dt>
                    <dd className="text-foreground mt-1 text-sm font-medium">
                      {trainerProfile.professionalDetails.specialization}
                    </dd>
                  </div>
                )}
                {trainerProfile.professionalDetails.currentDesignation && (
                  <div>
                    <dt className="text-muted-foreground text-xs">
                      Current designation
                    </dt>
                    <dd className="text-foreground mt-1 text-sm font-medium">
                      {trainerProfile.professionalDetails.currentDesignation}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Industry experience
                  </dt>
                  <dd className="text-foreground mt-1 text-sm font-medium">
                    {trainerProfile.experience.industryYears} years
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Teaching experience
                  </dt>
                  <dd className="text-foreground mt-1 text-sm font-medium">
                    {trainerProfile.experience.teachingYears} years
                  </dd>
                </div>
              </dl>
            </div>
          )}
          {!trainer && (
            <div className="border-border border-t pt-4">
              <h3 className="text-foreground mb-3 text-sm font-semibold">
                Learning interests
              </h3>
              <ChipList
                items={professionalProfile.interests}
                emptyMessage="No learning interests were provided."
              />
            </div>
          )}
        </ReviewSection>

        {trainer && (
          <ReviewSection
            title="Competencies"
            description="Organization-specific competencies and skills on the trainer profile."
            icon={BriefcaseBusiness}
          >
            {trainerProfile?.professionalDetails.bio && (
              <p className="text-muted-foreground text-sm leading-7 whitespace-pre-wrap">
                {trainerProfile.professionalDetails.bio}
              </p>
            )}
            <div>
              <h3 className="text-foreground mb-3 text-sm font-semibold">
                Competencies
              </h3>
              <DetailList
                items={trainerProfile?.competencies}
                emptyMessage="No organization-specific competencies are available yet."
              />
            </div>
            <div>
              <h3 className="text-foreground mb-3 text-sm font-semibold">
                Trainer skills
              </h3>
              <ChipList
                items={trainerProfile?.skills}
                emptyMessage="No organization-specific trainer skills are available yet."
              />
            </div>
          </ReviewSection>
        )}

        <ReviewSection
          title="Experience"
          description="Employment and professional experience from the applicant's profile."
          icon={BriefcaseBusiness}
        >
          <DetailList
            items={professionalProfile.experience}
            emptyMessage="No professional experience was provided."
          />
        </ReviewSection>

        <ReviewSection
          title="Resume and supporting documents"
          description="Only files attached to this membership application are shown."
          icon={FileText}
        >
          <ApplicationDocuments
            documents={review.documents}
            applicantId={applicant.id}
          />
        </ReviewSection>

        <ReviewSection
          title="Application answers and notes"
          description="Written answers submitted with the membership request."
          icon={MessageSquareText}
        >
          <p className="text-muted-foreground text-sm leading-6">
            This application form does not collect separate answers or applicant
            notes. Profile details and attached application documents are shown
            above.
          </p>
        </ReviewSection>

        <ReviewSection
          title="Review history and feedback"
          description="Prior membership decisions and applicant-facing correction feedback."
          icon={Clock3}
        >
          <ReviewHistory history={review.history} />
        </ReviewSection>
      </div>
    </>
  );
}

export function ApplicantReviewPage() {
  const { membershipId } = useParams();
  const navigate = useNavigate();
  const [feedbackAction, setFeedbackAction] = useState(null);
  const {
    membership: viewerMembership,
    organizationId,
    isPending: membershipPending,
    isError: membershipError,
    refetch: refetchMembership
  } = useCurrentOrganizationMembership();
  const isAdmin = viewerMembership?.role === "admin";

  const reviewQuery = usePendingMembershipReview({
    organizationId,
    membershipId,
    enabled: isAdmin
  });
  const approveMutation = useApproveOrganizationMembership();
  const rejectMutation = useRejectOrganizationMembership();
  const correctionMutation = useRequestMembershipCorrection();

  const busy =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    correctionMutation.isPending;

  async function handleApprove() {
    try {
      await approveMutation.mutateAsync({ organizationId, membershipId });
      toast.success("Membership request approved.");
      navigate(QUEUE_PATH, { replace: true });
    } catch (error) {
      toast.error(error?.message || "Unable to approve this request.");
    }
  }

  async function handleReject(reason) {
    try {
      await rejectMutation.mutateAsync({
        organizationId,
        membershipId,
        reason
      });
      toast.success("Membership request rejected.");
      navigate(QUEUE_PATH, { replace: true });
      return true;
    } catch (error) {
      toast.error(error?.message || "Unable to reject this request.");
      return false;
    }
  }

  async function handleCorrection(feedback) {
    try {
      await correctionMutation.mutateAsync({
        organizationId,
        membershipId,
        feedback
      });
      toast.success("Correction feedback sent to the applicant.");
      return true;
    } catch (error) {
      toast.error(error?.message || "Unable to send correction feedback.");
      return false;
    }
  }

  if (membershipPending) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl space-y-4">
        <SectionSkeleton label="Checking organization access" rows={2} />
      </div>
    );
  }

  if (membershipError) {
    return (
      <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl space-y-6">
        <PageHeader title="Applicant review" eyebrow="Organization access" />
        <Card role="alert" className="space-y-4">
          <p className="text-muted-foreground text-sm">
            We couldn't confirm your organization administrator access.
          </p>
          <Button variant="outline" onClick={() => refetchMembership()}>
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </Button>
        </Card>
      </section>
    );
  }

  if (!organizationId || !isAdmin) {
    return (
      <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl space-y-6">
        <PageHeader title="Applicant review" eyebrow="Organization access" />
        <EmptyState
          title="Administrator access required"
          description="Select an organization where you are an approved administrator to review applicants."
        />
      </section>
    );
  }

  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-6 pb-10">
      <Button asChild variant="ghost" className="px-2">
        <Link to={QUEUE_PATH}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to membership requests
        </Link>
      </Button>
      <PageHeader
        eyebrow="Organization access"
        title="Applicant review"
        description="Review the information and files shared with this membership request before choosing a next step."
      />
      {reviewQuery.isPending ? (
        <SectionSkeleton label="Loading applicant review" rows={6} />
      ) : reviewQuery.isError ? (
        <Card role="alert" className="space-y-4">
          <div>
            <h2 className="text-foreground font-semibold">
              Unable to load this application
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {reviewQuery.error?.message ||
                "The request may have been reviewed already. Refresh the queue and try again."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => reviewQuery.refetch()}
              disabled={reviewQuery.isFetching}
            >
              <RefreshCw
                size={15}
                aria-hidden="true"
                className={reviewQuery.isFetching ? "animate-spin" : undefined}
              />
              Retry
            </Button>
            <Button asChild variant="outline">
              <Link to={QUEUE_PATH}>Return to queue</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <ApplicantReviewContent
          review={reviewQuery.data}
          isBusy={busy}
          isApproving={approveMutation.isPending}
          onAction={(action) => {
            if (action === "approve") {
              handleApprove();
            } else {
              setFeedbackAction(action);
            }
          }}
        />
      )}
      {reviewQuery.data && feedbackAction && (
        <CorrectionPanel
          key={feedbackAction}
          action={feedbackAction}
          applicant={reviewQuery.data.applicant}
          busy={
            feedbackAction === "reject"
              ? rejectMutation.isPending
              : correctionMutation.isPending
          }
          onOpenChange={(open) => {
            if (!open) setFeedbackAction(null);
          }}
          onSubmit={
            feedbackAction === "reject" ? handleReject : handleCorrection
          }
        />
      )}
    </section>
  );
}
