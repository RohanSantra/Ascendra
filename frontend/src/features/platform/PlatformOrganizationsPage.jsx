import { useDeferredValue, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CircleAlert,
  Eye,
  FileSearch,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  X
} from "@/components/ui/icons.jsx";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  usePlatformOrganizations,
  organizationKeys
} from "@/features/organizations/hooks/useOrganizationApplications.js";
import {
  suspendOrganization,
  reactivateOrganization
} from "@/features/organizations/api/organizations.api.js";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { OrganizationLogo } from "@/features/organizations/components/OrganizationLogo.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 20;

/** Status-specific entry points; backend lifecycle checks remain authoritative. */
const STATUS_ACTIONS = {
  pending: {
    label: "Review application",
    description: "This application is awaiting platform review."
  },
  active: {
    label: "Manage organization",
    action: "suspend",
    description:
      "This organization is active. Suspension blocks member access until it is reactivated."
  },
  suspended: {
    label: "Review suspension",
    action: "reactivate",
    description:
      "This organization is suspended. Reactivation restores access for approved members."
  },
  rejected: {
    label: "View rejection",
    description:
      "This application was rejected. Rejected applications cannot be suspended or reactivated."
  },
  deactivated: {
    label: "View details",
    description:
      "This organization is deactivated. No platform reactivation action is available for this status."
  }
};

const field =
  "min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const ORGANIZATION_STATUSES = [
  "pending",
  "active",
  "rejected",
  "suspended",
  "deactivated"
];

/**
 * Format a date for organization directory metadata.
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
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

/**
 * Convert an organization status into a supported badge tone.
 *
 * @param {string | undefined} status
 * @returns {"success" | "warning" | "neutral"}
 */
function getStatusTone(status) {
  if (status === "active") return "success";

  if (status === "pending" || status === "suspended") {
    return "warning";
  }

  return "neutral";
}

/**
 * Display a readable organization lifecycle status.
 *
 * @param {{ status?: string }} props
 */
function OrganizationStatusBadge({ status }) {
  const normalizedStatus = status ?? "Unknown";
  const StatusIcon =
    normalizedStatus === "active"
      ? CheckCircle2
      : normalizedStatus === "pending" || normalizedStatus === "suspended"
        ? CircleAlert
        : X;

  return (
    <Badge
      tone={getStatusTone(status)}
      className="inline-flex items-center gap-1.5 capitalize"
    >
      <StatusIcon aria-hidden="true" className="size-3.5" />
      {normalizedStatus}
    </Badge>
  );
}

/**
 * Display one organization as a continuous directory row.
 *
 * The entry point follows the current status; pending records open their
 * application and only supported lifecycle transitions are offered.
 *
 * @param {object} props
 * @param {object} props.organization
 * @param {(organization: object) => void} props.onManage
 */
function OrganizationRow({ organization, onManage, layout = "list" }) {
  const ActionIcon =
    {
      pending: ClipboardCheck,
      active: Settings2,
      suspended: ShieldAlert,
      rejected: FileSearch,
      deactivated: Eye
    }[organization.status] ?? Eye;

  return (
    <article
      className={
        layout === "grid"
          ? "border-border bg-card hover:border-primary/30 h-full rounded-xl border p-4 transition-colors hover:shadow-sm"
          : "hover:bg-muted/20 px-5 py-5 transition-colors sm:px-6"
      }
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <OrganizationLogo
            logo={organization.logo}
            name={organization.name || "Organization"}
            sizeClassName="size-11 rounded-lg border border-primary/15"
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground text-sm font-semibold break-words sm:text-base">
                {organization.name || "Unnamed organization"}
              </h3>

              <OrganizationStatusBadge status={organization.status} />
            </div>

            <p className="text-muted-foreground mt-1 text-sm break-all">
              {organization.slug || "Slug unavailable"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center sm:pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onManage(organization)}
          >
            <ActionIcon size={14} aria-hidden="true" />
            {STATUS_ACTIONS[organization.status]?.label ?? "View details"}
          </Button>
        </div>
      </div>

      <div className="border-border text-muted-foreground mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-3 text-xs sm:ml-14">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays size={13} aria-hidden="true" />
          Registered {formatDate(organization.createdAt)}
        </span>

        <span className="inline-flex min-w-0 items-center gap-1">
          ID:{" "}
          <span
            className="text-foreground/80 inline-block max-w-32 truncate align-bottom font-mono"
            title={organization.id}
          >
            {organization.id}
          </span>
        </span>
      </div>
    </article>
  );
}

