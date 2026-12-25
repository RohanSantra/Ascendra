import { Link } from "react-router";
import {
  ArrowRight,
  Building2,
  Check,
  GraduationCap,
  ShieldCheck
} from "lucide-react";
import { Button } from "@/components/ui/Button.jsx";

const paths = [
  {
    id: "individual",
    icon: GraduationCap,
    audience: "For learners and trainers",
    title: "I'm an individual",
    summary:
      "Join an organisation that already uses Ascendra. Keep one personal account for your profile, learning and memberships.",
    steps: [
      {
        title: "Create your account or sign in",
        detail: "Use your personal Ascendra account."
      },
      {
        title: "Prepare your professional profile",
        detail:
          "Upload a resume and at least one qualification certificate before requesting membership."
      },
      {
        title: "Choose a role and organisation",
        detail:
          "Search active organisations, choose learner or trainer, and send a request to join."
      },
      {
        title: "Wait for approval",
        detail:
          "The organisation approves membership. Trainer eligibility is reviewed separately before matching or assignments."
      }
    ],
    note: "Already belong to an organisation? Sign in with the same account; you do not need to create another one.",
    action: "Join an organisation",
    route: "/register?path=individual"
  },
  {
    id: "organization",
    icon: Building2,
    audience: "For organisation representatives",
    title: "I represent an organisation",
    summary:
      "Apply for a new organisation workspace. The applicant becomes its initial administrator after the application is approved.",
    steps: [
      {
        title: "Create your account or sign in",
        detail: "Your personal account is linked to the application."
      },
      {
        title: "Complete the organisation application",
        detail:
          "Provide the organisation name, a unique URL identifier and a logo. Description, contact details and supporting documents are optional."
      },
      {
        title: "Follow the platform review",
        detail:
          "The organisation and your initial administrator membership remain pending until the platform team approves them."
      },
      {
        title: "Set up your workspace",
        detail:
          "After approval, invite people and manage membership, training, trainers and courses."
      }
    ],
    note: "Submitting an application does not grant workspace access. You can follow its status from My journey.",
    action: "Set up a workspace",
    route: "/register?path=organization"
  }
];

export function PublicEntryPaths({ register = false, preferred, routeState }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
      {paths.map(
        ({
          id,
          icon: Icon,
          audience,
          title,
          summary,
          steps,
          note,
          action,
          route
        }) => {
          const isPreferred = preferred === id;

          return (
            <section
              id={id === "individual" ? "journey" : "organizations"}
              key={id}
              aria-label={title}
              className={`entry-path bg-card relative isolate flex min-w-0 scroll-mt-24 flex-col overflow-hidden rounded-3xl border shadow-lg transition-[border-color,box-shadow] ${
                isPreferred
                  ? "border-primary/40 shadow-primary/5 shadow-xl"
                  : "border-border shadow-foreground/5"
              }`}
            >
              <div
                className={`pointer-events-none absolute -top-24 -right-20 -z-10 size-64 rounded-full blur-3xl ${
                  id === "individual" ? "bg-primary/10" : "bg-secondary/10"
                }`}
              />
              <div className="flex flex-1 flex-col p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="border-border bg-background/80 text-muted-foreground inline-flex items-center rounded-full border px-3 py-1.5 text-[11px] font-semibold tracking-wide uppercase">
                    {audience}
                  </span>
                  {isPreferred ? (
                    <span className="bg-primary/10 text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
                      <Check size={14} aria-hidden="true" />
                      Your selected path
                    </span>
                  ) : null}
                </div>

                <div className="mt-6 flex items-start gap-4">
                  <span
                    className={`grid size-12 shrink-0 place-items-center rounded-2xl ${
                      id === "individual"
                        ? "bg-primary/10 text-primary"
                        : "bg-secondary/10 text-secondary"
                    }`}
                  >
                    <Icon size={24} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
                      {title}
                    </h2>
                    <p className="text-muted-foreground mt-2 text-sm leading-6">
                      {summary}
                    </p>
                  </div>
                </div>

                <div className="border-border bg-background/70 mt-6 rounded-2xl border p-4 sm:p-5">
                  <h3 className="text-foreground text-sm font-semibold">
                    Your next steps
                  </h3>
                  <ol className="mt-4 space-y-4">
                    {steps.map((step, index) => (
                      <li key={step.title} className="flex gap-3">
                        <span
                          className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                            id === "individual"
                              ? "bg-primary/10 text-primary"
                              : "bg-secondary/10 text-secondary"
                          }`}
                          aria-hidden="true"
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="text-foreground text-sm font-medium">
                            {step.title}
                          </p>
                          <p className="text-muted-foreground mt-1 text-xs leading-5">
                            {step.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <p className="text-muted-foreground mt-4 flex items-start gap-2 text-xs leading-5">
                  <ShieldCheck
                    size={15}
                    aria-hidden="true"
                    className="text-secondary mt-0.5 shrink-0"
                  />
                  {note}
                </p>

                <div className="border-border mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-5">
                  <Button asChild>
                    <Link
                      to={register ? route : `/get-started?path=${id}`}
                      state={routeState}
                    >
                      {register ? "Create an account" : action}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </Button>
                  {register ? (
                    <Link
                      className="text-secondary inline-flex min-h-11 items-center rounded text-sm font-semibold hover:underline"
                      to={`/sign-in?path=${id}`}
                      state={routeState}
                    >
                      Sign in
                    </Link>
                  ) : null}
                </div>
              </div>
            </section>
          );
        }
      )}
    </div>
  );
}
