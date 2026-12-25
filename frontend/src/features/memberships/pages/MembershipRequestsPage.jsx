import { Link } from "react-router";
import { useState } from "react";
import { toast } from "sonner";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { TableSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Skeleton } from "@/components/ui/Skeleton.jsx";
import { CircleAlert, RefreshCw } from "@/components/ui/icons.jsx";

import {
  useApproveOrganizationMembership,
  usePendingMemberships,
  useRejectOrganizationMembership,
  useOrganizationMemberDocuments
} from "@/features/memberships/hooks/useMyMemberships.js";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 20;

/**
 * Supported applicant roles for organization membership requests.
 * These values match the membership request schema.
 */
const MEMBERSHIP_ROLE_OPTIONS = [
  { value: "trainer", label: "Trainer" },
  { value: "trainee", label: "Trainee" }
];

/**
 * Formats a membership submission date for the administrator queue.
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
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Generates readable initials for an applicant avatar.
 *
 * @param {string | undefined} firstName
 * @param {string | undefined} lastName
 * @returns {string}
 */
function getInitials(firstName, lastName) {
  const initials = [firstName, lastName]
    .filter(Boolean)
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("");

  return initials || "U";
}

/**
 * Checks whether a membership request matches the current search and role.
 *
 * Search is intentionally performed against the currently loaded page.
 * The backend endpoint currently provides pagination but not search filters.
 *
 * @param {object} membership
 * @param {string} searchTerm
 * @param {string} selectedRole
 * @returns {boolean}
 */
function matchesMembershipFilters(membership, searchTerm, selectedRole) {
  const applicant = membership.user;

  if (selectedRole && membership.role !== selectedRole) {
    return false;
  }

  if (!searchTerm) {
    return true;
  }

  const searchableValues = [
    applicant?.firstName,
    applicant?.lastName,
    `${applicant?.firstName ?? ""} ${applicant?.lastName ?? ""}`,
    applicant?.email,
    applicant?.phone
  ];

  return searchableValues.some((value) =>
    String(value ?? "")
      .toLocaleLowerCase()
      .includes(searchTerm)
  );
}

/**
 * Displays an applicant as a review card with administrator actions.
 *
 * Rejection is deliberately progressive: the reason form is displayed
 * only when an administrator chooses to reject the application.
 *
 * @param {object} props
 * @param {object} props.membership
 * @param {string} props.organizationId
 * @param {boolean} props.busy
 * @param {boolean} props.isApproving
 * @param {boolean} props.isRejecting
 * @param {(membershipId: string) => Promise<void>} props.onApprove
 * @param {(payload: object) => Promise<boolean>} props.onReject
 */
