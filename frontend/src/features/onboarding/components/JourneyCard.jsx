import { Link, useNavigate } from "react-router";
import {
  ArrowRight,
  Building2,
  Check,
  Clock3,
  CircleAlert,
  GraduationCap
} from "@/components/ui/icons.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { useOrganizationStore } from "@/stores/organization.store.js";
import {
  applyUrl,
  describeJourney,
  journeyUrl
} from "../utils/workspaceJourney.js";

const dateLabel = (value) =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date(value)
      )
    : null;

/** A read-only timeline of independent backend decisions, never a local approval progress percentage. */
export function JourneyCard({
  entry,
  compact = false,
  canApply = false,
  wide = false
}) {
  const navigate = useNavigate();
  const select = useOrganizationStore((state) => state.selectMembership);
  const { membership, organization } = entry;
  const status = describeJourney(entry);
  const orgPath = membership.role === "admin";
  const trainer = membership.role === "trainer";
  const approved = membership.status === "approved" && !membership.endedAt;
  const rejected =
    membership.status === "rejected" || organization?.status === "rejected";
  const reviewDone = orgPath ? organization?.status === "active" : approved;
  const reviewLabel = reviewDone
    ? "Approved"
    : rejected
      ? "Not approved"
      : membership.endedAt
        ? "Ended"
        : membership.status === "suspended"
          ? "Suspended"
          : organization?.status &&
              !["active", "pending"].includes(organization.status)
            ? "Organisation unavailable"
            : "In review";
  const steps = [
    { label: "Personal account", state: "complete", detail: "Ready" },
    {
      label: orgPath ? "Organisation application" : "Membership request",
      state: "complete",
      detail: dateLabel(membership.requestedAt) || "Submitted"
    },
    {
      label: orgPath ? "Platform review" : "Organisation review",
      state: reviewDone ? "complete" : rejected ? "attention" : "current",
      detail: reviewLabel
    },
    ...(trainer
      ? [
          {
            label: "Trainer verification",
            state:
              entry.trainerStatus === "approved"
                ? "complete"
                : ["rejected", "suspended"].includes(entry.trainerStatus)
                  ? "attention"
                  : approved
                    ? "current"
                    : "waiting",
            detail: entry.trainerStatus
              ? entry.trainerStatus[0].toUpperCase() +
                entry.trainerStatus.slice(1)
              : entry.kind === "trainer-status-error"
                ? "Unable to check"
                : entry.kind === "trainer-status-loading"
                  ? "Checking verification"
                  : "Available after membership approval"
          }
        ]
      : []),
    {
      label: "Organisation workspace",
      state: entry.canEnterWorkspace ? "complete" : "waiting",
      detail: entry.canEnterWorkspace
        ? "Available"
        : rejected
          ? "Requires an approved application"
          : membership.endedAt
            ? "Membership ended"
            : membership.status === "suspended"
              ? "Access suspended"
              : entry.kind === "organization-unavailable"
                ? "Organisation unavailable"
                : "Waiting for access"
    }
  ];
  const reason =
    membership.rejectionReason ||
    membership.endReason ||
    entry.trainerProfile?.approval?.rejectionReason;
  const latestReviewFeedback = membership.reviewFeedback?.[0];
  const Icon = orgPath ? Building2 : GraduationCap;
  return (
    <Card
      role="region"
      aria-label={organization?.name || "Organisation unavailable"}
      className={`min-w-0 overflow-hidden rounded-2xl p-0 ${wide ? "grid lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)]" : ""}`}
    >
      <div
        className={`border-border bg-muted/20 border-b p-5 sm:p-6 ${wide ? "lg:flex lg:flex-col lg:justify-between lg:border-r lg:border-b-0" : ""}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
              <Icon size={22} />
            </span>
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs">
                {orgPath
                  ? "Organisation application"
                  : trainer
                    ? "Trainer membership"
                    : "Learner membership"}
              </p>
              <h2 className="text-foreground mt-1 text-lg font-semibold break-words">
                {organization?.name || "Organisation unavailable"}
              </h2>
            </div>
          </div>
          <Badge tone={status.tone}>{status.title}</Badge>
        </div>
        <p className="text-muted-foreground mt-4 text-sm leading-7">
          {status.description}
        </p>
      </div>
      <div
        className={`space-y-5 p-5 sm:p-6 ${wide ? "lg:flex lg:min-w-0 lg:flex-col lg:justify-center lg:p-7" : ""}`}
      >
        {!compact && (
          <ol
            aria-label={`Journey for ${organization?.name || "this organisation"}`}
            className={
              wide ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "space-y-4"
            }
          >
            {steps.map((step, index) => (
              <li
                key={step.label}
                className={`relative flex min-w-0 items-start gap-3 ${wide ? "border-border bg-muted/20 flex-col rounded-xl border p-3.5 sm:p-4" : ""}`}
              >
                {!wide && index < steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="bg-border absolute top-8 bottom-[-1rem] left-3.5 w-px"
                  />
                )}
                <span
                  className={`relative grid size-7 shrink-0 place-items-center rounded-full border ${step.state === "complete" ? "border-primary/20 bg-primary/10 text-primary" : step.state === "current" ? "border-primary bg-card text-primary" : step.state === "attention" ? "border-destructive/20 bg-destructive/10 text-destructive" : "border-border bg-muted text-muted-foreground"}`}
                >
                  {step.state === "complete" ? (
                    <Check size={14} />
                  ) : step.state === "attention" ? (
                    <CircleAlert size={13} />
                  ) : (
                    <Clock3 size={13} />
                  )}
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1 pt-0.5">
                  <h3 className="text-sm font-medium">{step.label}</h3>
                  <p className="text-muted-foreground text-xs leading-5">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
        {reason && (
          <div className="border-border bg-muted/30 rounded-xl border p-4">
            <h3 className="text-sm font-semibold">Decision details</h3>
            <p className="text-muted-foreground mt-2 text-sm leading-7 whitespace-pre-wrap">
              {reason}
            </p>
          </div>
        )}
        {latestReviewFeedback && (
          <div className="border-info-border bg-info-surface/40 rounded-xl border p-4">
            <h3 className="text-sm font-semibold">Update requested</h3>
            <p className="text-muted-foreground mt-2 text-sm leading-7 whitespace-pre-wrap">
              {latestReviewFeedback.feedback}
            </p>
            <p className="text-muted-foreground mt-2 text-xs">
              {dateLabel(latestReviewFeedback.occurredAt) || "Recently"}
            </p>
          </div>
        )}
        {entry.kind === "trainer-status-error" && (
          <Button
            variant="outline"
            onClick={() => entry.trainerQuery?.refetch()}
          >
            Retry trainer status
          </Button>
        )}
        <div className="flex flex-wrap gap-2">
          {compact ? (
            <Button asChild>
              <Link to={journeyUrl(organization?.id)}>
                View my journey
                <ArrowRight size={15} />
              </Link>
            </Button>
          ) : (
            <>
              {entry.canEnterWorkspace && (
                <Button
                  onClick={() => {
                    if (select(membership)) navigate("/workspace");
                  }}
                >
                  Open workspace
                  <ArrowRight size={15} />
                </Button>
              )}
              {trainer && entry.canEnterWorkspace && (
                <Button asChild variant="outline">
                  <Link to="/workspace/trainer-profiles">
                    Review trainer profile
                  </Link>
                </Button>
              )}
              {orgPath && organization?.status === "pending" && (
                <Button asChild variant="outline">
                  <Link
                    to={`/workspace/apply?path=organization&applicationId=${organization.id}`}
                  >
                    View application and documents
                  </Link>
                </Button>
              )}
              {canApply && (rejected || membership.endedAt) && (
                <Button asChild>
                  <Link
                    to={`${applyUrl(orgPath ? "organization" : "individual", !orgPath && organization?.status === "active" ? organization.id : undefined)}&new=1`}
                  >
                    Review a new application
                    <ArrowRight size={15} />
                  </Link>
                </Button>
              )}
              {!orgPath && (
                <Button asChild variant="outline">
                  <Link to="/workspace/professional-profile">
                    Professional profile
                  </Link>
                </Button>
              )}
              {!entry.canEnterWorkspace && (
                <Button asChild variant="ghost">
                  <Link to="/workspace/support?scope=account">Get help</Link>
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
