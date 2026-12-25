import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { Skeleton } from "@/components/ui/Skeleton.jsx";
import {
  CheckCircle2,
  CircleAlert,
  CircleMinus,
  Clock3,
  RefreshCw,
  XCircle
} from "@/components/ui/icons.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { useMembershipOverview } from "@/features/memberships/hooks/useMembershipOverview.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { writeOnboardingProgress } from "@/features/onboarding/utils/onboardingProgress.js";

/**
 * Maps membership and organization lifecycle states to consistent badge tones.
 */
const getStatusTone = (status) =>
  ["approved", "active"].includes(status)
    ? "success"
    : status === "pending"
      ? "warning"
      : ["rejected", "suspended", "deactivated"].includes(status)
        ? "danger"
        : "neutral";

/** Keeps lifecycle meaning readable without relying on badge color alone. */
function MembershipStatusBadge({ status }) {
  const presentation = {
    approved: { Icon: CheckCircle2 },
    active: { Icon: CheckCircle2 },
    pending: { Icon: Clock3 },
    rejected: { Icon: XCircle },
    suspended: { Icon: CircleAlert },
    deactivated: { Icon: CircleAlert },
    ended: { Icon: CircleMinus }
  }[status] ?? { Icon: CircleAlert };
  const { Icon } = presentation;

  return (
    <Badge
      tone={getStatusTone(status)}
      className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <Icon size={13} aria-hidden="true" />
      {status ?? "Not available"}
    </Badge>
  );
}

/**
 * Formats dates consistently while safely handling missing or invalid values.
 */
const formatDate = (value) =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium"
      }).format(new Date(value))
    : "Not available";

function TrainerEligibilitySkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading trainer eligibility"
      className="flex min-h-10 items-center gap-2"
    >
      <span className="sr-only">Loading trainer eligibility</span>
      <Skeleton className="size-7 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-1.5" aria-hidden="true">
        <Skeleton className="h-3 w-32 max-w-full" />
        <Skeleton className="h-2.5 w-48 max-w-full" />
      </div>
      <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
    </div>
  );
}

function MembershipOverviewSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading your organization memberships"
      className="space-y-5"
    >
      <span className="sr-only">Loading your organization memberships</span>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-7 w-1/3" />
          </div>
        ))}
      </div>
      <div className="space-y-3" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Skeleton className="size-11 shrink-0 rounded-xl" />
              <div className="min-w-0 space-y-2">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3 w-32 max-w-full" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-8 w-20 rounded-full" />
              <Skeleton className="h-8 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Displays trainer eligibility independently from organization membership.
 *
 * Workspace access and trainer eligibility are separate decisions. A trainer
 * must not be presented as eligible merely because their membership is approved.
 */
