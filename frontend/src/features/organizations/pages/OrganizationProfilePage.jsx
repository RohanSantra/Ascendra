import { Link } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  FileCheck2,
  GraduationCap,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Target,
  UserCheck,
  UserRoundCheck,
  Users
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/**
 * Organization administrator workspace shortcuts.
 * Visibility is controlled by the current organization membership role.
 */
const QUICK_LINKS = [
  {
    label: "Organization members",
    description: "Review organization members",
    href: "/workspace/members",
    icon: Users
  },
  {
    label: "Trainer approvals",
    description: "Review trainer eligibility",
    href: "/workspace/trainer-approvals",
    icon: UserCheck
  },
  {
    label: "Competencies",
    description: "Manage competency framework",
    href: "/workspace/competencies",
    icon: Target
  },
  {
    label: "Evidence verification",
    description: "Review submitted evidence",
    href: "/workspace/evidence-verification",
    icon: FileCheck2
  },
  {
    label: "Training requirements",
    description: "Manage training demand",
    href: "/workspace/training-requirements",
    icon: ClipboardList
  },
  {
    label: "Trainer matching",
    description: "Run explainable matching",
    href: "/workspace/matching",
    icon: Target
  },
  {
    label: "Assignments",
    description: "Monitor trainer assignments",
    href: "/workspace/assignments",
    icon: UserRoundCheck
  },
  {
    label: "Courses",
    description: "Manage learning programmes",
    href: "/workspace/courses",
    icon: BookOpen
  },
  {
    label: "Enrollments",
    description: "Monitor learner enrollment",
    href: "/workspace/enrollments",
    icon: GraduationCap
  },
  {
    label: "Assessments",
    description: "Manage assessments",
    href: "/workspace/assessments",
    icon: ClipboardCheck
  },
  {
    label: "Feedback",
    description: "Review submitted feedback",
    href: "/workspace/feedback",
    icon: MessageSquare
  },
  {
    label: "Announcements",
    description: "Publish organization updates",
    href: "/workspace/announcements",
    icon: MessageSquare
  }
];

const MEMBER_QUICK_LINKS = [
  {
    label: "My journey",
    description: "View your organization memberships and their status",
    href: "/workspace/journey",
    icon: Users
  }
];

const TRAINER_QUICK_LINKS = [
  ...MEMBER_QUICK_LINKS,
  {
    label: "My assignments",
    description: "Review your assigned training work",
    href: "/workspace/my-assignments",
    icon: UserRoundCheck
  },
  {
    label: "My courses",
    description: "Manage the courses you deliver",
    href: "/workspace/courses",
    icon: BookOpen
  },
  {
    label: "Trainer profile",
    description: "Review your organisation trainer profile",
    href: "/workspace/trainer-profiles",
    icon: UserCheck
  },
  {
    label: "Calendar",
    description: "View sessions and manage your course events",
    href: "/workspace/calendar",
    icon: CalendarDays
  },
  {
    label: "Course feedback",
    description: "Read feedback for your training courses",
    href: "/workspace/feedback",
    icon: MessageSquare
  }
];

const LEARNER_QUICK_LINKS = [
  ...MEMBER_QUICK_LINKS,
  {
    label: "Learning overview",
    description: "See your learning priorities and upcoming dates",
    href: "/workspace/learning-console",
    icon: GraduationCap
  },
  {
    label: "My learning",
    description: "Open your enrolled courses and lessons",
    href: "/workspace/my-learning",
    icon: BookOpen
  },
  {
    label: "My learning progress",
    description: "Review course completion and learning activity",
    href: "/workspace/learning-progress",
    icon: Clock3
  },
  {
    label: "Calendar",
    description: "View your training sessions and deadlines",
    href: "/workspace/calendar",
    icon: CalendarDays
  },
  {
    label: "My feedback",
    description: "View and edit your course reviews",
    href: "/workspace/feedback",
    icon: MessageSquare
  }
];

