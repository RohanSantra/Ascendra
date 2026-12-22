import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Link } from "react-router";
import { ArrowLeft, ArrowUpRight } from "@/components/ui/icons.jsx";

import { APP_NAME } from "@/config/constants.js";

/**
 * Public onboarding header.
 *
 * This header is intentionally independent of the authenticated workspace
 * header so the onboarding experience remains focused and lightweight.
 */
export function OnboardingHeader() {
  return (
    <header className="border-border bg-background/95 sticky top-0 z-30 border-b backdrop-blur">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label={`${APP_NAME} home`}
          className="group focus-visible:ring-ring inline-flex min-w-0 items-center gap-3 rounded-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <BrandMark />

          <span className="text-foreground truncate text-base font-semibold tracking-tight">
            {APP_NAME}
          </span>
        </Link>

        <nav
          aria-label="Onboarding navigation"
          className="flex shrink-0 items-center gap-3 sm:gap-5"
        >
          <Link
            to="/"
            className="text-muted-foreground hover:text-foreground hidden items-center gap-1.5 text-sm transition-colors sm:inline-flex"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back to home</span>
          </Link>

          <span
            className="bg-border hidden h-5 w-px sm:block"
            aria-hidden="true"
          />

          <Link
            to="/sign-in"
            state={{ from: { pathname: "/get-started" } }}
            className="text-foreground hover:text-primary focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-md px-2 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <span>Sign in</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
