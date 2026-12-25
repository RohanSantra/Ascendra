import { Link, useSearchParams } from "react-router";
import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { TableSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import {
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileText,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRound,
  X
} from "@/components/ui/icons.jsx";

import {
  useApproveOrganizationApplication,
  usePendingOrganizationApplications,
  useRejectOrganizationApplication
} from "@/features/organizations/hooks/useOrganizationApplications.js";

import { useAuthStore } from "@/stores/auth.store.js";

import {
  listOrganizationApplicationDocuments,
  organizationApplicationDocumentKeys
} from "@/features/organizations/api/organizationApplicationDocuments.api.js";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { OrganizationLogo } from "@/features/organizations/components/OrganizationLogo.jsx";

/** Number of applications requested per page. */
const PAGE_SIZE = 10;

function CardSelectionNotice({ onClear }) {
  return (
    <div
      role="status"
      className="border-border bg-muted/25 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="text-foreground text-sm font-semibold">
          Selected application
        </p>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-5">
          This queue is focused on the organisation selected from the directory.
          Clear the selection to review all pending applications.
        </p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onClear}>
        View all applications
      </Button>
    </div>
  );
}

/**
 * Formats an ISO date for application metadata.
 * Invalid or absent values are displayed safely.
 */
function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Resolves the application identifier consistently.
 * Supports both API identifier conventions without changing the API contract.
 */
function getApplicationId(application) {
  return application?.id ?? application?._id ?? null;
}

/** Shared section heading for consistent page hierarchy. */
function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-primary mb-1 text-xs font-semibold tracking-wider uppercase">
            {eyebrow}
          </p>
        ) : null}

        <h2 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
          {title}
        </h2>

        {description ? (
          <p className="text-muted-foreground mt-1.5 max-w-2xl text-sm leading-6">
            {description}
          </p>
        ) : null}
      </div>

      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Small icon treatment shared by application metadata. */
function DetailIcon({ icon: Icon }) {
  return (
    <div className="bg-muted text-muted-foreground mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg">
      <Icon aria-hidden="true" className="size-4" />
    </div>
  );
}

