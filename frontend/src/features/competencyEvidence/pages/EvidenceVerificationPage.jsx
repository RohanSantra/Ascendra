import { useDeferredValue, useState } from "react";
import { toast } from "sonner";
import { CircleAlert, ClipboardCheck, Clock3 } from "@/components/ui/icons.jsx";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import {
  CollectionSkeleton,
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { EvidenceAttachment } from "../components/EvidenceAttachment.jsx";

import {
  evidenceTypeLabels,
  evidenceTypes,
  rejectEvidenceSchema
} from "@/features/competencyEvidence/schemas/evidence.schema.js";

import {
  useApproveEvidence,
  usePendingEvidence,
  usePendingEvidenceDetail,
  useRejectEvidence
} from "@/features/competencyEvidence/hooks/useEvidence.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

const PAGE_SIZE = 10;

/**
 * Formats evidence dates consistently in the user's local timezone.
 *
 * Invalid or missing dates are presented as unavailable rather than
 * exposing an invalid date string in the review interface.
 *
 * @name formatEvidenceDate
 */
function formatEvidenceDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium"
  }).format(date);
}

/**
 * Generates a visual identity for the trainer using their initials.
 *
 * @name getInitials
 */
function getInitials(firstName, lastName) {
  const initials = [firstName, lastName]
    .filter(Boolean)
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("");

  return initials || "T";
}

/**
 * Displays structured evidence-specific information.
 *
 * Dates, boolean values and ordinary text are formatted consistently
 * without assuming every evidence category has identical fields.
 *
 * @name EvidenceDetails
 */
