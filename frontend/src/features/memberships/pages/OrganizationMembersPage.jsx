import { Link } from "react-router";
import { useDeferredValue, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  History,
  Mail,
  RefreshCw,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { useOrganizationMembers } from "@/features/memberships/hooks/useMyMemberships.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
const PAGE_SIZE = 20;
/**
 * Membership status options supported by the organization member directory.
 * These values are passed directly to the backend query.
 */
const STATUS_OPTIONS = [
  { value: "approved", label: "Active members" },
  { value: "suspended", label: "Suspended members" },
  { value: "ended", label: "Ended memberships" },
  { value: "pending", label: "Pending requests" },
  { value: "rejected", label: "Rejected requests" }
];
/**
 * Organization membership roles supported by the backend.
 */
const ROLE_OPTIONS = [
  { value: "admin", label: "Administrator" },
  { value: "trainer", label: "Trainer" },
  { value: "trainee", label: "Trainee" }
];
/**
 * Formats a membership date using the user's locale.
 *
 * @param {string | Date | null | undefined} value
 * @returns {string}
 */
function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium"
  }).format(date);
}
/**
 * Generates readable initials for a member avatar.
 *
 * @param {object | undefined} user
 * @returns {string}
 */
function getInitials(user) {
  const initials = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("");
  return initials || "U";
}
/**
 * Converts membership roles into readable labels.
 *
 * @param {string | undefined} role
 * @returns {string}
 */
function formatRole(role) {
  return (
    {
      admin: "Administrator",
      trainer: "Trainer",
      trainee: "Trainee"
    }[role] ??
    role ??
    "Unknown role"
  );
}
/**
 * Converts membership statuses into readable labels.
 *
 * @param {string | undefined} status
 * @returns {string}
 */
function formatStatus(status) {
  return (
    {
      approved: "Active",
      suspended: "Suspended",
      ended: "Ended",
      pending: "Pending",
      rejected: "Rejected"
    }[status] ??
    status ??
    "Status unavailable"
  );
}

/** Presents lifecycle status with both a readable label and visual cue. */
function MembershipStatusBadge({ status }) {
  const presentation = {
    approved: { tone: "success", Icon: CheckCircle2 },
    pending: { tone: "warning", Icon: Clock3 },
    suspended: { tone: "danger", Icon: CircleAlert },
    ended: { tone: "neutral", Icon: XCircle },
    rejected: { tone: "danger", Icon: XCircle }
  }[status] ?? { tone: "neutral", Icon: CircleAlert };
  const { Icon } = presentation;

  return (
    <Badge
      tone={presentation.tone}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon size={13} aria-hidden="true" />
      {formatStatus(status)}
    </Badge>
  );
}
/**
 * Displays an organization member as a compact, scannable directory card.
 *
 * @param {object} props
 * @param {object} props.member
 */
function OrganizationMemberCard({ member }) {
  const user = member.user;
  const memberName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ");
  const joinedDate = formatDate(member.joinedAt ?? member.createdAt);

  return (
    <article className="border-border bg-card hover:border-primary/25 flex h-full min-w-0 flex-col rounded-2xl border p-[var(--surface-padding)] shadow-sm transition-[border-color,box-shadow] hover:shadow-md">
      <div className="mb-5 flex min-w-0 items-start gap-3.5">
        <div
          className="border-primary/15 bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-full border text-sm font-semibold"
          aria-hidden="true"
        >
          {getInitials(user)}
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="text-foreground text-base font-semibold">
            {memberName || "Name unavailable"}
          </h3>
          <p className="text-muted-foreground mt-1.5 flex min-w-0 items-center gap-2 text-sm">
            <Mail size={14} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {user?.email ?? "Email unavailable"}
            </span>
          </p>
          {user?.phone ? (
            <p className="text-muted-foreground mt-1 pl-[1.375rem] text-xs">
              {user.phone}
            </p>
          ) : null}
        </div>
      </div>

      <div className="border-border mt-auto grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-3 gap-y-4 border-t pt-4">
        <div className="min-w-0 space-y-1.5">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Organization role
          </p>
          <Badge tone="neutral">{formatRole(member.role)}</Badge>
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Membership status
          </p>
          <MembershipStatusBadge status={member.status} />
        </div>
        <div className="text-muted-foreground col-span-full flex flex-wrap items-center gap-2 text-xs">
          <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
          <span>Joined</span>
          <span className="text-foreground font-medium">{joinedDate}</span>
        </div>
      </div>

      {user?.id ? (
        <Link
          to={`/workspace/members/${user.id}`}
          className="border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 mt-5 flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-semibold transition-colors"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <History size={16} className="shrink-0" aria-hidden="true" />
            <span className="truncate">View member history</span>
          </span>
          <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
        </Link>
      ) : (
        <span className="text-muted-foreground mt-5 text-xs">
          Profile unavailable
        </span>
      )}
    </article>
  );
}
/**
 * Loading placeholders follow the selected directory layout.
 */
