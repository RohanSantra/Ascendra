import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Link, Navigate, useLocation } from "react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PublicEntryPaths } from "../components/PublicEntryPaths.jsx";
import { ThemeToggle } from "@/components/shared/ThemeToggle.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { APP_NAME } from "@/config/constants.js";
import { SessionLoading } from "@/app/guards/SessionLoading.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { getAuthContext } from "@/features/auth/utils/authContext.js";

/** Public entry explains the two paths before account creation; returning accounts resume their workspace. */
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
    <div className="bg-background text-foreground min-h-svh">
      <a
        href="#entry-content"
        className="focus:bg-card sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-3"
      >
        Skip to main content
      </a>
      <header className="border-border bg-card border-b">
        <nav
          aria-label="Getting started navigation"
          className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:min-h-18 sm:px-6 lg:px-8"
        >
          <Link
            to="/"
            aria-label={APP_NAME + " home"}
            className="flex items-center gap-2.5 rounded-xl text-lg font-bold tracking-tight"
          >
            <BrandMark />
            {APP_NAME}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline">
              <Link to={"/sign-in" + context.pathSearch} state={context.state}>
                Sign in
              </Link>
            </Button>
          </div>
        </nav>
      </header>
      <main
        id="entry-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl px-4 pt-6 pb-12 sm:px-8 sm:pt-9"
      >
        <Link
          to="/"
          className="text-muted-foreground hover:text-foreground inline-flex min-h-10 items-center gap-2 rounded text-sm"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to overview
        </Link>
        <div className="mt-6 mb-8 max-w-3xl sm:mt-10 sm:mb-10">
          <h1 className="text-[clamp(2.25rem,5.5vw,4rem)] leading-[1.06] font-semibold tracking-[-0.05em]">
            How are you getting started?
          </h1>
          <p className="text-muted-foreground mt-4 max-w-[58ch] text-base leading-7">
            Use one personal account to join an organisation or apply to set up
            a workspace for your team.
          </p>
        </div>
        <PublicEntryPaths
          register
          preferred={context.path}
          routeState={context.state}
        />
        <p className="text-muted-foreground border-border mt-7 flex items-start gap-2 border-t pt-5 text-sm leading-6">
          <ShieldCheck
            size={17}
            aria-hidden="true"
            className="text-secondary mt-1 shrink-0"
          />
          Creating an account does not grant workspace access. Follow the review
          and your next steps in My journey.
        </p>
      </main>
    </div>
  );
}
