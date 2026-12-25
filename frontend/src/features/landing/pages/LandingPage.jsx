import { useEffect, useRef, useState } from "react";

import { Link } from "react-router";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRoundCheck,
  Users,
  Menu,
  X,
  ChevronRight,
  Sparkles,
  ClipboardCheck,
  Layers3,
  PlayCircle,
  FolderOpen,
  BookMarked,
  ChartNoAxesCombined,
  TrendingUp,
  ListChecks,
  Target,
  Upload,
  FileText
} from "lucide-react";

import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { ThemeToggle } from "@/components/shared/ThemeToggle.jsx";
import { APP_NAME } from "@/config/constants.js";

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
function LandingNavItem({ item, isOpen, onToggle, onNavigate }) {
  const hasChildren = Boolean(item.children?.length);

  if (!hasChildren) {
    return (
      <a
        href={item.href}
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
                  href={child.href}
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
              href="#platform"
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
function LandingHeader() {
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
      className="sticky top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4 lg:px-8"
    >
      <div className="border-border/80 bg-background/90 relative mx-auto max-w-[1440px] rounded-2xl border shadow-sm shadow-black/[0.025] backdrop-blur-2xl transition-shadow duration-300 hover:shadow-md hover:shadow-black/[0.035]">
        <div className="flex min-h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
          <LandingBrand />

          {/* Desktop navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 xl:flex"
          >
            {landingNavigation.map((item) => (
              <LandingNavItem
                key={item.label}
                item={item}
                isOpen={item.label === "Platform" && platformOpen}
                onToggle={
                  item.label === "Platform" ? togglePlatform : undefined
                }
                onNavigate={closeNavigation}
              />
            ))}
          </nav>

          {/* Right-side actions */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <ThemeToggle />

            <div className="bg-border hidden h-6 w-px sm:block" />

            <Button
              asChild
              variant="ghost"
              className="hidden px-3 sm:inline-flex"
            >
              <Link to="/sign-in">Sign in</Link>
            </Button>

            <Button
              asChild
              className="hidden rounded-xl px-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:inline-flex"
            >
              <Link to="/get-started">
                Get started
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
              aria-controls="landing-mobile-navigation"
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
          id="landing-mobile-navigation"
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
                {landingNavigation.map((item) => (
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
                                  href={child.href}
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
                        href={item.href}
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
                  <Link to="/sign-in" onClick={closeNavigation}>
                    Sign in
                  </Link>
                </Button>

                <Button asChild className="w-full rounded-xl">
                  <Link to="/get-started" onClick={closeNavigation}>
                    Get started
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

const heroMetrics = [
  {
    label: "Total memberships",
    value: "54",
    description: "Organization membership records",
    icon: Users
  },
  {
    label: "Total trainers",
    value: "3",
    description: "Trainer profiles in this organization",
    icon: UserRoundCheck
  },
  {
    label: "Total trainees",
    value: "50",
    description: "Trainee membership records",
    icon: GraduationCap
  },
  {
    label: "Approved trainers",
    value: "3",
    description: "Trainers approved for eligibility",
    icon: ShieldCheck
  },
  {
    label: "Active courses",
    value: "11",
    description: "Courses currently active",
    icon: BookOpen
  },
  {
    label: "Completed courses",
    value: "5",
    description: "Courses marked completed",
    icon: CheckCircle2
  },
  {
    label: "Active enrollments",
    value: "242",
    description: "Enrolled and in-progress learners",
    icon: Users
  },
  {
    label: "Completed enrollments",
    value: "107",
    description: "Completed enrollment records",
    icon: Award
  }
];

const heroDashboardNavigation = [
  {
    title: "Workspace",
    items: [{ label: "Overview", icon: LayoutDashboard, active: true }]
  },
  {
    title: "Organization",
    items: [
      { label: "Organization profile", icon: Building2 },
      { label: "Organization settings", icon: Activity }
    ]
  },
  {
    title: "People & access",
    items: [
      { label: "Organization members", icon: Users, count: "44" },
      { label: "Membership requests", icon: UserRoundCheck, count: "5" },
      { label: "Invitations", icon: Bell, count: "1" },
      { label: "Trainer approvals", icon: ShieldCheck }
    ]
  },
  {
    title: "Course studio",
    items: [{ label: "Course management", icon: BookOpen }]
  }
];

const heroDashboardTabs = [
  "Overview",
  "People",
  "Competencies",
  "Training",
  "Learning",
  "Performance",
  "Communication",
  "Activity"
];

function HeroDashboardMetric({ metric }) {
  const Icon = metric.icon;

  return (
    <div className="min-w-0 rounded-xl border border-white/[0.10] bg-[#111111] p-3.5 transition-colors duration-200 hover:border-[#e98b45]/35 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="truncate text-[10px] font-medium text-white/55 sm:text-[11px]">
          {metric.label}
        </p>

        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#e98b45]/10 bg-[#e98b45]/10 text-[#e99a5e]">
          <Icon className="size-3.5" />
        </div>
      </div>

      <p className="text-2xl font-bold tracking-tight text-white sm:text-[29px]">
        {metric.value}
      </p>

      <p className="mt-1.5 text-[9px] leading-relaxed text-white/45 sm:text-[10px]">
        {metric.description}
      </p>
    </div>
  );
}

function HeroDashboardSidebar() {
  return (
    <aside className="hidden w-[190px] shrink-0 border-r border-white/[0.08] bg-[#0b0b0b] px-3 py-4 sm:block lg:w-[205px]">
      <div className="mb-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
        <p className="mb-1 text-[10px] text-white/45">Organization workspace</p>

        <p className="text-[11px] font-semibold text-white/90">
          Northstar Skills Institute
        </p>

        <span className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#e98b45]/10 px-2 py-1 text-[9px] font-semibold text-[#e99a5e]">
          <ShieldCheck className="size-3" />
          Organization admin
        </span>
      </div>

      <div className="mb-4 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 py-2 text-[10px] text-white/35">
        <Search className="size-3.5" />
        Filter navigation...
      </div>

      <div className="space-y-4">
        {heroDashboardNavigation.map((group) => (
          <div key={group.title}>
            <p className="mb-2 px-2 text-[9px] font-bold tracking-[0.12em] text-[#d88b50] uppercase">
              {group.title}
            </p>

            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.label}
                    className={`flex min-h-8 items-center gap-2 rounded-lg px-2.5 py-2 ${
                      item.active
                        ? "bg-[#e98b45]/15 text-[#e99a5e]"
                        : "text-white/60"
                    }`}
                  >
                    <Icon className="size-3.5 shrink-0" />

                    <span className="min-w-0 flex-1 truncate text-[10px] font-medium">
                      {item.label}
                    </span>

                    {item.count && (
                      <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[9px] text-white/55">
                        {item.count}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function HeroDashboardTopbar() {
  return (
    <div className="flex h-[62px] items-center justify-between gap-3 border-b border-white/[0.09] bg-[#101010] px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#e98b45] text-[#17100b]">
          <PanelLeftClose className="size-[18px]" />
        </div>

        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-sm font-semibold tracking-tight">
            Ascendra
          </p>
          <p className="text-[10px] text-white/45">Learning & development</p>
        </div>

        <div className="ml-2 hidden h-8 w-px bg-white/10 sm:block" />

        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 py-2 sm:min-w-[185px]">
          <Building2 className="size-4 shrink-0 text-[#80b8ac]" />

          <span className="truncate text-[11px] font-semibold text-white/85">
            Northstar Skills Institute
          </span>

          <ChevronDown className="ml-auto size-3 shrink-0 text-white/40" />
        </div>
      </div>

      <div className="hidden items-center gap-3 md:flex">
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-[11px] text-white/45">
          <Search className="size-3.5" />
          Search workspace...
          <span className="ml-5 rounded border border-white/10 px-1.5 py-0.5 text-[9px]">
            Ctrl K
          </span>
        </div>

        <Bell className="size-4 text-white/55" />

        <div className="flex items-center gap-1.5 text-[11px] text-white/60">
          <Moon className="size-3.5" />
          Dark
          <ChevronDown className="size-3" />
        </div>

        <div className="flex items-center gap-2 border-l border-white/10 pl-3">
          <div className="flex size-8 items-center justify-center rounded-full bg-[#b8c9a7] text-xs font-bold text-[#253321]">
            IS
          </div>

          <div>
            <p className="text-[11px] font-semibold">Ishaan Sharma</p>
            <p className="text-[10px] text-white/45">Organization admin</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 md:hidden">
        <Search className="size-4 text-white/50" />
        <Bell className="size-4 text-white/50" />
      </div>
    </div>
  );
}

function HeroDashboardContent() {
  return (
    <div className="min-w-0 flex-1 bg-[#0e0e0e] px-3 py-5 sm:px-5 sm:py-6 lg:px-7">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.10] pb-5">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold tracking-[0.12em] text-[#80b8ac] uppercase">
            <LayoutDashboard className="size-3.5" />
            Organization workspace
          </div>

          <h3 className="text-xl font-bold tracking-tight text-white sm:text-[27px]">
            Dashboard overview
          </h3>

          <p className="mt-1.5 max-w-xl text-[11px] leading-relaxed text-white/50 sm:text-[13px]">
            Track membership, training activity and learning outcomes across
            your organization.
          </p>

          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-white/45">
            <CalendarDays className="size-3" />
            Last updated
            <span className="font-semibold text-white/75">Dec 22, 2026</span>
          </div>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <span className="text-[10px] text-white/45">Reporting period</span>

          <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.025] px-3 py-2 text-[10px] text-white/80">
            Last 12 months
            <ChevronDown className="size-3 text-white/45" />
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.025] px-3 py-2 text-[10px] text-white/70">
            <RefreshCw className="size-3" />
            Refresh
          </div>
        </div>
      </div>

      <div className="my-5 flex [scrollbar-width:none] gap-1 overflow-x-auto rounded-xl border border-white/[0.10] bg-[#101010] p-1 [&::-webkit-scrollbar]:hidden">
        {heroDashboardTabs.map((tab, index) => (
          <div
            key={tab}
            className={`shrink-0 rounded-lg px-3 py-2.5 text-[10px] font-medium sm:px-3.5 sm:text-[11px] ${
              index === 0
                ? "bg-[#e98b45]/15 text-[#e99a5e]"
                : index === 5
                  ? "bg-white/[0.08] text-white"
                  : "text-white/50"
            }`}
          >
            {tab}
          </div>
        ))}
      </div>

      <div className="mb-4">
        <p className="mb-1 text-[10px] font-bold tracking-[0.12em] text-[#d88b50] uppercase">
          At a glance
        </p>

        <h4 className="text-base font-semibold tracking-tight text-white">
          Organization overview
        </h4>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {heroMetrics.map((metric) => (
          <HeroDashboardMetric key={metric.label} metric={metric} />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-xl border border-white/[0.10] bg-[#111111] p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-white/85">
                Operational snapshot
              </p>
              <p className="mt-1 text-[10px] text-white/45">
                Work requiring attention
              </p>
            </div>

            <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[9px] text-white/70">
              Illustrative preview
            </span>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[10px]">
              <span className="text-white/70">Pending membership requests</span>
              <span className="rounded bg-[#e98b45]/15 px-1.5 py-0.5 font-semibold text-[#e99a5e]">
                5
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[10px]">
              <span className="text-white/70">
                Trainer evidence awaiting review
              </span>
              <span className="rounded bg-[#80b8ac]/15 px-1.5 py-0.5 font-semibold text-[#80b8ac]">
                Sample queue
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.10] bg-[#111111] p-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-[#e98b45]/10 text-[#e99a5e]">
              <Activity className="size-4" />
            </div>

            <div>
              <p className="text-[11px] font-semibold text-white/85">
                Dashboard data health
              </p>
              <p className="text-[10px] text-white/45">
                Organization reporting
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function HeroProductShowcase() {
  return (
    <div className="relative mx-auto mt-14 w-full max-w-[1120px]">
      <div
        aria-hidden="true"
        className="bg-primary/10 pointer-events-none absolute -inset-x-10 top-12 -bottom-10 rounded-[50%] blur-[100px]"
      />

      <div className="relative z-10 mb-5 flex flex-wrap items-center justify-between gap-3 px-1 sm:px-5">
        <div className="border-border/70 bg-card/80 flex items-center gap-2.5 rounded-full border px-3.5 py-2 shadow-lg backdrop-blur-xl">
          <span className="size-2 rounded-full bg-emerald-500" />
          <span className="text-foreground text-xs font-medium">
            Organization workspace
          </span>
          <span className="text-muted-foreground text-xs">/</span>
          <span className="text-muted-foreground text-xs">
            Dashboard overview
          </span>
        </div>

        <div className="border-border/70 bg-card/80 text-muted-foreground hidden items-center gap-2 rounded-full border px-3.5 py-2 text-xs shadow-lg backdrop-blur-xl sm:flex">
          <ShieldCheck className="text-primary size-3.5" />
          Role-based organization workspace
        </div>
      </div>

      <div className="relative overflow-hidden rounded-t-[18px] border border-[#303030] bg-[#0c0c0c] text-white shadow-[0_30px_100px_-35px_rgba(0,0,0,0.8)] sm:rounded-t-[22px]">
        <HeroDashboardTopbar />

        <div className="flex">
          <HeroDashboardSidebar />
          <HeroDashboardContent />
        </div>
      </div>

      <div
        aria-hidden="true"
        className="from-background/80 pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t to-transparent"
      />
    </div>
  );
}

export function LandingHero() {
  return (
    <section className="relative isolate overflow-hidden px-4 pt-20 pb-0 sm:px-6 sm:pt-24 lg:px-8 lg:pt-28">
      {/* Ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="bg-primary/[0.07] absolute top-0 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full blur-[120px]" />

        <div className="absolute inset-0 [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:64px_64px] opacity-[0.035]" />

        <div className="from-background absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t to-transparent" />
      </div>

      <div className="mx-auto max-w-5xl text-center">
        <div className="border-border/70 bg-card/70 mb-7 inline-flex items-center gap-2 rounded-full border px-3.5 py-2 shadow-sm backdrop-blur-xl">
          <span className="bg-primary/10 text-primary flex size-6 items-center justify-center rounded-full">
            <Activity className="size-3.5" />
          </span>

          <span className="text-foreground text-xs font-semibold tracking-wide">
            Competency-driven learning and development
          </span>

          <ArrowUpRight className="text-muted-foreground size-3.5" />
        </div>

        <h1 className="text-foreground mx-auto max-w-4xl text-3xl leading-[1.12] font-bold tracking-[-0.04em] text-balance sm:text-5xl md:text-6xl lg:text-[68px] 2xl:text-[76px]">
          Build skills.
          <br />
          <span className="text-primary decoration-primary/35 hover:decoration-primary underline decoration-[3px] underline-offset-[10px] transition-[text-decoration-color] duration-300 sm:decoration-4 sm:underline-offset-[12px]">
            Unlock potential.
          </span>
          <br />
          Move forward.
        </h1>

        <p className="text-muted-foreground mx-auto mt-7 max-w-2xl text-base leading-7 text-pretty sm:text-lg sm:leading-8">
          A connected learning and development platform that brings
          competencies, structured training, professional expertise and evidence
          of progress together in one workspace.
        </p>

        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/get-started"
            className="group bg-primary text-primary-foreground shadow-primary/20 hover:shadow-primary/25 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl"
          >
            Get started
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>

          <a
            href="#platform"
            className="border-border bg-card/70 text-foreground hover:bg-muted inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-6 py-3 text-sm font-semibold transition-colors duration-200"
          >
            Explore the platform
            <ArrowUpRight className="text-muted-foreground size-4" />
          </a>
        </div>

        <div className="border-border/60 mt-12 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 border-t pt-6">
          {[
            { label: "For learners", icon: GraduationCap },
            { label: "For trainers", icon: UserRoundCheck },
            { label: "For organisations", icon: Building2 }
          ].map((audience) => {
            const Icon = audience.icon;

            return (
              <div
                key={audience.label}
                className="text-muted-foreground flex items-center gap-2 text-xs font-medium"
              >
                <Icon className="text-primary size-4" />
                {audience.label}
              </div>
            );
          })}
        </div>
      </div>

      <HeroProductShowcase />
    </section>
  );
}

/**
 * Introduces Ascendra and explains its core purpose.
 *
 * Connects competency development, professional expertise,
 * structured learning and measurable outcomes.
 */
function WhatIsAscendraSection() {
  const capabilities = [
    {
      number: "01",
      icon: Activity,
      title: "Competency development",
      description:
        "Define the skills that matter, identify development needs and build a structured approach to improving capabilities."
    },
    {
      number: "02",
      icon: UserRoundCheck,
      title: "Professional trainer matching",
      description:
        "Connect training requirements with eligible trainers through competency alignment and professional experience."
    },
    {
      number: "03",
      icon: BookOpen,
      title: "Structured learning",
      description:
        "Create courses, organise curricula, share learning materials and manage the complete learning journey."
    },
    {
      number: "04",
      icon: Award,
      title: "Assessment and progress",
      description:
        "Evaluate learning outcomes, review supporting evidence and monitor competency development over time."
    }
  ];

  const audiences = [
    {
      icon: Building2,
      title: "Organisations",
      description: "Manage people, competencies and training."
    },
    {
      icon: GraduationCap,
      title: "Trainers",
      description: "Deliver learning and evaluate development."
    },
    {
      icon: Users,
      title: "Learners",
      description: "Develop skills and demonstrate progress."
    }
  ];

  return (
    <section
      id="about"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t sm:scroll-mt-28"
    >
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10 lg:py-28">
        {/* Section heading */}
        <div className="max-w-3xl">
          <div className="border-border bg-card mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5">
            <span className="bg-primary size-1.5 rounded-full" />
            <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.13em] uppercase">
              Understanding Ascendra
            </span>
          </div>

          <h2 className="text-foreground max-w-3xl text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl">
            Learning is the process.
            <br className="hidden sm:block" />
            <span className="text-primary"> Capability is the outcome.</span>
          </h2>

          <p className="text-muted-foreground mt-6 max-w-2xl text-base leading-8 sm:text-lg">
            Ascendra is a competency-based training and learning platform
            designed to bring organisations, professional trainers and learners
            together. It connects skill requirements with structured training,
            assessment and measurable development.
          </p>
        </div>

        {/* Main content */}
        <div className="mt-14 grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          {/* Left: Platform purpose */}
          <div className="flex flex-col">
            <div className="border-border bg-card rounded-2xl border p-6 sm:p-8">
              <div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-xl">
                <ShieldCheck size={23} />
              </div>

              <h3 className="text-foreground mt-6 text-xl font-semibold tracking-tight">
                One connected environment
              </h3>

              <p className="text-muted-foreground mt-3 text-sm leading-7">
                Instead of treating training, people management and competency
                assessment as disconnected activities, Ascendra brings them into
                one coordinated platform.
              </p>

              <div className="mt-7 space-y-4">
                {[
                  "Understand competency requirements",
                  "Connect people with relevant expertise",
                  "Organise and deliver training",
                  "Review evidence and development"
                ].map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <CheckCircle2
                      size={17}
                      className="text-success mt-0.5 shrink-0"
                    />
                    <span className="text-foreground text-sm leading-6">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-border/70 bg-muted/40 mt-5 flex items-start gap-4 rounded-2xl border p-5">
              <div className="bg-background text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                <Activity size={19} />
              </div>

              <div>
                <p className="text-foreground text-sm font-semibold">
                  Development with direction
                </p>
                <p className="text-muted-foreground mt-1 text-sm leading-6">
                  Every stage contributes to a clearer picture of skills,
                  learning progress and capability development.
                </p>
              </div>
            </div>
          </div>

          {/* Right: Core capabilities */}
          <div>
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                  What the platform brings together
                </p>
                <h3 className="text-foreground mt-1 text-xl font-semibold">
                  Four connected capabilities
                </h3>
              </div>

              <span className="border-border text-muted-foreground hidden rounded-lg border px-3 py-1.5 font-mono text-xs sm:inline-flex">
                01 — 04
              </span>
            </div>

            <div className="divide-border border-border divide-y border-y">
              {capabilities.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.number}
                    className="group grid grid-cols-[42px_1fr] gap-4 py-6 transition-all duration-300 sm:grid-cols-[48px_1fr_auto] sm:gap-5"
                  >
                    <div className="border-border bg-card text-primary group-hover:border-primary/30 group-hover:bg-primary/10 flex size-10 items-center justify-center rounded-xl border transition-all duration-300 sm:size-11">
                      <Icon size={19} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground font-mono text-[10px] font-medium">
                          {item.number}
                        </span>

                        <h4 className="text-foreground group-hover:text-primary text-base font-semibold transition-colors">
                          {item.title}
                        </h4>
                      </div>

                      <p className="text-muted-foreground mt-2 max-w-lg text-sm leading-6">
                        {item.description}
                      </p>
                    </div>

                    <ArrowUpRight
                      size={17}
                      className="text-muted-foreground/50 group-hover:text-primary mt-1 hidden transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:block"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Who participates */}
        <div className="border-border mt-20 border-t pt-10 sm:mt-24">
          <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                The people behind the process
              </p>
              <h3 className="text-foreground mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                Built around three connected roles.
              </h3>
            </div>

            <p className="text-muted-foreground max-w-md text-sm leading-6">
              Each participant has a distinct purpose and a dedicated workspace
              within the Ascendra ecosystem.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {audiences.map((audience, index) => {
              const Icon = audience.icon;

              return (
                <div
                  key={audience.title}
                  className="group border-border bg-card hover:border-primary/30 hover:shadow-primary/[0.04] rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg sm:p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105">
                      <Icon size={21} />
                    </div>

                    <span className="text-muted-foreground font-mono text-xs">
                      0{index + 1}
                    </span>
                  </div>

                  <h4 className="text-foreground mt-6 text-lg font-semibold">
                    {audience.title}
                  </h4>

                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    {audience.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Introduces the three primary audiences of Ascendra.
 *
 * Highlights the distinct responsibilities, workflows and capabilities
 * available to organisations, trainers and learners.
 */
function WhoAscendraServesSection() {
  const roles = [
    {
      id: "organisations",
      number: "01",
      eyebrow: "FOR ORGANISATIONS",
      title: "Build a capable workforce.",
      description:
        "Bring people, competencies and training operations together. Manage your organisation's learning environment and oversee development from one central workspace.",
      icon: Building2,
      accent: "text-primary",
      iconBackground: "bg-primary/10",
      features: [
        "Manage members and membership requests",
        "Define competency requirements",
        "Create courses and curricula",
        "Review trainer eligibility and matching",
        "Monitor learning and training outcomes"
      ],
      visualTitle: "Organisation workspace",
      visualSubtitle: "People, training and performance",
      visual: "organisation"
    },
    {
      id: "trainers",
      number: "02",
      eyebrow: "FOR PROFESSIONAL TRAINERS",
      title: "Turn expertise into impact.",
      description:
        "Present your professional background, connect with relevant training opportunities and deliver structured learning experiences to enrolled learners.",
      icon: GraduationCap,
      accent: "text-secondary",
      iconBackground: "bg-secondary/10",
      features: [
        "Build your professional trainer profile",
        "Submit qualifications and supporting evidence",
        "Access assigned training opportunities",
        "Manage courses and learning materials",
        "Conduct assessments and review progress"
      ],
      visualTitle: "Trainer workspace",
      visualSubtitle: "Expertise, delivery and assessment",
      visual: "trainer"
    },
    {
      id: "learners",
      number: "03",
      eyebrow: "FOR LEARNERS",
      title: "Make every learning step count.",
      description:
        "Explore learning opportunities, participate in structured courses, demonstrate your knowledge and keep track of your development.",
      icon: Users,
      accent: "text-success",
      iconBackground: "bg-success-surface",
      features: [
        "Discover available learning opportunities",
        "Request organisation membership",
        "Enrol in relevant courses",
        "Access materials and complete assessments",
        "Track progress and earn certificates"
      ],
      visualTitle: "Learner workspace",
      visualSubtitle: "Learning, progress and achievements",
      visual: "learner"
    }
  ];

  return (
    <section
      id="solutions"
      className="border-border bg-muted/20 relative scroll-mt-24 overflow-hidden border-t sm:scroll-mt-28"
    >
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10 lg:py-28">
        {/* Introduction */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="border-border bg-card mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5">
            <Users size={14} className="text-primary" />
            <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.13em] uppercase">
              Who Ascendra is for
            </span>
          </div>

          <h2 className="text-foreground text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl">
            One platform.
            <span className="text-primary"> Three distinct journeys.</span>
          </h2>

          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-8 sm:text-lg">
            Whether you manage an organisation, deliver professional training or
            pursue new skills, Ascendra provides a dedicated workspace designed
            around your role.
          </p>
        </div>

        {/* Role presentations */}
        <div className="mt-14 space-y-6 lg:mt-16">
          {roles.map((role, index) => {
            const Icon = role.icon;
            const reverse = index === 1;

            return (
              <article
                key={role.id}
                className="group border-border bg-card hover:border-primary/25 overflow-hidden rounded-2xl border transition-all duration-300 hover:shadow-xl hover:shadow-black/[0.035]"
              >
                <div
                  className={`grid lg:grid-cols-2 ${
                    reverse ? "lg:[&>*:first-child]:order-2" : ""
                  }`}
                >
                  {/* Role information */}
                  <div className="flex flex-col justify-center p-6 sm:p-9 lg:p-11">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground text-xs font-bold tracking-[0.14em]">
                        {role.eyebrow}
                      </span>

                      <span className="text-muted-foreground font-mono text-xs">
                        {role.number} / 03
                      </span>
                    </div>

                    <div className="border-border bg-muted/50 mt-7 flex size-12 items-center justify-center rounded-xl border">
                      <Icon size={23} className={role.accent} />
                    </div>

                    <h3 className="text-foreground mt-6 max-w-lg text-2xl font-bold tracking-tight sm:text-3xl">
                      {role.title}
                    </h3>

                    <p className="text-muted-foreground mt-4 max-w-lg text-sm leading-7 sm:text-base">
                      {role.description}
                    </p>

                    <div className="mt-7">
                      <p className="text-muted-foreground mb-4 text-xs font-semibold tracking-wider uppercase">
                        What you can do
                      </p>

                      <ul className="space-y-3">
                        {role.features.map((feature) => (
                          <li
                            key={feature}
                            className="text-foreground flex items-start gap-3 text-sm leading-6"
                          >
                            <CheckCircle2
                              size={16}
                              className={`mt-0.5 shrink-0 ${role.accent}`}
                            />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Role-specific visual */}
                  <div className="border-border bg-muted/30 relative flex min-h-[330px] items-center justify-center overflow-hidden border-t p-5 sm:min-h-[390px] sm:p-8 lg:min-h-[480px] lg:border-t-0 lg:border-l">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 [background-image:radial-gradient(currentColor_0.7px,transparent_0.7px)] [background-size:19px_19px] opacity-40"
                    />

                    <div
                      className={`absolute -top-20 -right-20 size-64 rounded-full blur-[90px] ${
                        role.visual === "organisation"
                          ? "bg-primary/15"
                          : role.visual === "trainer"
                            ? "bg-secondary/15"
                            : "bg-success/15"
                      }`}
                    />

                    {role.visual === "organisation" && (
                      <OrganisationRoleArtwork />
                    )}

                    {role.visual === "trainer" && <TrainerRoleArtwork />}

                    {role.visual === "learner" && <LearnerRoleArtwork />}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Organisation artwork: illustrates people oversight and training operations.
 */
function OrganisationRoleArtwork() {
  const stats = [
    { label: "Members", value: "54", icon: Users },
    { label: "Active courses", value: "11", icon: BookOpen },
    { label: "Trainers", value: "03", icon: GraduationCap }
  ];

  const activities = [
    { label: "Trainer approvals", count: "05", status: "Review" },
    { label: "Membership requests", count: "08", status: "Pending" },
    { label: "Active training", count: "11", status: "Ongoing" }
  ];

  return (
    <div className="relative z-10 w-full max-w-[430px] transition-transform duration-500 group-hover:-translate-y-1">
      <div className="border-border bg-card overflow-hidden rounded-2xl border shadow-2xl shadow-black/[0.07]">
        <div className="border-border flex items-center justify-between border-b px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg">
              <Building2 size={16} />
            </div>
            <div>
              <p className="text-foreground text-xs font-semibold">
                Organisation overview
              </p>
              <p className="text-muted-foreground text-[10px]">
                Northstar Skills Institute
              </p>
            </div>
          </div>

          <span className="bg-success-surface text-success rounded-full px-2.5 py-1 text-[9px] font-semibold">
            Active
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 p-4">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="border-border bg-muted/30 rounded-xl border p-3"
              >
                <Icon size={15} className="text-primary" />
                <p className="text-foreground mt-3 text-xl font-bold tracking-tight">
                  {stat.value}
                </p>
                <p className="text-muted-foreground mt-1 text-[9px]">
                  {stat.label}
                </p>
              </div>
            );
          })}
        </div>

        <div className="px-4 pb-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-foreground text-xs font-semibold">
              Operational overview
            </p>
            <span className="text-muted-foreground text-[10px]">Workspace</span>
          </div>

          <div className="space-y-2">
            {activities.map((item) => (
              <div
                key={item.label}
                className="border-border/70 flex items-center justify-between gap-3 rounded-lg border px-3 py-3"
              >
                <div>
                  <p className="text-foreground text-[11px] font-medium">
                    {item.label}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-[9px]">
                    {item.status}
                  </p>
                </div>
                <span className="text-foreground font-mono text-sm font-semibold">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-border bg-card absolute -right-3 -bottom-5 rounded-xl border px-4 py-3 shadow-xl sm:-right-5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={17} className="text-success" />
          <div>
            <p className="text-foreground text-[10px] font-semibold">
              Centralised oversight
            </p>
            <p className="text-muted-foreground text-[9px]">
              People and training operations
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Trainer artwork: illustrates professional credentials and course delivery.
 */
function TrainerRoleArtwork() {
  const expertise = [
    { label: "Communication", value: "Advanced", width: "90%" },
    { label: "Leadership", value: "Proficient", width: "75%" },
    { label: "Problem solving", value: "Proficient", width: "70%" }
  ];

  return (
    <div className="relative z-10 w-full max-w-[430px] transition-transform duration-500 group-hover:-translate-y-1">
      <div className="border-border bg-card overflow-hidden rounded-2xl border shadow-2xl shadow-black/[0.07]">
        <div className="border-border border-b p-4">
          <div className="flex items-center gap-3">
            <div className="bg-secondary/10 text-secondary flex size-12 items-center justify-center rounded-xl">
              <GraduationCap size={23} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-foreground text-xs font-semibold">
                Professional profile
              </p>
              <p className="text-muted-foreground mt-1 text-[10px]">
                Trainer workspace
              </p>
            </div>

            <span className="bg-success-surface text-success rounded-full px-2.5 py-1 text-[9px] font-semibold">
              Approved
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-foreground text-xs font-semibold">
              Competency expertise
            </p>
            <span className="text-muted-foreground text-[10px]">
              Profile overview
            </span>
          </div>

          <div className="mt-5 space-y-5">
            {expertise.map((item) => (
              <div key={item.label}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-foreground text-[11px] font-medium">
                    {item.label}
                  </span>
                  <span className="text-muted-foreground text-[10px]">
                    {item.value}
                  </span>
                </div>

                <div className="bg-muted h-2 overflow-hidden rounded-full">
                  <div
                    className="bg-secondary h-full rounded-full transition-all duration-700"
                    style={{ width: item.width }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="border-border bg-muted/30 rounded-xl border p-3">
              <BookOpen size={16} className="text-secondary" />
              <p className="text-foreground mt-2 text-sm font-bold">Courses</p>
              <p className="text-muted-foreground mt-0.5 text-[10px]">
                Training delivery
              </p>
            </div>

            <div className="border-border bg-muted/30 rounded-xl border p-3">
              <ClipboardCheck size={16} className="text-secondary" />
              <p className="text-foreground mt-2 text-sm font-bold">
                Assessments
              </p>
              <p className="text-muted-foreground mt-0.5 text-[10px]">
                Learner evaluation
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="border-border bg-card absolute -bottom-5 -left-3 rounded-xl border px-4 py-3 shadow-xl sm:-left-5">
        <div className="flex items-center gap-2">
          <UserRoundCheck size={17} className="text-secondary" />
          <div>
            <p className="text-foreground text-[10px] font-semibold">
              Professional expertise
            </p>
            <p className="text-muted-foreground text-[9px]">
              Qualifications and evidence
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Learner artwork: illustrates course participation and learning progress.
 */
function LearnerRoleArtwork() {
  const courses = [
    {
      title: "Communication Skills",
      category: "Professional development",
      progress: 82
    },
    {
      title: "Leadership Fundamentals",
      category: "Workplace skills",
      progress: 56
    },
    {
      title: "Problem Solving",
      category: "Core competencies",
      progress: 35
    }
  ];

  return (
    <div className="relative z-10 w-full max-w-[430px] transition-transform duration-500 group-hover:-translate-y-1">
      <div className="border-border bg-card overflow-hidden rounded-2xl border shadow-2xl shadow-black/[0.07]">
        <div className="border-border flex items-center justify-between border-b p-4">
          <div>
            <p className="text-foreground text-xs font-semibold">My learning</p>
            <p className="text-muted-foreground mt-1 text-[10px]">
              Learning dashboard
            </p>
          </div>

          <div className="bg-success-surface text-success flex size-9 items-center justify-center rounded-xl">
            <GraduationCap size={19} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4">
          <div className="bg-success-surface rounded-xl p-3">
            <p className="text-muted-foreground text-[10px] font-medium">
              Courses in progress
            </p>
            <p className="text-foreground mt-2 text-2xl font-bold">03</p>
          </div>

          <div className="border-border bg-muted/30 rounded-xl border p-3">
            <p className="text-muted-foreground text-[10px] font-medium">
              Certificates earned
            </p>
            <p className="text-foreground mt-2 text-2xl font-bold">05</p>
          </div>
        </div>

        <div className="px-4 pb-4">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-foreground text-xs font-semibold">
              Continue learning
            </p>
            <span className="text-muted-foreground text-[10px]">
              Your courses
            </span>
          </div>

          <div className="space-y-3">
            {courses.map((course) => (
              <div
                key={course.title}
                className="border-border rounded-xl border p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-foreground truncate text-[11px] font-semibold">
                      {course.title}
                    </p>
                    <p className="text-muted-foreground mt-1 text-[9px]">
                      {course.category}
                    </p>
                  </div>

                  <span className="text-success shrink-0 font-mono text-[10px] font-semibold">
                    {course.progress}%
                  </span>
                </div>

                <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full">
                  <div
                    className="bg-success h-full rounded-full transition-all duration-700"
                    style={{ width: `${course.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-border bg-card absolute -right-3 -bottom-5 rounded-xl border px-4 py-3 shadow-xl sm:-right-5">
        <div className="flex items-center gap-2">
          <Award size={17} className="text-success" />
          <div>
            <p className="text-foreground text-[10px] font-semibold">
              Learning achievements
            </p>
            <p className="text-muted-foreground text-[9px]">
              Progress and certificates
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Explains the four major functional areas of Ascendra.
 *
 * Each capability has its own visual representation and feature highlights.
 */
function PlatformCapabilitiesSection() {
  const capabilities = [
    {
      id: "competencies",
      number: "01",
      eyebrow: "UNDERSTAND & DEVELOP",
      title: "Competency framework",
      description:
        "Establish a structured understanding of the skills and competencies required for personal and organisational development.",
      features: [
        "Organise competency definitions",
        "Map skills to development requirements",
        "Review competency levels and progress"
      ],
      icon: Activity,
      visual: "competencies",
      accent: "text-primary",
      surface: "bg-primary/10"
    },
    {
      id: "learning",
      number: "02",
      eyebrow: "CREATE & DELIVER",
      title: "Learning management",
      description:
        "Bring course creation, curricula, learning resources and learner participation together in an organised training environment.",
      features: [
        "Create and manage courses",
        "Structure curricula and learning content",
        "Manage enrolments and learning progress"
      ],
      icon: BookOpen,
      visual: "learning",
      accent: "text-secondary",
      surface: "bg-secondary/10"
    },
    {
      id: "trainer-matching",
      number: "03",
      eyebrow: "DISCOVER EXPERTISE",
      title: "Explainable trainer matching",
      description:
        "Identify relevant professional trainers by considering competency alignment and professional experience.",
      features: [
        "Review eligible trainer profiles",
        "Compare competency alignment",
        "Understand matching factors"
      ],
      icon: UserRoundCheck,
      visual: "matching",
      accent: "text-success",
      surface: "bg-success-surface"
    },
    {
      id: "assessments",
      number: "04",
      eyebrow: "ASSESS & VALIDATE",
      title: "Assessments and evidence",
      description:
        "Evaluate learning outcomes through structured assessments and supporting evidence of competency development.",
      features: [
        "Conduct course assessments",
        "Submit and review supporting evidence",
        "Track assessment outcomes"
      ],
      icon: ShieldCheck,
      visual: "assessments",
      accent: "text-primary",
      surface: "bg-primary/10"
    }
  ];

  return (
    <section
      id="platform"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t sm:scroll-mt-28"
    >
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10 lg:py-28">
        {/* Section introduction */}
        <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <div className="border-border bg-card mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5">
              <LayoutDashboard size={14} className="text-primary" />
              <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.13em] uppercase">
                Inside the platform
              </span>
            </div>

            <h2 className="text-foreground text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Everything needed to
              <span className="text-primary"> develop capability.</span>
            </h2>

            <p className="text-muted-foreground mt-5 max-w-2xl text-base leading-8 sm:text-lg">
              Ascendra brings together the essential tools for competency
              development, training delivery, professional trainer discovery and
              learning assessment.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3 lg:pb-2">
            <div className="flex -space-x-2">
              {[Activity, BookOpen, UserRoundCheck, ShieldCheck].map(
                (Icon, index) => (
                  <div
                    key={index}
                    className="border-background bg-card text-primary flex size-9 items-center justify-center rounded-full border-2 shadow-sm"
                  >
                    <Icon size={15} />
                  </div>
                )
              )}
            </div>

            <p className="text-muted-foreground text-xs font-medium">
              Four connected platform capabilities
            </p>
          </div>
        </div>

        {/* Capability cards */}
        <div className="mt-14 grid gap-5 md:grid-cols-2 lg:gap-6">
          {capabilities.map((item) => {
            const Icon = item.icon;

            return (
              <article
                key={item.id}
                id={item.id}
                className="group border-border bg-card hover:border-primary/30 flex min-w-0 flex-col overflow-hidden rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/[0.04]"
              >
                {/* Capability illustration */}
                <div className="border-border bg-muted/25 relative flex min-h-[250px] items-center justify-center overflow-hidden border-b p-6 sm:min-h-[285px]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 [background-image:radial-gradient(currentColor_0.7px,transparent_0.7px)] [background-size:19px_19px] opacity-40"
                  />

                  <div
                    className={`absolute -top-24 -right-20 size-64 rounded-full blur-[90px] ${item.surface}`}
                  />

                  {item.visual === "competencies" && (
                    <CompetencyCapabilityArtwork />
                  )}

                  {item.visual === "learning" && <LearningCapabilityArtwork />}

                  {item.visual === "matching" && (
                    <TrainerMatchingCapabilityArtwork />
                  )}

                  {item.visual === "assessments" && (
                    <AssessmentCapabilityArtwork />
                  )}
                </div>

                {/* Capability information */}
                <div className="flex flex-1 flex-col p-6 sm:p-8">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground text-[10px] font-bold tracking-[0.14em]">
                      {item.eyebrow}
                    </span>

                    <span className="text-muted-foreground font-mono text-xs">
                      {item.number}
                    </span>
                  </div>

                  <div className="mt-4 flex items-start gap-3">
                    <div
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${item.surface} ${item.accent}`}
                    >
                      <Icon size={19} />
                    </div>

                    <h3 className="text-foreground pt-1 text-xl font-bold tracking-tight sm:text-2xl">
                      {item.title}
                    </h3>
                  </div>

                  <p className="text-muted-foreground mt-4 max-w-xl text-sm leading-7">
                    {item.description}
                  </p>

                  <div className="border-border mt-6 border-t pt-5">
                    <p className="text-muted-foreground mb-3 text-[10px] font-bold tracking-wider uppercase">
                      Key capabilities
                    </p>

                    <ul className="space-y-2.5">
                      {item.features.map((feature) => (
                        <li
                          key={feature}
                          className="text-foreground flex items-start gap-2.5 text-sm"
                        >
                          <CheckCircle2
                            size={15}
                            className={`mt-0.5 shrink-0 ${item.accent}`}
                          />
                          <span className="leading-5">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Closing statement */}
        <div className="border-border bg-muted/30 mt-10 flex flex-col gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
              <CheckCircle2 size={19} />
            </div>

            <div>
              <p className="text-foreground text-sm font-semibold">
                Connected by a common purpose
              </p>
              <p className="text-muted-foreground mt-1 text-sm leading-6">
                Each capability contributes to a more structured approach to
                learning and competency development.
              </p>
            </div>
          </div>

          <span className="text-primary inline-flex shrink-0 items-center gap-2 text-xs font-semibold">
            Discover the Ascendra approach
            <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </section>
  );
}

/**
 * Competency artwork: illustrates structured competency categories
 * and development levels.
 */
function CompetencyCapabilityArtwork() {
  const competencies = [
    { label: "Communication", level: "Advanced", progress: 88 },
    { label: "Problem solving", level: "Developing", progress: 65 },
    { label: "Leadership", level: "Proficient", progress: 76 }
  ];

  return (
    <div className="border-border bg-card relative z-10 w-full max-w-[390px] rounded-2xl border p-5 shadow-xl transition-transform duration-500 group-hover:scale-[1.015]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-foreground text-xs font-semibold">
            Competency overview
          </p>
          <p className="text-muted-foreground mt-1 text-[10px]">
            Development framework
          </p>
        </div>

        <div className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-xl">
          <Activity size={18} />
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {competencies.map((item) => (
          <div key={item.label}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-foreground text-[11px] font-medium">
                {item.label}
              </p>
              <span className="text-muted-foreground text-[10px]">
                {item.level}
              </span>
            </div>

            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full rounded-full transition-all duration-700"
                style={{ width: `${item.progress}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="border-border mt-5 flex items-center justify-between border-t pt-4">
        <span className="text-muted-foreground text-[10px]">
          Competency development
        </span>
        <span className="text-primary text-[10px] font-semibold">
          Structured framework
        </span>
      </div>
    </div>
  );
}

/**
 * Learning artwork: illustrates course structure and learning materials.
 */
function LearningCapabilityArtwork() {
  const modules = [
    { title: "Introduction and fundamentals", lessons: "04 lessons" },
    { title: "Core learning concepts", lessons: "06 lessons" },
    { title: "Practical application", lessons: "03 lessons" }
  ];

  return (
    <div className="border-border bg-card relative z-10 w-full max-w-[390px] overflow-hidden rounded-2xl border shadow-xl transition-transform duration-500 group-hover:scale-[1.015]">
      <div className="border-border border-b p-5">
        <div className="flex items-center gap-3">
          <div className="bg-secondary/10 text-secondary flex size-10 items-center justify-center rounded-xl">
            <BookOpen size={19} />
          </div>

          <div>
            <p className="text-foreground text-xs font-semibold">
              Course studio
            </p>
            <p className="text-muted-foreground mt-1 text-[10px]">
              Course and curriculum management
            </p>
          </div>
        </div>

        <div className="bg-muted/50 mt-5 rounded-xl p-4">
          <p className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
            Course structure
          </p>
          <p className="text-foreground mt-2 text-base font-bold">
            Professional Skills
          </p>
          <p className="text-muted-foreground mt-1 text-[10px]">
            Structured learning curriculum
          </p>
        </div>
      </div>

      <div className="space-y-2 p-4">
        {modules.map((module, index) => (
          <div
            key={module.title}
            className="border-border flex items-center gap-3 rounded-xl border p-3"
          >
            <div className="bg-secondary/10 text-secondary flex size-8 shrink-0 items-center justify-center rounded-lg">
              <span className="text-[10px] font-bold">0{index + 1}</span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-foreground text-[10px] font-semibold">
                {module.title}
              </p>
              <p className="text-muted-foreground mt-1 text-[9px]">
                {module.lessons}
              </p>
            </div>

            <ChevronRight size={15} className="text-muted-foreground" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Trainer matching artwork: illustrates explainable competency alignment.
 */
function TrainerMatchingCapabilityArtwork() {
  const matches = [
    {
      initials: "AS",
      name: "Ananya Shah",
      expertise: "Leadership",
      score: "92%"
    },
    {
      initials: "RK",
      name: "Rahul Kapoor",
      expertise: "Communication",
      score: "86%"
    }
  ];

  return (
    <div className="border-border bg-card relative z-10 w-full max-w-[390px] rounded-2xl border p-5 shadow-xl transition-transform duration-500 group-hover:scale-[1.015]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-foreground text-xs font-semibold">
            Trainer discovery
          </p>
          <p className="text-muted-foreground mt-1 text-[10px]">
            Competency alignment
          </p>
        </div>

        <div className="bg-success-surface text-success flex size-9 items-center justify-center rounded-xl">
          <UserRoundCheck size={18} />
        </div>
      </div>

      <div className="border-border bg-muted/30 mt-4 rounded-xl border p-3">
        <p className="text-muted-foreground text-[9px] font-semibold tracking-wider uppercase">
          Training requirement
        </p>
        <p className="text-foreground mt-1.5 text-xs font-semibold">
          Leadership development
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {["Leadership", "Communication", "Experience"].map((tag) => (
            <span
              key={tag}
              className="bg-card text-muted-foreground rounded-md px-2 py-1 text-[9px]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 mb-3 flex items-center justify-between">
        <p className="text-foreground text-[11px] font-semibold">
          Relevant trainer profiles
        </p>
        <span className="text-muted-foreground text-[9px]">Illustrative</span>
      </div>

      <div className="space-y-2.5">
        {matches.map((match) => (
          <div
            key={match.initials}
            className="border-border flex items-center gap-3 rounded-xl border p-3"
          >
            <div className="bg-success-surface text-success flex size-9 shrink-0 items-center justify-center rounded-full text-[10px] font-bold">
              {match.initials}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-foreground text-[11px] font-semibold">
                {match.name}
              </p>
              <p className="text-muted-foreground mt-1 text-[9px]">
                {match.expertise}
              </p>
            </div>

            <div className="text-right">
              <p className="text-success text-sm font-bold">{match.score}</p>
              <p className="text-muted-foreground text-[9px]">Alignment</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Assessment artwork: illustrates assessment records and evidence review.
 */
function AssessmentCapabilityArtwork() {
  const evidence = [
    { title: "Practical assessment", type: "Assessment", icon: ClipboardCheck },
    { title: "Supporting document", type: "Evidence", icon: BookOpen },
    { title: "Learning outcome", type: "Outcome", icon: Award }
  ];

  return (
    <div className="border-border bg-card relative z-10 w-full max-w-[390px] rounded-2xl border p-5 shadow-xl transition-transform duration-500 group-hover:scale-[1.015]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-foreground text-xs font-semibold">
            Assessment review
          </p>
          <p className="text-muted-foreground mt-1 text-[10px]">
            Evidence and learning outcomes
          </p>
        </div>

        <div className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-xl">
          <ShieldCheck size={18} />
        </div>
      </div>

      <div className="border-border bg-muted/30 mt-5 rounded-xl border p-4">
        <div className="flex items-center justify-between">
          <span className="text-foreground text-[10px] font-semibold">
            Assessment record
          </span>
          <span className="bg-success-surface text-success rounded-full px-2 py-1 text-[9px] font-semibold">
            Reviewed
          </span>
        </div>

        <p className="text-foreground mt-3 text-sm font-bold">
          Communication Skills
        </p>
        <p className="text-muted-foreground mt-1 text-[10px] leading-5">
          Learner competency evaluation
        </p>
      </div>

      <div className="mt-5 space-y-2.5">
        {evidence.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.title}
              className="border-border flex items-center gap-3 rounded-xl border p-3"
            >
              <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                <Icon size={16} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-foreground text-[11px] font-semibold">
                  {item.title}
                </p>
                <p className="text-muted-foreground mt-1 text-[9px]">
                  {item.type}
                </p>
              </div>

              <CheckCircle2 size={16} className="text-success" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Explains the end-to-end training and competency development journey.
 *
 * Connects organisational requirements, trainer discovery, course delivery,
 * learner assessment and development review.
 */
function HowAscendraWorksSection() {
  const stages = [
    {
      number: "01",
      title: "Identify the need",
      subtitle: "Start with competencies",
      description:
        "Organisations identify the competencies they want to develop, understand existing requirements and establish a direction for training.",
      icon: Target,
      color: "text-primary",
      surface: "bg-primary/10",
      points: [
        "Define competency requirements",
        "Identify development priorities",
        "Establish training objectives"
      ]
    },
    {
      number: "02",
      title: "Find relevant expertise",
      subtitle: "Connect with trainers",
      description:
        "Explore eligible professional trainers and understand how their competencies and experience align with the training requirements.",
      icon: UserRoundCheck,
      color: "text-secondary",
      surface: "bg-secondary/10",
      points: [
        "Review approved trainer profiles",
        "Compare competency alignment",
        "Consider professional experience"
      ]
    },
    {
      number: "03",
      title: "Organise the training",
      subtitle: "Prepare the learning experience",
      description:
        "Set up courses and curricula, organise learning materials and make training available to the intended learners.",
      icon: BookOpen,
      color: "text-primary",
      surface: "bg-primary/10",
      points: [
        "Create courses and curricula",
        "Organise learning materials",
        "Manage learner enrolments"
      ]
    },
    {
      number: "04",
      title: "Learn and demonstrate",
      subtitle: "Turn training into progress",
      description:
        "Learners participate in structured courses, complete assessments and questionnaires, and track progress towards certificates. Trainers submit competency evidence for administrator review.",
      icon: GraduationCap,
      color: "text-success",
      surface: "bg-success-surface",
      points: [
        "Access learning resources",
        "Complete assessments & questionnaires",
        "Track progress & certificates"
      ]
    },
    {
      number: "05",
      title: "Review development",
      subtitle: "Understand the outcomes",
      description:
        "Review assessment results, monitor learning progress and evaluate competency development to inform future training decisions.",
      icon: Award,
      color: "text-secondary",
      surface: "bg-secondary/10",
      points: [
        "Review assessment outcomes",
        "Track learning progress",
        "Identify further development needs"
      ]
    }
  ];

  return (
    <section
      id="how-it-works"
      className="border-border bg-muted/20 relative scroll-mt-24 overflow-hidden border-t sm:scroll-mt-28"
    >
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10 lg:py-28">
        {/* Introduction */}
        <div className="grid gap-8 lg:grid-cols-[1fr_0.65fr] lg:items-end">
          <div className="max-w-3xl">
            <div className="border-border bg-card mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5">
              <ArrowRight size={14} className="text-primary" />
              <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.13em] uppercase">
                How it works
              </span>
            </div>

            <h2 className="text-foreground text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl">
              From identifying skills
              <br className="hidden sm:block" />
              <span className="text-primary"> to developing capability.</span>
            </h2>

            <p className="text-muted-foreground mt-5 max-w-2xl text-base leading-8 sm:text-lg">
              Ascendra brings the different stages of training and competency
              development into a connected journey, helping organisations plan,
              deliver and review learning activities.
            </p>
          </div>

          <div className="border-border bg-card flex items-center gap-3 rounded-2xl border p-4 sm:p-5">
            <div className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
              <Activity size={21} />
            </div>

            <div>
              <p className="text-foreground text-sm font-semibold">
                A connected development cycle
              </p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Each stage informs the next step in the learning journey.
              </p>
            </div>
          </div>
        </div>

        {/* Journey timeline */}
        <div className="relative mt-16">
          <div
            aria-hidden="true"
            className="bg-border absolute top-12 bottom-12 left-[27px] hidden w-px sm:block lg:left-1/2 lg:-translate-x-1/2"
          />

          <div className="space-y-5 sm:space-y-7">
            {stages.map((stage, index) => {
              const Icon = stage.icon;
              const reverse = index % 2 === 1;

              return (
                <article
                  key={stage.number}
                  className="relative grid gap-4 sm:grid-cols-[56px_1fr] sm:gap-6 lg:grid-cols-2 lg:gap-16"
                >
                  {/* Timeline marker */}
                  <div className="absolute top-6 left-0 z-10 hidden sm:flex lg:left-1/2 lg:-translate-x-1/2">
                    <div className="border-border bg-card flex size-14 items-center justify-center rounded-2xl border shadow-sm">
                      <Icon size={22} className={stage.color} />
                    </div>
                  </div>

                  {/* Stage content */}
                  <div
                    className={`min-w-0 sm:col-start-2 lg:col-start-auto ${
                      reverse ? "lg:col-start-2" : "lg:col-start-1"
                    }`}
                  >
                    <div
                      className={`border-border bg-card hover:border-primary/25 h-full rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/[0.03] sm:p-7 ${
                        reverse ? "lg:ml-8" : "lg:mr-8"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-primary font-mono text-xs font-semibold tracking-wider">
                          STAGE {stage.number}
                        </span>

                        <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-[10px] font-medium">
                          {stage.subtitle}
                        </span>
                      </div>

                      <div className="mt-5 flex items-center gap-3 sm:hidden">
                        <div
                          className={`flex size-10 items-center justify-center rounded-xl ${stage.surface} ${stage.color}`}
                        >
                          <Icon size={19} />
                        </div>
                      </div>

                      <h3 className="text-foreground mt-4 text-xl font-bold tracking-tight sm:text-2xl">
                        {stage.title}
                      </h3>

                      <p className="text-muted-foreground mt-3 text-sm leading-7">
                        {stage.description}
                      </p>

                      <div className="border-border mt-6 border-t pt-5">
                        <p className="text-muted-foreground mb-3 text-[10px] font-bold tracking-wider uppercase">
                          What happens at this stage
                        </p>

                        <ul className="grid gap-3 sm:grid-cols-2">
                          {stage.points.map((point) => (
                            <li
                              key={point}
                              className="text-foreground flex items-start gap-2.5 text-xs leading-5"
                            >
                              <CheckCircle2
                                size={15}
                                className={`mt-0.5 shrink-0 ${stage.color}`}
                              />
                              {point}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Opposite side: stage number */}
                  <div
                    className={`hidden items-center lg:flex ${
                      reverse
                        ? "lg:col-start-1 lg:row-start-1 lg:justify-end"
                        : "lg:col-start-2 lg:row-start-1 lg:justify-start"
                    }`}
                  >
                    <div className="max-w-[240px] px-4">
                      <p className="text-muted/80 font-mono text-5xl font-bold tracking-tighter">
                        {stage.number}
                      </p>
                      <p className="text-foreground mt-2 text-sm font-semibold">
                        {stage.subtitle}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs leading-5">
                        {index === 0
                          ? "Establish a clear development direction."
                          : index === 1
                            ? "Connect requirements with professional expertise."
                            : index === 2
                              ? "Prepare and organise structured training."
                              : index === 3
                                ? "Put learning into practice."
                                : "Use outcomes to guide future development."}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* End of journey */}
        <div className="border-border bg-card mt-12 overflow-hidden rounded-2xl border">
          <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center lg:p-9">
            <div className="flex items-start gap-4">
              <div className="bg-success-surface text-success flex size-12 shrink-0 items-center justify-center rounded-xl">
                <CheckCircle2 size={23} />
              </div>

              <div>
                <p className="text-foreground text-lg font-bold">
                  Development doesn't stop here.
                </p>
                <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-7">
                  Assessment outcomes and competency reviews can help identify
                  new development needs, bringing the organisation back to the
                  beginning of the cycle with better direction.
                </p>
              </div>
            </div>

            <div className="border-border bg-muted/40 flex items-center gap-2 rounded-xl border px-4 py-3">
              <RefreshCw size={16} className="text-primary" />
              <span className="text-foreground text-xs font-semibold">
                Continuous development
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Access and membership section.
 *
 * Explains the individual and organisation onboarding paths,
 * including the separate approval requirements for trainers.
 */
function AccessAndMembershipSection() {
  const individualSteps = [
    {
      number: "01",
      title: "Create an account",
      description:
        "Register as an individual and set up your personal Ascendra account.",
      icon: Users
    },
    {
      number: "02",
      title: "Choose your role",
      description:
        "Continue as a trainee or trainer, depending on how you want to participate.",
      icon: GraduationCap
    },
    {
      number: "03",
      title: "Request membership",
      description:
        "Find your organisation and submit a membership request for its review.",
      icon: Building2
    },
    {
      number: "04",
      title: "Get started",
      description:
        "Once approved, access the learning and training opportunities available to your role.",
      icon: CheckCircle2
    }
  ];

  const organisationSteps = [
    {
      number: "01",
      title: "Submit an application",
      description:
        "Provide your organisation's details and the information required for verification.",
      icon: Building2
    },
    {
      number: "02",
      title: "Application review",
      description:
        "Your application is reviewed before the organisation is approved to join Ascendra.",
      icon: ShieldCheck
    },
    {
      number: "03",
      title: "Set up your workspace",
      description:
        "Establish your organisation's training environment and administrative structure.",
      icon: LayoutDashboard
    },
    {
      number: "04",
      title: "Build your community",
      description:
        "Manage memberships, organise training and coordinate competency development.",
      icon: Users
    }
  ];

  return (
    <section
      id="access"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t py-20 sm:scroll-mt-28 sm:py-24 lg:py-28"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="bg-primary/5 absolute top-20 -left-40 h-80 w-80 rounded-full blur-3xl" />
        <div className="bg-secondary/5 absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Section introduction */}
        <div className="mx-auto mb-14 max-w-3xl text-center sm:mb-16">
          <div className="border-primary/15 bg-primary/5 text-primary mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium">
            <ShieldCheck className="h-4 w-4" />
            Getting started with Ascendra
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
            The right starting point.
            <span className="text-primary mt-2 block">
              A clear path forward.
            </span>
          </h2>

          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-7 sm:text-lg">
            Whether you are joining an existing organisation or bringing your
            organisation onto Ascendra, each journey starts with a structured
            onboarding process.
          </p>
        </div>

        {/* Onboarding paths */}
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          {/* Individual onboarding */}
          <article className="group border-border bg-card hover:border-primary/30 relative overflow-hidden rounded-3xl border p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-8">
            <div className="bg-primary/5 group-hover:bg-primary/10 absolute top-0 right-0 h-48 w-48 rounded-full blur-3xl transition-colors duration-300" />

            <div className="relative">
              <div className="mb-7 flex items-start justify-between gap-4">
                <div className="bg-primary/10 text-primary flex h-14 w-14 items-center justify-center rounded-2xl">
                  <GraduationCap className="h-7 w-7" />
                </div>

                <span className="border-primary/15 bg-primary/5 text-primary rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide">
                  INDIVIDUAL ACCESS
                </span>
              </div>

              <h3 className="text-foreground text-2xl font-semibold tracking-tight">
                Join as an individual
              </h3>

              <p className="text-muted-foreground mt-3 max-w-lg text-sm leading-6 sm:text-base">
                Become part of an organisation's learning community as a trainee
                or contribute your expertise as a trainer.
              </p>

              <div className="my-8 grid grid-cols-2 gap-3">
                <div className="border-border bg-background/70 group-hover:border-primary/20 rounded-2xl border p-4 transition-colors">
                  <BookOpen className="text-primary mb-3 h-5 w-5" />
                  <p className="text-foreground font-semibold">Trainee</p>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Learn, practise and demonstrate competencies.
                  </p>
                </div>

                <div className="border-border bg-background/70 group-hover:border-primary/20 rounded-2xl border p-4 transition-colors">
                  <UserRoundCheck className="text-primary mb-3 h-5 w-5" />
                  <p className="text-foreground font-semibold">Trainer</p>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Share expertise and support learner development.
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {individualSteps.map((step, index) => {
                  const Icon = step.icon;

                  return (
                    <div key={step.number} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <div className="border-primary/15 bg-primary/5 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
                          <Icon className="h-5 w-5" />
                        </div>

                        {index !== individualSteps.length - 1 && (
                          <div className="bg-border mt-2 min-h-7 w-px flex-1" />
                        )}
                      </div>

                      <div className="pb-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-primary font-mono text-xs font-semibold">
                            {step.number}
                          </span>
                          <h4 className="text-foreground text-sm font-semibold">
                            {step.title}
                          </h4>
                        </div>

                        <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </article>

          {/* Organisation onboarding */}
          <article className="group border-border bg-card hover:border-secondary/40 relative overflow-hidden rounded-3xl border p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-8">
            <div className="bg-secondary/5 group-hover:bg-secondary/10 absolute top-0 right-0 h-48 w-48 rounded-full blur-3xl transition-colors duration-300" />

            <div className="relative">
              <div className="mb-7 flex items-start justify-between gap-4">
                <div className="bg-secondary/10 text-secondary flex h-14 w-14 items-center justify-center rounded-2xl">
                  <Building2 className="h-7 w-7" />
                </div>

                <span className="border-secondary/20 bg-secondary/5 text-secondary rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide">
                  ORGANISATION ACCESS
                </span>
              </div>

              <h3 className="text-foreground text-2xl font-semibold tracking-tight">
                Bring your organisation
              </h3>

              <p className="text-muted-foreground mt-3 max-w-lg text-sm leading-6 sm:text-base">
                Establish a dedicated training environment to manage people,
                competencies, learning programmes and development activities.
              </p>

              <div className="border-border bg-background/70 group-hover:border-secondary/20 my-8 rounded-2xl border p-5 transition-colors">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-foreground text-sm font-semibold">
                    Your organisation workspace
                  </span>
                  <LayoutDashboard className="text-secondary h-5 w-5" />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "People", icon: Users },
                    { label: "Training", icon: BookOpen },
                    { label: "Progress", icon: Activity }
                  ].map((item) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.label}
                        className="border-border bg-card flex flex-col items-center gap-2 rounded-xl border px-2 py-4"
                      >
                        <Icon className="text-secondary h-5 w-5" />
                        <span className="text-muted-foreground text-xs font-medium">
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-5">
                {organisationSteps.map((step, index) => {
                  const Icon = step.icon;

                  return (
                    <div key={step.number} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <div className="border-secondary/20 bg-secondary/5 text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
                          <Icon className="h-5 w-5" />
                        </div>

                        {index !== organisationSteps.length - 1 && (
                          <div className="bg-border mt-2 min-h-7 w-px flex-1" />
                        )}
                      </div>

                      <div className="pb-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-secondary font-mono text-xs font-semibold">
                            {step.number}
                          </span>
                          <h4 className="text-foreground text-sm font-semibold">
                            {step.title}
                          </h4>
                        </div>

                        <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </article>
        </div>

        {/* Important approval distinction */}
        <div className="border-border bg-muted/40 mt-8 rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="bg-success-surface text-success flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <ShieldCheck className="h-5 w-5" />
            </div>

            <div>
              <h3 className="text-foreground font-semibold">
                Trainer eligibility involves an additional review
              </h3>
              <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                Joining an organisation and becoming an approved trainer are
                separate steps. Trainer access to matching opportunities
                requires both an approved organisation membership and an
                approved professional trainer profile.
              </p>
            </div>
          </div>
        </div>

        {/* Closing statement */}
        <div className="mt-12 text-center">
          <p className="text-muted-foreground text-sm leading-6">
            Every journey begins with the right account and the appropriate
            organisation approval.
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Workspace experience section.
 *
 * Showcases the distinct responsibilities and interface experiences
 * available to trainees, trainers and organisation administrators.
 */
function WorkspaceExperienceSection() {
  return (
    <section
      id="workspace-experience"
      className="border-border bg-muted/20 relative scroll-mt-24 overflow-hidden border-t py-20 sm:scroll-mt-28 sm:py-24 lg:py-28"
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="bg-primary/5 absolute top-0 left-1/3 h-96 w-96 rounded-full blur-3xl" />
        <div className="bg-secondary/5 absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Introduction */}
        <div className="mx-auto mb-16 max-w-3xl text-center">
          <div className="border-primary/15 bg-primary/5 text-primary mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium">
            <LayoutDashboard className="h-4 w-4" />
            Inside the platform
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
            One platform.
            <span className="text-primary mt-2 block">
              Three distinct experiences.
            </span>
          </h2>

          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-7 sm:text-lg">
            Ascendra brings every part of competency development together, while
            giving each role a workspace designed around what it needs to
            accomplish.
          </p>
        </div>

        <div className="space-y-8">
          {/* Trainee workspace */}
          <article className="group border-border bg-card hover:border-primary/30 overflow-hidden rounded-3xl border shadow-sm transition-all duration-300 hover:shadow-xl">
            <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
              <div className="flex flex-col justify-center p-7 sm:p-9 lg:p-11">
                <div className="bg-primary/10 text-primary mb-6 flex h-12 w-12 items-center justify-center rounded-2xl">
                  <GraduationCap className="h-6 w-6" />
                </div>

                <span className="text-primary mb-3 text-xs font-semibold tracking-[0.16em]">
                  THE TRAINEE WORKSPACE
                </span>

                <h3 className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl">
                  Take ownership of your learning journey.
                </h3>

                <p className="text-muted-foreground mt-4 text-sm leading-7 sm:text-base">
                  A focused learning environment that helps trainees discover
                  courses, follow their development and demonstrate what they
                  have learned.
                </p>

                <div className="mt-7 space-y-3">
                  {[
                    "Discover and enrol in available courses",
                    "Access learning materials and curricula",
                    "Monitor learning progress",
                    "Complete assessments and earn certificates"
                  ].map((feature) => (
                    <div key={feature} className="flex items-start gap-3">
                      <CheckCircle2 className="text-success mt-0.5 h-4 w-4 shrink-0" />
                      <span className="text-foreground text-sm leading-6">
                        {feature}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Trainee interface artwork */}
              <div className="bg-primary/[0.035] relative overflow-hidden p-4 sm:p-7 lg:p-9">
                <div className="bg-primary/10 absolute -top-24 -right-24 h-64 w-64 rounded-full blur-3xl" />

                <div className="border-border bg-background relative overflow-hidden rounded-2xl border shadow-xl transition-transform duration-500 group-hover:-translate-y-1">
                  {/* Topbar */}
                  <div className="border-border flex items-center justify-between border-b px-4 py-3 sm:px-5">
                    <div className="flex items-center gap-2">
                      <div className="bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-lg">
                        <GraduationCap className="h-4 w-4" />
                      </div>
                      <span className="text-foreground text-sm font-semibold">
                        My Learning
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <Bell className="text-muted-foreground h-4 w-4" />
                      <div className="bg-primary/10 text-primary flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold">
                        T
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]">
                    {/* Sidebar */}
                    <aside className="border-border bg-muted/20 hidden border-r p-3 sm:block">
                      <div className="space-y-2">
                        {[
                          {
                            label: "Overview",
                            icon: LayoutDashboard,
                            active: true
                          },
                          { label: "My courses", icon: BookOpen },
                          { label: "Assessments", icon: CheckCircle2 },
                          { label: "Achievements", icon: Award }
                        ].map((item) => {
                          const Icon = item.icon;

                          return (
                            <div
                              key={item.label}
                              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${
                                item.active
                                  ? "bg-primary/10 text-primary font-semibold"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {item.label}
                            </div>
                          );
                        })}
                      </div>
                    </aside>

                    {/* Main content */}
                    <div className="min-w-0 space-y-4 p-4 sm:p-5">
                      <div>
                        <p className="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
                          Learning dashboard
                        </p>
                        <h4 className="text-foreground mt-1 text-base font-semibold sm:text-lg">
                          Your learning space
                        </h4>
                        <p className="text-muted-foreground mt-1 text-xs">
                          Pick up where you left off.
                        </p>
                      </div>

                      {/* Learning progress */}
                      <div className="border-border bg-card rounded-xl border p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-foreground text-xs font-semibold">
                              Learning progress
                            </p>
                            <p className="text-muted-foreground mt-1 text-[10px]">
                              Track your course development
                            </p>
                          </div>
                          <Activity className="text-primary h-4 w-4" />
                        </div>

                        <div className="mt-4 flex items-center gap-4">
                          <div className="border-primary/15 relative flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full border-[5px]">
                            <div className="border-t-primary border-r-primary absolute inset-0 -rotate-45 rounded-full border-[5px] border-transparent" />
                            <span className="text-foreground text-[10px] font-semibold tracking-tight">
                              Progress
                            </span>
                          </div>

                          <div className="min-w-0">
                            <p className="text-foreground text-xs font-semibold">
                              Your development at a glance
                            </p>
                            <p className="text-muted-foreground mt-1 text-[10px] leading-4">
                              Follow your learning activity and completed
                              milestones.
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Course card */}
                      <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="text-foreground text-xs font-semibold">
                            Continue learning
                          </p>
                          <span className="text-primary shrink-0 text-[10px]">
                            My courses
                          </span>
                        </div>

                        <div className="border-border bg-card rounded-xl border p-3">
                          <div className="flex gap-3">
                            <div className="bg-primary/10 text-primary flex h-14 w-14 shrink-0 items-center justify-center rounded-xl">
                              <BookOpen className="h-6 w-6" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-foreground truncate text-xs font-semibold">
                                Professional Development
                              </p>
                              <p className="text-muted-foreground mt-1 text-[10px]">
                                Course curriculum and learning materials
                              </p>
                              <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full">
                                <div className="bg-primary h-full w-2/3 rounded-full" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Assessment reminder */}
                      <div className="border-success/20 bg-success-surface/50 flex items-center gap-3 rounded-xl border p-3">
                        <CheckCircle2 className="text-success h-5 w-5 shrink-0" />
                        <div>
                          <p className="text-foreground text-xs font-semibold">
                            Assessment activities
                          </p>
                          <p className="text-muted-foreground mt-0.5 text-[10px]">
                            Review and complete your assigned assessments.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-muted-foreground relative mt-4 flex items-center justify-center gap-2 text-xs">
                  <Sparkles className="text-primary h-3.5 w-3.5" />A learning
                  experience centred around the individual
                </div>
              </div>
            </div>
          </article>

          {/* Trainer workspace */}
          <article className="group border-border bg-card hover:border-secondary/40 overflow-hidden rounded-3xl border shadow-sm transition-all duration-300 hover:shadow-xl">
            <div className="grid lg:grid-cols-[1.2fr_0.8fr]">
              {/* Trainer interface artwork */}
              <div className="bg-secondary/[0.035] relative order-2 overflow-hidden p-4 sm:p-7 lg:order-1 lg:p-9">
                <div className="bg-secondary/10 absolute -top-24 -left-24 h-64 w-64 rounded-full blur-3xl" />

                <div className="border-border bg-background relative overflow-hidden rounded-2xl border shadow-xl transition-transform duration-500 group-hover:-translate-y-1">
                  {/* Topbar */}
                  <div className="border-border flex items-center justify-between border-b px-4 py-3 sm:px-5">
                    <div className="flex items-center gap-2">
                      <div className="bg-secondary/10 text-secondary flex h-7 w-7 items-center justify-center rounded-lg">
                        <UserRoundCheck className="h-4 w-4" />
                      </div>
                      <span className="text-foreground text-sm font-semibold">
                        Trainer Studio
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <Bell className="text-muted-foreground h-4 w-4" />
                      <div className="bg-secondary/10 text-secondary flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold">
                        TR
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]">
                    {/* Sidebar */}
                    <aside className="border-border bg-muted/20 hidden border-r p-3 sm:block">
                      <div className="space-y-2">
                        {[
                          {
                            label: "Overview",
                            icon: LayoutDashboard,
                            active: true
                          },
                          { label: "My courses", icon: BookOpen },
                          { label: "Learners", icon: Users },
                          { label: "Assessments", icon: CheckCircle2 }
                        ].map((item) => {
                          const Icon = item.icon;

                          return (
                            <div
                              key={item.label}
                              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${
                                item.active
                                  ? "bg-secondary/10 text-secondary font-semibold"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {item.label}
                            </div>
                          );
                        })}
                      </div>
                    </aside>

                    {/* Main content */}
                    <div className="min-w-0 space-y-4 p-4 sm:p-5">
                      <div>
                        <p className="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
                          Trainer dashboard
                        </p>
                        <h4 className="text-foreground mt-1 text-base font-semibold sm:text-lg">
                          Manage your training
                        </h4>
                        <p className="text-muted-foreground mt-1 text-xs">
                          Coordinate learning and guide development.
                        </p>
                      </div>

                      {/* Trainer responsibilities */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="border-border bg-card rounded-xl border p-3">
                          <BookOpen className="text-secondary mb-3 h-4 w-4" />
                          <p className="text-foreground text-xs font-semibold">
                            Course delivery
                          </p>
                          <p className="text-muted-foreground mt-1 text-[10px] leading-4">
                            Organise learning content and curricula.
                          </p>
                        </div>

                        <div className="border-border bg-card rounded-xl border p-3">
                          <Users className="text-secondary mb-3 h-4 w-4" />
                          <p className="text-foreground text-xs font-semibold">
                            Learner support
                          </p>
                          <p className="text-muted-foreground mt-1 text-[10px] leading-4">
                            Guide learners through development.
                          </p>
                        </div>
                      </div>

                      {/* Competency alignment */}
                      <div className="border-border bg-card rounded-xl border p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-foreground text-xs font-semibold">
                              Competency alignment
                            </p>
                            <p className="text-muted-foreground mt-1 text-[10px]">
                              Connect expertise with training needs
                            </p>
                          </div>
                          <Activity className="text-secondary h-4 w-4" />
                        </div>

                        <div className="mt-4 space-y-3">
                          {[
                            { label: "Communication", width: "w-[85%]" },
                            { label: "Problem solving", width: "w-[70%]" },
                            { label: "Technical expertise", width: "w-[92%]" }
                          ].map((item) => (
                            <div key={item.label}>
                              <div className="mb-1.5 flex justify-between text-[10px]">
                                <span className="text-muted-foreground">
                                  {item.label}
                                </span>
                                <span className="text-secondary">
                                  Alignment
                                </span>
                              </div>
                              <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                                <div
                                  className={`bg-secondary h-full rounded-full ${item.width}`}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Assessment panel */}
                      <div className="border-border bg-card rounded-xl border p-3">
                        <div className="flex items-center gap-3">
                          <div className="bg-secondary/10 text-secondary flex h-9 w-9 items-center justify-center rounded-lg">
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-foreground text-xs font-semibold">
                              Assessment workspace
                            </p>
                            <p className="text-muted-foreground mt-1 text-[10px]">
                              Create, review and manage assessments.
                            </p>
                          </div>
                          <ChevronRight className="text-muted-foreground h-4 w-4" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-muted-foreground relative mt-4 flex items-center justify-center gap-2 text-xs">
                  <Sparkles className="text-secondary h-3.5 w-3.5" />A workspace
                  built around teaching and expertise
                </div>
              </div>

              <div className="order-1 flex flex-col justify-center p-7 sm:p-9 lg:order-2 lg:p-11">
                <div className="bg-secondary/10 text-secondary mb-6 flex h-12 w-12 items-center justify-center rounded-2xl">
                  <UserRoundCheck className="h-6 w-6" />
                </div>

                <span className="text-secondary mb-3 text-xs font-semibold tracking-[0.16em]">
                  THE TRAINER WORKSPACE
                </span>

                <h3 className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl">
                  Turn professional expertise into meaningful development.
                </h3>

                <p className="text-muted-foreground mt-4 text-sm leading-7 sm:text-base">
                  A dedicated environment for trainers to organise learning,
                  manage training activities and help learners build
                  demonstrable competencies.
                </p>

                <div className="mt-7 space-y-3">
                  {[
                    "Maintain a professional trainer profile",
                    "Organise courses, curricula and materials",
                    "Create and manage assessments",
                    "Support learners and review their development"
                  ].map((feature) => (
                    <div key={feature} className="flex items-start gap-3">
                      <CheckCircle2 className="text-success mt-0.5 h-4 w-4 shrink-0" />
                      <span className="text-foreground text-sm leading-6">
                        {feature}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* Organisation workspace */}
          <article className="group border-border bg-card hover:border-success/40 overflow-hidden rounded-3xl border shadow-sm transition-all duration-300 hover:shadow-xl">
            <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
              <div className="flex flex-col justify-center p-7 sm:p-9 lg:p-11">
                <div className="bg-success-surface text-success mb-6 flex h-12 w-12 items-center justify-center rounded-2xl">
                  <Building2 className="h-6 w-6" />
                </div>

                <span className="text-success mb-3 text-xs font-semibold tracking-[0.16em]">
                  THE ORGANISATION WORKSPACE
                </span>

                <h3 className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl">
                  Bring your people and training into one place.
                </h3>

                <p className="text-muted-foreground mt-4 text-sm leading-7 sm:text-base">
                  A central workspace for organisation administrators to
                  coordinate memberships, manage competency development and
                  oversee training activities.
                </p>

                <div className="mt-7 space-y-3">
                  {[
                    "Manage members and membership requests",
                    "Build competency frameworks and course catalogues",
                    "Coordinate trainers and training programmes",
                    "Review progress and organisation-level reports"
                  ].map((feature) => (
                    <div key={feature} className="flex items-start gap-3">
                      <CheckCircle2 className="text-success mt-0.5 h-4 w-4 shrink-0" />
                      <span className="text-foreground text-sm leading-6">
                        {feature}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Organisation interface artwork */}
              <div className="bg-success-surface/20 relative overflow-hidden p-4 sm:p-7 lg:p-9">
                <div className="bg-success/10 absolute -top-24 -right-24 h-64 w-64 rounded-full blur-3xl" />

                <div className="border-border bg-background relative overflow-hidden rounded-2xl border shadow-xl transition-transform duration-500 group-hover:-translate-y-1">
                  {/* Topbar */}
                  <div className="border-border flex items-center justify-between border-b px-4 py-3 sm:px-5">
                    <div className="flex items-center gap-2">
                      <div className="bg-success-surface text-success flex h-7 w-7 items-center justify-center rounded-lg">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <span className="text-foreground text-sm font-semibold">
                        Organisation Hub
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <Bell className="text-muted-foreground h-4 w-4" />
                      <div className="bg-success-surface text-success flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold">
                        A
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]">
                    {/* Sidebar */}
                    <aside className="border-border bg-muted/20 hidden border-r p-3 sm:block">
                      <div className="space-y-2">
                        {[
                          {
                            label: "Overview",
                            icon: LayoutDashboard,
                            active: true
                          },
                          { label: "Members", icon: Users },
                          { label: "Competencies", icon: Activity },
                          { label: "Courses", icon: BookOpen },
                          { label: "Reports", icon: CalendarDays }
                        ].map((item) => {
                          const Icon = item.icon;

                          return (
                            <div
                              key={item.label}
                              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${
                                item.active
                                  ? "bg-success-surface text-success font-semibold"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {item.label}
                            </div>
                          );
                        })}
                      </div>
                    </aside>

                    {/* Main content */}
                    <div className="min-w-0 space-y-4 p-4 sm:p-5">
                      <div>
                        <p className="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
                          Organisation dashboard
                        </p>
                        <h4 className="text-foreground mt-1 text-base font-semibold sm:text-lg">
                          Training overview
                        </h4>
                        <p className="text-muted-foreground mt-1 text-xs">
                          Manage your organisation's development activities.
                        </p>
                      </div>

                      {/* Management areas */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="border-border bg-card rounded-xl border p-3">
                          <Users className="text-success mb-3 h-4 w-4" />
                          <p className="text-foreground text-xs font-semibold">
                            Membership
                          </p>
                          <p className="text-muted-foreground mt-1 text-[10px] leading-4">
                            Review requests and manage members.
                          </p>
                        </div>

                        <div className="border-border bg-card rounded-xl border p-3">
                          <Activity className="text-success mb-3 h-4 w-4" />
                          <p className="text-foreground text-xs font-semibold">
                            Competencies
                          </p>
                          <p className="text-muted-foreground mt-1 text-[10px] leading-4">
                            Define and oversee competency frameworks.
                          </p>
                        </div>
                      </div>

                      {/* Training structure */}
                      <div className="border-border bg-card rounded-xl border p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-foreground text-xs font-semibold">
                              Training structure
                            </p>
                            <p className="text-muted-foreground mt-1 text-[10px]">
                              Connect learning with organisational needs
                            </p>
                          </div>
                          <BookOpen className="text-success h-4 w-4" />
                        </div>

                        <div className="mt-4 space-y-2">
                          {[
                            {
                              title: "Competency frameworks",
                              detail: "Define expected skills and capabilities",
                              icon: Activity
                            },
                            {
                              title: "Course catalogue",
                              detail: "Organise learning programmes",
                              icon: BookOpen
                            },
                            {
                              title: "Trainer coordination",
                              detail: "Connect approved trainers with needs",
                              icon: UserRoundCheck
                            }
                          ].map((item) => {
                            const Icon = item.icon;

                            return (
                              <div
                                key={item.title}
                                className="border-border flex items-center gap-3 rounded-lg border p-2.5"
                              >
                                <div className="bg-success-surface text-success flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                                  <Icon className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-foreground text-xs font-semibold">
                                    {item.title}
                                  </p>
                                  <p className="text-muted-foreground mt-0.5 text-[10px]">
                                    {item.detail}
                                  </p>
                                </div>
                                <ChevronRight className="text-muted-foreground ml-auto h-4 w-4 shrink-0" />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Reporting */}
                      <div className="border-border bg-card flex items-center gap-3 rounded-xl border p-3">
                        <div className="bg-success-surface text-success flex h-9 w-9 items-center justify-center rounded-lg">
                          <CalendarDays className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-foreground text-xs font-semibold">
                            Reporting and oversight
                          </p>
                          <p className="text-muted-foreground mt-0.5 text-[10px]">
                            Review training activity and development progress.
                          </p>
                        </div>
                        <ArrowRight className="text-muted-foreground h-4 w-4" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-muted-foreground relative mt-4 flex items-center justify-center gap-2 text-xs">
                  <Sparkles className="text-success h-3.5 w-3.5" />
                  Organisation-wide training and competency oversight
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* Closing message */}
        <div className="mx-auto mt-14 max-w-2xl text-center">
          <p className="text-muted-foreground text-sm leading-7 sm:text-base">
            Different responsibilities, connected workflows and a shared
            foundation for competency-based development.
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Organisation onboarding section.
 *
 * Explains the organisation application, review and workspace
 * activation journey in a clear, structured visual flow.
 */
function OrganisationOnboardingSection() {
  const onboardingStages = [
    {
      number: "01",
      title: "Tell us about your organisation",
      description:
        "Submit your organisation's details and the required supporting information through the application process.",
      icon: Building2,
      tag: "Application"
    },
    {
      number: "02",
      title: "Application review",
      description:
        "The submitted information is reviewed before a decision is made on the organisation's application.",
      icon: ShieldCheck,
      tag: "Verification"
    },
    {
      number: "03",
      title: "Organisation approval",
      description:
        "Once approved, the organisation can proceed with establishing its dedicated Ascendra workspace.",
      icon: CheckCircle2,
      tag: "Approval"
    },
    {
      number: "04",
      title: "Configure your workspace",
      description:
        "Set up organisation administration, manage membership and begin organising competency-based training.",
      icon: LayoutDashboard,
      tag: "Workspace setup"
    }
  ];

  const workspaceFeatures = [
    {
      icon: Users,
      title: "Membership management",
      description:
        "Review membership requests and manage your organisation's people."
    },
    {
      icon: Activity,
      title: "Competency framework",
      description:
        "Structure the competencies your organisation wants to develop."
    },
    {
      icon: BookOpen,
      title: "Training programmes",
      description: "Organise courses, curricula and learning resources."
    },
    {
      icon: UserRoundCheck,
      title: "Trainer coordination",
      description:
        "Work with approved trainers whose expertise aligns with training needs."
    },
    {
      icon: Award,
      title: "Assessment and progress",
      description: "Coordinate assessments and review learner development."
    },
    {
      icon: CalendarDays,
      title: "Organisational oversight",
      description:
        "Access reporting and monitor training activity across your organisation."
    }
  ];

  return (
    <section
      id="organisation-onboarding"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t py-20 sm:scroll-mt-28 sm:py-24 lg:py-28"
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="bg-success/5 absolute top-20 -left-40 h-96 w-96 rounded-full blur-3xl" />
        <div className="bg-primary/5 absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Section introduction */}
        <div className="mx-auto mb-16 max-w-3xl text-center">
          <div className="border-success/20 bg-success-surface text-success mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium">
            <Building2 className="h-4 w-4" />
            For organisations
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
            Bring your organisation
            <span className="text-primary mt-2 block">into Ascendra.</span>
          </h2>

          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-7 sm:text-lg">
            Establish a structured environment for competency development. From
            the initial application to your organisation workspace, every step
            has a clear purpose.
          </p>
        </div>

        {/* Main onboarding journey */}
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-14">
          {/* Left: Process overview */}
          <div>
            <div className="mb-8">
              <span className="text-primary text-xs font-semibold tracking-[0.16em] uppercase">
                The onboarding journey
              </span>
              <h3 className="text-foreground mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                From application to an active workspace.
              </h3>
              <p className="text-muted-foreground mt-3 text-sm leading-7 sm:text-base">
                A structured process helps establish the organisation before its
                members begin using the platform.
              </p>
            </div>

            <div className="relative space-y-0">
              <div className="bg-border absolute top-10 bottom-10 left-5 w-px" />

              {onboardingStages.map((stage, index) => {
                const Icon = stage.icon;

                return (
                  <div
                    key={stage.number}
                    className="group relative flex gap-5 pb-8 last:pb-0"
                  >
                    <div className="border-border bg-card text-muted-foreground group-hover:border-primary/30 group-hover:bg-primary/5 group-hover:text-primary relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-sm transition-all duration-300">
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="group-hover:border-border group-hover:bg-card min-w-0 flex-1 rounded-2xl border border-transparent p-3 transition-all duration-300 group-hover:shadow-sm">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="text-primary font-mono text-xs font-semibold">
                          {stage.number}
                        </span>

                        <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-[10px] font-medium">
                          {stage.tag}
                        </span>
                      </div>

                      <h4 className="text-foreground text-base font-semibold">
                        {stage.title}
                      </h4>

                      <p className="text-muted-foreground mt-2 text-sm leading-6">
                        {stage.description}
                      </p>
                    </div>

                    {index !== onboardingStages.length - 1 && (
                      <div className="bg-border pointer-events-none absolute bottom-3 left-[21px] h-5 w-px lg:hidden" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Application preview */}
          <div className="relative">
            <div className="from-primary/10 to-success/10 absolute -inset-5 rounded-[2rem] bg-gradient-to-br via-transparent blur-2xl" />

            <div className="border-border bg-card relative overflow-hidden rounded-3xl border shadow-xl">
              {/* Preview header */}
              <div className="border-border flex items-center justify-between border-b px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-xl">
                    <Building2 className="h-5 w-5" />
                  </div>

                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Organisation application
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Application journey preview
                    </p>
                  </div>
                </div>

                <span className="border-primary/20 bg-primary/5 text-primary rounded-full border px-3 py-1.5 text-[10px] font-semibold">
                  PREVIEW
                </span>
              </div>

              {/* Application progress */}
              <div className="border-border border-b px-5 py-5 sm:px-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Application progress
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Understand each stage of the process.
                    </p>
                  </div>

                  <ShieldCheck className="text-primary h-5 w-5" />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {onboardingStages.map((stage, index) => (
                    <div key={stage.number} className="min-w-0">
                      <div
                        className={`h-1.5 rounded-full ${
                          index === 0 ? "bg-primary" : "bg-muted"
                        }`}
                      />
                      <p className="text-muted-foreground mt-2 text-[9px] leading-4 sm:text-[10px]">
                        {stage.tag}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Organisation details preview */}
              <div className="space-y-5 p-5 sm:p-6">
                <div>
                  <p className="text-foreground text-xs font-semibold">
                    Organisation information
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Provide the information needed to review your application.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="border-border bg-background rounded-xl border p-3">
                    <p className="text-muted-foreground text-[10px] font-medium">
                      Organisation name
                    </p>
                    <div className="bg-muted mt-2 h-2 w-3/4 rounded-full" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="border-border bg-background rounded-xl border p-3">
                      <p className="text-muted-foreground text-[10px] font-medium">
                        Organisation type
                      </p>
                      <div className="bg-muted mt-2 h-2 w-4/5 rounded-full" />
                    </div>

                    <div className="border-border bg-background rounded-xl border p-3">
                      <p className="text-muted-foreground text-[10px] font-medium">
                        Contact details
                      </p>
                      <div className="bg-muted mt-2 h-2 w-3/4 rounded-full" />
                    </div>
                  </div>

                  <div className="border-border bg-muted/30 rounded-xl border border-dashed p-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-primary/10 text-primary flex h-9 w-9 items-center justify-center rounded-lg">
                        <ShieldCheck className="h-4 w-4" />
                      </div>

                      <div>
                        <p className="text-foreground text-xs font-semibold">
                          Supporting documentation
                        </p>
                        <p className="text-muted-foreground mt-1 text-[10px]">
                          Provide the required verification documents.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Review notice */}
                <div className="border-primary/15 bg-primary/5 rounded-2xl border p-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="text-primary mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <p className="text-foreground text-xs font-semibold">
                        Reviewed before activation
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs leading-5">
                        Organisation access follows an application review and
                        approval process. Submission alone does not activate a
                        workspace.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-border flex items-center justify-between border-t pt-4">
                  <span className="text-muted-foreground text-xs">
                    Structured organisation onboarding
                  </span>
                  <div className="text-primary flex items-center gap-1 text-xs font-medium">
                    Application journey
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
            </div>

            {/* Floating supporting note */}
            <div className="border-border bg-card absolute -bottom-5 -left-2 hidden max-w-56 rounded-2xl border p-4 shadow-lg sm:block lg:-left-7">
              <div className="flex items-center gap-2">
                <div className="bg-success-surface text-success flex h-8 w-8 items-center justify-center rounded-xl">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <p className="text-foreground text-xs font-semibold">
                  Structured access
                </p>
              </div>
              <p className="text-muted-foreground mt-2 text-[11px] leading-5">
                A dedicated workspace follows organisation approval.
              </p>
            </div>
          </div>
        </div>

        {/* Workspace capabilities */}
        <div className="border-border mt-24 border-t pt-16 sm:mt-28 sm:pt-20">
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <span className="text-success text-xs font-semibold tracking-[0.16em] uppercase">
                Once your organisation is onboarded
              </span>

              <h3 className="text-foreground mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                Everything needed to organise development.
              </h3>

              <p className="text-muted-foreground mt-3 text-sm leading-7 sm:text-base">
                Your organisation workspace brings the essential training
                management activities into one connected environment.
              </p>
            </div>

            <div className="text-muted-foreground hidden items-center gap-2 text-sm sm:flex">
              <LayoutDashboard className="text-primary h-4 w-4" />
              Organisation workspace
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workspaceFeatures.map((feature, index) => {
              const Icon = feature.icon;

              return (
                <div
                  key={feature.title}
                  className="group border-border bg-card hover:border-primary/25 rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg sm:p-6"
                >
                  <div className="mb-5 flex items-center justify-between">
                    <div className="bg-primary/5 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex h-11 w-11 items-center justify-center rounded-xl transition-colors duration-300">
                      <Icon className="h-5 w-5" />
                    </div>

                    <span className="text-muted-foreground/60 font-mono text-xs">
                      0{index + 1}
                    </span>
                  </div>

                  <h4 className="text-foreground text-base font-semibold">
                    {feature.title}
                  </h4>

                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    {feature.description}
                  </p>

                  <div className="text-primary mt-5 flex items-center gap-1 text-xs font-medium opacity-0 transition-all duration-300 group-hover:translate-x-1 group-hover:opacity-100">
                    Part of your workspace
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Closing statement */}
        <div className="border-border bg-card mt-16 rounded-3xl border px-6 py-8 text-center sm:px-10 sm:py-10">
          <div className="bg-primary/10 text-primary mx-auto flex h-12 w-12 items-center justify-center rounded-2xl">
            <Building2 className="h-6 w-6" />
          </div>

          <h3 className="text-foreground mt-5 text-xl font-semibold tracking-tight sm:text-2xl">
            Build a more structured approach to competency development.
          </h3>

          <p className="text-muted-foreground mx-auto mt-3 max-w-xl text-sm leading-6">
            Bring your people, training activities and competency development
            into a dedicated organisational environment.
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Explainable trainer matching section.
 *
 * Illustrates how organisational competency requirements are compared
 * with approved trainer profiles and professional experience.
 */
function ExplainableTrainerMatchingSection() {
  const matchingFactors = [
    {
      number: "01",
      title: "Competency alignment",
      description:
        "Compare the competencies required by an organisation with the competencies documented in a trainer's professional profile.",
      icon: Activity
    },
    {
      number: "02",
      title: "Professional experience",
      description:
        "Consider relevant professional experience when evaluating how closely a trainer's background aligns with the requirement.",
      icon: Award
    },
    {
      number: "03",
      title: "Trainer eligibility",
      description:
        "Only trainers with an approved organisation membership and an approved trainer profile are eligible for matching.",
      icon: ShieldCheck
    }
  ];

  const requirementItems = [
    "Communication",
    "Problem solving",
    "Technical expertise"
  ];

  const trainerItems = [
    "Communication",
    "Technical expertise",
    "Professional experience"
  ];

  const explanationItems = [
    {
      label: "Competency alignment",
      description:
        "The trainer's documented competencies correspond with the organisation's stated requirements.",
      icon: CheckCircle2
    },
    {
      label: "Relevant experience",
      description:
        "The trainer's professional background provides additional context for evaluating suitability.",
      icon: Award
    },
    {
      label: "Eligibility verified",
      description:
        "The trainer meets the platform's membership and trainer-profile approval requirements.",
      icon: ShieldCheck
    }
  ];

  return (
    <section
      id="trainer-matching"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t py-20 sm:scroll-mt-28 sm:py-24 lg:py-28"
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="bg-secondary/5 absolute top-10 -left-40 h-96 w-96 rounded-full blur-3xl" />
        <div className="bg-primary/5 absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Introduction */}
        <div className="mx-auto mb-16 max-w-3xl text-center">
          <div className="border-secondary/20 bg-secondary/5 text-secondary mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium">
            <UserRoundCheck className="h-4 w-4" />
            Explainable trainer matching
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Don't just find a trainer.
            <span className="text-primary decoration-primary/30 hover:decoration-primary mt-2 block underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300">
              Understand the match.
            </span>
          </h2>

          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-7 sm:text-lg">
            Ascendra connects organisational competency requirements with
            trainer expertise and professional experience, making the reasoning
            behind matching decisions easier to understand.
          </p>
        </div>

        {/* Matching visual */}
        <div className="border-border bg-card relative overflow-hidden rounded-3xl border p-5 shadow-sm sm:p-8 lg:p-10">
          <div className="bg-primary/5 pointer-events-none absolute top-0 right-0 h-72 w-72 rounded-full blur-3xl" />

          <div className="relative">
            <div className="mb-9 flex flex-col gap-2 text-center">
              <span className="text-primary text-xs font-semibold tracking-[0.16em] uppercase">
                How the matching process works
              </span>
              <h3 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
                Connecting training needs with trainer expertise
              </h3>
              <p className="text-muted-foreground text-sm">
                An illustrative view of the matching process
              </p>
            </div>

            <div className="grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:gap-5">
              {/* Organisation requirements */}
              <div className="border-border bg-background rounded-2xl border p-4 sm:p-5">
                <div className="mb-5 flex items-center gap-3">
                  <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-xl">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Organisation
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Training requirements
                    </p>
                  </div>
                </div>

                <div className="bg-primary/5 rounded-xl p-3">
                  <p className="text-foreground text-xs font-semibold">
                    Required competencies
                  </p>
                  <p className="text-muted-foreground mt-1 text-[11px] leading-5">
                    Define the capabilities your training needs require.
                  </p>
                </div>

                <div className="mt-4 space-y-2">
                  {requirementItems.map((item) => (
                    <div
                      key={item}
                      className="border-border flex items-center gap-2 rounded-lg border px-3 py-2.5"
                    >
                      <Activity className="text-primary h-3.5 w-3.5 shrink-0" />
                      <span className="text-foreground text-xs font-medium">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Connector */}
              <div className="text-primary flex items-center justify-center">
                <div className="border-primary/20 bg-primary/5 flex h-10 w-10 items-center justify-center rounded-full border">
                  <ArrowRight className="h-5 w-5 rotate-90 lg:rotate-0" />
                </div>
              </div>

              {/* Matching process */}
              <div className="border-primary/20 bg-primary/[0.035] flex flex-col justify-center rounded-2xl border p-4 sm:p-5">
                <div className="mb-5 flex items-center gap-3">
                  <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-xl">
                    <Activity className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Matching process
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Compare relevant information
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {[
                    "Compare competencies",
                    "Evaluate experience",
                    "Check eligibility"
                  ].map((item, index) => (
                    <div
                      key={item}
                      className="border-border bg-card flex items-center gap-3 rounded-xl border p-3"
                    >
                      <span className="bg-primary/10 text-primary flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-semibold">
                        0{index + 1}
                      </span>
                      <span className="text-foreground text-xs font-medium">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="bg-primary/10 mt-4 rounded-xl px-3 py-3 text-center">
                  <p className="text-primary text-xs font-semibold">
                    Explainable evaluation
                  </p>
                </div>
              </div>

              {/* Connector */}
              <div className="text-secondary flex items-center justify-center">
                <div className="border-secondary/20 bg-secondary/5 flex h-10 w-10 items-center justify-center rounded-full border">
                  <ArrowRight className="h-5 w-5 rotate-90 lg:rotate-0" />
                </div>
              </div>

              {/* Trainer profile */}
              <div className="border-border bg-background rounded-2xl border p-4 sm:p-5">
                <div className="mb-5 flex items-center gap-3">
                  <div className="bg-secondary/10 text-secondary flex h-10 w-10 items-center justify-center rounded-xl">
                    <UserRoundCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Trainer profile
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Expertise and experience
                    </p>
                  </div>
                </div>

                <div className="bg-secondary/5 rounded-xl p-3">
                  <p className="text-foreground text-xs font-semibold">
                    Professional background
                  </p>
                  <p className="text-muted-foreground mt-1 text-[11px] leading-5">
                    Review documented competencies and relevant experience.
                  </p>
                </div>

                <div className="mt-4 space-y-2">
                  {trainerItems.map((item) => (
                    <div
                      key={item}
                      className="border-border flex items-center gap-2 rounded-lg border px-3 py-2.5"
                    >
                      <CheckCircle2 className="text-success h-3.5 w-3.5 shrink-0" />
                      <span className="text-foreground text-xs font-medium">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-success/20 bg-success-surface mt-4 flex items-center gap-2 rounded-xl border px-3 py-2.5">
                  <ShieldCheck className="text-success h-4 w-4 shrink-0" />
                  <span className="text-success text-xs font-semibold">
                    Approval requirements checked
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col items-center gap-2 text-center">
              <div className="bg-border h-8 w-px" />
              <div className="border-primary/15 bg-primary/5 flex items-center gap-2 rounded-full border px-4 py-2.5">
                <Sparkles className="text-primary h-4 w-4" />
                <span className="text-foreground text-xs font-semibold sm:text-sm">
                  A match with understandable reasoning
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* What goes into a match */}
        <div className="mt-20">
          <div className="mb-9 max-w-2xl">
            <span className="text-secondary text-xs font-semibold tracking-[0.16em] uppercase">
              What informs the match
            </span>
            <h3 className="text-foreground mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
              More than a list of trainer names.
            </h3>
            <p className="text-muted-foreground mt-3 text-sm leading-7 sm:text-base">
              Matching considers relevant information from approved trainer
              profiles to help organisations understand the basis of a
              recommendation.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {matchingFactors.map((factor) => {
              const Icon = factor.icon;

              return (
                <article
                  key={factor.number}
                  className="group border-border bg-card hover:border-primary/25 rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="mb-6 flex items-center justify-between">
                    <div className="bg-primary/5 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex h-12 w-12 items-center justify-center rounded-xl transition-colors duration-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-muted-foreground/60 font-mono text-sm">
                      {factor.number}
                    </span>
                  </div>

                  <h4 className="text-foreground text-lg font-semibold">
                    {factor.title}
                  </h4>

                  <p className="text-muted-foreground mt-3 text-sm leading-7">
                    {factor.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>

        {/* Explainability example */}
        <div className="border-border bg-card mt-16 overflow-hidden rounded-3xl border">
          <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
            <div className="bg-primary/[0.045] flex flex-col justify-center p-7 sm:p-9 lg:p-10">
              <div className="bg-primary/10 text-primary mb-5 flex h-12 w-12 items-center justify-center rounded-2xl">
                <ShieldCheck className="h-6 w-6" />
              </div>

              <span className="text-primary text-xs font-semibold tracking-[0.16em] uppercase">
                Beyond the recommendation
              </span>

              <h3 className="text-foreground mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                Understand why a trainer is considered relevant.
              </h3>

              <p className="text-muted-foreground mt-4 text-sm leading-7">
                An explainable matching result gives organisations more context
                than a name or an unexplained score. It helps them examine the
                relationship between training needs and trainer qualifications.
              </p>
            </div>

            <div className="p-6 sm:p-9 lg:p-10">
              <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                  <p className="text-foreground text-sm font-semibold">
                    Matching explanation
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Illustrative result
                  </p>
                </div>

                <span className="border-success/20 bg-success-surface text-success rounded-full border px-3 py-1.5 text-[10px] font-semibold">
                  ELIGIBILITY VERIFIED
                </span>
              </div>

              <div className="border-border bg-background mb-6 flex items-center gap-4 rounded-2xl border p-4">
                <div className="bg-secondary/10 text-secondary flex h-12 w-12 shrink-0 items-center justify-center rounded-xl">
                  <UserRoundCheck className="h-6 w-6" />
                </div>

                <div className="min-w-0">
                  <p className="text-foreground text-sm font-semibold">
                    Trainer profile
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Approved professional profile
                  </p>
                </div>
                <ShieldCheck className="text-success ml-auto h-5 w-5 shrink-0" />
              </div>

              <div className="space-y-4">
                {explanationItems.map((item, index) => {
                  const Icon = item.icon;

                  return (
                    <div
                      key={item.label}
                      className="border-border flex gap-3 rounded-xl border p-4"
                    >
                      <div className="bg-primary/5 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                        <Icon className="h-4 w-4" />
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-foreground text-sm font-semibold">
                            {item.label}
                          </h4>
                          <span className="text-muted-foreground font-mono text-[10px]">
                            0{index + 1}
                          </span>
                        </div>

                        <p className="text-muted-foreground mt-1.5 text-xs leading-6">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-muted/50 mt-5 rounded-xl p-4">
                <p className="text-muted-foreground text-xs leading-6">
                  Matching results support informed trainer selection.
                  Organisations should consider the complete training
                  requirement and professional context when making their
                  decisions.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Closing message */}
        <div className="mx-auto mt-14 max-w-2xl text-center">
          <h3 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
            Better-informed trainer selection starts with better visibility.
          </h3>
          <p className="text-muted-foreground mt-3 text-sm leading-7 sm:text-base">
            Ascendra makes competency alignment and professional experience part
            of a more transparent trainer-matching process.
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Competency development lifecycle section.
 *
 * Illustrates how competency requirements connect to learning,
 * assessment, evidence and ongoing development.
 */
function CompetencyDevelopmentSection() {
  const lifecycle = [
    {
      number: "01",
      title: "Identify",
      subtitle: "Understand competency needs",
      description:
        "Establish the competencies required for a role, programme or development objective.",
      icon: Target,
      color: "primary",
      activities: ["Define competencies", "Identify development gaps"]
    },
    {
      number: "02",
      title: "Organise",
      subtitle: "Plan the learning journey",
      description:
        "Connect competency requirements with suitable courses, curricula and trainer expertise.",
      icon: BookOpen,
      color: "secondary",
      activities: ["Structure curricula", "Coordinate training"]
    },
    {
      number: "03",
      title: "Develop",
      subtitle: "Build practical capability",
      description:
        "Engage with learning materials, participate in training and work towards the required competencies.",
      icon: GraduationCap,
      color: "primary",
      activities: ["Access learning resources", "Track learning progress"]
    },
    {
      number: "04",
      title: "Assess & verify",
      subtitle: "Results and evidence stay distinct",
      description:
        "Learners complete course assessments and questionnaires; trainers submit competency evidence for administrator review.",
      icon: ClipboardCheck,
      color: "secondary",
      activities: [
        "Course assessments & questionnaires",
        "Trainer evidence review"
      ]
    },
    {
      number: "05",
      title: "Review",
      subtitle: "Understand development",
      description:
        "Review assessment outcomes and progress to identify achievements and further development needs.",
      icon: ChartNoAxesCombined,
      color: "success",
      activities: ["Review outcomes", "Identify next steps"]
    }
  ];

  const principles = [
    {
      icon: Target,
      title: "Competency-led",
      description:
        "Development begins with the capabilities that need to be demonstrated."
    },
    {
      icon: BookOpen,
      title: "Learning-connected",
      description:
        "Courses and curricula provide structured opportunities to build those capabilities."
    },
    {
      icon: ClipboardCheck,
      title: "Evidence-supported",
      description:
        "Assessments and supporting evidence help demonstrate development."
    },
    {
      icon: RefreshCw,
      title: "Continuous",
      description:
        "Reviewing outcomes helps inform future learning and development."
    }
  ];

  return (
    <section
      id="competency-development"
      className="border-border bg-muted/20 relative scroll-mt-24 overflow-hidden border-t py-20 sm:scroll-mt-28 sm:py-24 lg:py-28"
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="bg-primary/5 absolute top-0 left-1/4 h-96 w-96 rounded-full blur-3xl" />
        <div className="bg-success/5 absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 xl:px-10">
        {/* Introduction */}
        <div className="mx-auto mb-14 max-w-3xl text-center sm:mb-16">
          <div className="border-primary/20 bg-primary/5 text-primary mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide sm:text-sm">
            <Activity className="h-4 w-4" />
            Competency development
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Learning is only part{" "}
            <span className="text-primary decoration-primary/35 hover:decoration-primary underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300">
              of the bigger picture.
            </span>
          </h2>

          <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-7 text-pretty sm:text-lg">
            Ascendra connects competency requirements with structured courses,
            learner assessments, and verified trainer evidence—so capability
            growth is clear from start to finish.
          </p>
        </div>

        {/* Lifecycle overview */}
        <div className="relative">
          <div className="mb-8 flex flex-col gap-2 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-primary text-xs font-semibold tracking-[0.16em] uppercase">
                The development lifecycle
              </span>
              <h3 className="text-foreground mt-2 text-xl font-semibold sm:text-2xl">
                From identifying needs to reviewing outcomes.
              </h3>
            </div>

            <span className="border-border bg-card text-muted-foreground inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium">
              <span className="bg-primary h-1.5 w-1.5 rounded-full" />
              Five connected stages
            </span>
          </div>

          {/* Connected step strip (md+) */}
          <div className="border-border/80 bg-card/70 mb-6 hidden rounded-2xl border p-3 shadow-sm md:block">
            <div className="flex items-center justify-between gap-2">
              {lifecycle.map((stage, index) => {
                const Icon = stage.icon;
                const toneClasses = {
                  primary: "bg-primary/10 text-primary border-primary/20",
                  secondary:
                    "bg-secondary/10 text-secondary border-secondary/20",
                  success: "bg-success-surface text-success border-success/25"
                }[stage.color];

                return (
                  <div
                    key={stage.number}
                    className="flex min-w-0 flex-1 items-center gap-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${toneClasses}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-muted-foreground font-mono text-[10px] font-semibold tracking-wider">
                          {stage.number}
                        </p>
                        <p className="text-foreground truncate text-xs font-semibold lg:text-sm">
                          {stage.title}
                        </p>
                      </div>
                    </div>

                    {index < lifecycle.length - 1 && (
                      <ChevronRight
                        className="text-muted-foreground/50 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Balanced 3 + 2 responsive bento cards (zero cramped columns) */}
          <div className="space-y-4">
            {[lifecycle.slice(0, 3), lifecycle.slice(3)].map(
              (row, rowIndex) => (
                <div
                  key={rowIndex}
                  className={`grid grid-cols-1 gap-4 ${
                    rowIndex === 0 ? "md:grid-cols-3" : "md:grid-cols-2"
                  }`}
                >
                  {row.map((stage) => {
                    const Icon = stage.icon;
                    const colorClasses = {
                      primary: {
                        icon: "bg-primary/10 text-primary border-primary/20",
                        number: "text-primary",
                        border: "hover:border-primary/40",
                        bar: "bg-primary"
                      },
                      secondary: {
                        icon: "bg-secondary/10 text-secondary border-secondary/20",
                        number: "text-secondary",
                        border: "hover:border-secondary/40",
                        bar: "bg-secondary"
                      },
                      success: {
                        icon: "bg-success-surface text-success border-success/25",
                        number: "text-success",
                        border: "hover:border-success/40",
                        bar: "bg-success"
                      }
                    }[stage.color];

                    return (
                      <article
                        key={stage.number}
                        className={`group border-border bg-card relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-6 ${colorClasses.border}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100 ${colorClasses.bar}`}
                        />

                        <div className="flex items-center justify-between gap-3">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${colorClasses.icon}`}
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>

                          <span
                            className={`border-border bg-background rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider ${colorClasses.number}`}
                          >
                            STAGE {stage.number}
                          </span>
                        </div>

                        <h4 className="text-foreground mt-5 text-lg leading-snug font-semibold sm:text-xl">
                          <span className="bg-gradient-to-r from-current to-current bg-[length:0%_2px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_2px]">
                            {stage.title}
                          </span>
                        </h4>

                        <p className="text-muted-foreground mt-1 text-xs font-medium sm:text-sm">
                          {stage.subtitle}
                        </p>

                        <p className="text-muted-foreground mt-3 flex-1 text-sm leading-6">
                          {stage.description}
                        </p>

                        <ul className="border-border/80 mt-5 flex flex-wrap gap-2 border-t pt-4">
                          {stage.activities.map((activity) => (
                            <li
                              key={activity}
                              className="bg-muted/60 text-foreground inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                            >
                              <CheckCircle2
                                className="text-success h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{activity}</span>
                            </li>
                          ))}
                        </ul>
                      </article>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>

        {/* Lifecycle connection */}
        <div className="border-border bg-card hover:border-primary/30 mt-10 rounded-2xl border p-5 shadow-sm transition-colors duration-300 sm:mt-12 sm:p-7">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="bg-primary/10 text-primary flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <h4 className="text-foreground text-base font-semibold">
                Development does not stop at assessment.
              </h4>
              <p className="text-muted-foreground mt-1 max-w-[68ch] text-sm leading-6">
                Recorded outcomes and verified progress help organisations and
                learners identify what to strengthen next—feeding directly into
                the following learning cycle.
              </p>
            </div>

            <div className="border-success/25 bg-success-surface text-success inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Continuous cycle
            </div>
          </div>
        </div>

        {/* Principles */}
        <div className="mt-16 sm:mt-20">
          <div className="mb-8 max-w-2xl sm:mb-9">
            <span className="text-secondary text-xs font-semibold tracking-[0.16em] uppercase">
              The foundation
            </span>

            <h3 className="text-foreground mt-3 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              What makes competency development{" "}
              <span className="decoration-secondary/40 hover:decoration-secondary underline decoration-2 underline-offset-4 transition-[text-decoration-color] duration-300">
                meaningful?
              </span>
            </h3>

            <p className="text-muted-foreground mt-3 text-sm leading-7 sm:text-base">
              A structured approach brings these connected principles together
              instead of treating learning activities as isolated events.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {principles.map((principle, index) => {
              const Icon = principle.icon;

              return (
                <article
                  key={principle.title}
                  className="group border-border bg-card hover:border-primary/30 rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg sm:p-6"
                >
                  <div className="mb-5 flex items-center justify-between">
                    <div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-300">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <span className="text-muted-foreground/70 font-mono text-xs">
                      0{index + 1}
                    </span>
                  </div>

                  <h4 className="text-foreground text-base font-semibold">
                    <span className="from-primary to-primary bg-gradient-to-r bg-[length:0%_1.5px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1.5px]">
                      {principle.title}
                    </span>
                  </h4>

                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    {principle.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Assessments and evidence section.
 *
 * Explains how assessments measure learning outcomes and how submitted
 * evidence is reviewed to support competency verification.
 */
function AssessmentsEvidenceSection() {
  const assessmentSteps = [
    {
      number: "01",
      title: "Prepare",
      description:
        "Trainers create assessments around the intended learning outcomes.",
      icon: ClipboardCheck
    },
    {
      number: "02",
      title: "Complete",
      description:
        "Learners complete assigned assessments as part of their learning.",
      icon: BookOpen
    },
    {
      number: "03",
      title: "Submit evidence",
      description:
        "Trainers submit competency evidence and optional supporting documents for review.",
      icon: Upload
    },
    {
      number: "04",
      title: "Review & verify",
      description:
        "Organisation administrators verify trainer evidence separately from learner assessment results.",
      icon: Search
    }
  ];

  const evidenceTypes = [
    {
      title: "Documents",
      description: "Reports, assignments and supporting PDF documents.",
      icon: FileText
    },
    {
      title: "Practical work",
      description: "Work samples and evidence demonstrating applied skills.",
      icon: Activity
    },
    {
      title: "Verified outcomes",
      description: "Review decisions and recorded assessment results.",
      icon: ShieldCheck
    }
  ];

  return (
    <section
      id="assessments"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t py-24 sm:scroll-mt-28 sm:py-28"
    >
      <div className="bg-primary/5 pointer-events-none absolute top-24 -right-40 h-96 w-96 rounded-full blur-3xl" />
      <div className="bg-secondary/5 pointer-events-none absolute bottom-0 -left-40 h-80 w-80 rounded-full blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <div className="border-border bg-card text-muted-foreground mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide">
            <ClipboardCheck className="text-primary h-3.5 w-3.5" />
            ASSESSMENT & EVIDENCE
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Turn learning into{" "}
            <span className="text-primary decoration-primary/30 hover:decoration-primary underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300">
              demonstrated ability.
            </span>
          </h2>

          <p className="text-muted-foreground mt-5 text-base leading-7 sm:text-lg">
            Learning is more meaningful when progress can be demonstrated.
            Ascendra connects assessments, learner submissions and trainer
            reviews to make competency development easier to evaluate.
          </p>
        </div>

        {/* Assessment workflow */}
        <div className="mt-16">
          <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-primary text-sm font-semibold">
                THE ASSESSMENT JOURNEY
              </p>
              <h3 className="text-foreground mt-2 text-2xl font-semibold">
                From preparation to review
              </h3>
            </div>
            <p className="text-muted-foreground max-w-md text-sm leading-6">
              A connected process for trainers and learners, with clear
              responsibilities at every stage.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {assessmentSteps.map((step, index) => {
              const Icon = step.icon;

              return (
                <div key={step.number} className="group relative">
                  <div className="border-border bg-card hover:border-primary/40 hover:shadow-primary/5 h-full rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground font-mono text-xs font-semibold tracking-widest">
                        STEP {step.number}
                      </span>
                      <div className="bg-primary/10 text-primary flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>

                    <h4 className="text-foreground mt-7 text-lg font-semibold">
                      {step.title}
                    </h4>
                    <p className="text-muted-foreground mt-2 text-sm leading-6">
                      {step.description}
                    </p>
                  </div>

                  {index !== assessmentSteps.length - 1 && (
                    <div className="text-muted-foreground absolute top-1/2 -right-3 z-10 hidden -translate-y-1/2 lg:block">
                      <ArrowRight className="h-5 w-5" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Evidence experience */}
        <div className="mt-20 grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="text-primary text-sm font-semibold tracking-wide">
              EVIDENCE-BASED DEVELOPMENT
            </p>

            <h3 className="text-foreground mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Make achievements
              <span className="text-primary"> easier to demonstrate.</span>
            </h3>

            <p className="text-muted-foreground mt-5 leading-7">
              Ascendra keeps learner course assessments and trainer competency
              evidence distinct. Learners complete structured assessments and
              questionnaires with recorded outcomes, while trainers submit
              supporting competency evidence for organisation administrators to
              verify before it informs profiles and trainer matching.
            </p>

            <div className="mt-8 space-y-5">
              {evidenceTypes.map((item) => {
                const Icon = item.icon;

                return (
                  <div key={item.title} className="flex gap-4">
                    <div className="bg-secondary/10 text-secondary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                      <Icon className="h-5 w-5" />
                    </div>

                    <div>
                      <h4 className="text-foreground font-semibold">
                        {item.title}
                      </h4>
                      <p className="text-muted-foreground mt-1 text-sm leading-6">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Evidence review interface artwork */}
          <div className="relative">
            <div className="bg-primary/5 absolute -inset-4 rounded-[2rem] blur-2xl" />

            <div className="border-border bg-card relative overflow-hidden rounded-2xl border shadow-2xl shadow-black/5">
              <div className="border-border flex items-center justify-between border-b px-5 py-4">
                <div>
                  <p className="text-foreground text-sm font-semibold">
                    Evidence review
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Illustrative workspace preview
                  </p>
                </div>
                <div className="bg-primary/10 text-primary rounded-lg p-2">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="border-border bg-background rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-lg">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-foreground text-sm font-semibold">
                          Project documentation
                        </p>
                        <p className="text-muted-foreground mt-1 text-xs">
                          Supporting evidence · PDF
                        </p>
                      </div>
                    </div>

                    <span className="bg-success-surface text-success rounded-full px-2.5 py-1 text-xs font-medium">
                      Illustrative
                    </span>
                  </div>

                  <div className="mt-5 space-y-2">
                    <div className="bg-muted h-2 w-full rounded-full" />
                    <div className="bg-muted h-2 w-5/6 rounded-full" />
                    <div className="bg-muted h-2 w-2/3 rounded-full" />
                  </div>

                  <div className="border-border text-muted-foreground mt-5 flex items-center gap-2 border-t pt-4 text-xs">
                    <CheckCircle2 className="text-success h-4 w-4" />
                    Submission available for administrator review
                  </div>
                </div>

                <div className="border-border mt-4 rounded-xl border p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-foreground text-sm font-semibold">
                        Review decision
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        Recorded by the organisation administrator
                      </p>
                    </div>
                    <UserRoundCheck className="text-primary h-5 w-5" />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="border-border bg-background rounded-lg border p-3">
                      <p className="text-muted-foreground text-xs">
                        Assessment
                      </p>
                      <p className="text-foreground mt-1 text-sm font-semibold">
                        Outcome recorded
                      </p>
                    </div>
                    <div className="border-border bg-background rounded-lg border p-3">
                      <p className="text-muted-foreground text-xs">Evidence</p>
                      <p className="text-foreground mt-1 text-sm font-semibold">
                        Review tracked
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-muted-foreground mt-4 text-center text-xs">
                  Illustrative preview — not a live workspace record.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Closing statement */}
        <div className="border-border bg-card mt-16 flex flex-col gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex items-start gap-4">
            <div className="bg-success-surface text-success flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-foreground font-semibold">
                Progress backed by meaningful evidence
              </h3>
              <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
                Connect learning activities with assessment outcomes and
                reviewed evidence to build a clearer picture of competency
                development.
              </p>
            </div>
          </div>
          <ArrowUpRight className="text-muted-foreground hidden h-6 w-6 shrink-0 sm:block" />
        </div>
      </div>
    </section>
  );
}

/**
 * Learning and course management section.
 *
 * Showcases course organisation, curriculum structure, learning resources,
 * and the learner's course experience.
 */
function LearningCourseManagementSection() {
  const learningFeatures = [
    {
      icon: Layers3,
      title: "Structured curricula",
      description:
        "Organise courses into meaningful learning structures with clear topics and progression."
    },
    {
      icon: FolderOpen,
      title: "Centralised materials",
      description:
        "Make supporting documents and learning resources available within their relevant courses."
    },
    {
      icon: PlayCircle,
      title: "Flexible learning",
      description:
        "Give learners access to course content and resources through their learning workspace."
    },
    {
      icon: BookMarked,
      title: "Organised course delivery",
      description:
        "Help trainers manage course content and keep learning activities connected."
    }
  ];

  const curriculumModules = [
    {
      number: "01",
      title: "Foundations",
      description: "Core concepts and essential knowledge",
      progress: "Start here"
    },
    {
      number: "02",
      title: "Applied learning",
      description: "Guided activities and practical topics",
      progress: "Learning path"
    },
    {
      number: "03",
      title: "Demonstration",
      description: "Apply knowledge through assessment",
      progress: "Evaluate"
    }
  ];

  return (
    <section
      id="learning"
      className="border-border bg-card/30 relative scroll-mt-24 overflow-hidden border-t py-24 sm:scroll-mt-28 sm:py-28"
    >
      <div className="bg-secondary/5 pointer-events-none absolute top-20 -left-40 h-96 w-96 rounded-full blur-3xl" />
      <div className="bg-primary/5 pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Section introduction */}
        <div className="grid gap-8 lg:grid-cols-[1fr_0.8fr] lg:items-end">
          <div>
            <div className="border-border bg-card text-muted-foreground mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide">
              <BookOpen className="text-primary h-3.5 w-3.5" />
              LEARNING & COURSE MANAGEMENT
            </div>

            <h2 className="text-foreground max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
              Give learning a
              <span className="text-primary"> clear structure.</span>
            </h2>
          </div>

          <p className="text-muted-foreground max-w-xl leading-7 lg:pb-1">
            Bring courses, curricula and learning resources together in one
            connected environment. Ascendra helps organisations structure
            training while giving trainers and learners the tools to participate
            in the learning process.
          </p>
        </div>

        {/* Main course workspace artwork */}
        <div className="border-border bg-card mt-14 overflow-hidden rounded-3xl border shadow-2xl shadow-black/5">
          <div className="border-border flex flex-col gap-4 border-b px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary flex h-11 w-11 items-center justify-center rounded-xl">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <p className="text-foreground font-semibold">
                  Course workspace
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Illustrative platform experience
                </p>
              </div>
            </div>

            <div className="border-border bg-background text-muted-foreground flex items-center gap-2 self-start rounded-full border px-3 py-1.5 text-xs font-medium sm:self-auto">
              <span className="bg-success h-2 w-2 rounded-full" />
              Learning environment
            </div>
          </div>

          <div className="grid lg:grid-cols-[0.72fr_1.28fr]">
            {/* Course sidebar */}
            <div className="border-border bg-background/60 border-b p-5 sm:p-7 lg:border-r lg:border-b-0">
              <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Course overview
              </p>

              <div className="border-border bg-card mt-5 rounded-2xl border p-4">
                <div className="from-primary/15 via-secondary/10 to-primary/5 flex h-32 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br">
                  <div className="border-primary/15 bg-card/80 text-primary relative flex h-20 w-20 items-center justify-center rounded-2xl border shadow-lg">
                    <GraduationCap className="h-10 w-10" />
                    <div className="bg-primary text-primary-foreground absolute -top-2 -right-2 flex h-8 w-8 items-center justify-center rounded-lg shadow-md">
                      <BookOpen className="h-4 w-4" />
                    </div>
                  </div>
                </div>

                <p className="text-primary mt-4 text-xs font-medium">
                  COURSE PREVIEW
                </p>
                <h3 className="text-foreground mt-2 text-lg font-semibold">
                  Professional Development
                </h3>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  A structured example of course content and learning resources.
                </p>
              </div>

              <div className="mt-6 space-y-2">
                {[
                  { label: "Course details", icon: BookOpen },
                  { label: "Curriculum", icon: Layers3 },
                  { label: "Learning materials", icon: FolderOpen },
                  { label: "Assessments", icon: ClipboardCheck }
                ].map((item, index) => {
                  const Icon = item.icon;

                  return (
                    <div
                      key={item.label}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors ${
                        index === 1
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                      {index === 1 && (
                        <ChevronRight className="ml-auto h-4 w-4" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Curriculum content */}
            <div className="p-5 sm:p-7 lg:p-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                    Learning structure
                  </p>
                  <h3 className="text-foreground mt-2 text-xl font-semibold sm:text-2xl">
                    Explore the curriculum
                  </h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    A sample view of how learning topics can be organised.
                  </p>
                </div>

                <div className="bg-secondary/10 text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <Layers3 className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-7 space-y-3">
                {curriculumModules.map((module) => (
                  <div
                    key={module.number}
                    className="group border-border bg-background hover:border-primary/40 hover:shadow-primary/5 flex items-center gap-4 rounded-xl border p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-5"
                  >
                    <div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-semibold transition-colors">
                      {module.number}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h4 className="text-foreground font-semibold">
                        {module.title}
                      </h4>
                      <p className="text-muted-foreground mt-1 text-xs leading-5 sm:text-sm">
                        {module.description}
                      </p>
                    </div>

                    <div className="text-muted-foreground hidden items-center gap-2 text-xs font-medium sm:flex">
                      <span className="bg-primary/60 h-1.5 w-1.5 rounded-full" />
                      {module.progress}
                    </div>

                    <ChevronRight className="text-muted-foreground group-hover:text-primary h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
                  </div>
                ))}
              </div>

              <div className="border-border bg-background/60 mt-6 rounded-xl border border-dashed p-4">
                <div className="flex items-start gap-3">
                  <div className="bg-secondary/10 text-secondary rounded-lg p-2">
                    <FolderOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Learning materials stay connected
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-5">
                      Supporting resources can be organised alongside the
                      relevant course content.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Feature highlights */}
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {learningFeatures.map((feature) => {
            const Icon = feature.icon;

            return (
              <div
                key={feature.title}
                className="group border-border bg-card hover:border-primary/40 hover:shadow-primary/5 rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
              >
                <div className="bg-primary/10 text-primary flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110">
                  <Icon className="h-5 w-5" />
                </div>

                <h3 className="text-foreground mt-5 font-semibold">
                  {feature.title}
                </h3>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Closing statement */}
        <div className="border-border bg-card mt-12 flex flex-col gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex items-start gap-4">
            <div className="bg-success-surface text-success flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-foreground font-semibold">
                One connected learning experience
              </h3>
              <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
                From course organisation to learning resources and assessments,
                keep the learning journey connected.
              </p>
            </div>
          </div>

          <ArrowUpRight className="text-muted-foreground hidden h-6 w-6 shrink-0 sm:block" />
        </div>
      </div>
    </section>
  );
}

/**
 * Progress and reporting section.
 *
 * Demonstrates how learners, trainers, and organisations can review
 * learning activity, assessment outcomes, and competency development.
 */
function ProgressReportingSection() {
  const perspectives = [
    {
      icon: GraduationCap,
      title: "Learner progress",
      description:
        "Understand personal learning activity, course progress, and assessment outcomes.",
      details: ["Enrolled courses", "Learning progress", "Achievements"]
    },
    {
      icon: UserRoundCheck,
      title: "Trainer oversight",
      description:
        "Review learner activity, submissions, and assessment progress across assigned training.",
      details: ["Learner activity", "Pending reviews", "Assessment outcomes"]
    },
    {
      icon: Building2,
      title: "Organisation insights",
      description:
        "Gain a broader view of training activity and competency development across the organisation.",
      details: [
        "Training activity",
        "Competency overview",
        "Organisation reports"
      ]
    }
  ];

  const overviewItems = [
    { label: "Course activity", value: "Learning", icon: BookOpen },
    { label: "Assessment status", value: "Evaluation", icon: ClipboardCheck },
    { label: "Competency progress", value: "Development", icon: Target }
  ];

  return (
    <section
      id="progress-reporting"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t py-24 sm:scroll-mt-28 sm:py-28"
    >
      <div className="bg-primary/5 pointer-events-none absolute top-20 -right-40 h-96 w-96 rounded-full blur-3xl" />
      <div className="bg-secondary/5 pointer-events-none absolute bottom-0 -left-40 h-96 w-96 rounded-full blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Introduction */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="border-border bg-card text-muted-foreground mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide">
            <ChartNoAxesCombined className="text-primary h-3.5 w-3.5" />
            PROGRESS & REPORTING
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            See progress.{" "}
            <span className="text-primary decoration-primary/30 hover:decoration-primary underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300">
              Understand development.
            </span>
          </h2>

          <p className="text-muted-foreground mt-5 text-base leading-7 sm:text-lg">
            Make learning activity easier to understand with connected progress
            information. Ascendra gives each role a relevant perspective on
            development, participation, and outcomes.
          </p>
        </div>

        {/* Dashboard artwork */}
        <div className="border-border bg-card mt-16 overflow-hidden rounded-3xl border shadow-2xl shadow-black/5">
          <div className="border-border flex flex-col gap-4 border-b px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div>
              <p className="text-foreground font-semibold">Learning insights</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Illustrative reporting interface
              </p>
            </div>

            <div className="border-border bg-background text-muted-foreground inline-flex items-center gap-2 self-start rounded-lg border px-3 py-2 text-xs font-medium sm:self-auto">
              <Activity className="text-primary h-4 w-4" />
              Progress overview
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.25fr_0.75fr] lg:p-8">
            {/* Main visual */}
            <div className="min-w-0">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Development overview
                  </p>
                  <h3 className="text-foreground mt-2 text-xl font-semibold">
                    Track the learning journey
                  </h3>
                </div>

                <span className="bg-secondary/10 text-secondary self-start rounded-full px-3 py-1.5 text-xs font-medium">
                  Sample visualisation
                </span>
              </div>

              {/* Progress visualisation */}
              <div className="border-border bg-background mt-7 rounded-2xl border p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-foreground text-sm font-semibold">
                      Learning activity
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Conceptual view of progress across learning stages
                    </p>
                  </div>
                  <TrendingUp className="text-primary h-5 w-5" />
                </div>

                <div className="mt-8 flex h-44 items-end justify-between gap-2 sm:gap-4">
                  {[
                    { label: "Courses", height: "45%" },
                    { label: "Learning", height: "68%" },
                    { label: "Practice", height: "82%" },
                    { label: "Assessment", height: "58%" },
                    { label: "Review", height: "75%" },
                    { label: "Progress", height: "90%" }
                  ].map((item, index) => (
                    <div
                      key={item.label}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-3"
                    >
                      <div className="bg-muted flex h-full w-full items-end overflow-hidden rounded-t-lg">
                        <div
                          className={`w-full rounded-t-lg transition-all duration-500 ${
                            index === 5
                              ? "bg-primary"
                              : "bg-primary/30 group-hover:bg-primary/50"
                          }`}
                          style={{ height: item.height }}
                        />
                      </div>
                      <span className="text-muted-foreground w-full truncate text-center text-[10px] sm:text-xs">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Progress categories */}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {overviewItems.map((item) => {
                  const Icon = item.icon;

                  return (
                    <div
                      key={item.label}
                      className="border-border bg-background rounded-xl border p-4"
                    >
                      <Icon className="text-primary h-4 w-4" />
                      <p className="text-muted-foreground mt-3 text-xs">
                        {item.label}
                      </p>
                      <p className="text-foreground mt-1 text-sm font-semibold">
                        {item.value}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Insight sidebar */}
            <div className="border-border bg-background rounded-2xl border p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="bg-secondary/10 text-secondary flex h-10 w-10 items-center justify-center rounded-xl">
                  <ListChecks className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-foreground font-semibold">
                    What can be reviewed?
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Different perspectives, connected information
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-4">
                {[
                  {
                    title: "Learning participation",
                    description: "Course and learning activity"
                  },
                  {
                    title: "Assessment outcomes",
                    description: "Recorded results and review status"
                  },
                  {
                    title: "Evidence submissions",
                    description: "Submitted work and verification progress"
                  },
                  {
                    title: "Competency development",
                    description: "Progress across competency areas"
                  }
                ].map((item, index) => (
                  <div key={item.title} className="flex gap-3">
                    <div className="bg-primary/10 text-primary mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
                      {index + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-foreground text-sm font-semibold">
                        {item.title}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs leading-5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-border bg-card mt-7 rounded-xl border p-4">
                <div className="text-success flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="text-xs font-semibold">
                    Role-relevant visibility
                  </span>
                </div>
                <p className="text-muted-foreground mt-2 text-xs leading-5">
                  Information is presented according to workspace access and
                  responsibilities.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Role perspectives */}
        <div className="mt-16">
          <div className="mb-7">
            <p className="text-primary text-sm font-semibold tracking-wide">
              INSIGHTS FOR EVERY ROLE
            </p>
            <h3 className="text-foreground mt-2 text-2xl font-semibold sm:text-3xl">
              The right perspective for every workspace.
            </h3>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {perspectives.map((item, index) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.title}
                  className="group border-border bg-card hover:border-primary/40 hover:shadow-primary/5 rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                >
                  <div className="flex items-start justify-between">
                    <div className="bg-primary/10 text-primary flex h-12 w-12 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="text-muted-foreground font-mono text-xs">
                      0{index + 1}
                    </span>
                  </div>

                  <h4 className="text-foreground mt-6 text-lg font-semibold">
                    {item.title}
                  </h4>
                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    {item.description}
                  </p>

                  <div className="border-border mt-6 space-y-3 border-t pt-5">
                    {item.details.map((detail) => (
                      <div
                        key={detail}
                        className="text-muted-foreground flex items-center gap-2 text-sm"
                      >
                        <CheckCircle2 className="text-success h-4 w-4 shrink-0" />
                        {detail}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Landing page FAQ section.
 *
 * Answers common questions about Ascendra, its roles, organisation access,
 * trainer eligibility, and competency-based learning.
 */
function LandingFAQSection() {
  const [activeCategory, setActiveCategory] = useState("General");
  const [openQuestion, setOpenQuestion] = useState(0);

  const categories = ["General", "Learners", "Trainers", "Organisations"];

  const questions = [
    {
      category: "General",
      question: "What is Ascendra?",
      answer:
        "Ascendra is a competency-based training and learning platform that connects organisations, trainers, and learners. It brings together competency management, structured learning, explainable trainer matching, assessments, evidence review, and progress tracking."
    },
    {
      category: "General",
      question: "Who can use Ascendra?",
      answer:
        "Ascendra supports three primary public user roles: learners who participate in training, trainers who deliver courses and maintain verified competency evidence, and organisations that manage their training workspace and oversee capability development."
    },
    {
      category: "General",
      question: "What makes Ascendra competency-based?",
      answer:
        "The platform connects competency requirements with structured courses, learning activities, assessments, and verified trainer evidence—helping organisations build capability around specific skills rather than isolated courses."
    },
    {
      category: "General",
      question: "How does account sign-up and verification work?",
      answer:
        "Visitors can register with email and password or Google sign-in. First-time sign-ups verify mailbox ownership using a short-lived one-time code before the account and session are activated."
    },
    {
      category: "General",
      question: "Does Ascendra support light and dark themes?",
      answer:
        "Yes. Both the public site and authenticated workspace include built-in light, dark, and system appearance preferences accessible from the header and account settings."
    },
    {
      category: "Learners",
      question: "How do I get started as a learner?",
      answer:
        "Create a personal account, choose the individual path, upload any required profile documents, and apply to join an organisation. Once your membership is approved, you can access the learning console and course catalogue."
    },
    {
      category: "Learners",
      question: "Can I track my learning progress?",
      answer:
        "Yes. Your learning workspace tracks enrolled courses, lesson completion checkpoints, assessment attempts and outcomes, and upcoming deadlines across your active organisation."
    },
    {
      category: "Learners",
      question: "How are my skills and progress evaluated?",
      answer:
        "Learners demonstrate progress by completing structured courses, assessments, and questionnaires, and can view recorded outcomes, learning progress, and certificates. Separate competency evidence submission for administrator verification is part of the trainer profile and matching workflow."
    },
    {
      category: "Learners",
      question: "How do certificates and verification work?",
      answer:
        "When you complete eligible course requirements, Ascendra issues a certificate record you can download as a PDF. Anyone with the certificate reference can confirm its validity through the public verification page."
    },
    {
      category: "Learners",
      question: "Can I belong to more than one organisation?",
      answer:
        "Yes. You can hold memberships with multiple organisations under one account and switch context inside the workspace. Each organisation's courses, records, and access rules remain isolated."
    },
    {
      category: "Trainers",
      question: "How can I join Ascendra as a trainer?",
      answer:
        "Create a personal account, select the individual path, complete your professional profile, and upload the required resume and qualification documents before applying to an organisation."
    },
    {
      category: "Trainers",
      question: "Can I start matching with an organisation immediately?",
      answer:
        "Trainer matching requires an approved organisation membership and an approved trainer profile. Completing registration alone does not automatically make a trainer eligible for matching."
    },
    {
      category: "Trainers",
      question: "How does trainer matching work?",
      answer:
        "Organisations compare their training requirements against approved trainer profiles, verified competency evidence, and relevant experience. Matching results include clear explanatory breakdowns so administrators can understand each recommendation."
    },
    {
      category: "Trainers",
      question: "How do I prove my competencies as a trainer?",
      answer:
        "Approved trainers submit typed competency evidence—linked to active organisation competencies and skills, with optional private supporting documents—for organisation administrators to review and verify."
    },
    {
      category: "Trainers",
      question: "What can approved trainers author and manage?",
      answer:
        "Depending on assignment and workspace permissions, trainers can manage assigned courses, build versioned curricula, upload course materials, create assessments and questionnaires, and review learner feedback."
    },
    {
      category: "Organisations",
      question: "How does an organisation join Ascendra?",
      answer:
        "An organisation representative submits an application through the organisation onboarding path with required details and supporting documents. The application is reviewed before approval and workspace access are granted."
    },
    {
      category: "Organisations",
      question: "What can an organisation manage?",
      answer:
        "An organisation can manage its membership, invitations, trainer approvals, competency and skill catalogs, training requirements, explainable trainer matching, courses, curricula, assessments, progress reports, and audit logs within its isolated workspace."
    },
    {
      category: "Organisations",
      question: "Can organisations manage their own trainers and learners?",
      answer:
        "Yes. Organisation administrators review membership requests, approve trainer eligibility separately from membership, verify trainer evidence, and can formally end memberships while preserving immutable history records."
    },
    {
      category: "Organisations",
      question: "How is organisation data kept private and separate?",
      answer:
        "Every tenant-scoped action is authorized server-side against approved, active membership and organisation status. Uploaded documents and course media are stored privately and accessed only through expiring authorized links."
    },
    {
      category: "Organisations",
      question: "Can we configure how trainer matching is scored?",
      answer:
        "Yes. Organisation administrators can manage matching configuration weights and review immutable historical match runs to understand how candidates were evaluated against specific training requirements."
    }
  ];

  const visibleQuestions = questions.filter(
    (item) => item.category === activeCategory
  );

  const handleCategoryChange = (category) => {
    setActiveCategory(category);
    setOpenQuestion(0);
  };

  return (
    <section
      id="faq"
      className="border-border bg-card/30 relative scroll-mt-24 overflow-hidden border-t py-24 sm:scroll-mt-28 sm:py-28"
    >
      <div className="bg-primary/5 pointer-events-none absolute top-20 -left-40 h-96 w-96 rounded-full blur-3xl" />
      <div className="bg-secondary/5 pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Introduction */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="border-border bg-card text-muted-foreground mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide">
            <Sparkles className="text-primary h-3.5 w-3.5" />
            FREQUENTLY ASKED QUESTIONS
          </div>

          <h2 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Have questions?{" "}
            <span className="text-primary decoration-primary/35 hover:decoration-primary underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300">
              Start here.
            </span>
          </h2>

          <p className="text-muted-foreground mt-5 text-base leading-7 sm:text-lg">
            Find answers about getting started, accessing your workspace,
            trainer eligibility, and how Ascendra brings competency-based
            learning together.
          </p>
        </div>

        {/* FAQ interface */}
        <div className="mx-auto mt-14 max-w-5xl">
          <div className="grid min-w-0 gap-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12">
            {/* Category navigation */}
            <aside className="min-w-0">
              <p className="text-muted-foreground mb-4 text-xs font-semibold tracking-wider uppercase">
                Browse by topic
              </p>

              <div className="flex flex-wrap gap-2 pb-1 lg:flex-col lg:pb-0">
                {categories.map((category) => {
                  const isActive = activeCategory === category;

                  return (
                    <button
                      key={category}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleCategoryChange(category)}
                      className={`flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all duration-200 ${
                        isActive
                          ? "border-primary/30 bg-primary/10 text-primary shadow-sm"
                          : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                      }`}
                    >
                      {category}
                      <ChevronRight
                        className={`h-4 w-4 transition-transform ${
                          isActive ? "translate-x-0.5" : ""
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="border-border bg-card mt-7 hidden rounded-2xl border p-5 lg:block">
                <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-xl">
                  <BookOpen className="h-5 w-5" />
                </div>
                <h3 className="text-foreground mt-4 font-semibold">
                  Built around learning
                </h3>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  Explore how competencies, courses, trainers, and assessments
                  work together throughout Ascendra.
                </p>
              </div>
            </aside>

            {/* Questions */}
            <div className="min-w-0">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                    {activeCategory}
                  </p>
                  <h3 className="text-foreground mt-1 text-xl font-semibold">
                    Common questions
                  </h3>
                </div>

                <span className="border-border bg-card text-muted-foreground rounded-full border px-3 py-1.5 text-xs">
                  {visibleQuestions.length} questions
                </span>
              </div>

              <div className="space-y-3">
                {visibleQuestions.map((item, index) => {
                  const isOpen = openQuestion === index;

                  return (
                    <div
                      key={item.question}
                      className={`overflow-hidden rounded-2xl border transition-all duration-200 ${
                        isOpen
                          ? "border-primary/30 bg-card shadow-primary/5 shadow-lg"
                          : "border-border bg-card hover:border-primary/25"
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenQuestion(isOpen ? -1 : index)}
                        className="flex w-full items-center justify-between gap-5 px-5 py-5 text-left sm:px-6"
                      >
                        <span className="text-foreground text-sm leading-6 font-semibold sm:text-base">
                          {item.question}
                        </span>

                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                            isOpen
                              ? "bg-primary/10 text-primary rotate-180"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-5 pb-5 sm:px-6">
                          <div className="border-border border-t pt-4">
                            <p className="text-muted-foreground text-sm leading-7">
                              {item.answer}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Final landing page call-to-action.
 *
 * Directs learners and trainers towards individual registration and
 * organisations towards the organisation application process.
 */
function LandingFinalCTASection() {
  const audiences = [
    {
      icon: GraduationCap,
      number: "01",
      title: "Ready to develop your skills?",
      description:
        "Explore learning opportunities, participate in training, and build your competencies.",
      action: "Join as a learner",
      to: "/register"
    },
    {
      icon: UserRoundCheck,
      number: "02",
      title: "Ready to share your expertise?",
      description:
        "Create your professional profile, showcase your experience, and contribute to competency development.",
      action: "Join as a trainer",
      to: "/register"
    },
    {
      icon: Building2,
      number: "03",
      title: "Ready to build stronger teams?",
      description:
        "Bring structured training, competency management, and trainer matching into your organisation.",
      action: "Apply as an organisation",
      to: "/get-started?path=organization"
    }
  ];

  return (
    <section
      id="get-started"
      className="border-border bg-background relative scroll-mt-24 overflow-hidden border-t py-24 sm:scroll-mt-28 sm:py-28"
    >
      {/* Background atmosphere */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="bg-primary/10 absolute top-0 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full blur-[120px]" />
        <div className="bg-secondary/10 absolute -bottom-40 -left-40 h-96 w-96 rounded-full blur-[100px]" />
        <div className="bg-primary/5 absolute -right-40 -bottom-40 h-96 w-96 rounded-full blur-[100px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Main message */}
        <div className="mx-auto max-w-4xl text-center">
          <div className="border-primary/20 bg-primary/5 text-primary mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold tracking-wide">
            <Sparkles className="h-4 w-4" />
            YOUR NEXT STEP STARTS HERE
          </div>

          <h2 className="text-foreground text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Build skills.{" "}
            <span className="text-primary decoration-primary/35 hover:decoration-primary underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300 sm:decoration-[3px]">
              Develop potential.
            </span>
            <br className="hidden sm:block" />
            Create meaningful progress.
          </h2>

          <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-8 sm:text-lg">
            Whether you are learning, training, or building a stronger
            organisation, Ascendra gives you a connected environment to support
            competency-based development.
          </p>
        </div>

        {/* Audience choices */}
        <div className="mt-16 grid gap-5 lg:grid-cols-3">
          {audiences.map((audience, index) => {
            const Icon = audience.icon;
            const isOrganisation = index === 2;

            return (
              <div
                key={audience.number}
                className={`group bg-card relative flex h-full flex-col overflow-hidden rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl sm:p-7 ${
                  isOrganisation
                    ? "border-primary/30 shadow-primary/5 hover:border-primary/60 hover:shadow-primary/10 shadow-lg"
                    : "border-border hover:border-primary/30"
                }`}
              >
                {isOrganisation && (
                  <div className="bg-primary/10 text-primary absolute top-5 right-5 rounded-full px-3 py-1 text-[10px] font-semibold tracking-wide">
                    ORGANISATION
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <div className="bg-primary/10 text-primary flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110">
                    <Icon className="h-7 w-7" />
                  </div>

                  <span className="text-muted-foreground font-mono text-sm">
                    {audience.number}
                  </span>
                </div>

                <h3 className="text-foreground mt-8 text-xl leading-snug font-semibold sm:text-2xl">
                  {audience.title}
                </h3>

                <p className="text-muted-foreground mt-3 flex-1 text-sm leading-7">
                  {audience.description}
                </p>

                <div className="border-border mt-8 border-t pt-6">
                  <Link
                    to={audience.to}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold transition-all duration-200 ${
                      isOrganisation
                        ? "bg-primary text-primary-foreground shadow-primary/20 hover:shadow-primary/25 shadow-lg hover:-translate-y-0.5 hover:shadow-xl"
                        : "border-border bg-background text-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-primary border"
                    }`}
                  >
                    {audience.action}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* Closing brand statement */}
        <div className="mt-16 flex flex-col items-center gap-4 text-center">
          <div className="text-primary flex items-center gap-2">
            <BrandMark />
            <span className="text-sm font-semibold tracking-wide">
              {APP_NAME}
            </span>
          </div>

          <p className="text-muted-foreground max-w-xl text-sm leading-6">
            A connected approach to competencies, learning, professional
            expertise, and organisational development.
          </p>

          <div className="text-muted-foreground mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="text-success h-3.5 w-3.5" />
              Competency-focused
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="text-success h-3.5 w-3.5" />
              Learning-connected
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="text-success h-3.5 w-3.5" />
              Evidence-supported
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Landing page footer.
 *
 * Provides brand context, platform navigation, audience entry points,
 * and shortcuts to important landing page sections.
 */
function LandingFooter() {
  const currentYear = new Date().getFullYear();

  const footerGroups = [
    {
      title: "Platform",
      links: [
        { label: "Platform overview", href: "#platform" },
        { label: "Competencies", href: "#competency-development" },
        { label: "Learning & courses", href: "#learning" },
        { label: "Trainer matching", href: "#trainer-matching" },
        { label: "Assessments & evidence", href: "#assessments" },
        { label: "Progress & reporting", href: "#progress-reporting" }
      ]
    },
    {
      title: "Explore",
      links: [
        { label: "About Ascendra", href: "#about" },
        { label: "Who it's for", href: "#solutions" },
        { label: "How it works", href: "#how-it-works" },
        { label: "Workspace experience", href: "#workspace-experience" },
        { label: "Organisation onboarding", href: "#organisation-onboarding" },
        { label: "Access & membership", href: "#access" },
        { label: "FAQs", href: "#faq" }
      ]
    },
    {
      title: "Get started",
      links: [
        { label: "Learner registration", to: "/get-started?path=individual" },
        { label: "Trainer registration", to: "/get-started?path=individual" },
        {
          label: "Organisation application",
          to: "/get-started?path=organization"
        },
        { label: "Sign in", to: "/sign-in" },
        { label: "Explore options", href: "#get-started" }
      ]
    }
  ];

  return (
    <footer className="border-border bg-card border-t">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Main footer */}
        <div className="grid gap-12 py-14 sm:py-16 lg:grid-cols-[1.3fr_2fr] lg:gap-20">
          {/* Brand column */}
          <div className="max-w-sm">
            <a
              href="#top"
              aria-label={`${APP_NAME} - Back to top`}
              className="inline-flex items-center gap-3 rounded-lg"
            >
              <BrandMark />
              <span className="text-foreground text-xl font-bold tracking-tight">
                {APP_NAME}
              </span>
            </a>

            <p className="text-muted-foreground mt-5 text-sm leading-7">
              A competency-based training and learning platform connecting
              organisations, trainers, and learners through structured
              development, explainable trainer matching, assessments, and
              evidence-supported progress.
            </p>

            <div className="mt-7 flex flex-wrap gap-2">
              {[
                "Competency-focused",
                "Learning-connected",
                "Evidence-supported"
              ].map((item) => (
                <span
                  key={item}
                  className="border-border bg-background text-muted-foreground rounded-full border px-3 py-1.5 text-xs font-medium"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* Navigation columns */}
          <div className="grid gap-9 sm:grid-cols-3">
            {footerGroups.map((group) => (
              <div key={group.title}>
                <h3 className="text-foreground text-sm font-semibold">
                  {group.title}
                </h3>

                <ul className="mt-5 space-y-3.5">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      {link.to ? (
                        <Link
                          to={link.to}
                          className="text-muted-foreground hover:text-primary hover:decoration-primary/60 inline-flex items-center text-sm underline decoration-transparent decoration-1 underline-offset-4 transition-all duration-200"
                        >
                          {link.label}
                        </Link>
                      ) : (
                        <a
                          href={link.href}
                          className="text-muted-foreground hover:text-primary hover:decoration-primary/60 inline-flex items-center text-sm underline decoration-transparent decoration-1 underline-offset-4 transition-all duration-200"
                        >
                          {link.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Footer bottom */}
        <div className="border-border flex flex-col gap-4 border-t py-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs leading-5">
            © {currentYear} {APP_NAME}. All rights reserved.
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <a
              href="#faq"
              className="text-muted-foreground hover:text-primary hover:decoration-primary/60 text-xs underline decoration-transparent underline-offset-4 transition-all"
            >
              Help & FAQs
            </a>

            <a
              href="#get-started"
              className="text-muted-foreground hover:text-primary hover:decoration-primary/60 text-xs underline decoration-transparent underline-offset-4 transition-all"
            >
              Get started
            </a>

            <a
              href="#top"
              className="text-foreground decoration-primary/30 hover:text-primary hover:decoration-primary inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4 transition-all"
            >
              Back to top
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* -------------------------------------------------------------------------- */
/* Landing page                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Public landing page for the Ascendra platform.
 */
export function LandingPage() {
  const handleAnchorClick = (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;

    const hash = link.getAttribute("href");
    if (!hash || hash === "#") return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior = prefersReducedMotion ? "auto" : "smooth";

    if (hash === "#top") {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior });
      window.history.replaceState(null, "", "#top");
      return;
    }

    const target = document.getElementById(hash.slice(1));
    if (!target) return;

    event.preventDefault();
    const header = event.currentTarget.querySelector("header");
    const headerOffset = header
      ? header.getBoundingClientRect().height + 12
      : 96;
    const top = Math.max(
      0,
      target.getBoundingClientRect().top + window.scrollY - headerOffset
    );
    window.scrollTo({ top, behavior });
    window.history.replaceState(null, "", hash);
  };

  return (
    <div
      id="top"
      onClick={handleAnchorClick}
      className="bg-background text-foreground min-h-screen overflow-x-clip"
    >
      <LandingHeader />

      <main id="main-content">
        <LandingHero />
        <WhatIsAscendraSection />
        <WhoAscendraServesSection />
        <PlatformCapabilitiesSection />
        <HowAscendraWorksSection />
        <AccessAndMembershipSection />
        <WorkspaceExperienceSection />
        <OrganisationOnboardingSection />
        <ExplainableTrainerMatchingSection />
        <CompetencyDevelopmentSection />
        <AssessmentsEvidenceSection />
        <LearningCourseManagementSection />
        <ProgressReportingSection />
        <LandingFAQSection />
        <LandingFinalCTASection />
        <LandingFooter />
      </main>
    </div>
  );
}