/** Displays one piece of submitted organisation metadata. */
function ApplicationDetail({ icon: Icon, label, children }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <DetailIcon icon={Icon} />

      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-xs font-medium">{label}</p>

        <div className="text-foreground mt-1 text-sm leading-5 break-words">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Compact metric used by the application queue summary. */
function QueueMetric({ icon: Icon, label, value, description, emphasis }) {
  return (
    <article className="border-border bg-card flex min-w-0 items-center gap-4 rounded-xl border p-4 sm:p-5">
      <div
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
          emphasis
            ? "bg-warning/10 text-warning"
            : "bg-muted text-muted-foreground"
        }`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </div>

      <div className="min-w-0">
        <p className="text-muted-foreground text-xs font-medium">{label}</p>

        <p className="text-foreground mt-1 text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </p>

        {description ? (
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {description}
          </p>
        ) : null}
      </div>
    </article>
  );
}

/** Reusable empty or unavailable content treatment. */
function InlineMessage({ children, destructive = false }) {
  return (
    <p
      className={`text-xs leading-5 ${
        destructive ? "text-destructive" : "text-muted-foreground"
      }`}
    >
      {children}
    </p>
  );
}

/**
 * Supporting documents associated with one application.
 *
 * Each card owns its document query. The query is disabled until a valid
 * application identifier is available.
 */
function ApplicationDocuments({ applicationId }) {
  const documentsQuery = useQuery({
    queryKey: organizationApplicationDocumentKeys.list(applicationId),
    queryFn: () => listOrganizationApplicationDocuments(applicationId),
    enabled: Boolean(applicationId)
  });

  return (
    <section className="border-border border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-foreground text-sm font-semibold">
            Supporting documents
          </h4>

          <p className="text-muted-foreground mt-1 text-xs">
            Documents submitted with this application.
          </p>
        </div>

        {documentsQuery.data?.length ? (
          <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-xs font-medium tabular-nums">
            {documentsQuery.data.length}{" "}
            {documentsQuery.data.length === 1 ? "document" : "documents"}
          </span>
        ) : null}
      </div>

      {documentsQuery.isPending ? (
        <div className="mt-3 space-y-2" role="status">
          <div className="bg-muted h-10 animate-pulse rounded-lg" />
          <div className="bg-muted h-10 w-4/5 animate-pulse rounded-lg" />
          <span className="sr-only">Loading supporting documents...</span>
        </div>
      ) : documentsQuery.isError ? (
        <div className="border-destructive/20 bg-destructive/5 mt-3 rounded-lg border p-3">
          <InlineMessage destructive>
            {documentsQuery.error?.message ||
              "Unable to load supporting documents."}
          </InlineMessage>
        </div>
      ) : documentsQuery.data?.length ? (
        <ul className="mt-3 space-y-2">
          {documentsQuery.data.map((document) => (
            <li
              key={document.id}
              className="border-border bg-background flex min-w-0 flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <Building2 aria-hidden="true" className="size-4" />
                </div>

                <div className="min-w-0">
                  <p className="text-foreground truncate text-sm font-medium">
                    {document.title || "Supporting document"}
                  </p>

                  <p className="text-muted-foreground mt-0.5 truncate text-xs">
                    {document.originalName || "Original filename unavailable"}
                  </p>
                </div>
              </div>

              <Button size="sm" variant="outline" asChild>
                <Link
                  to={`/workspace/documents/${document.id}?applicationId=${applicationId}`}
                >
                  <FileText aria-hidden="true" className="size-4" />
                  View document
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="bg-muted/30 mt-3 rounded-lg px-4 py-4">
          <InlineMessage>
            No optional supporting documents were submitted.
          </InlineMessage>
        </div>
      )}
    </section>
  );
}

/**
 * Displays an individual pending organisation application.
 *
 * Approval and rejection require explicit confirmation. The backend remains
 * responsible for authorization and the actual application state transition.
 */
function ApplicationCard({
  application,
  onApprove,
  onReject,
  approving,
  rejecting
}) {
  const [reason, setReason] = useState("");
  const [confirmingApproval, setConfirmingApproval] = useState(false);
  const [confirmingRejection, setConfirmingRejection] = useState(false);

  const applicationId = getApplicationId(application);

  const applicant =
    application.createdBy && typeof application.createdBy === "object"
      ? application.createdBy
      : null;

  const applicantName = applicant
    ? [applicant.firstName, applicant.lastName].filter(Boolean).join(" ") ||
      "Unknown applicant"
    : "Unknown applicant";

  const isBusy = approving || rejecting;
  const lastSubmission = [...(application.reviewHistory ?? [])]
    .reverse()
    .find((entry) => ["submitted", "resubmitted"].includes(entry.action));

  /** Validates the reason before opening the rejection confirmation. */
  function handleReject(event) {
    event.preventDefault();

    const trimmedReason = reason.trim();

    if (trimmedReason.length < 3) {
      toast.error("Enter a rejection reason of at least 3 characters.");
      return;
    }

    if (trimmedReason.length > 500) {
      toast.error("The rejection reason cannot exceed 500 characters.");
      return;
    }

    setConfirmingRejection(true);
  }

  return (
    <article className="border-border bg-card overflow-hidden rounded-xl border transition-colors">
      {/* Application identity and review status. */}
      <div className="border-border flex flex-col gap-4 border-b p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <OrganizationLogo
            logo={application.logo}
            name={application.name || "Organization"}
            sizeClassName="size-12 rounded-xl"
          />

          <div className="min-w-0 flex-1">
            <h3 className="text-foreground text-base font-semibold tracking-tight break-words sm:text-lg">
              {application.name || "Unnamed organisation"}
            </h3>

            <p className="text-muted-foreground mt-1 font-mono text-xs break-all">
              {application.slug || "Workspace address unavailable"}
            </p>

            <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" className="size-3.5" />
                Submitted{" "}
                {formatDate(
                  lastSubmission?.occurredAt ?? application.createdAt
                )}
              </span>

              {applicant?.email ? (
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Mail aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="break-all">{applicant.email}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <Badge
          tone="warning"
          className="inline-flex w-fit shrink-0 items-center gap-1.5"
        >
          <CircleAlert aria-hidden="true" className="size-3.5" />
          Pending review
        </Badge>
      </div>

      {/* Application information and review workspace. */}
      <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="min-w-0 space-y-6 p-4 sm:p-5 lg:p-6">
          {/* Organisation overview. */}
          <section>
            <div className="flex items-center gap-2">
              <div className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-md">
                <Building2 aria-hidden="true" className="size-3.5" />
              </div>

              <h4 className="text-foreground text-sm font-semibold">
                Organisation overview
              </h4>
            </div>

            <p className="text-muted-foreground mt-3 text-sm leading-6 whitespace-pre-wrap">
              {application.description ||
                "No organisation description was provided."}
            </p>
          </section>

          {application.reviewHistory?.length > 1 ? (
            <section className="border-border border-t pt-5">
              <h4 className="text-foreground text-sm font-semibold">
                Previous review history
              </h4>
              <ol className="mt-3 space-y-3">
                {application.reviewHistory.map((entry) => (
                  <li key={entry.id} className="border-border border-l-2 pl-3">
                    <p className="text-foreground text-sm font-medium capitalize">
                      {entry.action}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {entry.actor?.name || "Organization applicant"} ·{" "}
                      {formatDate(entry.occurredAt)}
                    </p>
                    {entry.reason ? (
                      <p className="text-muted-foreground mt-1 text-sm leading-5">
                        {entry.reason}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {/* Submitted organisation information. */}
          <section className="border-border border-t pt-5">
            <h4 className="text-foreground text-sm font-semibold">
              Application details
            </h4>

            <div className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <ApplicationDetail icon={UserRound} label="Applicant">
                <p className="font-medium">{applicantName}</p>

                {applicant?.email ? (
                  <p className="text-muted-foreground mt-1 text-xs break-all">
                    {applicant.email}
                  </p>
                ) : null}
              </ApplicationDetail>

              {application.contactEmail ? (
                <ApplicationDetail icon={Mail} label="Organisation email">
                  {application.contactEmail}
                </ApplicationDetail>
              ) : null}

              {application.contactPhone ? (
                <ApplicationDetail icon={Phone} label="Organisation phone">
                  {application.contactPhone}
                </ApplicationDetail>
              ) : null}

              {application.address ? (
                <ApplicationDetail icon={MapPin} label="Organisation address">
                  {application.address}
                </ApplicationDetail>
              ) : null}
            </div>
          </section>

          {/* Supporting documents. */}
          {applicationId ? (
            <ApplicationDocuments applicationId={applicationId} />
          ) : (
            <section className="border-border border-t pt-5">
              <h4 className="text-foreground text-sm font-semibold">
                Supporting documents
              </h4>

              <p className="text-muted-foreground mt-2 text-xs">
                Document information is unavailable because this application
                does not have a valid identifier.
              </p>
            </section>
          )}
        </div>

        {/* Independent review decision panel. */}
        <aside className="border-border bg-muted/20 min-w-0 border-t p-4 sm:p-5 lg:border-t-0 lg:border-l lg:p-5">
          <div className="flex items-start gap-3">
            <div className="bg-background text-primary border-border flex size-10 shrink-0 items-center justify-center rounded-lg border">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </div>

            <div className="min-w-0">
              <h4 className="text-foreground text-sm font-semibold">
                Review decision
              </h4>

              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Verify the submitted information before making a decision.
              </p>
            </div>
          </div>

          {/* Approval workflow. */}
          <div className="border-border bg-card mt-5 rounded-lg border p-4">
            <div className="flex items-center gap-2">
              <div className="bg-success/10 text-success flex size-7 items-center justify-center rounded-md">
                <Check aria-hidden="true" className="size-4" />
              </div>

              <p className="text-foreground text-sm font-semibold">
                Approve application
              </p>
            </div>

            <p className="text-muted-foreground mt-3 text-xs leading-5">
              Approval activates the organisation and its initial administrator
              membership through the backend transaction.
            </p>

            <button
              type="button"
              onClick={() => setConfirmingApproval(true)}
              disabled={isBusy || !applicationId}
              className="bg-primary text-primary-foreground focus-visible:ring-ring mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {approving ? (
                <RefreshCw aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Check aria-hidden="true" className="size-4" />
              )}

              {approving ? "Approving..." : "Approve application"}
            </button>

            <ConfirmDialog
              open={confirmingApproval}
              onOpenChange={setConfirmingApproval}
              title="Approve organization application?"
              description={`Activate ${application.name || "this organisation"} and approve the applicant's initial administrator membership?`}
              confirmLabel="Confirm approval"
              pending={isBusy}
              onConfirm={() => onApprove(applicationId)}
            />
          </div>

          {/* Rejection workflow. */}
          <div className="border-border bg-card mt-4 rounded-lg border p-4">
            <div className="flex items-center gap-2">
              <div className="bg-destructive/10 text-destructive flex size-7 items-center justify-center rounded-md">
                <X aria-hidden="true" className="size-4" />
              </div>

              <p className="text-foreground text-sm font-semibold">
                Reject application
              </p>
            </div>

            <p className="text-muted-foreground mt-3 text-xs leading-5">
              Provide a clear reason so the applicant understands why the
              application cannot be approved.
            </p>

            <form onSubmit={handleReject} className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor={`rejection-reason-${applicationId}`}
                  className="text-foreground text-xs font-medium"
                >
                  Rejection reason
                </label>

                <textarea
                  id={`rejection-reason-${applicationId}`}
                  rows={4}
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Explain why this application cannot be approved..."
                  disabled={isBusy}
                  aria-describedby={`rejection-count-${applicationId}`}
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring w-full resize-y rounded-lg border px-3 py-2.5 text-sm leading-5 transition-shadow outline-none focus-visible:ring-2 disabled:opacity-60"
                />

                <div className="flex items-center justify-between gap-3">
                  <p
                    id={`rejection-count-${applicationId}`}
                    className="text-muted-foreground text-xs tabular-nums"
                    aria-live="polite"
                  >
                    {reason.length}/500 characters
                  </p>

                  <span className="text-muted-foreground text-xs">
                    Minimum 3 characters
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy || !applicationId || reason.trim().length < 3}
                className="border-destructive/40 text-destructive hover:bg-destructive/10 focus-visible:ring-ring inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
              >
                {rejecting ? (
                  <RefreshCw
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <X aria-hidden="true" className="size-4" />
                )}

                {rejecting ? "Rejecting..." : "Reject application"}
              </button>
            </form>

            <ConfirmDialog
              open={confirmingRejection}
              onOpenChange={setConfirmingRejection}
              title="Reject organization application?"
              description={`Reject ${application.name || "this organisation"}? Reason: ${reason.trim()}`}
              confirmLabel="Confirm rejection"
              destructive
              pending={isBusy}
              onConfirm={() =>
                onReject({
                  organizationId: applicationId,
                  reason: reason.trim()
                })
              }
            />
          </div>
        </aside>
      </div>

      {isBusy ? (
        <div
          className="border-border bg-muted/30 flex items-center gap-2 border-t px-4 py-3 sm:px-5"
          role="status"
          aria-live="polite"
        >
          <RefreshCw
            aria-hidden="true"
            className="text-muted-foreground size-3.5 animate-spin"
          />

          <p className="text-muted-foreground text-xs">
            {approving
              ? "Approving organisation application..."
              : "Rejecting organisation application..."}
          </p>
        </div>
      ) : null}
    </article>
  );
}

