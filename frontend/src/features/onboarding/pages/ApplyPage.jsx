import { useCallback, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  GraduationCap,
  Route,
  ShieldCheck
} from "@/components/ui/icons.jsx";

import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOnboardingProgress } from "../hooks/useOnboardingProgress.js";
import { IndividualOnboarding } from "../components/IndividualOnboarding.jsx";
import { OrganizationApplicationPage } from "@/features/organizations/pages/OrganizationApplicationPage.jsx";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";

import {
  applyUrl,
  getAccountJourney,
  journeyUrl,
  validJourneyPath
} from "../utils/workspaceJourney.js";

/**
 * Account-scoped application entry point.
 * Approved organisation members cannot start another membership application.
 */
export function ApplyPage() {
  const query = useMyMemberships();

  const platform = useAuthStore(
    (state) => state.user?.platformRole === "platform_admin"
  );

  const [params] = useSearchParams();
  const status = getAccountJourney(query.data);

  if (platform) {
    return (
      <div className="mx-auto w-full max-w-3xl py-8">
        <Card className="overflow-hidden p-0">
          <div className="border-border bg-muted/30 border-b p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <div className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-2xl">
                <ShieldCheck size={24} />
              </div>

              <div className="min-w-0">
                <h1 className="text-lg font-semibold tracking-tight">
                  Platform workspace
                </h1>
                <p className="text-muted-foreground mt-1 text-sm">
                  Organisation applications are managed centrally.
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <p className="text-muted-foreground max-w-xl text-sm leading-7">
              Manage organisation applications, oversee platform operations and
              access administrative tools from your platform workspace.
            </p>

            <Button asChild className="mt-6">
              <Link to="/workspace/platform-dashboard">
                Open platform dashboard
                <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (query.isSuccess && status.approved.length) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6 py-6">
        <PageHeader
          eyebrow="Membership active"
          title="Your organisation is already connected"
          description="You can have one approved organisation membership at a time."
        />

        <Card className="overflow-hidden p-0">
          <div className="bg-primary/[0.04] relative overflow-hidden p-6 sm:p-9">
            <div className="border-primary/10 pointer-events-none absolute -top-16 -right-12 size-56 rounded-full border" />
            <div className="border-primary/10 pointer-events-none absolute -top-7 -right-3 size-36 rounded-full border" />

            <div className="relative">
              <div className="bg-primary/10 text-primary grid size-14 place-items-center rounded-2xl">
                <CheckCircle2 size={28} strokeWidth={1.8} />
              </div>

              <h2 className="mt-6 text-xl font-semibold tracking-tight sm:text-2xl">
                Your workspace is ready
              </h2>

              <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-7">
                Your approved membership connects you to your organisation. Open
                your workspace to continue, or visit My journey to review your
                current membership and previous application history.
              </p>
            </div>
          </div>

          <div className="border-border flex flex-wrap gap-3 border-t p-6 sm:px-9">
            <Button asChild>
              <Link to="/workspace">
                Open dashboard
                <ArrowRight size={16} />
              </Link>
            </Button>

            <Button asChild variant="outline">
              <Link to="/workspace/journey">My journey</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <QueryState
      query={query}
      label="Checking your application status..."
      variant="applicationReadiness"
      rows={3}
    >
      {query.isSuccess && (
        <ApplyExperience
          key={params.toString()}
          initialMemberships={query.data}
        />
      )}
    </QueryState>
  );
}

/**
 * Coordinates application selection, saved draft progress and submission.
 */
function ApplyExperience({ initialMemberships }) {
  const [params] = useSearchParams();
  const path = validJourneyPath(params.get("path"));

  const [initial] = useState(initialMemberships);
  const pending = getAccountJourney(initial).pending;

  const progress = useOnboardingProgress({
    path,
    organizationId: params.get("organizationId")
  });

  const navigate = useNavigate();
  const updateDraft = progress.updateDraft;
  const discardDraft = progress.discardDraft;

  /**
   * Clears the saved draft after successful submission and returns
   * the user to the workspace dashboard.
   */
  const submitted = useCallback(() => {
    discardDraft();

    navigate("/workspace", {
      replace: true,
      state: { applicationSubmitted: true }
    });
  }, [navigate, discardDraft]);

  if (
    pending.length &&
    !params.get("applicationId") &&
    params.get("new") !== "1"
  ) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6 py-6">
        <PageHeader
          eyebrow="Application in progress"
          title="Your application is already underway"
          description="Review your current request, or choose another application if your plans have changed."
        />

        <Card className="overflow-hidden p-0">
          <div className="p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-2xl">
                <FileCheck2 size={24} />
              </div>

              <div className="min-w-0">
                <h2 className="text-lg font-semibold tracking-tight">
                  Your request is being reviewed
                </h2>

                <p className="text-muted-foreground mt-2 text-sm leading-7">
                  You can review its status and any next steps in My journey.
                  Your profile and account settings remain available while you
                  wait for the review.
                </p>
              </div>
            </div>

            <div className="border-border bg-muted/30 mt-7 rounded-xl border p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck
                  size={18}
                  className="text-muted-foreground mt-0.5 shrink-0"
                />
                <p className="text-muted-foreground text-xs leading-6">
                  You may have pending requests, but only one organisation
                  membership can be approved at a time.
                </p>
              </div>
            </div>
          </div>

          <div className="border-border bg-muted/20 flex flex-wrap gap-3 border-t p-6 sm:px-8">
            <Button asChild>
              <Link to={journeyUrl()}>
                View my journey
                <ArrowRight size={16} />
              </Link>
            </Button>

            <Button asChild variant="outline">
              <Link to="/workspace/apply?new=1">
                Choose another application
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-8 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/workspace"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium transition-colors focus-visible:outline-none"
        >
          <ArrowLeft size={16} />
          My dashboard
        </Link>

        <Link
          to="/workspace/journey"
          className="text-primary hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium transition-colors focus-visible:outline-none"
        >
          My journey
          <ArrowRight size={15} />
        </Link>
      </div>

      {!path ? (
        <ApplicationTypeSelection params={params} />
      ) : path === "organization" ? (
        <OrganizationApplicationPage
          embedded
          onCreated={discardDraft}
          onSubmitted={submitted}
          initialValues={progress.draft}
          onDraftChange={updateDraft}
        />
      ) : (
        <IndividualApplicationExperience
          params={params}
          draft={progress.draft}
          onDraftChange={updateDraft}
          onRequestSubmitted={submitted}
        />
      )}
    </div>
  );
}