function EvidenceDetails({ details = {} }) {
  const entries = Object.entries(details).filter(
    ([, value]) => value !== undefined && value !== null && value !== ""
  );

  if (entries.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No additional details were provided.
      </p>
    );
  }

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {entries.map(([key, value]) => {
        const label = key
          .replace(/([A-Z])/g, " $1")
          .replace(/^./, (character) => character.toUpperCase());

        const isDate =
          key.toLowerCase().includes("date") ||
          ["issuedAt", "expiresAt", "takenAt"].includes(key);

        const displayValue =
          typeof value === "boolean"
            ? value
              ? "Yes"
              : "No"
            : isDate
              ? formatEvidenceDate(value)
              : String(value);

        return (
          <div key={key} className="min-w-0">
            <dt className="text-muted-foreground text-xs font-medium">
              {label}
            </dt>

            <dd className="text-foreground mt-1 text-sm font-medium break-words">
              {displayValue}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * Displays populated competency and skill references returned by the
 * administrator evidence-review API.
 *
 * @name ReferenceBadges
 */
function ReferenceBadges({ title, references = [] }) {
  const safeReferences = Array.isArray(references) ? references : [];

  return (
    <section className="min-w-0 space-y-3">
      <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
        {title}
      </h4>

      {safeReferences.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No associations provided.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {safeReferences.map((reference, index) => {
            const isPopulated =
              typeof reference === "object" && reference !== null;

            const label = isPopulated
              ? (reference.name ?? "Unnamed reference")
              : reference;

            const referenceKey = isPopulated
              ? (reference.id ?? reference._id ?? `${label}-${index}`)
              : `${reference}-${index}`;

            return (
              <Badge key={referenceKey} tone="neutral">
                {label}
              </Badge>
            );
          })}
        </div>
      )}
    </section>
  );
}

/**
 * Presents one pending evidence record in either Grid or Rows layout.
 *
 * The same record information and review actions are shared across both
 * layouts to keep the experience consistent.
 *
 * Full evidence details are fetched only when the administrator expands
 * the record, avoiding unnecessary detail requests while browsing.
 *
 * @name PendingEvidenceCard
 */
function PendingEvidenceCard({
  evidence,
  organizationId,
  view,
  onApprove,
  onReject,
  isApproving,
  isRejecting
}) {
  const [expanded, setExpanded] = useState(false);
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const detailQuery = usePendingEvidenceDetail(
    organizationId,
    expanded ? evidence.id : null
  );

  const details = detailQuery.data ?? evidence;
  const user = details.user ?? evidence.user;

  const trainerName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Trainer";

  const initials = getInitials(user?.firstName, user?.lastName);

  const evidenceType =
    evidenceTypeLabels[evidence.type] ?? evidence.type ?? "Other";

  const rejectionFormId = `evidence-rejection-${evidence.id}`;
  const rejectionReasonId = `evidence-reason-${evidence.id}`;

  const isRow = view === "list";
  const isActionOnly = view === "tableActions";
  const CardContainer = isActionOnly ? "div" : "article";

  /**
   * Validates rejection feedback against the shared API contract.
   *
   * A failed request leaves the form open so the administrator can retry.
   */
  async function handleRejection(event) {
    event.preventDefault();

    const result = rejectEvidenceSchema.safeParse({ reason });

    if (!result.success) {
      setReasonError(
        result.error.flatten().fieldErrors.reason?.[0] ??
          "Enter a valid rejection reason."
      );
      return;
    }

    setReasonError("");

    try {
      await onReject(result.data.reason);

      setShowRejectionForm(false);
      setReason("");
    } catch {
      // The parent handles and displays the API error.
    }
  }

  /**
   * Resets the rejection draft when the administrator cancels.
   */
  function handleCancelRejection() {
    setShowRejectionForm(false);
    setReason("");
    setReasonError("");
  }

  /**
   * Opens or closes the lazy-loaded evidence detail panel.
   */
  function toggleDetails() {
    setExpanded((current) => {
      if (!current) {
        setShowRejectionForm(false);
        setReasonError("");
      }

      return !current;
    });
  }

  /**
   * Opens or closes the rejection workflow.
   */
  function toggleRejectionForm() {
    setShowRejectionForm((current) => {
      if (!current) {
        setExpanded(false);
      }

      return !current;
    });

    setReasonError("");
  }

  const reviewActions = isActionOnly ? (
    <TableActionsMenu
      label={`Review actions for ${evidence.title}`}
      className="w-full sm:w-auto"
      primary={
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-haspopup="dialog"
          aria-controls={`evidence-details-${evidence.id}`}
          onClick={toggleDetails}
        >
          {expanded ? "Hide details" : "Review details"}
        </Button>
      }
      actions={[
        {
          label: showRejectionForm ? "Cancel rejection" : "Reject",
          danger: true,
          disabled: isApproving || isRejecting,
          onSelect: toggleRejectionForm
        },
        {
          label: isApproving ? "Verifying…" : "Approve",
          disabled: isApproving || isRejecting,
          onSelect: onApprove
        }
      ]}
    />
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-haspopup="dialog"
        aria-controls={`evidence-details-${evidence.id}`}
        onClick={toggleDetails}
      >
        {expanded ? "Hide details" : "Review details"}
      </Button>

      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isApproving || isRejecting}
        aria-haspopup="dialog"
        aria-controls={rejectionFormId}
        onClick={toggleRejectionForm}
      >
        {showRejectionForm ? "Cancel" : "Reject"}
      </Button>

      <Button
        type="button"
        size="sm"
        disabled={isApproving || isRejecting}
        onClick={onApprove}
      >
        {isApproving ? "Verifying…" : "Approve"}
      </Button>
    </div>
  );

  return (
    <CardContainer
      className={
        isActionOnly
          ? "w-full min-w-0"
          : isRow
            ? "group hover:bg-muted/20 min-w-0 px-4 py-5 transition-colors sm:px-5"
            : "border-border bg-card hover:bg-muted/10 flex min-w-0 flex-col rounded-xl border p-4 transition-colors sm:p-5"
      }
    >
      <div
        className={
          isActionOnly
            ? "contents"
            : isRow
              ? "flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6"
              : "flex min-w-0 flex-1 flex-col"
        }
      >
        <div
          className={
            isActionOnly ? "hidden" : "flex min-w-0 flex-1 items-start gap-3"
          }
        >
          <div
            className="border-border bg-muted text-foreground flex size-10 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold"
            aria-hidden="true"
          >
            {initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground min-w-0 text-base leading-snug font-semibold break-words">
                {evidence.title}
              </h3>

              <Badge
                tone="warning"
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Clock3 className="size-3.5" aria-hidden="true" />
                Pending
              </Badge>
            </div>

            <p className="text-foreground mt-1 text-sm font-medium">
              {trainerName}
            </p>

            {user?.email && (
              <p className="text-muted-foreground mt-0.5 text-xs break-all">
                {user.email}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{evidenceType}</Badge>

              <span className="text-muted-foreground text-xs">
                Submitted {formatEvidenceDate(evidence.createdAt)}
              </span>
            </div>

            {evidence.description && (
              <p
                className={`text-muted-foreground mt-4 text-sm leading-relaxed whitespace-pre-wrap ${
                  isRow ? "lg:max-w-3xl" : "line-clamp-3"
                }`}
              >
                {evidence.description}
              </p>
            )}
          </div>
        </div>

        {isActionOnly ? (
          <div className="w-full min-w-0">{reviewActions}</div>
        ) : isRow ? (
          <div className="border-border flex shrink-0 flex-wrap items-center gap-2 border-t pt-4 lg:border-t-0 lg:pt-0">
            {reviewActions}
          </div>
        ) : (
          <div className="border-border mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <span className="text-muted-foreground text-xs">
              Evidence submission
            </span>

            {reviewActions}
          </div>
        )}
      </div>

      {/* Lazy-loaded evidence details */}
      {expanded && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              setExpanded(false);
            }
          }}
          title="Evidence review"
          footer={
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                variant="outline"
                disabled={isApproving || isRejecting}
                onClick={() => {
                  setExpanded(false);
                  setShowRejectionForm(true);
                }}
              >
                Reject
              </Button>

              <Button disabled={isApproving || isRejecting} onClick={onApprove}>
                {isApproving ? "Verifying..." : "Approve evidence"}
              </Button>
            </div>
          }
          busy={isApproving || isRejecting}
          protectChanges={false}
          size="lg"
        >
          <div id={`evidence-details-${evidence.id}`} className="space-y-6">
            {detailQuery.isLoading && (
              <SectionSkeleton
                label="Loading evidence details"
                variant="evidenceDetails"
              />
            )}

            {detailQuery.isError && (
              <div className="space-y-3" role="alert">
                <p className="text-destructive text-sm">
                  {detailQuery.error?.message ??
                    "Unable to load evidence details."}
                </p>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={detailQuery.isFetching}
                  onClick={() => detailQuery.refetch()}
                >
                  {detailQuery.isFetching ? "Retrying..." : "Try again"}
                </Button>
              </div>
            )}

            {!detailQuery.isLoading && !detailQuery.isError && (
              <>
                <section className="space-y-4">
                  <div>
                    <h4 className="text-foreground text-sm font-semibold">
                      Evidence information
                    </h4>

                    <p className="text-muted-foreground mt-1 text-xs">
                      Submitted details associated with this record
                    </p>
                  </div>

                  <EvidenceDetails details={details.details} />
                </section>

                <div className="border-border grid gap-6 border-t pt-5 sm:grid-cols-2">
                  <ReferenceBadges
                    title="Associated competencies"
                    references={details.competencies}
                  />

                  <ReferenceBadges
                    title="Associated skills"
                    references={details.skills}
                  />
                </div>

                <section className="border-border border-t pt-5">
                  <h4 className="text-foreground mb-3 text-sm font-semibold">
                    Supporting document
                  </h4>

                  <EvidenceAttachment
                    organizationId={organizationId}
                    evidenceId={evidence.id}
                    file={details.file}
                  />
                </section>
              </>
            )}
          </div>
        </ResponsivePanel>
      )}

      {/* Rejection feedback */}
      {showRejectionForm && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              handleCancelRejection();
            }
          }}
          title="Reject evidence"
          description="Provide clear feedback explaining why this evidence cannot be verified."
          busy={isRejecting}
          protectChanges
          size="lg"
        >
          <form
            id={rejectionFormId}
            className="border-border bg-muted/20 space-y-5 border-t p-5 sm:p-6"
            onSubmit={handleRejection}
            noValidate
          >
            <div>
              <h4 className="text-foreground text-sm font-semibold">
                Rejection feedback
              </h4>

              <p className="text-muted-foreground mt-1 text-xs leading-5">
                The trainer's evidence record will retain this feedback so they
                can understand what needs to be corrected.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={rejectionReasonId}
                  className="text-foreground text-sm font-medium"
                >
                  Reason for rejection
                  <span className="text-destructive ml-1">*</span>
                </label>

                <span className="text-muted-foreground text-xs tabular-nums">
                  {reason.length}/1000
                </span>
              </div>

              <textarea
                id={rejectionReasonId}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);

                  if (reasonError) {
                    setReasonError("");
                  }
                }}
                rows={5}
                maxLength={1000}
                required
                aria-invalid={Boolean(reasonError)}
                aria-describedby={
                  reasonError
                    ? `${rejectionReasonId}-error`
                    : `${rejectionReasonId}-hint`
                }
                className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring focus-visible:ring-offset-background w-full resize-y rounded-xl border px-3.5 py-3 text-sm transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                placeholder="Explain what is missing or why this evidence cannot be verified."
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  id={`${rejectionReasonId}-hint`}
                  className="text-muted-foreground text-xs"
                >
                  Minimum 3 characters · Maximum 1,000 characters
                </p>
              </div>

              {reasonError && (
                <p
                  id={`${rejectionReasonId}-error`}
                  className="text-destructive text-sm"
                  role="alert"
                >
                  {reasonError}
                </p>
              )}
            </div>

            <div className="border-border flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRejecting}
                onClick={handleCancelRejection}
              >
                Cancel
              </Button>

              <Button
                type="submit"
                size="sm"
                variant="danger"
                disabled={isRejecting || isApproving}
              >
                {isRejecting ? "Rejecting..." : "Confirm rejection"}
              </Button>
            </div>
          </form>
        </ResponsivePanel>
      )}
    </CardContainer>
  );
}