/** Loading skeleton for the application list. */
function ApplicationListSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading applications">
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="border-border bg-card overflow-hidden rounded-xl border"
        >
          <div className="border-border flex items-center gap-4 border-b p-5">
            <div className="bg-muted size-12 animate-pulse rounded-xl" />

            <div className="min-w-0 flex-1 space-y-2">
              <div className="bg-muted h-4 w-1/3 animate-pulse rounded" />
              <div className="bg-muted h-3 w-1/2 animate-pulse rounded" />
            </div>

            <div className="bg-muted hidden h-7 w-24 animate-pulse rounded-full sm:block" />
          </div>

          <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-4">
              <div className="bg-muted h-4 w-40 animate-pulse rounded" />
              <div className="bg-muted h-16 animate-pulse rounded-lg" />
              <div className="bg-muted h-24 animate-pulse rounded-lg" />
            </div>

            <div className="bg-muted h-64 animate-pulse rounded-lg" />
          </div>
        </div>
      ))}

      <span className="sr-only">Loading organisation applications...</span>
    </div>
  );
}

/** Empty state for application search and queue results. */
function ApplicationEmptyState({ searching, onClear }) {
  return (
    <div className="border-border bg-card rounded-xl border px-6 py-14 text-center sm:py-16">
      <div className="bg-muted text-muted-foreground mx-auto flex size-14 items-center justify-center rounded-xl">
        <Building2 aria-hidden="true" className="size-6" />
      </div>

      <h3 className="text-foreground mt-5 text-lg font-semibold tracking-tight">
        {searching ? "No matching applications" : "No pending applications"}
      </h3>

      <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
        {searching
          ? "No applications match your search. Try another organisation name or workspace address."
          : "Your organisation review queue is clear. New submissions will appear here when organisations apply to join Ascendra."}
      </p>

      {searching ? (
        <button
          type="button"
          onClick={onClear}
          className="text-primary focus-visible:ring-ring mt-5 inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
        >
          Clear search
        </button>
      ) : null}
    </div>
  );
}

