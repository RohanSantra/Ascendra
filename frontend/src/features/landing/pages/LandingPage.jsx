import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  LineChart,
  FileCheck,
  HeartHandshake,
  Menu,
  Presentation,
  Target,
  Users,
  Workflow,
  X
} from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { ThemeToggle } from "@/components/shared/ThemeToggle.jsx";
import { APP_NAME } from "@/config/constants.js";
import { WorkspacePreview } from "../components/WorkspacePreview.jsx";
import { PublicEntryPaths } from "@/features/onboarding/components/PublicEntryPaths.jsx";
import { cn } from "@/lib/utils/cn.js";
import "./landing-page.css";

const navigation = [
  ["Platform", "#platform"],
  ["Capabilities", "#capabilities"],
  ["How it works", "#how-it-works"],
  ["FAQ", "#faq"]
];
const layout = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
const section = "scroll-mt-20 py-12 sm:py-16 lg:py-20";
const heading =
  "text-3xl font-semibold tracking-[-0.04em] leading-tight sm:text-4xl";
const eyebrow =
  "text-primary flex items-center gap-3 text-xs font-semibold tracking-[0.12em] uppercase";
const textLink =
  "text-primary inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold underline-offset-4 hover:underline";

function BrandLink() {
  return (
    <Link
      to="/"
      aria-label={`${APP_NAME} home`}
      className="inline-flex shrink-0 items-center gap-2.5 rounded-xl text-lg font-bold tracking-tight"
    >
      <BrandMark />
      {APP_NAME}
    </Link>
  );
}

function LandingHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const header = useRef(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!header.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <header
      ref={header}
      className="bg-background/95 border-border sticky top-0 z-40 border-b backdrop-blur-md"
    >
      <a
        href="#main-content"
        onClick={() => setOpen(false)}
        className="bg-primary text-primary-foreground sr-only z-50 rounded-xl px-4 py-2 focus:not-sr-only focus:absolute focus:top-4 focus:left-4"
      >
        Skip to main content
      </a>
      <div
        className={`${layout} flex min-h-16 items-center justify-between gap-1 sm:min-h-18 sm:gap-3`}
      >
        <BrandLink />
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-5 xl:flex"
        >
          {navigation.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="text-muted-foreground hover:text-primary inline-flex min-h-11 items-center rounded-md text-sm font-medium transition-colors"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" className="px-2 sm:px-3">
            <Link to="/sign-in">Sign in</Link>
          </Button>
          <Button asChild className="hidden sm:inline-flex">
            <Link to="/get-started">
              Get started
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
          <Button
            ref={toggle}
            variant="outline"
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
            aria-controls="landing-mobile-navigation"
            onClick={() => setOpen(!open)}
            className="size-11 p-0 xl:hidden"
          >
            {open ? (
              <X size={19} aria-hidden="true" />
            ) : (
              <Menu size={19} aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
      <nav
        id="landing-mobile-navigation"
        aria-label="Mobile navigation"
        hidden={!open}
        className="bg-background border-border absolute inset-x-0 top-full max-h-[calc(100dvh-4.625rem)] overflow-y-auto overscroll-contain border-y px-4 py-3 shadow-lg xl:hidden"
      >
        {navigation.map(([label, href]) => (
          <a
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            className="hover:bg-accent flex min-h-11 items-center rounded-lg px-3 text-sm font-medium"
          >
            {label}
          </a>
        ))}
        <Button asChild className="my-2 w-full sm:hidden">
          <Link to="/get-started">
            Get started
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </nav>
    </header>
  );
}

function LandingHero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className={`landing-hero ${layout} grid items-center gap-10 pt-10 pb-12 sm:py-16 lg:grid-cols-[1.14fr_1fr] lg:gap-12 lg:py-20 xl:py-24`}
    >
      <div className="min-w-0">
        <p className={eyebrow}>
          <span aria-hidden="true" className="bg-primary h-0.5 w-7" />
          Learning &amp; development
        </p>
        <h1
          id="hero-heading"
          className="mt-5 text-[clamp(2.65rem,7vw,4.8rem)] leading-[1.12] font-[660] tracking-[-0.053em] lg:text-[clamp(3.3rem,5.2vw,5rem)]"
        >
          Turn skill gaps into{" "}
          <span className="text-secondary block">learning paths.</span>
        </h1>
        <p className="text-muted-foreground mt-5 max-w-[49ch] text-base leading-7 text-pretty sm:mt-6 sm:text-lg sm:leading-8">
          Identify the skills your team needs, match qualified trainers and
          track what people learn, from their first lesson to verified evidence.
        </p>
        <div className="mt-7 flex flex-wrap gap-3 sm:mt-8">
          <Button
            asChild
            size="lg"
            className="flex-auto text-sm sm:flex-initial"
          >
            <Link to="/get-started">
              Get started
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            className="flex-auto text-sm sm:flex-initial"
          >
            <a href="#platform">
              Explore the platform
              <ArrowDown size={16} aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>
      <WorkspacePreview />
    </section>
  );
}