function MembershipRequestCard({
  membership,
  organizationId,
  busy,
  isApproving,
  isRejecting,
  onApprove,
  onReject
}) {
  const [reason, setReason] = useState("");
  const [showRejectionForm, setShowRejectionForm] = useState(false);

  const applicant = membership.user;

  const documentsQuery = useOrganizationMemberDocuments({
    organizationId,
    memberUserId: applicant?.id,
    enabled: Boolean(applicant?.id)
  });

  const applicantName = [applicant?.firstName, applicant?.lastName]
    .filter(Boolean)
    .join(" ");

  const initials = getInitials(applicant?.firstName, applicant?.lastName);

  const rejectionFormId = `membership-rejection-${membership.id}`;
  const reasonId = `membership-reason-${membership.id}`;

  /**
   * Validates the rejection reason before submitting the server mutation.
   * The form remains open if the server rejects the operation.
   */
  async function handleReject(event) {
    event.preventDefault();

    const trimmedReason = reason.trim();

    if (trimmedReason.length < 3 || trimmedReason.length > 1000) {
      return;
    }

    const rejected = await onReject({
      organizationId,
      membershipId: membership.id,
      reason: trimmedReason
    });

    if (rejected) {
      setReason("");
      setShowRejectionForm(false);
    }
  }

  /**
   * Resets the rejection form when the administrator cancels.
   */
  function handleCancelRejection() {
    setReason("");
    setShowRejectionForm(false);
  }

  return (
    <article className="border-border bg-card hover:border-primary/30 flex h-full min-w-0 flex-col rounded-xl border p-4 shadow-sm transition-[border-color,box-shadow] hover:shadow-md sm:p-5">
      <div className="flex flex-1 flex-col gap-5">
        {/* Applicant identity and contact information */}
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            className="border-primary/15 bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-full border text-sm font-semibold"
            aria-hidden="true"
          >
            {initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground truncate text-sm font-semibold sm:text-base">
                {applicantName || "Name unavailable"}
              </h3>

              <Badge
                tone="warning"
                className="inline-flex items-center gap-1.5"
              >
                <CircleAlert aria-hidden="true" className="size-3.5" />
                Pending
              </Badge>
            </div>

            <p className="text-muted-foreground mt-1 text-sm break-all">
              {applicant?.email || "Email unavailable"}
            </p>

            {applicant?.phone && (
              <p className="text-muted-foreground mt-1 text-xs">
                {applicant.phone}
              </p>
            )}
          </div>
        </div>

        {/* Professional documents */}
        <div className="border-border bg-muted/20 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-foreground text-sm font-semibold">
                Professional documents
              </h4>

              <p className="text-muted-foreground mt-0.5 text-xs">
                Documents shared with this membership application.
              </p>
            </div>

            {documentsQuery.data?.length > 0 && (
              <Badge tone="neutral">
                {documentsQuery.data.length}{" "}
                {documentsQuery.data.length === 1 ? "document" : "documents"}
              </Badge>
            )}
          </div>

          {documentsQuery.isPending ? (
            <SectionSkeleton
              label="Loading professional documents"
              variant="membershipDocumentRows"
              className="mt-3"
            />
          ) : documentsQuery.isError ? (
            <p role="alert" className="text-destructive mt-3 text-xs">
              Documents could not be loaded. Refresh the page to try again.
            </p>
          ) : documentsQuery.data?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {documentsQuery.data.map((document) => (
                <Link
                  key={document.id}
                  to={`/workspace/documents/${document.id}?memberId=${applicant.id}`}
                  className="border-border bg-background text-primary hover:bg-accent inline-flex max-w-full items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors"
                >
                  <span className="min-w-0 break-words">
                    {document.type}: {document.title}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground mt-3 text-xs">
              No shared application documents found.
            </p>
          )}
        </div>

        {/* Application metadata and administrator actions */}
        <div className="border-border mt-auto flex flex-col gap-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-xs">
                Requested role
              </span>

              <Badge tone="neutral" className="capitalize">
                {membership.role || "Not specified"}
              </Badge>
            </div>

            <div className="text-muted-foreground flex items-center gap-2 text-xs">
              <span>Submitted</span>

              <span className="text-foreground font-medium">
                {formatDate(membership.createdAt)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button asChild type="button" size="sm" variant="outline">
              <Link to={`/workspace/membership-requests/${membership.id}`}>
                Review applicant
              </Link>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-haspopup="dialog"
              aria-controls={rejectionFormId}
              onClick={() => {
                if (showRejectionForm) {
                  handleCancelRejection();
                } else {
                  setReason("");
                  setShowRejectionForm(true);
                }
              }}
            >
              {showRejectionForm ? "Cancel" : "Reject"}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => onApprove(membership.id)}
            >
              {isApproving ? "Approving…" : "Approve membership"}
            </Button>
          </div>
        </div>
      </div>

      {/* Conditional rejection form */}
      {showRejectionForm && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              handleCancelRejection();
            }
          }}
          title="Decline membership request"
          busy={isRejecting}
          protectChanges
          size="lg"
        >
          <form
            id={rejectionFormId}
            onSubmit={handleReject}
            className="border-destructive/20 bg-destructive/5 mt-5 space-y-4 rounded-lg border p-4"
          >
            <div>
              <h4 className="text-foreground text-sm font-semibold">
                Decline membership request
              </h4>

              <p className="text-muted-foreground mt-1 text-sm">
                Explain why this application cannot be approved. The reason will
                be submitted with the rejection.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor={reasonId}
                className="text-foreground block text-sm font-medium"
              >
                Reason for rejection
              </label>

              <textarea
                id={reasonId}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={3}
                maxLength={1000}
                rows={3}
                required
                disabled={busy}
                aria-describedby={`${reasonId}-help`}
                placeholder="Enter a clear explanation for the applicant..."
                className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring w-full resize-y rounded-md border px-3 py-2.5 text-sm transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
              />

              <div
                id={`${reasonId}-help`}
                className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span>Required · 3–1000 characters</span>

                <span className="tabular-nums">{reason.length}/1000</span>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={handleCancelRejection}
              >
                Cancel
              </Button>

              <Button
                type="submit"
                size="sm"
                variant="danger"
                disabled={busy || reason.trim().length < 3}
              >
                {isRejecting ? "Rejecting…" : "Confirm rejection"}
              </Button>
            </div>
          </form>
        </ResponsivePanel>
      )}
    </article>
  );
}

