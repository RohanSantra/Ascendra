import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  Sparkles,
  Target,
  UserRoundCheck,
  X
} from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { ThemeToggle } from "@/components/shared/ThemeToggle.jsx";
import { APP_NAME } from "@/config/constants.js";
import { DemoEntryLink } from "@/features/demo/components/DemoEntryLink.jsx";
const landingNavigation = [
  {
    label: "Platform",
    href: "#platform",
    description: "Explore the Ascendra ecosystem",
    children: [
      {
        label: "Competency framework",
        description: "Define and develop essential skills across roles",
        href: "#competency-development",
        icon: Target,
        tone: "bg-primary/10 text-primary border-primary/20"
      },
      {
        label: "Learning management",
        description: "Courses, versioned curricula, and learner progress",
        href: "#learning",
        icon: BookOpen,
        tone: "bg-secondary/10 text-secondary border-secondary/20"
      },
      {
        label: "Trainer matching",
        description: "Explainable alignment against verified expertise",
        href: "#trainer-matching",
        icon: UserRoundCheck,
        tone: "bg-success-surface text-success border-success/25"
      },
      {
        label: "Assessments & evidence",
        description: "Keep course results and trainer evidence distinct",
        href: "#assessments",
        icon: ClipboardCheck,
        tone: "bg-primary/10 text-primary border-primary/20"
      },
      {
        label: "Progress & reporting",
        description: "Role-relevant insights, outcomes, and reports",
        href: "#progress-reporting",
        icon: ChartNoAxesCombined,
        tone: "bg-secondary/10 text-secondary border-secondary/20"
      },
      {
        label: "Workspace experience",
        description: "Dedicated views for learners, trainers, and admins",
        href: "#workspace-experience",
        icon: LayoutDashboard,
        tone: "bg-success-surface text-success border-success/25"
      }
    ]
  },
  {
    label: "Solutions",
    href: "#solutions",
    description: "A workspace for every participant"
  },
  {
    label: "How it works",
    href: "#how-it-works",
    description: "From competency needs to measurable development"
  },
  {
    label: "About",
    href: "#about",
    description: "Discover the Ascendra approach"
  },
  {
    label: "FAQ",
    href: "#faq",
    description: "Common questions and answers"
  }
];

/**
 * Ascendra brand identity for the public website.
 */
function LandingBrand() {
  return (
    <Link
      to="/"
      aria-label={`${APP_NAME} home`}
      className="group focus-visible:ring-ring focus-visible:ring-offset-background relative inline-flex shrink-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-offset-4"
    >
      <span className="relative">
        <BrandMark className="size-10 transition-transform duration-500 ease-out group-hover:scale-105 group-hover:rotate-[-8deg]" />

        <span className="bg-primary/20 absolute -inset-1 -z-10 rounded-2xl opacity-0 blur-md transition-opacity duration-300 group-hover:opacity-100" />
      </span>

      <span className="text-foreground text-[1.3rem] font-bold tracking-[-0.065em]">
        {APP_NAME}
        <span className="text-primary">.</span>
      </span>
    </Link>
  );
}

/**
 * Desktop navigation item with an optional platform mega menu.
 */