/**
 * Platform administrator queue for organisation applications.
 *
 * Client-side role checks control presentation only. The backend independently
 * enforces platform-administrator authorization for every operation.
 */
export function OrganizationApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const applicationId = searchParams.get("applicationId");
  const invalidSelection = Boolean(
    applicationId && !/^[a-f\d]{24}$/i.test(applicationId)
  );
  const user = useAuthStore((state) => state.user);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useCollectionViewMode(
    "organization-application-review",
    "grid"
  );

  const deferredSearch = useDeferredValue(search.trim());

  const params = {
    page: applicationId ? 1 : page,
    limit: PAGE_SIZE,
    search: applicationId ? "" : deferredSearch,
    ...(applicationId && !invalidSelection && { applicationId })
  };

  const { data, isPending, isError, error, isFetching, refetch } =
    usePendingOrganizationApplications(params, {
      enabled: user?.platformRole === "platform_admin" && !invalidSelection
    });

  const approveApplication = useApproveOrganizationApplication();
  const rejectApplication = useRejectOrganizationApplication();

  if (user?.platformRole !== "platform_admin") {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <section className="border-border bg-card rounded-xl border p-6 sm:p-8">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </div>

          <h1 className="text-foreground mt-5 text-xl font-semibold tracking-tight">
            Platform administrator access required
          </h1>

          <p className="text-muted-foreground mt-2 text-sm leading-6">
            You do not have permission to review organisation applications.
            Contact your platform administrator if you believe this is an error.
          </p>
        </section>
      </div>
    );
  }

  if (invalidSelection)
    return (
      <Card
        role="alert"
        className="border-destructive/30 mx-auto w-full max-w-2xl space-y-4 border"
      >
        <div>
          <h1 className="text-foreground text-lg font-semibold">
            Application link unavailable
          </h1>
          <p className="text-muted-foreground mt-1 text-sm leading-5">
            This link does not identify a valid organization application.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setSearchParams({})}
        >
          View all pending applications
        </Button>
      </Card>
    );

  const applications = data?.applications ?? [];
  const pagination = data?.pagination;

  const total = pagination?.total ?? applications.length;

  const totalPages = Math.max(
    1,
    pagination?.totalPages ?? Math.ceil(total / PAGE_SIZE)
  );

  const firstResult = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastResult = Math.min(page * PAGE_SIZE, total);

  /** Submits an approval and reports the mutation result. */
  async function handleApprove(organizationId) {
    try {
      await approveApplication.mutateAsync(organizationId);
      toast.success("Organisation application approved.");
    } catch (mutationError) {
      toast.error(
        mutationError?.message || "Unable to approve this application."
      );
    }
  }

  /** Submits a rejection with the administrator-provided reason. */
  async function handleReject(payload) {
    try {
      await rejectApplication.mutateAsync(payload);
      toast.success("Organisation application rejected.");
    } catch (mutationError) {
      toast.error(
        mutationError?.message || "Unable to reject this application."
      );
    }
  }

  /** Resets pagination when the search query changes. */
  function handleSearchChange(value) {
    if (applicationId) setSearchParams({});
    setSearch(value);
    setPage(1);
  }

  /** Clears the active search and returns to the first result page. */
  function clearSearch() {
    setSearchParams({});
    setSearch("");
    setPage(1);
  }

  return (
    <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Platform workspace"
        title="Organization applications"
        description="Review submitted organization details and make an informed approval decision."
        icon={Building2}
        meta={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {total} pending {total === 1 ? "application" : "applications"} in
            the review queue
          </span>
        }
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        }
        footer={
          <>
            <span className="text-muted-foreground flex items-center gap-2 text-xs">
              Review submitted details and supporting documents.
            </span>
            <span className="text-muted-foreground flex items-center gap-2 text-xs">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  isError ? "bg-destructive" : "bg-success"
                }`}
              />
              {isError
                ? "Queue unavailable"
                : isFetching
                  ? "Updating applications"
                  : "Review queue connected"}
            </span>
          </>
        }
      />
      {/* Queue summary. */}
      <section className="space-y-4">
        <SectionHeading
          eyebrow="Overview"
          title="Review queue"
          description="Monitor the current onboarding workload and the results in your view."
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <QueueMetric
            icon={Building2}
            label="Pending applications"
            value={isPending || isError ? "—" : total.toLocaleString()}
            description="Total applications matching this view"
            emphasis
          />

          <QueueMetric
            icon={CalendarDays}
            label="Currently displayed"
            value={
              isPending || isError ? "—" : applications.length.toLocaleString()
            }
            description={`Page ${page} of ${totalPages}`}
          />
        </div>
      </section>

      <DataToolbar
        searchId="organization-application-search"
        searchLabel="Search organisation applications"
        searchPlaceholder="Search organisation name or workspace..."
        searchValue={search}
        onSearchChange={handleSearchChange}
        resultCount={applications.length}
        totalCount={total}
        resultLabel="pending applications"
        isBusy={isFetching}
        hasActiveFilters={Boolean(search)}
        onClearFilters={clearSearch}
        view={applicationId ? undefined : viewMode}
        onViewChange={applicationId ? undefined : setViewMode}
        viewLabel="Application review layout"
      />

      {applicationId && (
        <CardSelectionNotice
          applicationId={applicationId}
          onClear={clearSearch}
        />
      )}

      {/* Application results. */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            eyebrow="Onboarding"
            title="Applications awaiting review"
            description="Inspect each submission and make an informed approval decision."
          />

          {!isPending && !isError && total > 0 ? (
            <span className="text-muted-foreground text-xs tabular-nums sm:pb-1">
              {firstResult.toLocaleString()}–{lastResult.toLocaleString()} of{" "}
              {total.toLocaleString()}
            </span>
          ) : null}
        </div>

        {isFetching && !isPending ? (
          <div
            className="border-border bg-muted/30 flex items-center gap-2 rounded-lg border px-3 py-2.5"
            role="status"
            aria-live="polite"
          >
            <RefreshCw
              aria-hidden="true"
              className="text-muted-foreground size-3.5 animate-spin"
            />

            <p className="text-muted-foreground text-xs">
              Updating application results...
            </p>
          </div>
        ) : null}

        {isPending ? (
          !applicationId && viewMode === "list" ? (
            <TableSkeleton
              label="Loading organisation applications"
              rows={PAGE_SIZE}
              columns={5}
            />
          ) : (
            <ApplicationListSkeleton />
          )
        ) : isError ? (
          <div
            className="border-destructive/30 bg-destructive/5 rounded-xl border p-6 sm:p-8"
            role="alert"
          >
            <div className="bg-background text-destructive border-destructive/20 flex size-11 items-center justify-center rounded-xl border">
              <X aria-hidden="true" className="size-5" />
            </div>

            <h3 className="text-foreground mt-4 text-lg font-semibold">
              Unable to load applications
            </h3>

            <p className="text-muted-foreground mt-2 max-w-xl text-sm leading-6">
              {error?.message ||
                "An unexpected error occurred while retrieving applications."}
            </p>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetch()}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Try again
            </Button>
          </div>
        ) : applications.length === 0 ? (
          applicationId ? (
            <div role="status" className="rounded-xl border p-6">
              <h3 className="font-semibold">Application no longer pending</h3>
              <p className="text-muted-foreground mt-2 text-sm">
                This application may already have been reviewed or is no longer
                available.
              </p>
              <Link
                to="/workspace/platform-organizations"
                className="text-primary mt-3 inline-block underline"
              >
                Back to organization directory
              </Link>
            </div>
          ) : (
            <ApplicationEmptyState
              searching={Boolean(deferredSearch)}
              onClear={clearSearch}
            />
          )
        ) : (
          <>
            {applicationId || viewMode === "grid" ? (
              <div className="space-y-4">
                {applications.map((application) => {
                  const applicationId = getApplicationId(application);

                  return (
                    <ApplicationCard
                      key={applicationId}
                      application={application}
                      onApprove={handleApprove}
                      onReject={handleReject}
                      approving={
                        approveApplication.isPending &&
                        approveApplication.variables === applicationId
                      }
                      rejecting={
                        rejectApplication.isPending &&
                        rejectApplication.variables?.organizationId ===
                          applicationId
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <DataTable
                caption="Organization applications awaiting review"
                rows={applications}
                getRowKey={(application) => getApplicationId(application)}
                rowHeader="organization"
                columns={[
                  {
                    key: "organization",
                    label: "Organization",
                    rowHeader: true,
                    render: (application) => (
                      <div className="flex min-w-0 items-center gap-3">
                        <OrganizationLogo
                          logo={application.logo}
                          name={application.name || "Organization"}
                          sizeClassName="size-9 rounded-lg"
                        />
                        <div className="min-w-0">
                          <p className="font-medium">
                            {application.name || "Unnamed organisation"}
                          </p>
                          <p className="text-muted-foreground mt-1 text-xs font-normal break-all">
                            {application.slug ||
                              "Workspace address unavailable"}
                          </p>
                        </div>
                      </div>
                    )
                  },
                  {
                    key: "applicant",
                    label: "Applicant",
                    render: (application) => {
                      const applicant = application.createdBy;
                      const name = [applicant?.firstName, applicant?.lastName]
                        .filter(Boolean)
                        .join(" ");

                      return (
                        <div className="min-w-0">
                          <p className="font-medium">
                            {name || "Unknown applicant"}
                          </p>
                          {applicant?.email && (
                            <p className="text-muted-foreground mt-1 text-xs font-normal break-all">
                              {applicant.email}
                            </p>
                          )}
                        </div>
                      );
                    }
                  },
                  {
                    key: "createdAt",
                    label: "Submitted",
                    render: (application) => formatDate(application.createdAt)
                  },
                  {
                    key: "status",
                    label: "Status",
                    render: () => (
                      <Badge
                        tone="warning"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CircleAlert aria-hidden="true" className="size-3.5" />
                        Pending review
                      </Badge>
                    )
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "14rem",
                    render: (application) => (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          to={`/workspace/organization-applications?applicationId=${encodeURIComponent(getApplicationId(application))}`}
                          onClick={() => setPage(1)}
                        >
                          Review application
                        </Link>
                      </Button>
                    )
                  }
                ]}
              />
            )}

            {/* Pagination. */}
            <nav
              aria-label="Organisation application pagination"
              className="border-border flex flex-col gap-4 border-t pt-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-muted-foreground text-xs tabular-nums">
                Showing {firstResult.toLocaleString()}–
                {lastResult.toLocaleString()} of {total.toLocaleString()}{" "}
                applications
              </p>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page <= 1 || isFetching}
                  className="border-border bg-card text-foreground hover:bg-accent focus-visible:ring-ring inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                  Previous
                </button>

                <span className="text-muted-foreground min-w-16 text-center text-xs tabular-nums">
                  Page {page} / {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  disabled={page >= totalPages || isFetching}
                  className="border-border bg-card text-foreground hover:bg-accent focus-visible:ring-ring inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </div>
            </nav>
          </>
        )}
      </section>
    </div>
  );
}
