import { Link, useLocation } from "react-router";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  GraduationCap,
  Route
} from "@/components/ui/icons.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { useMembershipOverview } from "@/features/memberships/hooks/useMembershipOverview.js";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { getAccountJourney, applyUrl } from "../utils/workspaceJourney.js";
import { JourneyCard } from "../components/JourneyCard.jsx";

/** Personal workspace remains useful before organisation approval or while access is unavailable. */
export function AccountDashboardPage() {
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const query = useMembershipOverview();
  const state = getAccountJourney(query.memberships);
  const entries = query.entries.filter((entry) => !entry.membership.endedAt);
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow="Your personal workspace"
        title={`Welcome${user?.firstName ? `, ${user.firstName}` : ""}`}
        description={
          state.pending.length
            ? "Your application is underway. Follow the review and keep your account ready for the next step."
            : state.approved.length
              ? "Your account is available while organisation access is being resolved."
              : "Your account is ready. Choose your next step and follow every review from here."
        }
        actions={
          <Button asChild variant="outline">
            <Link to="/workspace/journey">
              <Route size={16} />
              My journey
            </Link>
          </Button>
        }
      />
      <QueryState
        query={query}
        label="Loading your account workspace..."
        variant="accountWorkspace"
      >
        {query.isSuccess && (
          <>
            {location.state?.applicationSubmitted &&
              state.pending.length > 0 && (
                <p
                  role="status"
                  className="border-primary/20 bg-primary/5 text-foreground rounded-xl border px-4 py-3 text-sm leading-6"
                >
                  Application sent. Follow its review below or open My journey
                  for the next steps.
                </p>
              )}
            <Card className="border-primary/20 bg-primary/5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="text-primary mt-0.5 shrink-0"
                  size={22}
                />
                <div>
                  <h2 className="font-semibold">
                    Your personal account is active
                  </h2>
                  <p className="text-muted-foreground mt-2 text-sm leading-7">
                    You can manage your profile, documents and account while
                    your application is reviewed. Organisation training and
                    administration become available through your approved
                    membership.
                  </p>
                </div>
              </div>
            </Card>
            {entries.length > 0 && (
              <section className="space-y-4" aria-label="Your applications">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">
                    Your current journey
                  </h2>
                  <Link
                    to="/workspace/journey"
                    className="text-primary inline-flex min-h-10 items-center text-sm"
                  >
                    View all activity
                  </Link>
                </div>
                <div
                  className={`grid items-start gap-5 ${entries.length > 1 ? "xl:grid-cols-2" : ""}`}
                >
                  {entries.map((entry) => (
                    <JourneyCard
                      key={entry.membership.id}
                      entry={entry}
                      compact
                      canApply={state.canApply}
                    />
                  ))}
                </div>
              </section>
            )}
            {state.canApply && !state.pending.length && (
              <section className="space-y-4" aria-label="Choose your next step">
                <h2 className="text-lg font-semibold">
                  What would you like to do next?
                </h2>
                <div className="grid gap-5 md:grid-cols-2">
                  {[
                    {
                      path: "individual",
                      title: "Join an organisation",
                      description:
                        "Prepare your professional profile, then apply as a learner or trainer.",
                      icon: GraduationCap
                    },
                    {
                      path: "organization",
                      title: "Create an organisation",
                      description:
                        "Send an organisation application and track its platform review. Supporting files are optional.",
                      icon: Building2
                    }
                  ].map(({ path, title, description, icon: Icon }) => (
                    <Card key={path} className="flex flex-col rounded-2xl">
                      <Icon size={25} className="text-primary" />
                      <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                      <p className="text-muted-foreground mt-3 flex-1 text-sm leading-7">
                        {description}
                      </p>
                      <Button asChild className="mt-6 justify-between">
                        <Link to={applyUrl(path)}>
                          Start application
                          <ArrowRight size={16} />
                        </Link>
                      </Button>
                    </Card>
                  ))}
                </div>
              </section>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="rounded-2xl">
                <FileText size={21} className="text-primary" />
                <h2 className="mt-3 font-semibold">Keep your profile ready</h2>
                <p className="text-muted-foreground mt-2 text-sm leading-7">
                  Manage your personal details and professional documents. A
                  resume and qualification certificate are required for learner
                  and trainer applications.
                </p>
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/workspace/professional-profile">
                    Professional profile
                  </Link>
                </Button>
              </Card>
              <Card className="rounded-2xl">
                <Route size={21} className="text-primary" />
                <h2 className="mt-3 font-semibold">
                  A clear place for every decision
                </h2>
                <p className="text-muted-foreground mt-2 text-sm leading-7">
                  My journey keeps membership requests, organisation
                  applications and trainer verification separate, with the next
                  action for each.
                </p>
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/workspace/journey">Open my journey</Link>
                </Button>
              </Card>
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