function OrganizationMembersSkeleton({ viewMode = "list" }) {
  if (viewMode === "grid") {
    return (
      <div className="collection-grid grid">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="space-y-5 p-5">
            <div className="flex items-center gap-3.5">
              <div className="bg-muted size-11 shrink-0 animate-pulse rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="bg-muted h-4 w-36 max-w-full animate-pulse rounded" />
                <div className="bg-muted h-3 w-48 max-w-full animate-pulse rounded" />
              </div>
            </div>
            <div className="border-border grid grid-cols-2 gap-3 border-t pt-4">
              <div className="bg-muted h-10 animate-pulse rounded-lg" />
              <div className="bg-muted h-10 animate-pulse rounded-lg" />
              <div className="bg-muted col-span-2 h-4 w-40 max-w-full animate-pulse rounded" />
            </div>
            <div className="bg-muted/60 h-11 animate-pulse rounded-lg" />
          </Card>
        ))}
      </div>
    );
  }

  return (
    <Card className="overflow-hidden p-0">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="border-border space-y-5 border-b px-5 py-5 last:border-0 sm:px-6"
        >
          <div className="flex items-center gap-3.5">
            <div className="bg-muted size-11 shrink-0 animate-pulse rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="bg-muted h-4 w-36 animate-pulse rounded" />
              <div className="bg-muted h-3 w-48 max-w-full animate-pulse rounded" />
            </div>
          </div>
          <div className="border-border flex flex-wrap gap-3 border-t pt-4 sm:ml-14">
            <div className="bg-muted h-6 w-28 animate-pulse rounded-full" />
            <div className="bg-muted h-6 w-20 animate-pulse rounded-full" />
            <div className="bg-muted h-4 w-32 animate-pulse rounded" />
          </div>
        </div>
      ))}
    </Card>
  );
}
/**
 * Organization member directory.
 *
 * Search, membership status, and role filters are handled by the backend.
 * Pagination remains server-controlled to avoid loading the entire
 * organization membership history into the browser.
 */
