import { useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ShieldCheck,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";

import { ApplicationRequirementsDialog } from "@/features/users/components/ApplicationRequirementsDialog.jsx";
import { OrganizationLogo } from "@/features/organizations/components/OrganizationLogo.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { useProfessionalReadiness } from "@/features/users/hooks/useProfessionalReadiness.js";
import { useDiscoverableOrganizations } from "@/features/organizations/hooks/useOrganizationApplications.js";
import {
  useMyMemberships,
  useRequestOrganizationMembership
} from "@/features/memberships/hooks/useMyMemberships.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { cn } from "@/lib/utils/cn.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 12;

const ROLE_OPTIONS = [
  { value: "trainee", label: "Trainee" },
  { value: "trainer", label: "Trainer" }
];

/**
 * Returns a readable label for a membership status.
 *
 * @param {string} status
 * @returns {string}
 */
function getMembershipStatusLabel(status) {
  const labels = {
    pending: "Request pending",
    approved: "Membership active",
    rejected: "Request rejected",
    suspended: "Membership suspended"
  };

  return labels[status] ?? "Unknown status";
}

/**
 * Returns semantic theme classes for a membership status.
 *
 * @param {string} status
 * @returns {string}
 */
function getMembershipStatusClasses(status) {
  const classes = {
    pending: "border-secondary/30 bg-secondary/10 text-secondary",
    approved: "border-primary/30 bg-primary/10 text-primary",
    rejected: "border-destructive/30 bg-destructive/10 text-destructive",
    suspended: "border-border bg-muted text-muted-foreground"
  };

  return classes[status] ?? "border-border bg-muted text-muted-foreground";
}

/**
 * Normalizes pagination metadata returned by the discovery API.
 *
 * @param {object | undefined} pagination
 * @param {number} fallbackPage
 * @returns {{total: number, totalPages: number, currentPage: number}}
 */
function getPaginationValues(pagination, fallbackPage) {
  const total = Number(pagination?.total ?? 0);
  const limit = Math.max(1, Number(pagination?.limit ?? PAGE_SIZE));
  const totalPages = Number(
    pagination?.totalPages ?? Math.max(1, Math.ceil(total / limit))
  );

  return {
    total,
    totalPages: Math.max(1, totalPages),
    currentPage: Math.max(1, Number(pagination?.page ?? fallbackPage))
  };
}

/**
 * Displays membership status or the controls for requesting membership.
 *
 * The backend remains responsible for membership authorization,
 * duplicate prevention, approval and trainer eligibility.
 */
function MembershipAction({
  organization,
  membership,
  activeMembership,
  authenticated,
  membershipsPending,
  membershipsError,
  selectedRole,
  onRoleChange,
  onRequest,
  requestPending
}) {
  const roleSelectId = `membership-role-${organization.id}`;

  const hasActiveMembershipInAnotherOrganization =
    activeMembership && activeMembership.organization?.id !== organization.id;

  if (hasActiveMembershipInAnotherOrganization) {
    return (
      <div className="space-y-2">
        <span className="text-muted-foreground inline-flex items-center gap-2 text-xs font-medium">
          <ShieldCheck size={15} aria-hidden="true" />
          Active membership elsewhere
        </span>
        <p className="text-muted-foreground text-xs leading-5">
          You already belong to{" "}
          <span className="text-foreground font-medium">
            {activeMembership.organization?.name ?? "another organization"}
          </span>
          . Your current membership must be formally ended before joining
          another organization.
        </p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground text-xs leading-5">
          Sign in to request access to this organization.
        </p>
        <Link
          to="/sign-in"
          className={cn(
            "inline-flex min-h-10 w-full items-center justify-center rounded-md",
            "bg-primary text-primary-foreground px-4 py-2 text-sm font-medium",
            "hover:bg-primary/90 transition-colors",
            "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
          )}
        >
          Sign in to join
        </Link>
      </div>
    );
  }

  if (membershipsPending) {
    return (
      <div className="text-muted-foreground flex min-h-10 items-center gap-2 text-sm">
        <span
          className="border-muted-foreground/30 size-4 animate-spin rounded-full border-2 border-t-transparent"
          aria-hidden="true"
        />
        <span role="status">Checking membership...</span>
      </div>
    );
  }

  if (membershipsError) {
    return (
      <p className="text-destructive text-sm" role="alert">
        Membership status could not be loaded. Refresh the page to try again.
      </p>
    );
  }

  const hasCurrentMembership =
    membership &&
    !membership.endedAt &&
    ["pending", "approved", "suspended"].includes(membership.status);

  if (hasCurrentMembership) {
    const StatusIcon =
      membership.status === "pending"
        ? Clock3
        : membership.status === "approved"
          ? CheckCircle2
          : ShieldCheck;

    return (
      <div className="space-y-3">
        <span
          className={cn(
            "inline-flex min-h-8 items-center gap-2 rounded-full border px-3 py-1",
            "text-xs font-medium",
            getMembershipStatusClasses(membership.status)
          )}
        >
          <StatusIcon size={14} aria-hidden="true" />
          {getMembershipStatusLabel(membership.status)}
        </span>

        {membership.status === "pending" ? (
          <p className="text-muted-foreground text-xs leading-5">
            Your request is waiting for an organization administrator to review
            it.
          </p>
        ) : null}

        {membership.status === "suspended" ? (
          <p className="text-muted-foreground text-xs leading-5">
            Your access is currently suspended. Contact the organization
            administrator for assistance.
          </p>
        ) : null}

        {membership.status === "approved" ? (
          <p className="text-muted-foreground text-xs leading-5">
            You already have an approved membership in this organization.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {membership?.endedAt ? (
        <p className="text-muted-foreground text-xs leading-5">
          Your previous membership has ended. You can apply again.
        </p>
      ) : null}

      {membership?.status === "rejected" ? (
        <div className="space-y-1">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1",
              "text-xs font-medium",
              getMembershipStatusClasses("rejected")
            )}
          >
            <XCircle size={13} aria-hidden="true" />
            Request rejected
          </span>
          <p className="text-muted-foreground text-xs leading-5">
            You can submit a new membership request.
          </p>
        </div>
      ) : !membership?.endedAt ? (
        <p className="text-muted-foreground text-xs leading-5">
          Choose how you would like to participate in this organization.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label
            className="text-muted-foreground mb-1.5 block text-xs font-medium"
            htmlFor={roleSelectId}
          >
            Apply as
          </label>
          <select
            id={roleSelectId}
            value={selectedRole}
            onChange={(event) => onRoleChange(event.target.value)}
            disabled={requestPending}
            className={cn(
              "border-input bg-background min-h-10 w-full rounded-md border px-3 py-2",
              "text-foreground text-sm transition-colors outline-none",
              "focus-visible:ring-ring focus-visible:ring-2",
              "disabled:cursor-not-allowed disabled:opacity-50"
            )}
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onRequest}
          disabled={requestPending}
          className={cn(
            "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-md",
            "bg-primary text-primary-foreground px-4 py-2 text-sm font-medium",
            "hover:bg-primary/90 transition-colors",
            "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
            "disabled:pointer-events-none disabled:opacity-50"
          )}
        >
          {requestPending ? (
            <>
              <span
                className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                aria-hidden="true"
              />
              Submitting
            </>
          ) : membership?.status === "rejected" || membership?.endedAt ? (
            "Request again"
          ) : (
            "Request to join"
          )}
        </button>
      </div>

      {selectedRole === "trainer" ? (
        <p className="text-muted-foreground text-xs leading-5">
          Trainer access may require a separate eligibility review after your
          membership request.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Renders the organization identity shared by both directory layouts.
 */
function OrganizationIdentity({ organization, compact = false }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <OrganizationLogo
        logo={organization.logo}
        name={organization.name}
        sizeClassName={compact ? "size-10 rounded-lg" : "size-11 rounded-lg"}
      />

      <div className="min-w-0">
        <h2
          className={cn(
            "text-foreground truncate font-semibold",
            compact ? "text-sm" : "text-base"
          )}
          title={organization.name}
        >
          {organization.name}
        </h2>
        {organization.slug ? (
          <p className="text-muted-foreground mt-1 truncate text-xs">
            {organization.slug}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Organization discovery page.
 *
 * Supports grid and row layouts while preserving the paginated discovery API,
 * membership request flow and professional-document requirements.
 */
export function OrganizationDiscoveryPage() {
  const authStatus = useAuthStore((state) => state.status);
  const authenticated = authStatus === "authenticated";

  const documentsQuery = useProfessionalReadiness();

  const [requirementsOpen, setRequirementsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedRoles, setSelectedRoles] = useState({});
  const [viewMode, setViewMode] = useCollectionViewMode(
    "organization-discovery",
    "grid"
  );

  const deferredSearch = useDeferredValue(search.trim());

  const { data, isPending, isError, error, isFetching, refetch } =
    useDiscoverableOrganizations({
      page,
      limit: PAGE_SIZE,
      search: deferredSearch
    });

  const {
    data: memberships = [],
    isPending: membershipsPending,
    isError: membershipsError
  } = useMyMemberships({
    enabled: authenticated
  });

  const requestMembership = useRequestOrganizationMembership();

  const organizations = data?.organizations ?? [];
  const pagination = getPaginationValues(data?.pagination, page);

  const activeMembership = memberships.find(
    (item) =>
      item.status === "approved" &&
      !item.endedAt &&
      item.organization?.status === "active"
  );

  /**
   * Indexes memberships by organization ID to avoid repeatedly scanning
   * the membership collection while rendering directory entries.
   */
  const membershipsByOrganization = useMemo(() => {
    const membershipMap = new Map();

    for (const membership of memberships) {
      const organizationId = membership.organization?.id;

      if (organizationId) {
        membershipMap.set(organizationId, membership);
      }
    }

    return membershipMap;
  }, [memberships]);

  function handleSearchChange(value) {
    setSearch(value);
    setPage(1);
  }

  function handleRoleChange(organizationId, role) {
    setSelectedRoles((current) => ({
      ...current,
      [organizationId]: role
    }));
  }

  /**
   * Submits a membership request.
   * The backend creates the request in pending status.
   */
  async function handleMembershipRequest(organizationId) {
    if (
      activeMembership &&
      activeMembership.organization?.id !== organizationId
    ) {
      toast.error("You already have an active organization membership", {
        description:
          "Your current membership must be formally ended before joining another organization."
      });
      return;
    }

    if (!documentsQuery.ready) {
      setRequirementsOpen(true);
      return;
    }

    const role = selectedRoles[organizationId] ?? "trainee";

    try {
      await requestMembership.mutateAsync({
        orgId: organizationId,
        role
      });

      toast.success("Membership request submitted", {
        description:
          "Your request is now waiting for organization administrator approval."
      });
    } catch (requestError) {
      if (requestError?.code === "PROFESSIONAL_DOCUMENTS_REQUIRED") {
        void documentsQuery.refetch();
        setRequirementsOpen(true);
        return;
      }

      toast.error("Unable to submit membership request", {
        description: requestError?.message || "Please try again in a moment."
      });
    }
  }

  function clearSearch() {
    setSearch("");
    setPage(1);
  }

  function renderMembershipAction(organization) {
    const membership = membershipsByOrganization.get(organization.id);

    return (
      <MembershipAction
        organization={organization}
        membership={membership}
        activeMembership={activeMembership}
        authenticated={authenticated}
        membershipsPending={membershipsPending}
        membershipsError={membershipsError}
        selectedRole={selectedRoles[organization.id] ?? "trainee"}
        onRoleChange={(role) => handleRoleChange(organization.id, role)}
        onRequest={() => handleMembershipRequest(organization.id)}
        requestPending={requestMembership.isPending}
      />
    );
  }

  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <ApplicationRequirementsDialog
        open={requirementsOpen}
        onOpenChange={setRequirementsOpen}
        query={documentsQuery}
      />

      <PageHeader
        eyebrow="Organization directory"
        title="Discover organizations"
        description="Explore active organizations, find the right learning community, and request access to its workspace."
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
            {authenticated ? (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link to="/workspace/memberships">
                  <Users size={16} aria-hidden="true" />
                  My memberships
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link to="/sign-in">Sign in</Link>
              </Button>
            )}
            <Button asChild className="w-full sm:w-auto">
              <Link to="/workspace/organization-application">
                Apply to create an organization
              </Link>
            </Button>
          </div>
        }
        help={{
          title: "Joining an organization",
          content:
            "Choose an active organization, select whether you are applying as a trainee or trainer, and submit your request. Trainer requests may need an eligibility review before you can deliver courses."
        }}
      />

      <DataToolbar
        searchId="organization-search"
        searchLabel="Search organizations by name or slug"
        searchPlaceholder="Search organizations by name or slug..."
        searchValue={search}
        onSearchChange={handleSearchChange}
        resultCount={organizations.length}
        totalCount={pagination.total}
        resultLabel="active organizations"
        isBusy={isFetching}
        hasActiveFilters={Boolean(search.trim())}
        onClearFilters={clearSearch}
        view={viewMode}
        onViewChange={setViewMode}
        viewLabel="Organization display mode"
      />

      {isFetching && !isPending ? (
        <p className="text-muted-foreground text-xs" role="status">
          Updating organization results...
        </p>
      ) : null}

      {isPending ? (
        viewMode === "grid" ? (
          <div
            className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3"
            aria-label="Loading organizations"
            aria-busy="true"
            role="status"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="border-border bg-card animate-pulse rounded-xl border p-5"
              >
                <div className="flex items-center gap-3">
                  <div className="bg-muted size-10 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="bg-muted h-4 w-2/3 rounded" />
                    <div className="bg-muted h-3 w-1/3 rounded" />
                  </div>
                </div>
                <div className="mt-5 space-y-2">
                  <div className="bg-muted h-3 w-full rounded" />
                  <div className="bg-muted h-3 w-4/5 rounded" />
                </div>
                <div className="bg-muted mt-6 h-10 rounded-md" />
              </div>
            ))}
          </div>
        ) : (
          <TableSkeleton label="Loading organizations" rows={6} columns={3} />
        )
      ) : null}

      {isError ? (
        <div
          className="border-destructive/30 bg-destructive/5 rounded-xl border p-6 sm:p-8"
          role="alert"
        >
          <h2 className="text-foreground font-semibold">
            Unable to load organizations
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            {error?.message ||
              "An unexpected error occurred while retrieving organizations."}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(
              "bg-primary mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 py-2 sm:w-auto",
              "text-primary-foreground hover:bg-primary/90 text-sm font-medium transition-colors",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              "disabled:pointer-events-none disabled:opacity-50"
            )}
          >
            {isFetching ? "Retrying..." : "Try again"}
          </button>
        </div>
      ) : null}

      {!isPending && !isError && organizations.length === 0 ? (
        <div className="border-border bg-card rounded-xl border px-6 py-14 text-center">
          <span className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-xl">
            <Building2 size={23} aria-hidden="true" />
          </span>
          <h2 className="text-foreground mt-5 font-semibold">
            {deferredSearch
              ? "No matching organizations"
              : "No organizations available yet"}
          </h2>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
            {deferredSearch
              ? "We couldn't find an active organization matching that search. Try another name or search term."
              : "There are currently no active organizations available in the directory. You can check back later or apply to create one."}
          </p>
          {!deferredSearch && (
            <Link
              to="/workspace/organization-application"
              className="text-primary mt-4 inline-flex text-sm font-medium hover:underline"
            >
              Apply to create an organization
            </Link>
          )}
        </div>
      ) : null}

      {!isPending && !isError && organizations.length > 0 ? (
        <>
          {viewMode === "grid" ? (
            <div className="collection-grid grid">
              {organizations.map((organization) => (
                <article
                  key={organization.id}
                  className={cn(
                    "border-border bg-card flex min-w-0 flex-col rounded-xl border p-5",
                    "hover:border-primary/30 transition-colors"
                  )}
                >
                  <OrganizationIdentity organization={organization} />

                  <p className="text-muted-foreground mt-4 min-h-12 text-sm leading-6">
                    {organization.description ||
                      "This organization has not added a description yet."}
                  </p>

                  <div className="border-border mt-auto border-t pt-5">
                    {renderMembershipAction(organization)}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <DataTable
              caption="Available organizations"
              rows={organizations}
              getRowKey={(organization) => organization.id}
              rowHeader="organization"
              columns={[
                {
                  key: "organization",
                  label: "Organization",
                  rowHeader: true,
                  render: (organization) => (
                    <OrganizationIdentity organization={organization} compact />
                  )
                },
                {
                  key: "description",
                  label: "About",
                  width: "21rem",
                  render: (organization) => (
                    <p className="text-muted-foreground max-w-2xl text-sm leading-6">
                      {organization.description ||
                        "This organization has not added a description yet."}
                    </p>
                  )
                },
                {
                  key: "actions",
                  label: "Membership",
                  width: "22rem",
                  render: (organization) => renderMembershipAction(organization)
                }
              ]}
            />
          )}

          <nav
            aria-label="Organization directory pagination"
            className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-muted-foreground text-sm">
              Page{" "}
              <span className="text-foreground font-medium tabular-nums">
                {pagination.currentPage}
              </span>{" "}
              of{" "}
              <span className="text-foreground font-medium tabular-nums">
                {pagination.totalPages}
              </span>
              {pagination.total > 0 ? (
                <span>
                  {" "}
                  · {pagination.total}{" "}
                  {pagination.total === 1 ? "organization" : "organizations"}
                </span>
              ) : null}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || isFetching}
                className={cn(
                  "border-border inline-flex min-h-10 items-center gap-1 rounded-md border px-3 py-2",
                  "hover:bg-accent hover:text-accent-foreground text-sm font-medium transition-colors",
                  "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                  "disabled:pointer-events-none disabled:opacity-50"
                )}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Previous
              </button>

              <button
                type="button"
                onClick={() =>
                  setPage((current) =>
                    Math.min(pagination.totalPages, current + 1)
                  )
                }
                disabled={
                  page >= pagination.totalPages ||
                  isFetching ||
                  organizations.length < PAGE_SIZE
                }
                className={cn(
                  "border-border inline-flex min-h-10 items-center gap-1 rounded-md border px-3 py-2",
                  "hover:bg-accent hover:text-accent-foreground text-sm font-medium transition-colors",
                  "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                  "disabled:pointer-events-none disabled:opacity-50"
                )}
              >
                Next
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </nav>
        </>
      ) : null}
    </section>
  );
}