/** Shows the documents attached to an applicant alongside the table row. */
function MembershipRequestDocumentsCell({ organizationId, applicant }) {
  const query = useOrganizationMemberDocuments({
    organizationId,
    memberUserId: applicant?.id,
    enabled: Boolean(applicant?.id)
  });

  if (query.isPending) {
    return (
      <div
        className="flex min-w-28 flex-col gap-2"
        aria-label="Loading documents"
      >
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-3 w-14" />
      </div>
    );
  }

  if (query.isError) {
    return <span className="text-destructive text-xs">Unavailable</span>;
  }

  if (!query.data?.length) {
    return (
      <span className="text-muted-foreground text-xs">No shared documents</span>
    );
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      {query.data.map((document) => (
        <Link
          key={document.id}
          to={`/workspace/documents/${document.id}?memberId=${applicant.id}`}
          className="text-primary max-w-full truncate text-xs font-medium hover:underline"
          title={`${document.type}: ${document.title}`}
        >
          {document.type}: {document.title}
        </Link>
      ))}
    </div>
  );
}

/** Keeps membership review actions compact while retaining the rejection workflow. */
function MembershipRequestTableActions({
  membership,
  organizationId,
  busy,
  isApproving,
  isRejecting,
  onApprove,
  onReject
}) {
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const [reason, setReason] = useState("");
  const applicantName =
    [membership.user?.firstName, membership.user?.lastName]
      .filter(Boolean)
      .join(" ") || "this applicant";

  async function handleSubmit(event) {
    event.preventDefault();
    const rejected = await onReject({
      organizationId,
      membershipId: membership.id,
      reason: reason.trim()
    });
    if (rejected) {
      setReason("");
      setShowRejectionForm(false);
    }
  }

  return (
    <>
      <TableActionsMenu
        label={`Actions for ${applicantName}`}
        primary={
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => onApprove(membership.id)}
          >
            {isApproving ? "Approving…" : "Approve"}
          </Button>
        }
        actions={[
          {
            label: "Review applicant",
            to: `/workspace/membership-requests/${membership.id}`
          },
          {
            label: "Reject",
            danger: true,
            disabled: busy,
            onSelect: () => setShowRejectionForm(true)
          }
        ]}
      />

      <ResponsivePanel
        open={showRejectionForm}
        onOpenChange={setShowRejectionForm}
        title="Decline membership request"
        description={`Provide a clear reason for declining ${applicantName}.`}
        size="md"
        busy={isRejecting}
        protectChanges
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setReason("");
                setShowRejectionForm(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={`membership-table-rejection-${membership.id}`}
              variant="danger"
              disabled={busy || reason.trim().length < 3}
            >
              {isRejecting ? "Rejecting…" : "Confirm rejection"}
            </Button>
          </div>
        }
      >
        <form
          id={`membership-table-rejection-${membership.id}`}
          className="space-y-3"
          onSubmit={handleSubmit}
        >
          <label
            htmlFor={`membership-table-reason-${membership.id}`}
            className="text-foreground text-sm font-medium"
          >
            Reason for rejection
          </label>
          <textarea
            id={`membership-table-reason-${membership.id}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={3}
            maxLength={1000}
            rows={4}
            required
            disabled={busy}
            className="border-input bg-background text-foreground focus-visible:ring-ring w-full resize-y rounded-lg border px-3 py-2.5 text-sm outline-none focus-visible:ring-2"
            placeholder="Explain why this request cannot be approved..."
          />
          <p className="text-muted-foreground text-right text-xs tabular-nums">
            {reason.length}/1000
          </p>
        </form>
      </ResponsivePanel>
    </>
  );
}

/**
 * Loading placeholders follow the selected list or grid layout.
 */
function MembershipRequestsSkeleton({ layout = "list" }) {
  if (layout === "grid") {
    return (
      <div
        className="collection-grid grid"
        aria-label="Loading membership request cards"
      >
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="space-y-5 p-4 sm:p-5">
            <div className="flex items-center gap-3.5">
              <div className="bg-muted size-11 shrink-0 animate-pulse rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="bg-muted h-4 w-36 max-w-full animate-pulse rounded" />
                <div className="bg-muted h-3 w-48 max-w-full animate-pulse rounded" />
              </div>
            </div>
            <div className="bg-muted/40 h-28 animate-pulse rounded-lg" />
            <div className="border-border flex items-center justify-between gap-3 border-t pt-4">
              <div className="bg-muted h-5 w-28 animate-pulse rounded-full" />
              <div className="flex gap-2">
                <div className="bg-muted h-8 w-16 animate-pulse rounded-lg" />
                <div className="bg-muted h-8 w-28 animate-pulse rounded-lg" />
              </div>
            </div>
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
          className="border-border flex flex-col gap-4 border-b px-5 py-5 last:border-0 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex items-center gap-3.5">
            <div className="bg-muted size-11 shrink-0 animate-pulse rounded-full" />

            <div className="min-w-0 flex-1 space-y-2">
              <div className="bg-muted h-4 w-36 animate-pulse rounded" />
              <div className="bg-muted h-3 w-48 max-w-full animate-pulse rounded" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-muted h-5 w-20 animate-pulse rounded-full" />
            <div className="bg-muted h-5 w-28 animate-pulse rounded" />
            <div className="bg-muted h-8 w-20 animate-pulse rounded-md" />
            <div className="bg-muted h-8 w-28 animate-pulse rounded-md" />
          </div>
        </div>
      ))}
    </Card>
  );
}

/**
 * Lists and reviews pending membership requests for the selected organization.
 *
 * Search and role filtering are client-side and operate on the current
 * server-paginated page. Server pagination remains unchanged.
 *
 * Organization access is resolved from the authenticated user's
 * backend-returned membership. The backend remains authoritative for
 * all approval and rejection operations.
 */
export function MembershipRequestsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedRole, setSelectedRole] = useState("");
  const [view, setView] = useCollectionViewMode("membership-requests");

  const {
    membership,
    organizationId,
    isPending: membershipPending,
    isError: membershipError,
    refetch: refetchMembership
  } = useCurrentOrganizationMembership();

  const isOrganizationAdmin = membership?.role === "admin";

  const { data, isPending, isError, error, isFetching, refetch } =
    usePendingMemberships({
      organizationId,
      page,
      limit: PAGE_SIZE,
      enabled: isOrganizationAdmin
    });

  const approveMutation = useApproveOrganizationMembership();
  const rejectMutation = useRejectOrganizationMembership();

  /**
   * Approves a pending membership and reports the server result.
   */
  async function handleApprove(membershipId) {
    try {
      await approveMutation.mutateAsync({
        organizationId,
        membershipId
      });

      toast.success("Membership request approved.");
    } catch (mutationError) {
      toast.error(mutationError?.message || "Unable to approve this request.");
    }
  }

  /**
   * Rejects a pending membership and returns whether the operation succeeded.
   * The result controls whether the applicant's rejection form is reset.
   */
  async function handleReject(payload) {
    try {
      await rejectMutation.mutateAsync(payload);

      toast.success("Membership request rejected.");

      return true;
    } catch (mutationError) {
      toast.error(mutationError?.message || "Unable to reject this request.");

      return false;
    }
  }

  // Resolve organization access before requesting or displaying its queue.
  if (membershipPending) {
    return (
      <div
        className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-4"
        role="status"
        aria-live="polite"
      >
        <div className="bg-muted h-8 w-56 animate-pulse rounded" />
        <div className="bg-muted h-4 w-72 max-w-full animate-pulse rounded" />

        <p className="text-muted-foreground text-sm">
          Checking organization access…
        </p>
      </div>
    );
  }

  if (membershipError) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader
          eyebrow="Organization access"
          title="Membership requests"
          description="Review applications and manage requests to join your organization."
        />

        <Card role="alert" className="border-destructive/30 space-y-4 border">
          <div>
            <h2 className="text-foreground font-semibold">
              Unable to verify organization access
            </h2>

            <p className="text-muted-foreground mt-1 text-sm">
              We couldn't confirm your organization membership. Please try
              again.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => refetchMembership()}
          >
            Try again
          </Button>
        </Card>
      </div>
    );
  }

  if (!organizationId || !isOrganizationAdmin) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader
          eyebrow="Organization access"
          title="Membership requests"
          description="Review applications and manage requests to join your organization."
        />

        <EmptyState
          title="Administrator access required"
          description="Select an organization where you have an approved administrator membership to review join requests."
        />
      </div>
    );
  }

  const requests = data?.items ?? [];
  const pagination = data?.pagination;

  const totalRequests = pagination?.total ?? requests.length;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const currentPage = pagination?.page ?? page;

  const normalizedSearch = search.trim().toLocaleLowerCase();

  /**
   * Derives the visible list without modifying the server response.
   * Filtering is limited to the current server page.
   */
  const filteredRequests = requests.filter((request) =>
    matchesMembershipFilters(request, normalizedSearch, selectedRole)
  );

  const hasActiveFilters = Boolean(normalizedSearch || selectedRole);

  /**
   * Clears all local filters without changing the server pagination.
   */
  function handleClearFilters() {
    setSearch("");
    setSelectedRole("");
  }

  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      {/* Page introduction and refresh action */}
      <PageHeader
        eyebrow="Organization access"
        title="Membership requests"
        description="Review applications from people who want to join your organization. Approve eligible applicants or provide a reason when declining a request."
        help={{
          title: "Reviewing membership requests",
          content:
            "Search and role filters apply to the current server page. Open an applicant to review their information, then approve or decline with a clear reason. Use pagination to reach additional requests."
        }}
      />

      {/* Queue overview */}
      <div className="border-border flex flex-col gap-3 border-y py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-foreground text-sm font-semibold">
              Review queue
            </h2>

            <Badge tone="warning">
              {isPending ? "Loading" : `${totalRequests} pending`}
            </Badge>
          </div>

          <p className="text-muted-foreground mt-1 text-sm">
            Applications awaiting an administrator decision.
          </p>
        </div>
      </div>

      <DataToolbar
        searchId="membership-request-search"
        searchLabel="Search membership applicants"
        searchPlaceholder="Name, email or phone number"
        searchValue={search}
        onSearchChange={setSearch}
        filters={
          <DataToolbarSelect
            id="membership-request-role"
            label="Filter applicants by requested role"
            visibleLabel="Requested role"
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value)}
            wrapperClassName="min-w-0 flex-1 sm:min-w-40"
          >
            <option value="">All roles</option>
            {MEMBERSHIP_ROLE_OPTIONS.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </DataToolbarSelect>
        }
        resultCount={filteredRequests.length}
        totalCount={requests.length}
        resultLabel="applicants on this page"
        isBusy={isFetching}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        view={view}
        onViewChange={setView}
        viewLabel="Membership request display mode"
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              size={14}
              strokeWidth={1.8}
              aria-hidden="true"
              className={isFetching ? "animate-spin" : undefined}
            />
            {isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
      >
        <p className="text-muted-foreground text-xs">
          Search and role filters apply to this page only. Use pagination to
          review other requests.
        </p>
      </DataToolbar>

      {/* Applicant results */}
      <div className="min-w-0 space-y-3">
        {isPending ? (
          view === "list" ? (
            <TableSkeleton
              label="Loading membership requests"
              rows={5}
              columns={5}
            />
          ) : (
            <MembershipRequestsSkeleton layout={view} />
          )
        ) : isError ? (
          <Card role="alert" className="border-destructive/30 space-y-4 border">
            <div>
              <h3 className="text-foreground font-semibold">
                Unable to load membership requests
              </h3>

              <p className="text-muted-foreground mt-1 text-sm">
                {error?.message ||
                  "Something went wrong while retrieving the review queue."}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              Try again
            </Button>
          </Card>
        ) : requests.length === 0 ? (
          <Card className="px-5 py-10 sm:py-14">
            <EmptyState
              title="Your review queue is clear"
              description="There are currently no pending membership applications. New requests will appear here when people apply to join your organization."
            />
          </Card>
        ) : filteredRequests.length === 0 ? (
          <Card className="px-5 py-10 sm:py-14">
            <EmptyState
              title="No matching applicants"
              description="No applicants on this page match your search or selected role. Try changing your search or clearing the filters."
            />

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
          </Card>
        ) : view === "list" ? (
          <DataTable
            caption="Membership requests"
            rows={filteredRequests}
            getRowKey={(request) => request.id}
            rowHeader="applicant"
            columns={[
              {
                key: "applicant",
                label: "Applicant",
                rowHeader: true,
                render: (request) => {
                  const applicant = request.user;
                  const name = [applicant?.firstName, applicant?.lastName]
                    .filter(Boolean)
                    .join(" ");

                  return (
                    <div className="min-w-0">
                      <p className="font-medium">
                        {name || "Name unavailable"}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs font-normal">
                        {applicant?.email || "Email unavailable"}
                      </p>
                    </div>
                  );
                }
              },
              {
                key: "role",
                label: "Requested role",
                render: (request) => (
                  <Badge tone="neutral" className="capitalize">
                    {request.role || "Not specified"}
                  </Badge>
                )
              },
              {
                key: "createdAt",
                label: "Submitted",
                render: (request) => formatDate(request.createdAt)
              },
              {
                key: "documents",
                label: "Documents",
                render: (request) => (
                  <MembershipRequestDocumentsCell
                    organizationId={organizationId}
                    applicant={request.user}
                  />
                )
              },
              {
                key: "actions",
                label: "Actions",
                width: "15rem",
                actionMenu: false,
                render: (request) => {
                  const isApproving =
                    approveMutation.isPending &&
                    approveMutation.variables?.membershipId === request.id;
                  const isRejecting =
                    rejectMutation.isPending &&
                    rejectMutation.variables?.membershipId === request.id;

                  return (
                    <MembershipRequestTableActions
                      membership={request}
                      organizationId={organizationId}
                      busy={isApproving || isRejecting}
                      isApproving={isApproving}
                      isRejecting={isRejecting}
                      onApprove={handleApprove}
                      onReject={handleReject}
                    />
                  );
                }
              }
            ]}
          />
        ) : (
          <Card className="overflow-hidden p-0">
            {/* Grid heading */}
            <div className="border-border bg-muted/30 flex flex-col gap-1 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h3 className="text-foreground text-sm font-semibold">
                  Applicants
                </h3>

                <p className="text-muted-foreground mt-0.5 text-xs">
                  Review applicant details and choose an action.
                </p>
              </div>

              <span className="text-muted-foreground text-xs">
                {filteredRequests.length} of {requests.length} on this page
              </span>
            </div>

            {/* Applicant cards */}
            <div className="collection-grid grid p-4 sm:p-5">
              {filteredRequests.map((request) => {
                const isApproving =
                  approveMutation.isPending &&
                  approveMutation.variables?.membershipId === request.id;

                const isRejecting =
                  rejectMutation.isPending &&
                  rejectMutation.variables?.membershipId === request.id;

                return (
                  <MembershipRequestCard
                    key={request.id}
                    membership={request}
                    organizationId={organizationId}
                    busy={isApproving || isRejecting}
                    isApproving={isApproving}
                    isRejecting={isRejecting}
                    onApprove={handleApprove}
                    onReject={handleReject}
                  />
                );
              })}
            </div>
          </Card>
        )}
      </div>

      {/* Server-side pagination remains unchanged */}
      {!isPending && !isError && requests.length > 0 && (
        <nav
          aria-label="Membership request pagination"
          className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-muted-foreground text-sm">
            Page{" "}
            <span className="text-foreground font-medium tabular-nums">
              {currentPage}
            </span>{" "}
            of{" "}
            <span className="text-foreground font-medium tabular-nums">
              {totalPages}
            </span>
          </p>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={currentPage <= 1 || isFetching}
            >
              Previous
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              disabled={currentPage >= totalPages || isFetching}
            >
              Next
            </Button>
          </div>
        </nav>
      )}
    </section>
  );
}
