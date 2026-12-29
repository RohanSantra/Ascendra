import { Link, Outlet, useLocation } from "react-router";
import { APP_NAME } from "@/config/constants.js";
import { Activity, ShieldCheck } from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";

/**
 * Routes that provide their own page branding.
 *
 * These pages should not inherit the public website navigation because
 * authentication pages provide their own branding and page structure.
 */
const AUTH_PATHS = new Set([
  "/",
  "/demo",
  "/sign-in",
  "/register",
  "/forgot-password",
  "/reset-password"
]);

/**
 * Minimal public shell for unauthenticated pages.
 *
 * The public navigation is displayed on normal public pages and omitted
 * from authentication pages to provide a focused authentication experience.
 *
 * @returns {JSX.Element}
 */
export function PublicLayout() {
  const { pathname } = useLocation();

  // Normalize trailing slashes before checking the current route.
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const isAuthPage = AUTH_PATHS.has(normalizedPath);
  const isCertificateVerification = /^\/verify-certificate\/[^/]+$/.test(
    normalizedPath
  );

  return (
    <div className="bg-background text-foreground min-h-dvh">
      {!isAuthPage && (
        <header className="border-border bg-background/90 sticky top-0 z-30 border-b backdrop-blur">
          <nav
            aria-label="Main navigation"
            className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
          >
            <Link
              className="focus-visible:ring-ring flex min-w-0 items-center gap-2.5 rounded-lg font-semibold tracking-tight focus-visible:ring-2 focus-visible:outline-none"
              to="/"
              aria-label={`${APP_NAME} home`}
            >
              <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-xl shadow-sm">
                <Activity size={18} aria-hidden="true" />
              </span>
              <span className="truncate">{APP_NAME}</span>
            </Link>
            {isCertificateVerification ? (
              <span className="border-secondary/20 bg-secondary/10 text-secondary inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-semibold">
                <ShieldCheck size={14} aria-hidden="true" />
                Public verification
              </span>
            ) : (
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link to="/sign-in">Sign in</Link>
              </Button>
            )}
          </nav>
        </header>
      )}

      <Outlet />
    </div>
  );
}