function TrainerStatus({ entry }) {
  if (entry.membership.role !== "trainer") return null;

  if (!entry.canEnterWorkspace) {
    return (
      <p className="text-muted-foreground text-sm">
        Trainer eligibility becomes available after membership approval in an
        active organization.
      </p>
    );
  }

  if (entry.kind === "trainer-status-loading") {
    return <TrainerEligibilitySkeleton />;
  }

  if (entry.kind === "trainer-status-error") {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-destructive text-sm">
          Trainer eligibility could not be loaded for this organization.
        </p>

        <Button
          size="sm"
          variant="outline"
          disabled={entry.trainerQuery?.isFetching}
          onClick={() => entry.trainerQuery?.refetch()}
        >
          {entry.trainerQuery?.isFetching
            ? "Retrying…"
            : "Retry trainer status"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground text-sm">
          Trainer eligibility
        </span>

        <MembershipStatusBadge status={entry.trainerStatus} />
      </div>

      {entry.trainerProfile?.approval?.rejectionReason && (
        <p className="text-muted-foreground text-sm">
          {entry.trainerProfile.approval.rejectionReason}
        </p>
      )}
    </div>
  );
}

/**
 * Renders one organization's membership record.
 *
 * Each row keeps its own membership, organization, and trainer-review state.
 * Actions are scoped to the specific membership rather than a global account role.
 */
function MembershipRow({ entry, onEnterWorkspace, layout = "list" }) {
  const { membership, organization } = entry;

  return (
    <section
      role="region"
      aria-label={organization?.name ?? "Unavailable organization"}
      className={
        layout === "grid"
          ? "border-border bg-card h-full space-y-4 rounded-xl border p-4 sm:p-5"
          : "space-y-4 py-5 first:pt-0 last:pb-0"
      }
    >
      {/* Organization identity and membership status */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-semibold">
            {organization?.name ?? "Organization unavailable"}
          </h2>

          <p className="text-muted-foreground text-sm capitalize">
            {membership.role === "admin"
              ? "Organization administrator / applicant"
              : membership.role}
          </p>
        </div>

        <MembershipStatusBadge status={entry.membershipStatus} />
      </div>

      {/* Membership and organization metadata */}
      <dl className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <dt className="text-muted-foreground text-xs">Organization status</dt>
          <dd>
            <MembershipStatusBadge status={entry.organizationStatus} />
          </dd>
        </div>

        <div className="space-y-1">
          <dt className="text-muted-foreground text-xs">Requested on</dt>
          <dd className="text-sm">{formatDate(membership.requestedAt)}</dd>
        </div>

        <div className="space-y-1">
          <dt className="text-muted-foreground text-xs">Membership role</dt>
          <dd className="text-sm capitalize">{membership.role}</dd>
        </div>
      </dl>

      {/* Organization and membership review information */}
      <div className="space-y-2">
        {membership.role === "admin" && organization?.status === "pending" && (
          <div className="space-y-2">
            <p className="text-muted-foreground text-sm">
              Your organization application is awaiting platform review.
            </p>
            <Link
              className="text-primary inline-flex min-h-10 items-center text-sm font-medium underline"
              to={`/workspace/organization-application?applicationId=${organization.id}`}
            >
              View application & upload documents
            </Link>
          </div>
        )}

        {membership.role === "admin" &&
          membership.status === "rejected" &&
          organization?.status === "rejected" && (
            <div className="space-y-2">
              <p className="text-muted-foreground text-sm">
                Your organization application was rejected. Review the decision
                and update its details before resubmitting.
              </p>
              <Link
                className="text-primary inline-flex min-h-10 items-center text-sm font-medium underline"
                to={`/workspace/organization-application?applicationId=${organization.id}`}
              >
                Review and resubmit application
              </Link>
            </div>
          )}

        {membership.status === "pending" && membership.role !== "admin" && (
          <p className="text-muted-foreground text-sm">
            Your membership request is awaiting this organization’s review.
          </p>
        )}

        {membership.rejectionReason && (
          <p className="text-muted-foreground text-sm">
            Membership decision: {membership.rejectionReason}
          </p>
        )}

        {!entry.canEnterWorkspace && membership.status === "approved" && (
          <p className="text-muted-foreground text-sm">
            Workspace access is unavailable while the organization is{" "}
            {entry.organizationStatus}.
          </p>
        )}

        {membership.endedAt && (
          <p className="text-muted-foreground text-sm">
            Membership ended on {formatDate(membership.endedAt)}.{" "}
            {membership.endReason || "Engagement concluded."} You may apply
            again through organization discovery.
          </p>
        )}
      </div>

      {/* Trainer approval is displayed separately from membership approval. */}
      <TrainerStatus entry={entry} />

      {/* Membership-specific navigation */}
      <div className="border-border flex flex-col gap-2 border-t pt-4 sm:flex-row sm:flex-wrap sm:items-center">
        {entry.canEnterWorkspace && (
          <Button size="sm" onClick={() => onEnterWorkspace(membership)}>
            Enter workspace
          </Button>
        )}

        {organization && (
          <Button asChild size="sm" variant="outline">
            <Link
              to={`/workspace/journey?organizationId=${encodeURIComponent(
                organization.id
              )}&path=${encodeURIComponent(entry.path)}`}
            >
              {membership.role === "trainer" && entry.canEnterWorkspace
                ? "Continue trainer setup"
                : "View journey"}
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

/**
 * Account-level membership overview.
 *
 * Shows all organization membership records without merging their independent
 * review states. Selecting a membership changes the active organization context.
 */
export function MyMembershipsPage() {
  const overview = useMembershipOverview();

  const userId = useAuthStore((state) => state.user?.id);
  const navigate = useNavigate();

  const selectMembership = useOrganizationStore(
    (state) => state.selectMembership
  );

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [viewMode, setViewMode] = useCollectionViewMode(
    "my-memberships",
    "list"
  );

  const entries = overview.entries.filter((entry) => {
    const organizationName = (entry.organization?.name ?? "").toLowerCase();

    return (
      (!status || entry.membershipStatus === status) &&
      (!role || entry.membership.role === role) &&
      organizationName.includes(search.trim().toLowerCase())
    );
  });

  const membershipStatuses = [
    "pending",
    "approved",
    "rejected",
    "suspended",
    "ended"
  ];

  const summaryStatuses = [
    "approved",
    "pending",
    "rejected",
    "suspended",
    "ended"
  ];

  const summaryStatusPresentation = {
    approved: {
      Icon: CheckCircle2,
      iconClassName: "bg-success-surface text-success"
    },
    pending: {
      Icon: Clock3,
      iconClassName: "bg-warning-surface text-warning"
    },
    rejected: {
      Icon: XCircle,
      iconClassName: "bg-destructive/10 text-destructive"
    },
    suspended: {
      Icon: CircleAlert,
      iconClassName: "bg-warning-surface text-warning"
    },
    ended: {
      Icon: CircleMinus,
      iconClassName: "bg-muted text-muted-foreground"
    }
  };

  const handleEnterWorkspace = (membership) => {
    if (selectMembership(membership)) {
      navigate("/workspace");
    }
  };

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="My memberships"
        description="Manage your organization applications and memberships. Each organization maintains its own membership and trainer eligibility decisions."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={overview.isRefreshing}
              onClick={() => overview.refresh()}
            >
              <RefreshCw
                size={15}
                className={overview.isRefreshing ? "animate-spin" : ""}
                aria-hidden="true"
              />
              {overview.isRefreshing ? "Refreshing…" : "Refresh statuses"}
            </Button>

            <Button asChild>
              <Link to="/workspace/organizations">Discover organizations</Link>
            </Button>

            <Button asChild variant="outline">
              <Link
                to="/workspace/journey?path=organization"
                onClick={() =>
                  writeOnboardingProgress(
                    {
                      path: "organization",
                      step: 1,
                      draft: {}
                    },
                    userId
                  )
                }
              >
                Apply for an organization
              </Link>
            </Button>
          </div>
        }
      />

      {overview.isPending ? (
        <Card>
          <MembershipOverviewSkeleton />
        </Card>
      ) : overview.isError ? (
        <Card className="space-y-3">
          <p role="alert" className="text-destructive text-sm">
            {overview.error?.message ?? "Unable to load your memberships."}
          </p>

          <Button onClick={() => overview.refetch()} variant="outline">
            Try again
          </Button>
        </Card>
      ) : (
        <>
          {/* Membership status summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {summaryStatuses.map((value) => {
              const count = overview.entries.filter(
                (entry) => entry.membershipStatus === value
              ).length;
              const { Icon, iconClassName } = summaryStatusPresentation[value];

              return (
                <Card
                  key={value}
                  className="hover:bg-muted/20 flex min-w-0 items-start justify-between gap-3 p-4 transition-colors sm:p-5"
                >
                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs font-medium capitalize">
                      {value} memberships
                    </p>
                    <p className="text-foreground mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                      {count}
                    </p>
                  </div>
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-xl ${iconClassName}`}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </span>
                </Card>
              );
            })}
          </div>

          <DataToolbar
            searchId="membership-search"
            searchLabel="Search organizations"
            searchPlaceholder="Search by organization name"
            searchValue={search}
            onSearchChange={setSearch}
            filters={
              <>
                <DataToolbarSelect
                  id="membership-status"
                  label="Membership status"
                  visibleLabel="Membership status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="">All statuses</option>
                  {membershipStatuses.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </DataToolbarSelect>

                <DataToolbarSelect
                  id="membership-role"
                  label="Organization role"
                  visibleLabel="Organization role"
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                >
                  <option value="">All roles</option>
                  {["admin", "trainer", "trainee"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </DataToolbarSelect>
              </>
            }
            resultCount={entries.length}
            totalCount={overview.entries.length}
            resultLabel="memberships"
            hasActiveFilters={Boolean(search || status || role)}
            onClearFilters={() => {
              setSearch("");
              setStatus("");
              setRole("");
            }}
            view={viewMode}
            onViewChange={setViewMode}
            viewLabel="Membership layout"
          />

          {/* Organization membership records */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Your organizations</h2>
              </div>
            </div>

            {entries.length > 0 ? (
              viewMode === "grid" ? (
                <div className="collection-grid grid">
                  {entries.map((entry) => (
                    <MembershipRow
                      key={entry.membership.id}
                      entry={entry}
                      onEnterWorkspace={handleEnterWorkspace}
                      layout="grid"
                    />
                  ))}
                </div>
              ) : (
                <DataTable
                  caption="Your organization memberships"
                  rows={entries}
                  getRowKey={(entry) => entry.membership.id}
                  columns={[
                    {
                      key: "organization",
                      label: "Organization",
                      rowHeader: true,
                      render: (entry) => (
                        <div className="min-w-0">
                          <p className="font-medium">
                            {entry.organization?.name ||
                              "Organization unavailable"}
                          </p>
                          <p className="text-muted-foreground mt-1 text-xs capitalize">
                            {entry.membership.role === "admin"
                              ? "Organization administrator"
                              : entry.membership.role}
                          </p>
                        </div>
                      )
                    },
                    {
                      key: "membershipStatus",
                      label: "Membership",
                      render: (entry) => (
                        <MembershipStatusBadge
                          status={entry.membershipStatus}
                        />
                      )
                    },
                    {
                      key: "organizationStatus",
                      label: "Organization status",
                      render: (entry) => (
                        <MembershipStatusBadge
                          status={entry.organizationStatus}
                        />
                      )
                    },
                    {
                      key: "requestedAt",
                      label: "Requested",
                      render: (entry) =>
                        formatDate(entry.membership.requestedAt)
                    },
                    {
                      key: "trainerStatus",
                      label: "Trainer eligibility",
                      render: (entry) =>
                        entry.membership.role === "trainer" ? (
                          <MembershipStatusBadge
                            status={entry.trainerStatus || "Not started"}
                          />
                        ) : (
                          <span className="text-muted-foreground text-xs">
                            —
                          </span>
                        )
                    },
                    {
                      key: "actions",
                      label: "Actions",
                      width: "17rem",
                      render: (entry) => (
                        <div className="flex items-center gap-2">
                          {entry.canEnterWorkspace ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                handleEnterWorkspace(entry.membership)
                              }
                            >
                              Enter
                            </Button>
                          ) : null}
                          {entry.organization ? (
                            <Button asChild size="sm" variant="outline">
                              <Link
                                to={`/workspace/journey?organizationId=${encodeURIComponent(
                                  entry.organization.id
                                )}&path=${encodeURIComponent(entry.path)}`}
                              >
                                Journey
                              </Link>
                            </Button>
                          ) : null}
                          {entry.membership.role === "admin" &&
                          entry.organization?.status === "pending" ? (
                            <Button asChild size="sm" variant="outline">
                              <Link
                                to={`/workspace/organization-application?applicationId=${entry.organization.id}`}
                              >
                                Application
                              </Link>
                            </Button>
                          ) : null}
                          {entry.membership.role === "admin" &&
                          entry.membership.status === "rejected" &&
                          entry.organization?.status === "rejected" ? (
                            <Button asChild size="sm" variant="outline">
                              <Link
                                to={`/workspace/organization-application?applicationId=${entry.organization.id}`}
                              >
                                Review application
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      )
                    }
                  ]}
                />
              )
            ) : (
              <EmptyState
                title={
                  overview.entries.length
                    ? "No memberships match these filters"
                    : "No organization memberships yet"
                }
                description={
                  overview.entries.length
                    ? "Try changing your search or filters to find a membership."
                    : "Discover an organization to request membership, or start an organization application."
                }
              />
            )}
          </section>
        </>
      )}
    </section>
  );
}