/**
 * Application entry screen.
 * Presents individual membership and organisation registration as
 * two distinct choices with clear descriptions and next steps.
 */
function ApplicationTypeSelection({ params }) {
  const applicationTypes = [
    {
      id: "individual",
      title: "Join an organisation",
      description:
        "Become part of an organisation as a learner or trainer. Apply using your professional profile and required documents.",
      audience: "For learners and trainers",
      icon: GraduationCap,
      steps: [
        "Choose your membership role",
        "Find an organisation",
        "Submit your application"
      ],
      footer: "Join an existing learning community"
    },
    {
      id: "organization",
      title: "Create an organisation",
      description:
        "Register your organisation on Ascendra and establish a dedicated space to manage learning and training activities.",
      audience: "For organisation applicants",
      icon: Building2,
      steps: [
        "Enter organisation details",
        "Provide supporting information",
        "Submit for review"
      ],
      footer: "Bring your organisation onto Ascendra"
    }
  ];

  return (
    <div className="space-y-9 sm:space-y-11">
      <div className="mx-auto max-w-3xl text-center">
        <div className="border-primary/15 bg-primary/10 text-primary mx-auto grid size-14 place-items-center rounded-2xl border shadow-sm">
          <Route size={27} strokeWidth={1.8} aria-hidden="true" />
        </div>

        <div className="mt-5">
          <p className="text-primary text-xs font-semibold tracking-[0.18em] uppercase">
            Get started with Ascendra
          </p>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl">
            Choose how you want to participate
          </h1>

          <p className="text-muted-foreground mx-auto mt-4 max-w-2xl text-sm leading-7 sm:text-base">
            Whether you're looking to join a learning community or bring your
            organisation onto the platform, start by choosing the path that fits
            your goal.
          </p>
        </div>
      </div>

      <div className="grid items-stretch gap-5 lg:grid-cols-2 lg:gap-6">
        {applicationTypes.map((item) => {
          const Icon = item.icon;

          return (
            <Card
              key={item.id}
              className="group relative flex h-full flex-col overflow-hidden p-0 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="bg-primary/50 group-hover:bg-primary h-1 w-full transition-colors" />

              <div className="flex flex-1 flex-col p-6 sm:p-8">
                <div className="flex items-start justify-between gap-4">
                  <div className="border-primary/10 bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground grid size-14 shrink-0 place-items-center rounded-2xl border transition-colors duration-200">
                    <Icon size={28} strokeWidth={1.8} />
                  </div>

                  <span className="border-border bg-muted/40 text-muted-foreground rounded-full border px-3 py-1.5 text-xs font-medium">
                    {item.audience}
                  </span>
                </div>

                <h2 className="mt-7 text-xl font-semibold tracking-tight sm:text-2xl">
                  {item.title}
                </h2>

                <p className="text-muted-foreground mt-3 min-h-14 text-sm leading-7">
                  {item.description}
                </p>

                <div className="border-border mt-7 border-t pt-6">
                  <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    What you'll do
                  </p>

                  <div className="mt-5 space-y-4">
                    {item.steps.map((step, index) => (
                      <div key={step} className="flex items-center gap-3">
                        <span className="border-border bg-muted/50 text-muted-foreground grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular-nums">
                          {index + 1}
                        </span>

                        <span className="text-foreground text-sm font-medium">
                          {step}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-auto pt-8">
                  <div className="text-muted-foreground mb-4 flex items-center gap-2 text-xs">
                    <CheckCircle2 size={14} className="text-primary shrink-0" />
                    {item.footer}
                  </div>

                  <Button asChild className="w-full justify-between">
                    <Link
                      to={`${applyUrl(item.id)}${
                        params.get("new") === "1" ? "&new=1" : ""
                      }`}
                    >
                      Start application
                      <ArrowRight
                        size={17}
                        className="transition-transform group-hover:translate-x-1"
                      />
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="border-border bg-muted/20 mx-auto flex max-w-3xl items-start gap-4 rounded-2xl border p-5 sm:p-6">
        <div className="border-border bg-background text-muted-foreground grid size-10 shrink-0 place-items-center rounded-xl border">
          <ShieldCheck size={20} />
        </div>

        <div className="min-w-0">
          <h3 className="text-sm font-semibold">
            Your application, all in one place
          </h3>

          <p className="text-muted-foreground mt-1.5 text-xs leading-6 sm:text-sm">
            Applications are linked to your personal account. You can return to
            My journey at any time to follow submitted requests, check review
            progress and see your next steps.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Individual membership introduction and professional profile guidance.
 * The existing onboarding component retains ownership of the actual form.
 */

/**
 * Individual membership introduction and professional profile guidance.
 * IndividualOnboarding retains ownership of the membership application form.
 */
function IndividualApplicationExperience({
  params,
  draft,
  onDraftChange,
  onRequestSubmitted
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center space-y-8 pb-10">
      {/* Centered page introduction */}
      <div className="w-full max-w-2xl text-center">
        <div className="border-primary/15 bg-primary/10 text-primary mx-auto grid size-14 place-items-center rounded-2xl border">
          <GraduationCap size={27} strokeWidth={1.8} />
        </div>

        <p className="text-primary mt-5 text-xs font-semibold tracking-[0.18em] uppercase">
          Individual membership
        </p>

        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
          Join an organisation
        </h1>

        <p className="text-muted-foreground mx-auto mt-3 max-w-xl text-sm leading-7 sm:text-base">
          Become part of an organisation as a learner or trainer. Prepare your
          professional profile and complete your membership request.
        </p>
      </div>

      {/* Centered preparation section */}
      <Card className="w-full max-w-3xl overflow-hidden p-0">
        <div className="border-border bg-muted/20 border-b px-5 py-5 text-center sm:px-7">
          <div className="bg-primary/10 text-primary mx-auto grid size-10 place-items-center rounded-xl">
            <FileCheck2 size={20} />
          </div>

          <h2 className="mt-3 text-base font-semibold tracking-tight">
            Before you apply
          </h2>

          <p className="text-muted-foreground mt-1 text-xs leading-6">
            Make sure you have everything ready for your application.
          </p>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-2 sm:p-7">
          <div className="flex flex-col items-center text-center">
            <div className="border-border bg-background text-primary grid size-11 place-items-center rounded-xl border">
              <FileCheck2 size={20} />
            </div>

            <h3 className="mt-3 text-sm font-semibold">Professional profile</h3>

            <p className="text-muted-foreground mt-2 max-w-xs text-xs leading-6">
              A resume and at least one qualification certificate are required
              for learner and trainer applications.
            </p>

            <Link
              to="/workspace/professional-profile"
              state={{
                returnTo: {
                  pathname: "/workspace/apply",
                  search: params.toString() ? `?${params}` : "",
                  hash: ""
                }
              }}
              className="text-primary hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 mt-3 inline-flex min-h-9 items-center justify-center gap-2 rounded-sm text-xs font-semibold transition-colors focus-visible:outline-none"
            >
              Prepare professional profile
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="border-border flex flex-col items-center border-t pt-6 text-center sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
            <div className="border-border bg-background text-primary grid size-11 place-items-center rounded-xl border">
              <CheckCircle2 size={20} />
            </div>

            <h3 className="mt-3 text-sm font-semibold">Membership request</h3>

            <p className="text-muted-foreground mt-2 max-w-xs text-xs leading-6">
              Choose your membership role, select an organisation and provide
              the information required for review.
            </p>
          </div>
        </div>
      </Card>

      {/* Centered application form container */}
      <section className="w-full max-w-3xl space-y-5">
        <div className="text-center">
          <h2 className="text-xl font-semibold tracking-tight">
            Complete your application
          </h2>

          <p className="text-muted-foreground mt-2 text-sm">
            Enter your details below to request organisation membership.
          </p>
        </div>

        <div className="w-full min-w-0">
          <IndividualOnboarding
            initialRole={draft.role}
            initialOrganizationId={draft.selectedOrganizationId}
            onDraftChange={onDraftChange}
            onRequestSubmitted={onRequestSubmitted}
          />
        </div>
      </section>
    </div>
  );
}
