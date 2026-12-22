import { Link, useSearchParams } from "react-router";

import {
  ArrowLeft,
  ArrowRight,
  FileText,
  RefreshCw,
  Route,
  Clock3,
  CheckCircle2,
  Building2,
  UserRound,
  Trash2
} from "@/components/ui/icons.jsx";

import { useMembershipOverview } from "@/features/memberships/hooks/useMembershipOverview.js";
import { useOnboardingProgress } from "../hooks/useOnboardingProgress.js";
import { JourneyCard } from "../components/JourneyCard.jsx";
import { getAccountJourney, applyUrl } from "../utils/workspaceJourney.js";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { StatCard } from "@/components/ui/StatCard.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { cn } from "@/lib/utils/cn.js";

/**
 * Shows the three stages people can expect, without implying an unverified
 * approval percentage or a shared status across independent requests.
 */
function JourneyRoadmap() {
  const steps = [
    {
      title: "Choose your path",
      description: "Apply to create an organization or request membership.",
      icon: FileText
    },
    {
      title: "Follow the review",
      description: "See each request's status and any action needed from you.",
      icon: Clock3
    },
    {
      title: "Enter your workspace",
      description: "Open organization tools when access has been approved.",
      icon: Building2
    }
  ];

  return (
    <Card className="space-y-5">
      <div>
        <p className="text-secondary text-xs font-semibold tracking-wide uppercase">
          Your path
        </p>
        <h2 className="mt-1 text-base font-semibold tracking-tight">
          Three clear steps
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Each application and membership request has its own review and next
          step.
        </p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map(({ title, description, icon: Icon }, index) => (
          <li
            key={title}
            className="border-border bg-muted/20 flex min-w-0 items-start gap-3 rounded-xl border p-3.5"
          >
            <span className="border-primary/15 bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg border text-xs font-semibold tabular-nums">
              {index + 1}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Icon
                  size={15}
                  className="text-secondary shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold">{title}</h3>
              </div>
              <p className="text-muted-foreground mt-1.5 text-xs leading-5">
                {description}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Summarizes the states users usually need to check before opening a request. */
function JourneyOverview({ entries, pendingCount, activeCount }) {
  const metrics = [
    {
      label: "Submitted journeys",
      value: entries.length,
      detail: "Applications and membership requests",
      icon: FileText
    },
    {
      label: "Awaiting review",
      value: pendingCount,
      detail: "Requests still being reviewed",
      icon: Clock3
    },
    {
      label: "Active memberships",
      value: activeCount,
      detail: "Approved access to an organization",
      icon: Building2
    }
  ];

  return (
    <section
      aria-label="Journey overview"
      className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3"
    >
      {metrics.map((metric) => (
        <StatCard
          key={metric.label}
          label={metric.label}
          value={metric.value}
          description={metric.detail}
          icon={metric.icon}
          className="h-full"
        />
      ))}
    </section>
  );
}

/**
 * @name JourneyEmptyState
 * @description First-time experience focused on starting an organization
 * or membership journey.
 */
function JourneyEmptyState() {
  return (
    <Card className="overflow-hidden rounded-2xl p-0">
      <div className="flex flex-col items-center px-6 py-10 text-center sm:px-10 sm:py-14">
        <div className="border-border bg-muted/40 text-primary grid size-16 place-items-center rounded-2xl border">
          <Route size={28} aria-hidden="true" />
        </div>

        <h2 className="mt-5 text-xl font-semibold tracking-tight sm:text-2xl">
          Your journey hasn't started yet
        </h2>

        <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-7">
          You haven't submitted an organization application or membership
          request yet. Choose how you'd like to get started. Once you submit a
          request, its progress and review status will appear here.
        </p>

        <div className="mt-7 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
          <Link
            to="/workspace/apply"
            className="group border-border hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-ring flex min-w-0 items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <div className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
              <Building2 size={19} aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                Explore organizations
              </span>
              <span className="text-muted-foreground mt-1 block text-xs leading-5">
                Find an organization to join or apply to create one.
              </span>
            </div>

            <ArrowRight
              size={16}
              className="text-muted-foreground group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>

          <Link
            to="/workspace/professional-profile"
            className="group border-border hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-ring flex min-w-0 items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <div className="bg-muted text-foreground grid size-10 shrink-0 place-items-center rounded-lg">
              <UserRound size={19} aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                Prepare your profile
              </span>
              <span className="text-muted-foreground mt-1 block text-xs leading-5">
                Get your professional details ready for your trainer journey.
              </span>
            </div>

            <ArrowRight
              size={16}
              className="text-muted-foreground group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      <div className="border-border bg-muted/20 border-t px-5 py-4 sm:px-7">
        <div className="mx-auto flex max-w-2xl items-start gap-3">
          <Clock3
            size={16}
            className="text-muted-foreground mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <p className="text-muted-foreground text-xs leading-5">
            Your journey history will remain available here, including completed
            and previous requests.
          </p>
        </div>
      </div>
    </Card>
  );
}

/**
 * @name DraftApplicationCard
 * @description Keeps an unfinished local application distinct from submitted
 * requests and makes resuming it the primary action.
 */
function DraftApplicationCard({ progress, hasPendingRequests, onDiscard }) {
  return (
    <div className="border-border bg-card rounded-xl border p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg">
            <FileText size={19} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">Unfinished application</h3>

              <span className="bg-muted text-muted-foreground rounded-md px-2 py-0.5 text-xs font-medium">
                Draft
              </span>
            </div>

            <p className="text-muted-foreground mt-1 text-sm leading-6">
              You have an application that hasn't been submitted. Resume it to
              complete and review your details.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
          <Button asChild>
            <Link
              to={`${applyUrl(
                progress.path,
                progress.draft?.selectedOrganizationId
              )}${hasPendingRequests ? "&new=1" : ""}`}
            >
              Resume application
              <ArrowRight size={15} />
            </Link>
          </Button>

          <Button
            variant="outline"
            onClick={onDiscard}
            aria-label="Discard application draft"
          >
            <Trash2 size={15} />
            Discard
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * @name MembershipNotice
 * @description Explains the active organization membership rule.
 */
function MembershipNotice() {
  return (
    <div className="border-border bg-muted/30 flex items-start gap-3 rounded-xl border p-4">
      <CheckCircle2
        size={17}
        className="text-muted-foreground mt-0.5 shrink-0"
        aria-hidden="true"
      />

      <p className="text-muted-foreground text-sm leading-6">
        You can have one active organization membership at a time. Your previous
        journeys remain available for reference. Contact your organization
        administrator if your membership needs to be formally ended or
        transferred.
      </p>
    </div>
  );
}

/**
 * @name MyJourneyPage
 * @description Account-level journey tracking for organization applications,
 * membership requests, trainer verification and permitted next actions.
 *
 * @returns {JSX.Element}
 */
export function MyJourneyPage() {
  const query = useMembershipOverview();
  const [params] = useSearchParams();

  const requested = params.get("organizationId");
  const progress = useOnboardingProgress();
  const state = getAccountJourney(query.memberships);

  const entries = requested
    ? query.entries.filter((entry) => entry.organization?.id === requested)
    : query.entries;

  const hasDraft = Boolean(progress.path && state.canApply);
  const awaitingReviewCount = entries.filter((entry) => {
    const organizationPending = entry.organization?.status === "pending";
    const membershipPending = entry.membership.status === "pending";
    const trainerPending =
      entry.membership.role === "trainer" && entry.trainerStatus === "pending";
    return organizationPending || membershipPending || trainerPending;
  }).length;

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Account activity"
        title="My journey"
        description="Track your organization applications, membership requests and trainer verification."
        actions={
          <>
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link to="/workspace">
                <ArrowLeft size={15} aria-hidden="true" />
                My dashboard
              </Link>
            </Button>
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              disabled={query.isRefreshing}
              onClick={() => query.refresh()}
            >
              <RefreshCw
                size={15}
                className={query.isRefreshing ? "animate-spin" : ""}
                aria-hidden="true"
              />
              Refresh status
            </Button>
          </>
        }
      />

      <QueryState
        query={query}
        label="Loading your journey..."
        variant="timeline"
        rows={4}
      >
        {query.isSuccess && (
          <div className="min-w-0 space-y-7">
            <JourneyRoadmap />

            {entries.length > 0 && (
              <JourneyOverview
                entries={entries}
                pendingCount={awaitingReviewCount}
                activeCount={
                  entries.filter((entry) => entry.canEnterWorkspace).length
                }
              />
            )}

            {requested && !entries.length ? (
              <Card className="rounded-2xl p-7 text-center sm:p-10">
                <div className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-xl">
                  <Route size={22} aria-hidden="true" />
                </div>

                <h2 className="mt-4 text-lg font-semibold">
                  Journey not found
                </h2>

                <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
                  This organization journey is not available to your account.
                  Return to your complete journey list to view your submitted
                  requests.
                </p>

                <Button asChild variant="outline" className="mt-5">
                  <Link to="/workspace/journey">
                    <ArrowLeft size={15} />
                    All my journeys
                  </Link>
                </Button>
              </Card>
            ) : entries.length ? (
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold tracking-tight">
                      {requested
                        ? "Organization journey"
                        : "Your submitted journeys"}
                    </h2>

                    <p className="text-muted-foreground mt-1 text-sm">
                      View the review status and next step for each request.
                    </p>
                  </div>

                  <span className="text-muted-foreground text-xs font-medium">
                    {entries.length}{" "}
                    {entries.length === 1 ? "journey" : "journeys"}
                  </span>
                </div>

                <div
                  className={cn(
                    "grid items-start gap-5",
                    entries.length === 1
                      ? "w-full"
                      : "grid-cols-1 xl:grid-cols-2"
                  )}
                >
                  {entries.map((entry) => (
                    <JourneyCard
                      key={entry.membership.id}
                      entry={entry}
                      canApply={state.canApply}
                      wide={entries.length === 1}
                    />
                  ))}
                </div>
              </section>
            ) : (
              <JourneyEmptyState />
            )}

            {hasDraft && (
              <section className="space-y-3">
                <div>
                  <h2 className="text-base font-semibold">
                    Continue your application
                  </h2>

                  <p className="text-muted-foreground mt-1 text-sm">
                    This draft is saved locally and is not yet part of your
                    submitted journey history.
                  </p>
                </div>

                <DraftApplicationCard
                  progress={progress}
                  hasPendingRequests={state.pending.length > 0}
                  onDiscard={progress.discardDraft}
                />
              </section>
            )}

            {state.approved.length > 0 && <MembershipNotice />}

            {requested && entries.length > 0 && query.entries.length > 1 && (
              <div className="flex justify-center">
                <Button asChild variant="outline">
                  <Link to="/workspace/journey">
                    <ArrowLeft size={15} />
                    View all journeys
                  </Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </QueryState>
    </div>
  );
}