const audiences = [
  [
    GraduationCap,
    "Learners",
    "Find courses, complete assessments and keep track of the skills you’ve earned.",
    "#journey"
  ],
  [
    Presentation,
    "Trainers",
    "Share your expertise, deliver courses and see where learners need support.",
    "#journey"
  ],
  [
    Building2,
    "Organisations",
    "Plan training, match trainers to your needs and follow progress across your team.",
    "#organizations"
  ]
];

const capabilities = [
  [
    Target,
    "Skills and competencies",
    "Define the skills each role needs and turn gaps into training requirements."
  ],
  [
    Users,
    "Membership and access",
    "Invite people, review applications and control what each role can see and do."
  ],
  [
    Workflow,
    "Trainer matching",
    "Compare eligible trainers against requirements, review matches and assign a trainer."
  ],
  [
    BookOpen,
    "Courses and materials",
    "Build a curriculum, organise learning materials and enrol the right people."
  ],
  [
    ClipboardCheck,
    "Assessments and evidence",
    "Check understanding with assessments and verify evidence of new skills."
  ],
  [
    LineChart,
    "Reports and feedback",
    "Track completion, gather learner feedback and share updates through announcements."
  ]
];

function PlatformOverview() {
  return (
    <>
      <section
        id="platform"
        aria-label="Platform overview"
        className="bg-card border-border scroll-mt-18 border-y"
      >
        <div
          id="solutions"
          className={`${layout} divide-border grid scroll-mt-18 divide-y py-2 md:grid-cols-3 md:divide-x md:divide-y-0 md:py-9`}
        >
          {audiences.map(([Icon, title, description, href]) => (
            <div
              key={title}
              className="flex items-start gap-4 py-5 md:flex-col md:px-6 md:py-0 md:first:pl-0 md:last:pr-0 lg:flex-row lg:px-8"
            >
              <span className="bg-secondary/10 text-secondary grid size-11 shrink-0 place-items-center rounded-xl">
                <Icon size={22} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-semibold tracking-tight">
                  <a
                    href={href}
                    className="group hover:text-primary inline-flex items-center gap-2 rounded-md"
                  >
                    For {title.toLowerCase()}
                    <ArrowRight
                      className="text-primary transition-transform motion-safe:group-hover:translate-x-0.5"
                      size={16}
                      aria-hidden="true"
                    />
                  </a>
                </h2>
                <p className="text-muted-foreground mt-1.5 max-w-lg text-sm leading-6">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section
        id="capabilities"
        aria-labelledby="capabilities-heading"
        className={`${layout} ${section}`}
      >
        <p className={eyebrow}>Platform capabilities</p>
        <h2 className={`${heading} mt-3`} id="capabilities-heading">
          From skill gaps to verified progress
        </h2>
        <div
          id="experience"
          className="collection-grid mt-8 grid scroll-mt-24 sm:grid-cols-2 lg:grid-cols-3"
        >
          {capabilities.map(([Icon, title, description]) => (
            <Card key={title} className="landing-capability-card">
              <span className="landing-capability-icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">
                {title}
              </h3>
              <p className="text-muted-foreground mt-2 text-sm leading-6">
                {description}
              </p>
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}

function ConnectedWorkflow() {
  const tasks = [
    ["Skills & requirements", "Make role expectations clear", Target],
    ["Trainer matching", "Find expertise for the need", Workflow],
    ["Courses & assessments", "Deliver and check learning", BookOpen],
    ["Evidence & progress", "See capability take shape", Award]
  ];

  return (
    <section
      aria-labelledby="workflow-heading"
      className="bg-secondary/5 border-border border-y"
    >
      <div
        className={`${layout} grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-24`}
      >
        <div className="min-w-0">
          <p className={eyebrow}>A connected system</p>
          <h2 id="workflow-heading" className={`${heading} mt-4`}>
            From a skills need to learning you can see.
          </h2>
          <p className="text-muted-foreground mt-4 max-w-[52ch] text-base leading-7">
            Bring planning, trainer expertise, courses and evidence together.
            Each step keeps its context, so progress is easier to follow.
          </p>
          <Link to="/get-started" className={`${textLink} mt-5`}>
            See how Ascendra works <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className="relative">
          <div
            aria-hidden="true"
            className="bg-secondary/10 absolute -inset-3 rounded-[2rem] blur-2xl"
          />
          <div className="border-border bg-card relative overflow-hidden rounded-2xl border shadow-lg">
            <div className="border-border flex items-center justify-between gap-3 border-b px-5 py-4 sm:px-6">
              <div>
                <p className="text-muted-foreground text-xs font-medium">
                  Organisation workspace
                </p>
                <h3 className="mt-1 font-semibold tracking-tight">
                  A learning journey
                </h3>
              </div>
              <span className="bg-success-surface text-success inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
                <CheckCircle2 size={14} aria-hidden="true" />
                Connected
              </span>
            </div>
            <ol className="divide-border divide-y px-5 sm:px-6">
              {tasks.map(([title, detail, Icon], index) => (
                <li key={title} className="flex items-center gap-3 py-4">
                  <span className="border-primary/15 bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl border">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="text-muted-foreground mt-0.5 block text-xs leading-5">
                      {detail}
                    </span>
                  </span>
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums ${
                      index === 0
                        ? "bg-success-surface text-success"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {index === 0 ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      String(index + 1).padStart(2, "0")
                    )}
                  </span>
                </li>
              ))}
            </ol>
            <div className="bg-muted/30 border-border flex flex-wrap items-center gap-2 border-t px-5 py-3.5 sm:px-6">
              <Users size={15} className="text-secondary" aria-hidden="true" />
              <p className="text-muted-foreground text-xs">
                Permissions keep each workspace role focused on its work.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      icon: Target,
      label: "01 · Define",
      title: "Start with the skills",
      detail: "Set expectations and identify the capability your team needs."
    },
    {
      icon: HeartHandshake,
      label: "02 · Connect",
      title: "Bring in the right support",
      detail: "Match trainers, build courses and organise the learning plan."
    },
    {
      icon: FileCheck,
      label: "03 · Grow",
      title: "Make progress visible",
      detail: "Review assessments, evidence and participation as people learn."
    }
  ];

  return (
    <section
      aria-labelledby="how-it-works-heading"
      className={`${layout} ${section}`}
    >
      <div className="mx-auto max-w-3xl text-center">
        <p className={cn(eyebrow, "justify-center")}>How it works</p>
        <h2 id="how-it-works-heading" className={`${heading} mt-3`}>
          A clear path from skills to capability.
        </h2>
        <p className="text-muted-foreground mx-auto mt-4 max-w-[60ch] text-sm leading-6 sm:text-base sm:leading-7">
          Keep each part of the learning cycle connected, with the right
          workspace for every person.
        </p>
      </div>
      <ol className="collection-grid mt-9 grid sm:grid-cols-2 xl:grid-cols-3">
        {steps.map(({ icon: Icon, label, title, detail }) => (
          <li
            key={label}
            className="border-border bg-card flex min-w-0 flex-col rounded-2xl border p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="text-muted-foreground text-xs font-semibold tracking-wide">
                {label}
              </span>
            </div>
            <h3 className="mt-5 text-lg font-semibold tracking-tight">
              {title}
            </h3>
            <p className="text-muted-foreground mt-2 text-sm leading-6">
              {detail}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ProgressShowcase() {
  return (
    <section className="landing-progress-showcase bg-primary text-primary-foreground">
      <div
        className={`${layout} grid items-center gap-9 py-12 sm:py-16 lg:grid-cols-[1fr_auto] lg:py-20`}
      >
        <div className="max-w-2xl">
          <p className="text-primary-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase">
            Built around real learning
          </p>
          <h2 className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            Give every next step a place to go.
          </h2>
          <p className="text-primary-foreground/75 mt-3 max-w-[60ch] text-sm leading-6 sm:text-base sm:leading-7">
            Applications, trainer assignments, course activity and competency
            evidence stay connected to the people and teams they belong to.
          </p>
        </div>
        <Button
          asChild
          variant="outline"
          className="border-primary-foreground/30 bg-primary-foreground text-primary hover:bg-primary-foreground/90"
        >
          <Link to="/get-started">
            Start with your path <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}

function GettingStarted() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="journey-heading"
      className="bg-secondary/5 border-border scroll-mt-20 border-y"
    >
      <div className={layout + " " + section}>
        <h2 id="journey-heading" className={heading}>
          How will you use Ascendra?
        </h2>
        <div id="access" className="mt-7 scroll-mt-24">
          <PublicEntryPaths />
        </div>
      </div>
    </section>
  );
}

const questions = [
  [
    "What is Ascendra?",
    "Ascendra is a learning and development platform. Organisations use it to plan training and manage courses. Learners and trainers use it to develop skills and document progress."
  ],
  [
    "Who can create an Ascendra account?",
    "Anyone can start with a name, email address and password. You can use the same personal account to join a team or apply to set up an organisation."
  ],
  [
    "Does creating an account make me a trainer or trainee?",
    "No. Choose an active organisation, add your resume and at least one qualification certificate, then request learner or trainer membership. An administrator reviews your request."
  ],
  [
    "How do I become an approved trainer?",
    "Request trainer membership first. Once your organisation approves it, complete your trainer profile and follow the separate eligibility review in My journey."
  ],
  [
    "How can my organisation join Ascendra?",
    "Choose the organisation path, sign in and submit your organisation’s details. Supporting documents are optional. Track the application in My journey."
  ],
  [
    "Does submitting an application activate my organisation immediately?",
    "No. The platform team reviews the application. Once approved, the organisation becomes active and you become its first administrator."
  ],
  [
    "What learning activities does Ascendra support?",
    "You can study course materials, complete assessments and questionnaires, submit evidence and follow your progress. Your membership and enrolments determine what is available."
  ],
  [
    "What if I forget my password?",
    <>
      Request a{" "}
      <Link
        to="/forgot-password"
        className="text-primary font-medium underline underline-offset-4"
      >
        password reset link
      </Link>{" "}
      using your account email. Check your inbox and spam folder, then follow
      the link to choose a new password.
    </>
  ],
  [
    "Can I access every organisation and every platform feature?",
    "No. Your membership, role and permissions determine which organisation and tools you can access. A personal account alone does not grant administrator access."
  ],
  [
    "Where can I get help if I have another question?",
    <>
      Open{" "}
      <Link
        to="/workspace/support?scope=account"
        className="text-primary font-medium underline underline-offset-4"
      >
        account support
      </Link>{" "}
      after signing in. For questions about an existing membership, contact your
      organisation’s administrator.
    </>
  ]
];

function LandingFaq() {
  const [expanded, setExpanded] = useState(0);
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className={`${layout} ${section} grid items-start gap-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16`}
    >
      <div>
        <p className={eyebrow}>Help and support</p>
        <h2 id="faq-heading" className={`${heading} mt-3`}>
          Frequently asked questions
        </h2>
        <Link className={`${textLink} mt-3`} to="/forgot-password">
          Reset your password
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="divide-border border-border divide-y border-y">
        {questions.map(([question, answer], index) => {
          const open = expanded === index;
          return (
            <div key={question}>
              <h3>
                <button
                  type="button"
                  aria-controls={`answer-${index}`}
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : index)}
                  className="hover:text-primary flex w-full items-center justify-between gap-4 rounded-sm py-4 text-left text-sm leading-6 font-semibold sm:py-5 sm:text-base"
                >
                  {question}
                  <ChevronDown
                    aria-hidden="true"
                    size={19}
                    className={`text-primary shrink-0 motion-safe:transition-transform ${open ? "rotate-180" : ""}`}
                  />
                </button>
              </h3>
              <p
                id={`answer-${index}`}
                hidden={!open}
                className="text-muted-foreground max-w-[70ch] pb-5 text-sm leading-6 sm:pr-8 sm:text-base sm:leading-7"
              >
                {answer}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function LandingPage() {
  const { hash } = useLocation();
  // Direct links from other routes may arrive before this lazy page is mounted.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <>
      <LandingHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="scroll-mt-18 outline-none"
      >
        <LandingHero />
        <PlatformOverview />
        <ConnectedWorkflow />
        <HowItWorks />
        <GettingStarted />
        <ProgressShowcase />
        <LandingFaq />
        <section
          id="get-started"
          className="landing-final-cta border-border bg-muted/25 scroll-mt-20 border-t"
        >
          <div
            className={`${layout} flex flex-wrap items-center justify-between gap-5 py-12 sm:py-16`}
          >
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Make learning progress easier to see.
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to="/get-started">
                  Get started
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/sign-in">Sign in</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-border border-t">
        <div
          className={`${layout} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8`}
        >
          <BrandLink />
          <nav
            aria-label="Footer navigation"
            className="text-muted-foreground flex flex-wrap gap-x-5 text-sm"
          >
            {navigation.map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="hover:text-primary inline-flex min-h-10 items-center rounded-sm"
              >
                {label}
              </a>
            ))}
          </nav>
          <a href="#main-content" className={textLink}>
            Back to top
            <ArrowUp size={16} aria-hidden="true" />
          </a>
          <p className="border-border text-muted-foreground w-full border-t pt-5 text-sm">
            © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
        </div>
      </footer>
    </>
  );
}