export function OrganizationMembersPage() {
  const { organizationId } = useCurrentOrganizationMembership();
  const [search, setSearch] = useState("");
  const searchTerm = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useCollectionViewMode(
    "organization-members",
    window.matchMedia?.("(max-width: 639px)").matches ? "grid" : "list"
  );
  const [status, setStatus] = useState("approved");
  const [role, setRole] = useState("");
  const query = useOrganizationMembers({
    organizationId,
    status,
    page,
    limit: PAGE_SIZE,
    search: searchTerm,
    ...(role ? { role } : {})
  });
  const members = query.data?.items ?? [];
  const pagination = query.data?.pagination;
  const totalMembers = pagination?.total ?? members.length;
  const hasActiveFilters = Boolean(
    search.trim() || role || status !== "approved"
  );
  /**
   * Clears all directory filters and returns to the first page.
   */
  function handleClearFilters() {
    setSearch("");
    setRole("");
    setStatus("approved");
    setPage(1);
  }
  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      {/* Page introduction and refresh action */}
      <PageHeader
        eyebrow="Organization administration"
        title="Organization members"
        description="Find members, check their roles and review their learning history."
        icon={Users}
        help={{
          title: "Find a member and review their history",
          content:
            "Search by name, email or phone, then narrow the results by membership status or role. Open a member profile for their learning progress, trainer activity and audit history. The directory is organization scoped and paginated."
        }}
        actions={
          organizationId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              <RefreshCw
                size={14}
                className={query.isFetching ? "animate-spin" : ""}
                aria-hidden="true"
              />
              {query.isFetching ? "Refreshing…" : "Refresh members"}
            </Button>
          ) : null
        }
      />
      {!organizationId ? (
        <Card className="p-6">
          <EmptyState
            title="Select an organization"
            description="Select an active organization to view its membership directory."
          />
        </Card>
      ) : (
        <>
          <DataToolbar
            defaultFiltersOpen={false}
            searchId="organization-member-search"
            searchLabel="Search organization members"
            searchPlaceholder="Name, email or phone number"
            searchValue={search}
            onSearchChange={(value) => {
              setSearch(value.slice(0, 100));
              setPage(1);
            }}
            filters={
              <>
                <DataToolbarSelect
                  id="organization-member-status"
                  label="Filter members by status"
                  visibleLabel="Membership status"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setPage(1);
                  }}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </DataToolbarSelect>
                <DataToolbarSelect
                  id="organization-member-role"
                  label="Filter members by role"
                  visibleLabel="Organization role"
                  value={role}
                  onChange={(event) => {
                    setRole(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All roles</option>
                  {ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </DataToolbarSelect>
              </>
            }
            resultCount={members.length}
            totalCount={totalMembers}
            resultLabel="members"
            isBusy={query.isFetching}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={handleClearFilters}
            view={viewMode}
            onViewChange={setViewMode}
            viewLabel="Member directory layout"
          />
          {/* Member directory */}
          <div className="min-w-0 space-y-3">
            {query.isPending ? (
              <OrganizationMembersSkeleton viewMode={viewMode} />
            ) : query.isError ? (
              <Card
                role="alert"
                className="border-destructive/30 space-y-4 border p-5"
              >
                <div>
                  <h3 className="text-foreground text-sm font-semibold">
                    Unable to load organization members
                  </h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {query.error?.message ??
                      "Something went wrong while retrieving the member directory."}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => query.refetch()}
                  disabled={query.isFetching}
                >
                  Try again
                </Button>
              </Card>
            ) : members.length === 0 ? (
              <Card className="px-5 py-10 sm:py-14">
                <EmptyState
                  title={
                    hasActiveFilters
                      ? "No matching members"
                      : "No members found"
                  }
                  description={
                    hasActiveFilters
                      ? "No membership records match the selected search and filters. Try adjusting your filters."
                      : "There are currently no membership records for the selected status."
                  }
                />
                {hasActiveFilters ? (
                  <div className="mt-4 flex justify-center">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearFilters}
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : null}
              </Card>
            ) : viewMode === "list" ? (
              <DataTable
                caption="Organization members"
                minWidth="65rem"
                rows={members}
                getRowKey={(member) => member.id}
                columns={[
                  {
                    key: "name",
                    width: "12rem",
                    label: "Member",
                    rowHeader: true,
                    render: (member) =>
                      [member.user?.firstName, member.user?.lastName]
                        .filter(Boolean)
                        .join(" ") || "Name unavailable"
                  },
                  {
                    key: "email",
                    width: "16rem",
                    label: "Contact",
                    render: (member) => (
                      <div className="min-w-0">
                        <p>{member.user?.email ?? "Email unavailable"}</p>
                        {member.user?.phone ? (
                          <p className="text-muted-foreground mt-1 text-xs">
                            {member.user.phone}
                          </p>
                        ) : null}
                      </div>
                    )
                  },
                  {
                    key: "role",
                    label: "Role",
                    render: (member) => formatRole(member.role)
                  },
                  {
                    key: "status",
                    label: "Status",
                    render: (member) => (
                      <MembershipStatusBadge status={member.status} />
                    )
                  },
                  {
                    key: "joinedAt",
                    width: "9rem",
                    label: "Joined",
                    render: (member) =>
                      formatDate(member.joinedAt ?? member.createdAt)
                  },
                  {
                    key: "actions",
                    width: "10rem",
                    actionMenu: false,
                    label: "Member history",
                    render: (member) =>
                      member.user?.id ? (
                        <Link
                          to={`/workspace/members/${member.user.id}`}
                          className="text-primary inline-flex min-h-9 items-center gap-1 font-medium hover:underline"
                        >
                          View full history
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          Unavailable
                        </span>
                      )
                  }
                ]}
              />
            ) : (
              <div className="collection-grid grid">
                {members.map((member) => (
                  <OrganizationMemberCard key={member.id} member={member} />
                ))}
              </div>
            )}
          </div>
          {/* Server-side pagination */}
          {!query.isPending && !query.isError && members.length > 0 ? (
            <Pagination
              {...pagination}
              page={page}
              busy={query.isFetching}
              onChange={setPage}
            />
          ) : null}
        </>
      )}
    </section>
  );
}
