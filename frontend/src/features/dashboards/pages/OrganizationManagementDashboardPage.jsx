import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { Link } from "react-router";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  Plus,
  Search,
  Settings2,
  Users,
  XCircle,
  ShieldCheck,
  CirclePause,
  History,
  RefreshCw
} from "@/components/ui/icons.jsx";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

const membershipStatus = {
  approved: {
    label: "Active",
    tone: "success",
    icon: CheckCircle2,
    description: "You are an approved member."
  },
  pending: {
    label: "Pending",
    tone: "warning",
    icon: Clock3,
    description: "Your membership request is awaiting review."
  },
  rejected: {
    label: "Rejected",
    tone: "danger",
    icon: XCircle,
    description: "Your membership request was rejected."
  },
  ended: {
    label: "Ended",
    tone: "neutral",
    icon: History,
    description: "This membership has ended."
  },
  suspended: {
    label: "Suspended",
    tone: "warning",
    icon: CirclePause,
    description: "Your membership is currently suspended."
  }
};

/**
 * Resolves the effective membership status.
 * An ended membership takes precedence over its previous approval status.
 */
function getMembershipStatus(item) {
  const statusKey = item.endedAt ? "ended" : item.status;

  return membershipStatus[statusKey] ?? membershipStatus.pending;
}

/**
 * Account-level organisation workspace.
 *
 * Provides an overview of the user's organisation memberships and
 * navigation to organisation discovery, applications, and administration.
 */
