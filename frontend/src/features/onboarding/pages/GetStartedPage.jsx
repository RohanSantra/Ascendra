import { Link, Navigate, useLocation } from "react-router";
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { PublicEntryPaths } from "../components/PublicEntryPaths.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { SessionLoading } from "@/app/guards/SessionLoading.jsx";
import { getAuthContext } from "@/features/auth/utils/authContext.js";
import { PublicNavbar } from "@/features/landing/components/PublicNavbar.jsx";

const onboardingNavigation = [
  { label: "Join an organisation", href: "#journey" },
  { label: "Create a workspace", href: "#organizations" },
  { label: "Approval process", href: "#approval" }
];

/** Public entry explains the individual and organisation paths before account creation. */
export function GetStartedPage() {
  const context = getAuthContext(useLocation());
  const status = useAuthStore((state) => state.status);
  if (["unknown", "initializing"].includes(status)) return <SessionLoading />;
  if (status === "authenticated")
    return (
      <Navigate
        replace
        to={context.path ? `/workspace?start=${context.path}` : "/workspace"}
      />
    );

  return (
    <div className="bg-background text-foreground min-h-svh overflow-x-clip">
      <a
        href="#entry-content"
        className="focus:bg-card sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-3"
      >
        Skip to main content
      </a>

      <PublicNavbar
        navigation={onboardingNavigation}
        signInTo={`/sign-in${context.pathSearch}`}
        getStartedTo={`/get-started${context.pathSearch}#choose-path`}
        getStartedLabel="Choose a path"
        mobileNavigationId="get-started-mobile-navigation"
        routeState={context.state}
      />

      <main id="entry-content" tabIndex={-1} className="relative isolate">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] overflow-hidden"
        >
          <div className="bg-primary/10 absolute top-[-220px] left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full blur-[120px]" />
          <div className="bg-secondary/10 absolute top-32 -right-48 size-96 rounded-full blur-[100px]" />
          <div className="bg-primary/5 absolute top-56 -left-48 size-96 rounded-full blur-[100px]" />
        </div>

        <div className="mx-auto w-full max-w-7xl px-5 pt-7 pb-12 sm:px-8 sm:pt-10 sm:pb-16 lg:px-10">
          <Link
            to="/"
            className="text-muted-foreground hover:text-foreground inline-flex min-h-10 items-center gap-2 rounded text-sm transition-colors"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to overview
          </Link>

          <section className="mx-auto mt-8 max-w-4xl text-center sm:mt-12">
            <div className="border-primary/20 bg-primary/5 text-primary mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold tracking-wide">
              <Sparkles size={15} aria-hidden="true" />
              YOUR NEXT STEP STARTS HERE
            </div>
            <h1 className="text-foreground text-4xl leading-[1.05] font-semibold tracking-[-0.05em] text-balance sm:text-6xl lg:text-7xl">
              One account.{" "}
              <span className="text-primary decoration-primary/35 underline decoration-2 underline-offset-8 sm:decoration-[3px]">
                Two ways forward.
              </span>
            </h1>
            <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-7 sm:text-lg sm:leading-8">
              Join an organisation to learn or train, or apply to create a
              workspace for your organisation. Use one personal account across
              every organisation you join.
            </p>
          </section>

          <section
            id="choose-path"
            aria-labelledby="choose-path-title"
            className="mx-auto mt-10 max-w-6xl sm:mt-14"
          >
            <div className="mb-5 flex flex-col gap-2 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-primary text-xs font-semibold tracking-[0.12em] uppercase">
                  Choose your path
                </p>
                <h2
                  id="choose-path-title"
                  className="text-foreground mt-2 text-xl font-semibold tracking-tight sm:text-2xl"
                >
                  What brings you to Ascendra?
                </h2>
              </div>
            </div>
            <PublicEntryPaths
              register
              preferred={context.path}
              routeState={context.state}
            />
          </section>

          <aside
            id="approval"
            className="border-border bg-card/80 mx-auto mt-6 flex max-w-6xl flex-col gap-4 rounded-2xl border p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div className="flex items-start gap-3">
              <span className="bg-secondary/10 text-secondary grid size-10 shrink-0 place-items-center rounded-xl">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-foreground text-sm font-semibold">
                  Access follows approval
                </h2>
                <p className="text-muted-foreground mt-1 max-w-3xl text-sm leading-6">
                  A membership request must be approved by the organisation. New
                  organisation workspaces must be approved by the Ascendra
                  platform team. You can track submitted requests in My journey.
                </p>
              </div>
            </div>
            <Link
              to="/"
              className="text-primary inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded text-sm font-semibold hover:underline sm:self-center"
            >
              Explore Ascendra
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </main>
    </div>
  );
}