/**
 * Loading placeholder for the organization directory.
 */
/**
 * Responsive organization lifecycle dialog.
 *
 * Desktop: centered modal with a constrained, scrollable body.
 * Mobile: bottom sheet with fixed header and footer.
 *
 * Radix Dialog supplies focus management, modal semantics,
 * Escape dismissal, and focus restoration.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {(open: boolean) => void} props.onOpenChange
 * @param {string} props.action
 * @param {string} props.organizationId
 * @param {string} props.organizationName
 * @param {string} props.organizationStatus
 * @param {object|null} props.organizationDetails Current description and status history.
 * @param {string} props.reason
 * @param {(reason: string) => void} props.onReasonChange
 * @param {boolean} props.pending
 * @param {(event: import("react").FormEvent<HTMLFormElement>) => void} props.onSubmit
 */
function OrganizationLifecycleDialog({
  open,
  onOpenChange,
  action,
  organizationId,
  organizationName,
  organizationStatus,
  organizationDetails,
  reason,
  onReasonChange,
  pending,
  onSubmit
}) {
  const statusAction = STATUS_ACTIONS[organizationStatus];
  const canChangeStatus = Boolean(statusAction?.action);
  const validId = /^[a-fA-F0-9]{24}$/.test(organizationId.trim());

  const validReason = reason.trim().length >= 3;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in data-[state=closed]:fade-out fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[2px]" />

        <Dialog.Content
          aria-describedby="organization-lifecycle-description"
          className="border-border bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:slide-out-to-bottom-0 fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl border shadow-2xl outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[min(85dvh,46rem)] sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
        >
          {/* Mobile drawer handle */}
          <div className="shrink-0 pt-3 sm:hidden">
            <div className="bg-muted-foreground/30 mx-auto h-1 w-10 rounded-full" />
          </div>

          {/* Fixed dialog header */}
          <div className="border-border flex shrink-0 items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-start gap-3">
              <div className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                <ShieldCheck size={19} aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <Dialog.Title className="text-foreground text-base font-semibold">
                  {statusAction?.label ?? "Organization details"}
                </Dialog.Title>

                <Dialog.Description
                  id="organization-lifecycle-description"
                  className="text-muted-foreground mt-1 text-sm leading-5"
                >
                  {statusAction?.description ??
                    "Review this organization record."}
                </Dialog.Description>
              </div>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dialog"
                className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring grid size-9 shrink-0 place-items-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable dialog body */}
          <form
            id="organization-lifecycle-form"
            onSubmit={onSubmit}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
          >
            {/* Selected organization */}
            <div className="border-border bg-muted/20 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <OrganizationLogo
                    logo={organizationDetails?.logo}
                    name={organizationName || "Organization"}
                    sizeClassName="size-9 rounded-md"
                  />

                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs">
                      Selected organization
                    </p>

                    <p className="text-foreground mt-1 text-sm font-semibold break-words">
                      {organizationName || "Organization"}
                    </p>

                    <p className="text-muted-foreground mt-1 font-mono text-xs break-all">
                      {organizationId || "No organization selected"}
                    </p>
                  </div>
                </div>

                {organizationStatus ? (
                  <OrganizationStatusBadge status={organizationStatus} />
                ) : null}
              </div>
            </div>

            {/* Lifecycle information */}
            <div className="border-border bg-muted/20 rounded-lg border p-3.5">
              <div className="flex items-start gap-2.5">
                <CircleAlert
                  size={16}
                  className="text-muted-foreground mt-0.5 shrink-0"
                  aria-hidden="true"
                />

                <p className="text-muted-foreground text-xs leading-5">
                  {organizationDetails?.statusChangeReason ||
                    statusAction?.description}
                  {organizationDetails?.statusChangedAt && (
                    <span className="mt-2 block">
                      Status changed{" "}
                      {formatDate(organizationDetails.statusChangedAt)}
                    </span>
                  )}
                  {organizationDetails?.description && (
                    <span className="mt-2 block">
                      {organizationDetails.description}
                    </span>
                  )}
                </p>
              </div>
            </div>

            {canChangeStatus && (
              <>
                {/* Lifecycle action */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="organization-lifecycle-action"
                    className="text-foreground text-xs font-medium"
                  >
                    Lifecycle action
                  </label>

                  <select
                    id="organization-lifecycle-action"
                    disabled
                    value={action}
                    className={field}
                  >
                    <option value={statusAction?.action}>
                      {statusAction?.action === "suspend"
                        ? "Suspend organization"
                        : "Reactivate organization"}
                    </option>
                  </select>

                  <p className="text-muted-foreground text-xs">
                    Only the supported transition for this status is available.
                  </p>
                </div>

                {/* Organization ID */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="organization-lifecycle-id"
                    className="text-foreground text-xs font-medium"
                  >
                    Organization identifier
                  </label>

                  <input
                    id="organization-lifecycle-id"
                    required
                    pattern="[a-fA-F0-9]{24}"
                    maxLength={24}
                    minLength={24}
                    value={organizationId}
                    disabled={pending}
                    readOnly
                    placeholder="Enter the 24-character ID"
                    className={`${field} font-mono`}
                  />
                </div>

                {/* Audit reason */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="organization-lifecycle-reason"
                    className="text-foreground text-xs font-medium"
                  >
                    Reason for this action
                  </label>

                  <textarea
                    id="organization-lifecycle-reason"
                    required
                    minLength={3}
                    maxLength={500}
                    value={reason}
                    disabled={pending}
                    onChange={(event) => onReasonChange(event.target.value)}
                    placeholder="Explain why this organization status change is required..."
                    className={`${field} min-h-28 resize-y`}
                  />

                  <div className="text-muted-foreground flex justify-between gap-2 text-xs">
                    <span>Required · 3–500 characters</span>

                    <span className="tabular-nums">{reason.length}/500</span>
                  </div>
                </div>
              </>
            )}
          </form>

          {/* Fixed dialog footer */}
          <div className="border-border bg-background shrink-0 border-t px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-muted-foreground hidden text-xs sm:block">
                {canChangeStatus
                  ? "This action and its reason are recorded for platform audit."
                  : "Organization record details"}
              </p>

              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline" disabled={pending}>
                    {canChangeStatus ? "Cancel" : "Close"}
                  </Button>
                </Dialog.Close>

                {canChangeStatus && (
                  <Button
                    type="submit"
                    form="organization-lifecycle-form"
                    disabled={pending || !validId || !validReason}
                  >
                    <ShieldCheck size={14} aria-hidden="true" />
                    Review status change
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * Platform-wide organization directory and lifecycle management.
 *
 * API contracts:
 * - usePlatformOrganizations(filters)
 * - suspendOrganization({ organizationId, reason })
 * - reactivateOrganization({ organizationId, reason })
 *
 * Security:
 * - Platform administrators can manage organization lifecycle actions.
 * - Backend authorization and lifecycle validation remain authoritative.
 * - Organization suspension affects organization access for its members.
 */
export function PlatformOrganizationsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [organizationDetails, setOrganizationDetails] = useState(null);
  const [filters, setFilters] = useState({
    search: (searchParams.get("search") ?? "").slice(0, 120),
    status: "",
    page: 1,
    limit: PAGE_SIZE
  });
  const [viewMode, setViewMode] = useCollectionViewMode(
    "platform-organizations",
    "list"
  );

  const deferredFilters = useDeferredValue(filters);
  const query = usePlatformOrganizations(deferredFilters);
  const queryClient = useQueryClient();

  const [lifecycleOpen, setLifecycleOpen] = useState(false);
  const [action, setAction] = useState("suspend");
  const [organizationId, setOrganizationId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationStatus, setOrganizationStatus] = useState("");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);

  /**
   * Update organization lifecycle status through the existing API.
   */
  const mutation = useMutation({
    mutationFn: () => {
      if (STATUS_ACTIONS[organizationStatus]?.action !== action)
        throw new Error("This status does not support that action.");
      const normalizedId = organizationId.trim();
      const normalizedReason = reason.trim();

      if (!/^[a-fA-F0-9]{24}$/.test(normalizedId)) {
        throw new Error("Enter a valid organization identifier.");
      }

      if (normalizedReason.length < 3) {
        throw new Error("Please provide a reason with at least 3 characters.");
      }

      return (
        action === "suspend" ? suspendOrganization : reactivateOrganization
      )({
        organizationId: normalizedId,
        reason: normalizedReason
      });
    },

    onSuccess: async () => {
      setConfirming(false);
      setLifecycleOpen(false);
      resetLifecycleForm();

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: organizationKeys.all
        }),
        queryClient.invalidateQueries({
          queryKey: ["dashboards"]
        }),
        queryClient.invalidateQueries({
          queryKey: ["platform-audit"]
        })
      ]);

      toast.success("Organization status updated.");
    },

    onError: (error) => {
      toast.error(
        error?.response?.data?.message ??
          error.message ??
          "Unable to update organization status."
      );
    }
  });

  const organizations = query.data?.organizations ?? [];
  const pagination = query.data?.pagination;

  const isFiltering = deferredFilters !== filters;

  const hasActiveFilters = Boolean(filters.search || filters.status);

  const totalOrganizations =
    pagination?.total ?? pagination?.totalItems ?? organizations.length;

  /**
   * Reset the lifecycle form to its initial state.
   */
  function resetLifecycleForm() {
    setAction("suspend");
    setOrganizationId("");
    setOrganizationName("");
    setOrganizationStatus("");
    setReason("");
  }

  /**
   * Open the lifecycle dialog with the selected organization.
   *
   * @param {object} organization
   */
  function handleManageOrganization(organization) {
    if (organization.status === "pending") {
      navigate(
        `/workspace/organization-applications?applicationId=${encodeURIComponent(organization.id)}`
      );
      return;
    }
    setOrganizationDetails(organization);
    setOrganizationId(organization.id ?? "");
    setOrganizationName(organization.name ?? "");
    setOrganizationStatus(organization.status ?? "");

    // Suggest the opposite operation for statuses where it is meaningful.
    setAction(organization.status === "suspended" ? "reactivate" : "suspend");

    setReason("");
    setConfirming(false);
    setLifecycleOpen(true);
  }

  /**
   * Validate the lifecycle form before requesting confirmation.
   *
   * @param {import("react").FormEvent<HTMLFormElement>} event
   */
  function handleReviewAction(event) {
    event.preventDefault();
    if (STATUS_ACTIONS[organizationStatus]?.action !== action) return;

    if (!/^[a-fA-F0-9]{24}$/.test(organizationId.trim())) {
      toast.error("Enter a valid 24-character organization ID.");
      return;
    }

    if (reason.trim().length < 3) {
      toast.error("Please provide a reason with at least 3 characters.");
      return;
    }

    setConfirming(true);
  }

  /**
   * Clear directory filters and return to the first page.
   */
  function handleClearFilters() {
    setFilters((current) => ({
      ...current,
      search: "",
      status: "",
      page: 1
    }));
  }

  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        title="Organization directory"
        description="Monitor organizations across the platform and manage supported organization lifecycle actions."
        actions={
          <Button size="sm" asChild>
            <Link to="/workspace/organization-applications">
              Review applications
            </Link>
          </Button>
        }
        help={{
          title: "Organization lifecycle",
          content:
            "Pending organizations need a review decision. Active organizations can be suspended, and suspended organizations can be reactivated. Open a record to inspect its details and available action."
        }}
      />

      <DataToolbar
        searchId="platform-organization-search"
        searchLabel="Search organizations"
        searchPlaceholder="Search by organization name..."
        searchValue={filters.search}
        onSearchChange={(value) =>
          setFilters((current) => ({ ...current, search: value, page: 1 }))
        }
        filters={
          <DataToolbarSelect
            id="platform-organization-status-filter"
            label="Filter organizations by status"
            value={filters.status}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                status: event.target.value,
                page: 1
              }))
            }
          >
            <option value="">All statuses</option>
            {ORGANIZATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </option>
            ))}
          </DataToolbarSelect>
        }
        resultCount={organizations.length}
        totalCount={totalOrganizations}
        resultLabel="organizations"
        view={viewMode}
        onViewChange={setViewMode}
        viewLabel="Platform organization results layout"
        isBusy={query.isFetching || isFiltering}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        actions={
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
            Refresh
          </Button>
        }
      />

      {/* Organization directory */}
      <div className="min-w-0 space-y-3">
        <div className="min-w-0">
          {query.isPending ? (
            <CollectionSkeleton
              label="Loading organization directory"
              view={viewMode}
              rows={PAGE_SIZE}
              columns={5}
              cardVariant="organizationCards"
            />
          ) : query.isError ? (
            <Card
              className="border-destructive/30 space-y-4 border p-5 sm:p-6"
              role="alert"
            >
              <div className="flex items-start gap-3">
                <CircleAlert
                  size={19}
                  className="text-destructive mt-0.5 shrink-0"
                  aria-hidden="true"
                />

                <div>
                  <h3 className="text-foreground text-sm font-semibold">
                    Unable to load organizations
                  </h3>

                  <p className="text-muted-foreground mt-1 text-sm">
                    {query.error?.response?.data?.message ??
                      query.error?.message ??
                      "Something went wrong while retrieving organization records."}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => query.refetch()}
                disabled={query.isFetching}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Try again
              </Button>
            </Card>
          ) : organizations.length === 0 ? (
            <Card className="px-5 py-10 sm:py-14">
              <div className="mx-auto flex max-w-md flex-col items-center text-center">
                <div className="bg-muted text-muted-foreground grid size-12 place-items-center rounded-full">
                  <Building2 size={21} aria-hidden="true" />
                </div>

                <h3 className="text-foreground mt-4 text-sm font-semibold">
                  No matching organizations
                </h3>

                <p className="text-muted-foreground mt-1 text-sm">
                  {hasActiveFilters
                    ? "No organizations match your current search or status filter. Try adjusting your filters."
                    : "There are currently no organization records to display."}
                </p>

                {hasActiveFilters ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-4"
                    onClick={handleClearFilters}
                  >
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </Card>
          ) : viewMode === "list" ? (
            <DataTable
              caption="Platform organization directory"
              minWidth="68rem"
              rows={organizations}
              getRowKey={(organization) => organization.id}
              columns={[
                {
                  key: "name",
                  label: "Organization",
                  rowHeader: true,
                  render: (organization) =>
                    organization.name || "Unnamed organization"
                },
                {
                  key: "slug",
                  label: "Workspace address",
                  render: (organization) => organization.slug || "Unavailable"
                },
                {
                  key: "status",
                  label: "Lifecycle status",
                  render: (organization) => (
                    <OrganizationStatusBadge status={organization.status} />
                  )
                },
                {
                  key: "createdAt",
                  label: "Registered",
                  render: (organization) => formatDate(organization.createdAt)
                },
                {
                  key: "id",
                  label: "Organization ID",
                  cellClassName: "font-mono text-xs",
                  render: (organization) => organization.id
                },
                {
                  key: "actions",
                  label: "Actions",
                  cellClassName: "text-right",
                  render: (organization) => (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleManageOrganization(organization)}
                    >
                      {STATUS_ACTIONS[organization.status]?.label ??
                        "View details"}
                    </Button>
                  )
                }
              ]}
            />
          ) : (
            <div className="collection-grid grid">
              {organizations.map((organization) => (
                <OrganizationRow
                  key={organization.id}
                  organization={organization}
                  onManage={handleManageOrganization}
                  layout="grid"
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Server-side pagination */}
      {!query.isPending && !query.isError && organizations.length > 0 ? (
        <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-sm">
            Organization directory
          </p>

          <Pagination
            {...pagination}
            busy={query.isFetching || isFiltering}
            onChange={(page) =>
              setFilters((current) => ({
                ...current,
                page
              }))
            }
          />
        </div>
      ) : null}

      {/* Responsive lifecycle popup / mobile bottom drawer */}
      <OrganizationLifecycleDialog
        open={lifecycleOpen}
        onOpenChange={setLifecycleOpen}
        action={action}
        organizationId={organizationId}
        organizationName={organizationName}
        organizationStatus={organizationStatus}
        organizationDetails={organizationDetails}
        reason={reason}
        onReasonChange={setReason}
        pending={mutation.isPending}
        onSubmit={handleReviewAction}
      />

      {/* Explicit confirmation before changing organization status */}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`${
          action === "suspend" ? "Suspend" : "Reactivate"
        } organization?`}
        description={`Organization: ${organizationId}. Reason: ${reason.trim()}. ${
          action === "suspend"
            ? "Members will lose access while this organization is suspended."
            : "Approved members will regain organization access, subject to eligibility rules."
        }`}
        confirmLabel="Confirm status change"
        pending={mutation.isPending}
        destructive={action === "suspend"}
        onConfirm={() => mutation.mutate()}
      />
    </section>
  );
}

export default PlatformOrganizationsPage;