export function OrganizationManagementDashboardPage() {
  const membershipsQuery = useMyMemberships();
  const { membership, role } = useCurrentOrganizationMembership();

  const memberships = membershipsQuery.data ?? [];

  const isAdmin = role === "admin" && Boolean(membership);

  const activeMemberships = memberships.filter(
    (item) => item.status === "approved" && !item.endedAt
  );

  const pendingMemberships = memberships.filter(
    (item) => item.status === "pending"
  );

  const rejectedMemberships = memberships.filter(
    (item) => item.status === "rejected"
  );

  const isInitialLoading = membershipsQuery.isPending && !membershipsQuery.data;

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organisation workspace"
        title="Organisation hub"
        description="Manage your organisation memberships, discover learning communities, and access the organisations you administer."
        icon={Building2}
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link to="/workspace/organizations">
                <Search size={16} aria-hidden="true" />
                Discover organisations
              </Link>
            </Button>

            <Button asChild className="w-full sm:w-auto">
              <Link to="/workspace/organization-application">
                <Plus size={16} aria-hidden="true" />
                Create organisation
              </Link>
            </Button>
          </div>
        }
      />

      {/* Account membership overview */}
      <section className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Membership overview</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              A summary of your organisation membership history.
            </p>
          </div>

          <Link
            to="/workspace/memberships"
            className="text-primary inline-flex min-h-11 shrink-0 items-center gap-1 self-start text-sm font-medium hover:underline sm:self-auto"
          >
            View all
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MembershipMetric
            label="Total memberships"
            value={memberships.length}
            icon={Building2}
            loading={isInitialLoading}
            description="Across your organisation history"
          />

          <MembershipMetric
            label="Active memberships"
            value={activeMemberships.length}
            icon={CheckCircle2}
            loading={isInitialLoading}
            description="Approved and currently active"
          />

          <MembershipMetric
            label="Pending requests"
            value={pendingMemberships.length}
            icon={Clock3}
            loading={isInitialLoading}
            description="Awaiting organisation review"
          />

          <MembershipMetric
            label="Rejected requests"
            value={rejectedMemberships.length}
            icon={XCircle}
            loading={isInitialLoading}
            description="Membership requests declined"
          />
        </div>
      </section>

      {/* Membership query error */}
      {membershipsQuery.isError && (
        <div
          className="border-destructive/30 bg-destructive/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <RefreshCw
              size={18}
              className="text-destructive mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <RequestErrorNotice
              title="Could not load memberships"
              error={membershipsQuery.error}
              onRetry={membershipsQuery.refetch}
              retrying={membershipsQuery.isFetching}
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => membershipsQuery.refetch()}
            loading={membershipsQuery.isFetching}
            className="w-full sm:w-auto"
          >
            Try again
          </Button>
        </div>
      )}

      {/* Main dashboard content */}
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.85fr)]">
        <section className="min-w-0">
          <Card className="overflow-hidden p-0">
            <div className="border-border flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <Building2 size={19} aria-hidden="true" />
                </div>

                <div>
                  <h2 className="font-semibold">Your organisations</h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Your membership status and organisation access.
                  </p>
                </div>
              </div>

              <Button
                asChild
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
              >
                <Link to="/workspace/memberships">
                  Manage memberships
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {isInitialLoading ? (
              <MembershipListSkeleton />
            ) : memberships.length > 0 ? (
              <div className="divide-border divide-y">
                {memberships.map((item) => (
                  <MembershipRow key={item.id} membership={item} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center px-5 py-12 text-center">
                <div className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl">
                  <Building2 size={25} aria-hidden="true" />
                </div>

                <h3 className="mt-4 font-semibold">
                  No organisation memberships
                </h3>

                <p className="text-muted-foreground mt-2 max-w-sm text-sm leading-relaxed">
                  You have not joined an organisation yet. Discover an existing
                  organisation or create one to get started.
                </p>

                <div className="mt-5 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button asChild variant="outline">
                    <Link to="/workspace/organizations">
                      <Search size={15} aria-hidden="true" />
                      Discover organisations
                    </Link>
                  </Button>

                  <Button asChild>
                    <Link to="/workspace/organization-application">
                      <Plus size={15} aria-hidden="true" />
                      Create organisation
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </section>

        {/* Workspace actions */}
        <aside className="min-w-0 space-y-5">
          <Card className="space-y-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-lg">
                  <ShieldCheck size={18} aria-hidden="true" />
                </div>

                <h2 className="font-semibold">Workspace actions</h2>
              </div>

              <p className="text-muted-foreground mt-2 text-sm">
                Common organisation and membership tasks.
              </p>
            </div>

            <div className="divide-border divide-y">
              <WorkspaceAction
                to="/workspace/organizations"
                icon={Search}
                title="Discover organisations"
                description="Find organisations to join"
              />

              <WorkspaceAction
                to="/workspace/memberships"
                icon={Users}
                title="My memberships"
                description="Review your membership history"
              />

              <WorkspaceAction
                to="/workspace/organization-application"
                icon={Plus}
                title="Create an organisation"
                description="Submit a new organisation application"
              />

              {isAdmin && (
                <>
                  <WorkspaceAction
                    to="/workspace/membership-requests"
                    icon={Users}
                    title="Membership requests"
                    description="Review and process join requests"
                  />

                  <WorkspaceAction
                    to="/workspace/organization-settings"
                    icon={Settings2}
                    title="Organisation settings"
                    description="Configure your active organisation"
                  />
                </>
              )}
            </div>
          </Card>

          {/* Current organisation context */}
          {membership && (
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <Building2
                  size={17}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="font-semibold">Current workspace</h2>
              </div>

              <div className="border-border bg-muted/30 rounded-lg border p-3">
                <p className="text-sm font-semibold break-words">
                  {membership.organization?.name ?? "Selected organisation"}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">
                    {role ?? membership.role ?? "Member"}
                  </Badge>

                  <span className="text-muted-foreground text-xs">
                    Selected organisation context
                  </span>
                </div>
              </div>

              {isAdmin && (
                <Link
                  to="/workspace/organization-settings"
                  className="text-primary inline-flex items-center gap-1 text-sm font-medium hover:underline"
                >
                  Manage organisation
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

/**
 * Compact membership metric with a consistent icon and loading state.
 */
function MembershipMetric({ label, value, icon: Icon, loading, description }) {
  return (
    <Card className="min-w-0 space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm font-medium">{label}</p>

        <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Icon size={17} aria-hidden="true" />
        </div>
      </div>

      {loading ? (
        <div className="bg-muted h-9 w-16 animate-pulse rounded-md" />
      ) : (
        <p className="text-3xl font-semibold tabular-nums">{value}</p>
      )}

      <p className="text-muted-foreground text-xs leading-relaxed">
        {description}
      </p>
    </Card>
  );
}

/**
 * Displays a single organisation membership as a continuous list row.
 */
function MembershipRow({ membership }) {
  const status = getMembershipStatus(membership);
  const StatusIcon = status.icon;

  const organizationName = membership.organization?.name ?? "Organisation";

  return (
    <div className="flex min-w-0 flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="border-border bg-muted/40 text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg border">
          <Building2 size={18} aria-hidden="true" />
        </div>

        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold break-words">
            {organizationName}
          </p>

          <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="capitalize">{membership.role ?? "Member"}</span>

            <span aria-hidden="true">·</span>

            <span>{status.description}</span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
        <Badge tone={status.tone}>
          <StatusIcon size={12} aria-hidden="true" />
          {status.label}
        </Badge>
      </div>
    </div>
  );
}

/**
 * Reusable navigation row for organisation workspace actions.
 */
function WorkspaceAction({ to, icon: Icon, title, description }) {
  return (
    <Link
      to={to}
      className="group hover:bg-muted/50 focus-visible:ring-ring flex min-w-0 items-center gap-3 rounded-lg py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      <div className="bg-muted text-muted-foreground group-hover:text-primary flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors">
        <Icon size={17} aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>
      </div>

      <ArrowRight
        size={15}
        className="text-muted-foreground group-hover:text-foreground shrink-0 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

/**
 * Loading placeholder for the organisation membership list.
 */
function MembershipListSkeleton() {
  return (
    <div className="divide-border divide-y" aria-label="Loading memberships">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 px-5 py-4">
          <div className="bg-muted size-10 shrink-0 animate-pulse rounded-lg" />

          <div className="min-w-0 flex-1 space-y-2">
            <div className="bg-muted h-4 w-2/5 animate-pulse rounded" />
            <div className="bg-muted h-3 w-1/3 animate-pulse rounded" />
          </div>

          <div className="bg-muted h-6 w-16 animate-pulse rounded-full" />
        </div>
      ))}
    </div>
  );
}