/**
 * Converts organization lifecycle states into supported badge tones.
 */
function getOrganizationStatusTone(status) {
  switch (status) {
    case "active":
      return "success";
    case "pending":
    case "suspended":
      return "warning";
    default:
      return "neutral";
  }
}

/**
 * Formats backend-provided dates without assuming a date is always present.
 */
function formatDate(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "long"
  }).format(date);
}

/**
 * Converts backend enum values into readable labels.
 */
function formatLabel(value) {
  if (!value) return "Not available";

  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Creates a short organization monogram from its name.
 */
function getOrganizationInitials(name) {
  if (!name) return "OR";

  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
}

/**
 * Shared section heading for the organization profile.
 */
function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        {eyebrow && (
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            {eyebrow}
          </p>
        )}

        <h2 className="text-foreground text-lg font-semibold tracking-tight">
          {title}
        </h2>

        {description && (
          <p className="text-muted-foreground max-w-2xl text-sm leading-6">
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

/**
 * Compact summary item used in the organization overview strip.
 */
function OverviewItem({ icon: Icon, label, value, detail }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
        <Icon className="size-4" aria-hidden="true" />
      </span>

      <div className="min-w-0">
        <p className="text-muted-foreground text-xs font-medium">{label}</p>
        <p className="text-foreground mt-1 truncate text-sm font-semibold">
          {value}
        </p>
        {detail && (
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            {detail}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Displays one organization information field.
 * Optional values are omitted by the parent.
 */
function OrganizationDetail({ icon: Icon, label, value, href }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <dt className="text-muted-foreground text-xs font-medium">{label}</dt>

        <dd className="text-foreground mt-1 text-sm font-medium break-words">
          {href ? (
            <a
              href={href}
              className="text-primary focus-visible:outline-ring underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {value}
            </a>
          ) : (
            value
          )}
        </dd>
      </div>
    </div>
  );
}

/**
 * Dashboard-style workspace navigation card.
 */
function QuickLinkCard({ item }) {
  const Icon = item.icon;

  return (
    <Link
      to={item.href}
      className="group bg-card border-border hover:border-primary/40 hover:bg-accent/30 focus-visible:outline-ring flex min-h-28 min-w-0 items-start gap-3 rounded-xl border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span className="bg-muted/70 text-primary group-hover:bg-primary/10 flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors">
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="text-foreground block text-sm font-semibold">
          {item.label}
        </span>

        <span className="text-muted-foreground mt-1.5 block text-xs leading-5">
          {item.description}
        </span>
      </span>

      <ArrowRight
        className="text-muted-foreground group-hover:text-primary mt-1 size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

/**
 * Empty state shown when no current organization membership is available.
 */
function EmptyOrganizationState() {
  return (
    <Card className="flex flex-col items-center px-5 py-14 text-center">
      <span className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl">
        <Building2 className="size-6" aria-hidden="true" />
      </span>

      <h2 className="mt-5 text-base font-semibold">No organization selected</h2>

      <p className="text-muted-foreground mt-2 max-w-md text-sm leading-6">
        Select an organization with an approved membership to view its profile,
        your membership information and available workspace resources.
      </p>

      <Button asChild className="mt-6">
        <Link to="/workspace/apply?path=individual">
          Explore organizations
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </Button>
    </Card>
  );
}

/**
 * Organization profile page.
 *
 * Presents organization identity, organization-provided details, the current
 * user's membership and role-appropriate workspace navigation.
 *
 * Organization and membership data are read from the current membership
 * query. This page does not grant permissions or change membership state.
 */
export function OrganizationProfilePage() {
  const access = useCurrentOrganizationMembership();

  const organization = access.membership?.organization;
  const membership = access.membership;

  const createdDate = formatDate(organization?.createdAt);
  const statusChangedDate = formatDate(organization?.statusChangedAt);

  const contactEmail = organization?.contactEmail;
  const contactPhone = organization?.contactPhone;
  const address = organization?.address;

  const isAdmin = access.role === "admin";
  const quickLinks = isAdmin
    ? QUICK_LINKS
    : access.role === "trainer"
      ? TRAINER_QUICK_LINKS
      : access.role === "trainee"
        ? LEARNER_QUICK_LINKS
        : MEMBER_QUICK_LINKS;

  return (
    <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-8">
      <PageHeader
        eyebrow="Organization"
        title="Organization profile"
        description="Your organization's identity, membership and workspace at a glance."
      />

      <QueryState
        query={access}
        label="Loading organization profile…"
        variant="organizationProfile"
      >
        {organization && membership ? (
          <>
            {/* Organization hero */}
            <Card className="relative overflow-hidden p-0">
              <div className="from-primary/10 via-primary/5 pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 bg-gradient-to-l to-transparent lg:block" />

              <div className="relative flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                  <div className="bg-primary/10 text-primary border-primary/15 flex size-16 shrink-0 items-center justify-center rounded-2xl border text-xl font-bold tracking-tight sm:size-20 sm:text-2xl">
                    {getOrganizationInitials(organization.name)}
                  </div>

                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge
                        tone={getOrganizationStatusTone(organization.status)}
                      >
                        <span className="mr-1.5 size-1.5 rounded-full bg-current" />
                        {formatLabel(organization.status)}
                      </Badge>

                      <Badge tone="success">
                        <CheckCircle2
                          className="mr-1 size-3"
                          aria-hidden="true"
                        />
                        Approved membership
                      </Badge>
                    </div>

                    <h2 className="text-foreground text-xl font-semibold tracking-tight break-words sm:text-2xl lg:text-3xl">
                      {organization.name}
                    </h2>

                    {organization.slug && (
                      <p className="text-muted-foreground mt-1.5 text-sm break-all">
                        @{organization.slug}
                      </p>
                    )}
                  </div>
                </div>

                <div className="border-border bg-background/80 flex min-w-0 items-center gap-3 rounded-xl border p-4 sm:max-w-xs lg:min-w-56">
                  <span className="bg-muted text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                    <ShieldCheck className="size-5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs font-medium">
                      Your organization role
                    </p>
                    <p className="text-foreground mt-1 truncate text-base font-semibold">
                      {formatLabel(access.role)}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Current membership
                    </p>
                  </div>
                </div>
              </div>

              {organization.description && (
                <div className="border-border bg-muted/20 border-t px-5 py-4 sm:px-7">
                  <p className="text-muted-foreground max-w-4xl text-sm leading-6">
                    {organization.description}
                  </p>
                </div>
              )}
            </Card>

            {/* Organization overview */}
            <section className="border-border bg-card grid overflow-hidden rounded-xl border sm:grid-cols-2 xl:grid-cols-4">
              <div className="p-4 sm:p-5">
                <OverviewItem
                  icon={Building2}
                  label="Organization"
                  value={formatLabel(organization.status)}
                  detail="Organization status"
                />
              </div>

              <div className="border-border border-t p-4 sm:border-l sm:p-5 sm:pt-4 xl:border-t-0">
                <OverviewItem
                  icon={ShieldCheck}
                  label="Membership"
                  value={formatLabel(membership.status)}
                  detail="Your membership status"
                />
              </div>

              <div className="border-border border-t p-4 sm:border-l sm:p-5 xl:border-t-0">
                <OverviewItem
                  icon={Users}
                  label="Access level"
                  value={formatLabel(access.role)}
                  detail="Assigned organization role"
                />
              </div>

              <div className="border-border border-t p-4 sm:border-l sm:p-5 xl:border-t-0">
                <OverviewItem
                  icon={CalendarDays}
                  label="Registered"
                  value={createdDate || "Not available"}
                  detail="Organization registration"
                />
              </div>
            </section>

            {/* Organization information */}
            <section className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.85fr)]">
              <Card className="min-w-0 space-y-5">
                <SectionHeading
                  eyebrow="Organization information"
                  title="About this organization"
                  description="Contact and registration details provided by the organization."
                />

                <dl className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
                  <OrganizationDetail
                    icon={Building2}
                    label="Organization name"
                    value={organization.name}
                  />

                  {organization.slug && (
                    <OrganizationDetail
                      icon={ShieldCheck}
                      label="Organization identifier"
                      value={organization.slug}
                    />
                  )}

                  {contactEmail && (
                    <OrganizationDetail
                      icon={Mail}
                      label="Contact email"
                      value={contactEmail}
                      href={`mailto:${contactEmail}`}
                    />
                  )}

                  {contactPhone && (
                    <OrganizationDetail
                      icon={Phone}
                      label="Contact phone"
                      value={contactPhone}
                      href={`tel:${contactPhone}`}
                    />
                  )}

                  {address && (
                    <OrganizationDetail
                      icon={MapPin}
                      label="Address"
                      value={address}
                    />
                  )}

                  {createdDate && (
                    <OrganizationDetail
                      icon={CalendarDays}
                      label="Registration date"
                      value={createdDate}
                    />
                  )}

                  {statusChangedDate && (
                    <OrganizationDetail
                      icon={Clock3}
                      label="Last status change"
                      value={statusChangedDate}
                    />
                  )}
                </dl>

                {!contactEmail && !contactPhone && !address && (
                  <div className="bg-muted/40 rounded-lg p-3.5">
                    <p className="text-muted-foreground text-xs leading-5">
                      Additional contact information has not been provided by
                      this organization.
                    </p>
                  </div>
                )}
              </Card>

              {/* Current membership and access information */}
              <Card className="min-w-0 space-y-5">
                <SectionHeading
                  eyebrow="Membership"
                  title="Your access"
                  description="Your current standing within this organization."
                />

                <div className="bg-muted/40 rounded-xl p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground text-xs font-medium">
                      Assigned role
                    </span>
                    <ShieldCheck
                      className="text-primary size-4"
                      aria-hidden="true"
                    />
                  </div>

                  <p className="text-foreground mt-2 text-2xl font-semibold tracking-tight">
                    {formatLabel(access.role)}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Organization membership role
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground text-sm">
                      Membership status
                    </span>
                    <Badge
                      tone={
                        membership.status === "active"
                          ? "success"
                          : membership.status === "pending"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {formatLabel(membership.status)}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground text-sm">
                      Organization status
                    </span>
                    <Badge
                      tone={getOrganizationStatusTone(organization.status)}
                    >
                      {formatLabel(organization.status)}
                    </Badge>
                  </div>
                </div>

                <div className="border-border border-t pt-4">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck
                      className="text-muted-foreground mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <p className="text-muted-foreground text-xs leading-5">
                      Your permissions are determined by your organization
                      membership and independently enforced by the backend.
                    </p>
                  </div>
                </div>

                <Button asChild variant="outline" className="w-full">
                  <Link to="/workspace/journey">
                    View my journey
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </Card>
            </section>

            {/* Workspace shortcuts */}
            <section className="space-y-5">
              <SectionHeading
                eyebrow="Workspace shortcuts"
                title="Quick access"
                description={
                  isAdmin
                    ? "Everything you need to manage your organization, people and learning activities."
                    : access.role === "trainer"
                      ? "Access your membership, assigned training, courses and feedback in this organisation."
                      : "Access your membership, enrolled courses, learning progress and upcoming training in this organisation."
                }
                action={
                  <Badge>
                    {quickLinks.length}{" "}
                    {isAdmin
                      ? "workspace areas"
                      : access.role === "trainer"
                        ? "trainer shortcuts"
                        : "learning shortcuts"}
                  </Badge>
                }
              />

              <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                {quickLinks.map((item) => (
                  <QuickLinkCard key={item.href} item={item} />
                ))}
              </div>
            </section>
          </>
        ) : (
          <EmptyOrganizationState />
        )}
      </QueryState>
    </div>
  );
}