/**
 * Evidence verification workspace for organization administrators.
 *
 * Preserves server-side search, evidence-type filtering, pagination,
 * lazy detail loading, attachment access, and existing mutation contracts.
 *
 * @name EvidenceVerificationPage
 */
export function EvidenceVerificationPage() {
  const membership = useCurrentOrganizationMembership();

  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  const organizationId = membership.organizationId;

  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useCollectionViewMode(
    "evidence-verification",
    "grid"
  );

  // Deferring search avoids issuing a request for every keystroke.
  const deferredSearch = useDeferredValue(search);

  const evidenceQuery = usePendingEvidence({
    organizationId,
    page,
    limit: PAGE_SIZE,
    type: type || undefined,
    search: deferredSearch,
    enabled: membership.role === "admin"
  });

  const approveMutation = useApproveEvidence();
  const rejectMutation = useRejectEvidence();

  const items = evidenceQuery.data?.items ?? [];
  const pagination = evidenceQuery.data?.pagination;

  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const totalEvidence = pagination?.total ?? items.length;

  const isSearchPending = search !== deferredSearch;
  const hasFilters = Boolean(search || type);

  /**
   * Approves one evidence record using the organization-scoped API.
   *
   * @param {string} evidenceId
   */
  async function handleApprove(evidenceId) {
    try {
      await approveMutation.mutateAsync({
        organizationId,
        evidenceId
      });

      toast.success("Evidence verified successfully.");
    } catch (error) {
      toast.error(error?.message || "Unable to verify evidence.");
    }
  }

  /**
   * Rejects one evidence record with validated administrator feedback.
   *
   * @param {string} evidenceId
   * @param {string} reason
   */
  async function handleReject(evidenceId, reason) {
    try {
      await rejectMutation.mutateAsync({
        organizationId,
        evidenceId,
        reason
      });

      toast.success("Evidence rejected. Feedback has been recorded.");
    } catch (error) {
      toast.error(error?.message || "Unable to reject evidence.");
      throw error;
    }
  }

  /**
   * Resets pagination whenever a server-side filter changes.
   *
   * @param {Function} callback
   */
  function updateFilter(callback) {
    callback();
    setPage(1);
  }

  /**
   * Clears all active queue filters.
   */
  function clearFilters() {
    setSearch("");
    setType("");
    setPage(1);
  }

  if (membership.isPending) {
    return (
      <SectionSkeleton
        label="Loading evidence submissions"
        variant="table"
        rows={5}
        columns={6}
      />
    );
  }

  if (membership.isError) {
    return (
      <Card role="alert">
        <p className="text-destructive text-sm">
          {membership.error?.message || "Unable to verify organization access."}
        </p>

        <Button
          type="button"
          className="mt-4"
          size="sm"
          variant="outline"
          onClick={() => membership.refetch()}
        >
          Try again
        </Button>
      </Card>
    );
  }

  if (!selectedOrganizationId || !organizationId) {
    return (
      <Card>
        <div className="py-5">
          <p className="text-foreground text-sm font-semibold">
            No organization selected
          </p>

          <p className="text-muted-foreground mt-1 text-sm">
            Select an organization to review competency evidence.
          </p>
        </div>
      </Card>
    );
  }

  if (membership.role !== "admin") {
    return (
      <Card>
        <div className="py-5">
          <p className="text-foreground text-sm font-semibold">
            Administrator access required
          </p>

          <p className="text-muted-foreground mt-1 text-sm">
            An organization administrator role is required to review competency
            evidence.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organization administration"
        title="Evidence verification"
        description="Review trainer-submitted qualifications, certifications, experience and assessment records. Verified evidence contributes to trainer competency calculations."
        help={{
          title: "Review evidence before it affects matching",
          content:
            "Open a submission to inspect its details and attached documents. Verify evidence that is supported by the submission or reject it with a clear reason. Only reviewed evidence contributes to trainer competency calculations."
        }}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={evidenceQuery.isFetching}
            onClick={() => evidenceQuery.refetch()}
          >
            {evidenceQuery.isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        }
      />

      {/* Unified evidence verification workspace */}
      <section className="min-w-0 space-y-3">
        {/* Workspace heading */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-foreground text-base font-semibold">
                Pending evidence
              </h2>

              {evidenceQuery.isFetching && !evidenceQuery.isLoading && (
                <Badge tone="neutral">Updating</Badge>
              )}
            </div>

            <p className="text-muted-foreground mt-1 text-sm">
              Review and verify evidence submitted by organization trainers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone="warning"
              className="inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Clock3 className="size-3.5" aria-hidden="true" />
              {totalEvidence} pending
            </Badge>
          </div>
        </div>

        <DataToolbar
          searchId="verification-search"
          searchLabel="Search pending evidence"
          searchPlaceholder="Search title or description..."
          searchValue={search}
          onSearchChange={(value) =>
            updateFilter(() => setSearch(value.slice(0, 200)))
          }
          filters={
            <DataToolbarSelect
              id="verification-type"
              label="Filter evidence by category"
              visibleLabel="Category"
              value={type}
              onChange={(event) =>
                updateFilter(() => setType(event.target.value))
              }
            >
              <option value="">All evidence types</option>
              {evidenceTypes.map((item) => (
                <option key={item} value={item}>
                  {evidenceTypeLabels[item]}
                </option>
              ))}
            </DataToolbarSelect>
          }
          resultCount={items.length}
          totalCount={totalEvidence}
          resultLabel="evidence records"
          isBusy={evidenceQuery.isFetching || isSearchPending}
          hasActiveFilters={hasFilters}
          onClearFilters={clearFilters}
          view={view}
          onViewChange={setView}
          viewLabel="Evidence review layout"
        />

        {/* Initial loading state */}
        {evidenceQuery.isLoading && (
          <CollectionSkeleton
            label="Loading pending evidence"
            view={view}
            rows={PAGE_SIZE}
            columns={5}
            cardVariant="evidenceCards"
          />
        )}

        {/* Request error state */}
        {!evidenceQuery.isLoading && evidenceQuery.isError && (
          <div
            className="border-destructive/30 bg-destructive/5 rounded-xl border px-5 py-10 text-center sm:py-14"
            role="alert"
          >
            <div className="bg-destructive/10 text-destructive mx-auto flex size-12 items-center justify-center rounded-2xl">
              <CircleAlert className="size-6" aria-hidden="true" />
            </div>

            <h3 className="text-foreground mt-4 text-sm font-semibold">
              Unable to load verification queue
            </h3>

            <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-relaxed">
              {evidenceQuery.error?.message ||
                "An unexpected error occurred while loading pending evidence."}
            </p>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-5"
              disabled={evidenceQuery.isFetching}
              onClick={() => evidenceQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        )}

        {/* Empty queue and empty filtered-result states */}
        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length === 0 && (
            <div className="border-border bg-card/50 rounded-xl border border-dashed px-5 py-10 text-center sm:py-14">
              <div
                className="border-border bg-muted relative mx-auto flex size-14 items-center justify-center rounded-2xl border text-transparent"
                aria-hidden="true"
              >
                <ClipboardCheck className="text-muted-foreground absolute size-6" />
                ◇
              </div>

              <h3 className="text-foreground mt-4 text-base font-semibold">
                {hasFilters ? "No matching evidence" : "All caught up"}
              </h3>

              <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-relaxed">
                {hasFilters
                  ? "No pending evidence records match your current search and category filters. Try adjusting or clearing your filters."
                  : "There are currently no evidence records waiting for verification. New trainer submissions will appear here."}
              </p>

              {hasFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-5"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>
          )}

        {/* Grid layout */}
        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length > 0 &&
          view === "grid" && (
            <div
              className="grid gap-3 sm:grid-cols-2"
              aria-label="Pending evidence records"
              aria-busy={evidenceQuery.isFetching}
            >
              {items.map((item) => (
                <PendingEvidenceCard
                  key={item.id}
                  evidence={item}
                  organizationId={organizationId}
                  view="grid"
                  onApprove={() => handleApprove(item.id)}
                  onReject={(reason) => handleReject(item.id, reason)}
                  isApproving={
                    approveMutation.isPending &&
                    approveMutation.variables?.evidenceId === item.id
                  }
                  isRejecting={
                    rejectMutation.isPending &&
                    rejectMutation.variables?.evidenceId === item.id
                  }
                />
              ))}
            </div>
          )}

        {/* Standardized rows layout */}
        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length > 0 &&
          view === "list" && (
            <DataTable
              caption="Pending trainer evidence"
              rows={items}
              getRowKey={(item) => item.id}
              rowHeader="evidence"
              columns={[
                {
                  key: "evidence",
                  label: "Evidence",
                  rowHeader: true,
                  render: (item) => (
                    <div className="min-w-0">
                      <p className="font-medium">{item.title}</p>
                      {item.description && (
                        <p className="text-muted-foreground mt-1 line-clamp-2 text-xs font-normal">
                          {item.description}
                        </p>
                      )}
                    </div>
                  )
                },
                {
                  key: "trainer",
                  label: "Trainer",
                  render: (item) => {
                    const trainer = item.user;
                    const name = [trainer?.firstName, trainer?.lastName]
                      .filter(Boolean)
                      .join(" ");

                    return (
                      <div className="min-w-0">
                        <p className="font-medium">{name || "Trainer"}</p>
                        {trainer?.email && (
                          <p className="text-muted-foreground mt-1 text-xs font-normal break-all">
                            {trainer.email}
                          </p>
                        )}
                      </div>
                    );
                  }
                },
                {
                  key: "type",
                  label: "Evidence type",
                  render: (item) => (
                    <Badge tone="neutral">
                      {evidenceTypeLabels[item.type] ?? item.type ?? "Other"}
                    </Badge>
                  )
                },
                {
                  key: "submittedAt",
                  label: "Submitted",
                  render: (item) => formatEvidenceDate(item.createdAt)
                },
                {
                  key: "actions",
                  label: "Actions",
                  width: "19rem",
                  actionMenu: false,
                  render: (item) => (
                    <PendingEvidenceCard
                      evidence={item}
                      organizationId={organizationId}
                      view="tableActions"
                      onApprove={() => handleApprove(item.id)}
                      onReject={(reason) => handleReject(item.id, reason)}
                      isApproving={
                        approveMutation.isPending &&
                        approveMutation.variables?.evidenceId === item.id
                      }
                      isRejecting={
                        rejectMutation.isPending &&
                        rejectMutation.variables?.evidenceId === item.id
                      }
                    />
                  )
                }
              ]}
            />
          )}

        {/* Server-side pagination */}
        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length > 0 && (
            <div className="border-border bg-muted/10 flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-muted-foreground text-sm">
                Page{" "}
                <span className="text-foreground font-medium tabular-nums">
                  {page}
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
                  disabled={page <= 1 || evidenceQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || evidenceQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
      </section>
    </div>
  );
}