function LandingNavItem({
  item,
  isOpen,
  onToggle,
  onNavigate,
  sectionPrefix = ""
}) {
  const hasChildren = Boolean(item.children?.length);
  const itemHref = `${sectionPrefix}${item.href}`;

  if (!hasChildren) {
    return (
      <a
        href={itemHref}
        onClick={onNavigate}
        className="group text-muted-foreground hover:text-foreground relative inline-flex min-h-11 items-center px-1 text-[13px] font-medium transition-colors duration-200"
      >
        {item.label}

        <span className="bg-primary absolute right-0 bottom-1 left-0 h-[2px] origin-left scale-x-0 rounded-full transition-transform duration-300 group-hover:scale-x-100" />
      </a>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="true"
        onClick={onToggle}
        className={`group inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-[13px] font-medium transition-colors duration-200 ${
          isOpen
            ? "text-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        {item.label}

        <ChevronDown
          size={14}
          className={`transition-transform duration-300 ${
            isOpen ? "text-primary rotate-180" : ""
          }`}
        />

        <span
          className={`bg-primary absolute right-0 bottom-1 left-0 h-[2px] origin-left rounded-full transition-transform duration-300 ${
            isOpen ? "scale-x-100" : "scale-x-0"
          }`}
        />
      </button>

      {/* Platform mega menu */}
      <div
        className={`absolute top-full left-1/2 z-50 w-[min(620px,calc(100vw-32px))] -translate-x-1/2 pt-3 transition-all duration-200 ${
          isOpen
            ? "visible translate-y-0 opacity-100"
            : "pointer-events-none invisible translate-y-2 opacity-0"
        }`}
        aria-hidden={!isOpen}
      >
        <div className="border-border/90 bg-card/95 overflow-hidden rounded-2xl border p-2.5 shadow-2xl ring-1 shadow-black/20 ring-white/[0.04] backdrop-blur-xl">
          <div className="border-border/60 bg-muted/50 flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="border-primary/20 bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-xl border">
                <Sparkles size={16} aria-hidden="true" />
              </span>

              <div>
                <p className="text-foreground text-sm leading-tight font-semibold">
                  The Ascendra platform
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Everything connected in one competency-based workspace.
                </p>
              </div>
            </div>

            <span className="border-border bg-background/70 text-muted-foreground hidden shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium sm:inline-flex">
              6 core pillars
            </span>
          </div>

          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {item.children.map((child) => {
              const Icon = child.icon ?? Sparkles;

              return (
                <a
                  key={child.label}
                  href={`${sectionPrefix}${child.href}`}
                  tabIndex={isOpen ? 0 : -1}
                  onClick={onNavigate}
                  className="group hover:border-border/80 hover:bg-muted/60 focus-visible:border-primary/40 focus-visible:bg-muted/60 flex items-start gap-3 rounded-xl border border-transparent p-3.5 transition-all duration-200 focus-visible:outline-none"
                >
                  <span
                    className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105 ${child.tone ?? "bg-primary/10 text-primary border-primary/20"}`}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="text-foreground flex items-center gap-1.5 text-[13px] leading-snug font-semibold">
                      <span className="group-hover:decoration-primary/70 underline decoration-transparent decoration-1 underline-offset-4 transition-[text-decoration-color] duration-200">
                        {child.label}
                      </span>
                    </span>
                    <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                      {child.description}
                    </span>
                  </span>

                  <ArrowUpRight
                    size={14}
                    className="text-muted-foreground group-hover:text-primary mt-0.5 shrink-0 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </div>

          <div className="border-border/70 mt-2 flex items-center justify-between border-t px-3.5 pt-3 pb-1">
            <span className="text-muted-foreground text-xs">
              Explore the connected learning journey
            </span>

            <a
              href={`${sectionPrefix}#platform`}
              tabIndex={isOpen ? 0 : -1}
              onClick={onNavigate}
              className="group text-primary decoration-primary/35 hover:decoration-primary inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-4 transition-all"
            >
              View platform
              <ArrowRight
                size={13}
                className="transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Responsive public navigation for Ascendra.
 *
 * Handles outside interaction, Escape, dropdown dismissal and mobile menu
 * navigation without requiring an additional dependency.
 */
export function PublicNavbar({
  navigation = landingNavigation,
  sectionPrefix = "",
  signInTo = "/sign-in",
  getStartedTo = "/get-started",
  getStartedLabel = "Get started",
  mobileNavigationId = "landing-mobile-navigation",
  showDemoLink = true,
  routeState
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [platformOpen, setPlatformOpen] = useState(false);

  const headerRef = useRef(null);
  const menuButtonRef = useRef(null);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!headerRef.current?.contains(event.target)) {
        setMobileOpen(false);
        setPlatformOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setPlatformOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function closeNavigation() {
    setMobileOpen(false);
    setPlatformOpen(false);
  }

  function togglePlatform() {
    setPlatformOpen((current) => !current);
  }

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 px-0 pt-0 xl:px-5 xl:pt-4 2xl:px-8"
    >
      <div className="border-border/80 bg-background/95 xl:bg-background/90 relative mx-auto max-w-[1440px] rounded-none border-x-0 border-t-0 border-b shadow-none backdrop-blur-2xl transition-shadow duration-300 xl:rounded-2xl xl:border xl:shadow-sm xl:shadow-black/[0.025] xl:hover:shadow-md xl:hover:shadow-black/[0.035]">
        <div className="flex min-h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
          <LandingBrand />

          {/* Desktop navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 xl:flex"
          >
            {navigation.map((item) => (
              <LandingNavItem
                key={item.label}
                item={item}
                isOpen={item.label === "Platform" && platformOpen}
                onToggle={
                  item.label === "Platform" ? togglePlatform : undefined
                }
                onNavigate={closeNavigation}
                sectionPrefix={sectionPrefix}
              />
            ))}
          </nav>

          {/* Right-side actions */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {showDemoLink ? (
              <DemoEntryLink entryPoint="landing" compact />
            ) : null}

            <div className="bg-border hidden h-6 w-px sm:block" />

            <Button
              asChild
              variant="ghost"
              className="hidden px-3 sm:inline-flex"
            >
              <Link to={signInTo} state={routeState}>
                Sign in
              </Link>
            </Button>

            <Button
              asChild
              className="hidden rounded-xl px-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:inline-flex"
            >
              <Link to={getStartedTo} state={routeState}>
                {getStartedLabel}
                <ArrowUpRight size={15} />
              </Link>
            </Button>

            {/* Mobile navigation toggle */}
            <Button
              ref={menuButtonRef}
              variant="outline"
              className="size-10 rounded-xl p-0 xl:hidden"
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileOpen}
              aria-controls={mobileNavigationId}
              onClick={() => {
                setMobileOpen((current) => !current);
                setPlatformOpen(false);
              }}
            >
              <span className="relative flex size-5 items-center justify-center">
                <Menu
                  size={19}
                  className={`absolute transition-all duration-200 ${
                    mobileOpen
                      ? "scale-50 rotate-45 opacity-0"
                      : "scale-100 rotate-0 opacity-100"
                  }`}
                />
                <X
                  size={19}
                  className={`absolute transition-all duration-200 ${
                    mobileOpen
                      ? "scale-100 rotate-0 opacity-100"
                      : "scale-50 -rotate-45 opacity-0"
                  }`}
                />
              </span>
            </Button>
          </div>
        </div>

        {/* Mobile navigation */}
        <div
          id={mobileNavigationId}
          aria-hidden={!mobileOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out xl:hidden ${
            mobileOpen
              ? "grid-rows-[1fr] opacity-100"
              : "pointer-events-none grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <nav
              aria-label="Mobile navigation"
              className="border-border border-t px-4 pt-3 pb-4 sm:px-6"
            >
              <div className="space-y-1">
                {navigation.map((item) => (
                  <div key={item.label}>
                    {item.children ? (
                      <>
                        <button
                          type="button"
                          aria-expanded={platformOpen}
                          onClick={togglePlatform}
                          tabIndex={mobileOpen ? 0 : -1}
                          className="text-foreground hover:bg-muted flex min-h-12 w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors"
                        >
                          {item.label}
                          <ChevronDown
                            size={16}
                            className={`text-muted-foreground transition-transform duration-200 ${
                              platformOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        <div
                          className={`grid transition-[grid-template-rows,opacity] duration-200 ${
                            platformOpen
                              ? "grid-rows-[1fr] opacity-100"
                              : "grid-rows-[0fr] opacity-0"
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="border-border ml-3 space-y-1 border-l py-1 pl-3">
                              {item.children.map((child) => (
                                <a
                                  key={child.label}
                                  href={`${sectionPrefix}${child.href}`}
                                  tabIndex={mobileOpen && platformOpen ? 0 : -1}
                                  onClick={closeNavigation}
                                  className="text-muted-foreground hover:bg-muted hover:text-foreground flex min-h-10 items-center rounded-lg px-3 text-xs transition-colors"
                                >
                                  {child.label}
                                </a>
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <a
                        href={`${sectionPrefix}${item.href}`}
                        tabIndex={mobileOpen ? 0 : -1}
                        onClick={closeNavigation}
                        className="text-foreground hover:bg-muted flex min-h-12 items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors"
                      >
                        {item.label}
                        <ArrowUpRight
                          size={15}
                          className="text-muted-foreground"
                        />
                      </a>
                    )}
                  </div>
                ))}
              </div>

              <div className="border-border mt-3 grid grid-cols-2 gap-3 border-t pt-4">
                <Button asChild variant="outline" className="w-full rounded-xl">
                  <Link
                    to={signInTo}
                    state={routeState}
                    onClick={closeNavigation}
                  >
                    Sign in
                  </Link>
                </Button>

                <Button asChild className="w-full rounded-xl">
                  <Link
                    to={getStartedTo}
                    state={routeState}
                    onClick={closeNavigation}
                  >
                    {getStartedLabel}
                    <ArrowUpRight size={15} />
                  </Link>
                </Button>
              </div>
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
