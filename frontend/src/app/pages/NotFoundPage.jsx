import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  GraduationCap,
  LifeBuoy,
  Network,
  Route
} from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { APP_NAME } from "@/config/constants.js";
import { useNavigationData } from "@/features/navigation/navigationContext.js";
import { WorkspaceSearchTrigger } from "@/features/navigation/components/WorkspaceSearchTrigger.jsx";

/** Branded route recovery keeps authenticated users in their shell and offers only permitted destinations. */
export function NotFoundPage({ embedded = false }) {
  const navigate = useNavigate();
  const authenticated = useAuthStore(
    (state) => state.status === "authenticated"
  );
  const navigation = useNavigationData();
  const allowed = new Set(
    navigation?.sections.flatMap((section) =>
      section.items.map((item) => item.path)
    ) ?? []
  );
  const shortcuts = [
    {
      path: "/workspace/learning-console",
      label: "Learning overview",
      Icon: GraduationCap
    },
    { path: "/workspace/journey", label: "My journey", Icon: Route },
    {
      path: "/workspace/organization-applications",
      label: "Application reviews",
      Icon: BookOpen
    },
    { path: "/workspace/courses", label: "Your courses", Icon: BookOpen },
    { path: "/workspace/support", label: "Get some help", Icon: LifeBuoy }
  ]
    .filter((item) => allowed.has(item.path))
    .slice(0, 3);
  const Frame = embedded ? "section" : "main";
  const canGoBack =
    typeof window.history.state?.idx === "number" &&
    window.history.state.idx > 0;
  return (
    <Frame
      className={
        embedded
          ? "mx-auto w-full max-w-6xl py-4 lg:py-10"
          : "bg-background text-foreground min-h-svh"
      }
      aria-labelledby="not-found-title"
    >
      {!embedded && (
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6 sm:px-8">
          <Link
            to={authenticated ? "/workspace" : "/"}
            aria-label={`${APP_NAME} home`}
            className="focus-visible:ring-ring focus-visible:ring-offset-background inline-flex items-center gap-2.5 rounded-xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl">
              <Network size={19} />
            </span>
            {APP_NAME}
          </Link>
          {authenticated ? (
            <WorkspaceSearchTrigger />
          ) : (
            <Button asChild variant="outline">
              <Link to="/get-started">
                Get started
                <ArrowRight size={15} />
              </Link>
            </Button>
          )}
        </header>
      )}
      <div
        className={
          embedded ? "min-w-0" : "mx-auto max-w-6xl px-6 py-7 sm:px-8 sm:py-12"
        }
      >
        <div className="grid min-w-0 items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div className="order-2 min-w-0 lg:order-1">
            <p className="text-primary inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] uppercase">
              <span className="bg-primary/10 grid size-7 place-items-center rounded-full">
                <Compass size={14} />
              </span>
              404 · Page not found
            </p>
            <h1
              id="not-found-title"
              className="text-foreground mt-6 max-w-lg text-4xl leading-[1.12] font-semibold tracking-tight sm:text-5xl xl:text-6xl"
            >
              This page
              <br />
              <span className="text-primary">skipped class.</span>
            </h1>
            <p className="text-muted-foreground mt-6 max-w-md text-sm leading-7 sm:text-base sm:leading-8">
              Even the best learners take a wrong turn. The page may have moved,
              or this address needs a second look. Let’s get you back on track.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild className="min-h-12 rounded-xl px-5">
                <Link to={authenticated ? "/workspace" : "/"}>
                  {authenticated ? "Back to dashboard" : "Take me home"}
                  <ArrowRight size={16} />
                </Link>
              </Button>
              {canGoBack && (
                <Button
                  variant="outline"
                  onClick={() => navigate(-1)}
                  className="min-h-12 rounded-xl px-5"
                >
                  <ArrowLeft size={16} />
                  Go back
                </Button>
              )}
            </div>
            <div className="border-border mt-7 max-w-md border-t pt-6">
              {authenticated ? (
                <>
                  <p className="text-muted-foreground mb-3 text-xs">
                    Know what you’re looking for?
                  </p>
                  <WorkspaceSearchTrigger expanded className="max-w-sm" />
                </>
              ) : (
                <Link
                  to="/get-started"
                  className="text-primary focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  Find your path with {APP_NAME}
                  <ArrowUpRightIcon />
                </Link>
              )}
            </div>
          </div>
          <div className="border-border bg-card relative isolate order-1 overflow-hidden rounded-[2rem] border px-5 py-7 sm:p-8 lg:order-2 lg:py-14">
            <div
              aria-hidden="true"
              className="bg-primary/5 absolute top-0 right-0 -z-10 size-60 translate-x-1/4 -translate-y-1/4 rounded-full"
            />
            <p className="text-muted-foreground text-center text-[10px] font-semibold tracking-[0.2em] uppercase">
              An unscheduled detour
            </p>
            <svg
              viewBox="0 0 400 265"
              role="img"
              aria-label="A graduation cap takes a wrong turn along a dotted learning path around the number 404"
              className="mx-auto mt-3 w-full max-w-md"
            >
              <text
                x="200"
                y="175"
                textAnchor="middle"
                fill="currentColor"
                className="text-primary/12"
                fontFamily="inherit"
                fontWeight="750"
                fontSize="155"
                letterSpacing="-12"
              >
                404
              </text>
              <path
                d="M35 224 C100 224 48 65 139 65 S196 240 260 210 S276 75 352 95"
                fill="none"
                stroke="currentColor"
                className="text-primary/40"
                strokeWidth="2.5"
                strokeDasharray="5 8"
                strokeLinecap="round"
              />
              <circle
                cx="35"
                cy="224"
                r="7"
                fill="currentColor"
                className="text-primary"
              />
              <circle
                cx="352"
                cy="95"
                r="10"
                fill="currentColor"
                className="text-primary/15"
              />
              <circle
                cx="352"
                cy="95"
                r="4"
                fill="currentColor"
                className="text-primary"
              />
              <g transform="translate(147 56) rotate(-16)">
                <path
                  d="M-43 -8 L0 -28 L43 -8 L0 12 Z"
                  className="text-primary"
                  fill="currentColor"
                />
                <path
                  d="M-27 4 V26 Q0 43 27 26 V4 L0 19 Z"
                  className="text-primary/80"
                  fill="currentColor"
                />
                <path
                  d="M43 -8 V25"
                  stroke="currentColor"
                  className="text-primary"
                  strokeWidth="3"
                />
                <circle
                  cx="43"
                  cy="28"
                  r="4"
                  className="text-primary"
                  fill="currentColor"
                />
              </g>
              <g transform="translate(289 176) rotate(11)">
                <rect
                  x="-31"
                  y="-23"
                  width="62"
                  height="46"
                  rx="13"
                  className="text-background"
                  fill="currentColor"
                  stroke="var(--border)"
                />
                <path
                  d="M-12 0 H12 M5 -7 L12 0 L5 7"
                  fill="none"
                  className="text-primary"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </svg>
            <div className="border-border bg-background/75 mx-auto flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-[11px]">
              <span className="bg-primary size-1.5 rounded-full" />
              <span className="text-muted-foreground">
                Recalculating your learning route…
              </span>
            </div>
          </div>
        </div>
        {authenticated && shortcuts.length > 0 && (
          <section
            aria-label="Helpful destinations"
            className="border-border mt-12 border-t pt-7 sm:mt-14"
          >
            <h2 className="text-muted-foreground text-xs font-medium">
              A few familiar places
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {shortcuts.map(({ path, label, Icon }) => (
                <Link
                  key={path}
                  to={path}
                  className="group border-border bg-card hover:border-primary/30 hover:bg-primary/5 focus-visible:ring-ring flex min-w-0 items-center gap-3 rounded-xl border px-4 py-4 text-sm transition-colors outline-none focus-visible:ring-2"
                >
                  <Icon size={17} className="text-primary shrink-0" />
                  <span className="min-w-0 flex-1 font-medium">{label}</span>
                  <ArrowRight
                    size={14}
                    className="text-muted-foreground shrink-0 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </Frame>
  );
}

function ArrowUpRightIcon() {
  return <ArrowRight size={15} className="-rotate-45" aria-hidden="true" />;
}
