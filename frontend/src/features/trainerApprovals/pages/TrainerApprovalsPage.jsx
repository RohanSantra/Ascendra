import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import {
  useApproveTrainer,
  usePendingTrainerApprovals,
  useRejectTrainer
} from "@/features/trainerApprovals/hooks/useTrainerApprovals.js";

import { trainerApprovalRejectionSchema } from "@/features/trainerApprovals/schemas/trainerApproval.schema.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 10;
const EMPTY_TRAINERS = Object.freeze([]);

/**
 * Creates readable initials for a trainer avatar.
 *
 * @param {object | null | undefined} user
 * @returns {string}
 */
function getTrainerInitials(user) {
  const initials = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("");

  return initials || "T";
}

/**
 * Returns a safe display name for the trainer.
 *
 * @param {object | null | undefined} user
 * @returns {string}
 */
function getTrainerName(user) {
  const name = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return name || "Trainer";
}

/**
 * Checks whether a trainer matches the search term.
 *
 * Search is intentionally performed against the records already loaded
 * for the current server-paginated page. It does not change the API contract.
 *
 * @param {object} trainer
 * @param {string} searchTerm
 * @returns {boolean}
 */
function matchesTrainerSearch(trainer, searchTerm) {
  const normalizedSearch = searchTerm.trim().toLowerCase();

  if (!normalizedSearch) return true;

  const user = trainer.user ?? {};
  const professionalDetails = trainer.professionalDetails ?? {};

  const searchableValues = [
    getTrainerName(user),
    user.email,
    professionalDetails.specialization,
    professionalDetails.currentDesignation,
    professionalDetails.designation,
    professionalDetails.headline
  ];

  return searchableValues.some((value) =>
    String(value ?? "")
      .toLowerCase()
      .includes(normalizedSearch)
  );
}

/**
 * Displays professional information and evidence statistics.
 *
 * This component is intentionally separate from the queue row so that
 * administrators can inspect an applicant without making the queue dense.
 *
 * @param {{ trainer: object }} props
 */
export function TrainerDetails({ trainer }) {
  const professionalDetails = trainer.professionalDetails ?? {};
  const experience = trainer.experience ?? {};
  const evidenceStats = trainer.evidenceStats ?? {};
  const completion = trainer.completion ?? {};

  const completionPercentage = Math.min(
    100,
    Math.max(0, Number(completion.percentage) || 0)
  );

  const details = [
    {
      label: "Professional headline",
      value: professionalDetails.headline || "Not provided"
    },
    {
      label: "Current designation",
      value: professionalDetails.currentDesignation || "Not provided"
    },
    {
      label: "Specialization",
      value: professionalDetails.specialization || "Not provided"
    },
    {
      label: "Industry experience",
      value: `${experience.industryYears ?? 0} years`
    },
    {
      label: "Teaching experience",
      value: `${experience.teachingYears ?? 0} years`
    }
  ];

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center gap-2">
          <BriefcaseBusiness className="text-muted-foreground size-4" />
          <h3 className="text-foreground text-sm font-semibold">
            Professional information
          </h3>
        </div>

        <dl className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {details.map((detail) => (
            <div key={detail.label} className="min-w-0">
              <dt className="text-muted-foreground text-xs font-medium">
                {detail.label}
              </dt>
              <dd className="text-foreground mt-1.5 text-sm font-medium break-words">
                {detail.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-border border-t pt-5">
        <div className="flex items-center gap-2">
          <UserRound className="text-muted-foreground size-4" />
          <h3 className="text-foreground text-sm font-semibold">
            Professional biography
          </h3>
        </div>

        <p className="text-muted-foreground mt-3 text-sm leading-7 whitespace-pre-wrap">
          {professionalDetails.bio || "No professional biography provided."}
        </p>
      </section>

      <section className="border-border border-t pt-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="text-muted-foreground size-4" />
          <h3 className="text-foreground text-sm font-semibold">
            Profile verification
          </h3>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="border-border bg-muted/20 rounded-lg border p-4">
            <p className="text-muted-foreground text-xs font-medium">
              Verified evidence
            </p>

            <p className="text-foreground mt-2 text-2xl font-semibold tabular-nums">
              {evidenceStats.verified ?? 0}
              <span className="text-muted-foreground ml-1 text-sm font-normal">
                / {evidenceStats.total ?? 0}
              </span>
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              Verified submitted evidence items
            </p>
          </div>

          <div className="border-border bg-muted/20 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-muted-foreground text-xs font-medium">
                Profile completion
              </p>
              <span className="text-foreground text-sm font-semibold tabular-nums">
                {completionPercentage}%
              </span>
            </div>

            <div
              className="bg-muted mt-4 h-2 overflow-hidden rounded-full"
              role="progressbar"
              aria-label="Trainer profile completion"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={completionPercentage}
            >
              <div
                className="bg-primary h-full rounded-full transition-[width]"
                style={{ width: `${completionPercentage}%` }}
              />
            </div>

            <p className="text-muted-foreground mt-2 text-xs">
              Completed profile information
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * Renders the rejection form inside its own responsive panel.
 *
 * The server remains authoritative for the eligibility decision. Only the
 * validated rejection reason is passed to the existing mutation callback.
 *
 * @param {object} props
 */
function TrainerRejectionPanel({
  trainer,
  open,
  onOpenChange,
  onReject,
  isRejecting
}) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const reasonId = `trainer-reason-${trainer.id}`;

  /**
   * Validates the reason before submitting the rejection request.
   */
  async function handleSubmit(event) {
    event.preventDefault();

    const result = trainerApprovalRejectionSchema.safeParse({ reason });

    if (!result.success) {
      setReasonError(
        result.error.flatten().fieldErrors.reason?.[0] ??
          "Enter a valid rejection reason."
      );
      return;
    }

    setReasonError("");

    const rejected = await onReject(result.data.reason);

    if (rejected) {
      setReason("");
      onOpenChange(false);
    }
  }

  /**
   * Resets local form state whenever the panel is dismissed.
   */
  function handleOpenChange(nextOpen) {
    if (!nextOpen && !isRejecting) {
      setReason("");
      setReasonError("");
    }

    onOpenChange(nextOpen);
  }

  return (
    <ResponsivePanel
      open={open}
      onOpenChange={handleOpenChange}
      title="Decline trainer eligibility"
      description="Record a clear reason for declining this trainer's eligibility application."
      size="md"
      busy={isRejecting}
      protectChanges
    >
      <form onSubmit={handleSubmit} className="space-y-5 pt-2">
        <div className="border-border bg-muted/20 flex items-center gap-3 rounded-lg border p-3">
          <div className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold">
            {getTrainerInitials(trainer.user)}
          </div>

          <div className="min-w-0">
            <p className="text-foreground truncate text-sm font-semibold">
              {getTrainerName(trainer.user)}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {trainer.user?.email || "Email unavailable"}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor={reasonId}
            className="text-foreground block text-sm font-medium"
          >
            Reason for rejection
            <span className="text-destructive ml-1">*</span>
          </label>

          <textarea
            id={reasonId}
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
            disabled={isRejecting}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={
              reasonError ? `${reasonId}-error` : `${reasonId}-help`
            }
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring w-full resize-y rounded-md border px-3 py-2.5 text-sm leading-6 transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
            placeholder="Explain why this trainer does not currently meet the eligibility requirements..."
          />

          {reasonError ? (
            <p
              id={`${reasonId}-error`}
              className="text-destructive text-sm"
              role="alert"
            >
              {reasonError}
            </p>
          ) : (
            <div
              id={`${reasonId}-help`}
              className="text-muted-foreground flex flex-wrap justify-between gap-2 text-xs"
            >
              <span>Required · 3–1000 characters</span>
              <span className="tabular-nums">{reason.length}/1000</span>
            </div>
          )}
        </div>

        <div className="border-border flex flex-col-reverse items-stretch gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={isRejecting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            size="sm"
            variant="danger"
            className="w-full sm:w-auto"
            disabled={isRejecting}
          >
            {isRejecting ? "Rejecting…" : "Confirm rejection"}
          </Button>
        </div>
      </form>
    </ResponsivePanel>
  );
}

/**
 * Displays a compact trainer application with separate profile and
 * rejection panels.
 *
 * @param {object} props
 */
export function TrainerApprovalCard({
  trainer,
  onApprove,
  onReject,
  isApproving,
  isRejecting
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [showRejectionForm, setShowRejectionForm] = useState(false);

  const user = trainer.user;
  const busy = isApproving || isRejecting;

  const trainerName = getTrainerName(user);
  const initials = getTrainerInitials(user);
  const detailsId = `trainer-details-${trainer.id}`;

  /**
   * Opens the profile panel and closes the rejection panel.
   */
  function openProfile() {
    setShowRejectionForm(false);
    setShowDetails(true);
  }

  /**
   * Opens the rejection panel and closes the profile panel.
   */
  function openRejection() {
    setShowDetails(false);
    setShowRejectionForm(true);
  }

  return (
    <article className="hover:bg-muted/20 px-5 py-5 transition-colors sm:px-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            className="border-primary/15 bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-full border text-sm font-semibold"
            aria-hidden="true"
          >
            {initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground text-sm font-semibold sm:text-base">
                {trainerName}
              </h3>
              <Badge
                tone="warning"
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Clock3 className="size-3.5" aria-hidden="true" />
                Pending review
              </Badge>
            </div>

            <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Mail className="size-3.5 shrink-0" />
                <span className="break-all">
                  {user?.email || "Email unavailable"}
                </span>
              </span>

              {user?.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="size-3.5 shrink-0" />
                  {user.phone}
                </span>
              )}
            </div>

            <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <BriefcaseBusiness className="size-3.5" />
                {trainer.professionalDetails?.specialization ||
                  "Specialization not provided"}
              </span>

              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="size-3.5" />
                {trainer.experience?.industryYears ?? 0} years industry
                experience
              </span>
            </div>
          </div>
        </div>

        <div className="border-border flex justify-end border-t pt-4 xl:border-0 xl:pt-0">
          <TableActionsMenu
            label={`Actions for ${trainerName}`}
            actions={[
              {
                label: "View profile",
                icon: UserRound,
                disabled: busy,
                onSelect: openProfile
              },
              {
                label: "Reject trainer",
                icon: XCircle,
                danger: true,
                disabled: busy,
                onSelect: openRejection
              },
              {
                label: isApproving ? "Approving…" : "Approve trainer",
                icon: CheckCircle2,
                disabled: busy,
                onSelect: onApprove
              }
            ]}
          />
        </div>
      </div>

      <ResponsivePanel
        open={showDetails}
        onOpenChange={setShowDetails}
        title="Trainer profile"
        description={`Professional information submitted by ${trainerName}.`}
        size="lg"
        busy={busy}
        protectChanges={false}
        footer={
          <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={openRejection}
              className="w-full sm:w-auto"
            >
              Reject trainer
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={onApprove}
              className="w-full sm:w-auto"
            >
              {isApproving ? "Approving…" : "Approve trainer"}
            </Button>
          </div>
        }
      >
        <div id={detailsId} className="py-2">
          <TrainerDetails trainer={trainer} />
        </div>
      </ResponsivePanel>

      <TrainerRejectionPanel
        trainer={trainer}
        open={showRejectionForm}
        onOpenChange={setShowRejectionForm}
        onReject={onReject}
        isRejecting={isRejecting}
      />
    </article>
  );
}

/** Compact action set for the table layout, with profile and rejection drawers. */
function TrainerApprovalTableActions({
  trainer,
  isApproving,
  isRejecting,
  onApprove,
  onReject
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const busy = isApproving || isRejecting;
  const trainerName = getTrainerName(trainer.user);

  return (
    <>
      <TableActionsMenu
        label={`Actions for ${trainerName}`}
        primary={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setShowDetails(true)}
          >
            Review
          </Button>
        }
        actions={[
          {
            label: "Reject trainer",
            danger: true,
            disabled: busy,
            onSelect: () => setShowRejectionForm(true)
          },
          {
            label: isApproving ? "Approving…" : "Approve trainer",
            disabled: busy,
            onSelect: onApprove
          }
        ]}
      />

      <ResponsivePanel
        open={showDetails}
        onOpenChange={setShowDetails}
        title="Trainer profile"
        description={`Professional information submitted by ${trainerName}.`}
        size="lg"
        busy={busy}
        protectChanges={false}
        footer={
          <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setShowDetails(false);
                setShowRejectionForm(true);
              }}
              className="w-full sm:w-auto"
            >
              Reject trainer
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={onApprove}
              className="w-full sm:w-auto"
            >
              {isApproving ? "Approving…" : "Approve trainer"}
            </Button>
          </div>
        }
      >
        <div className="py-2">
          <TrainerDetails trainer={trainer} />
        </div>
      </ResponsivePanel>

      <TrainerRejectionPanel
        trainer={trainer}
        open={showRejectionForm}
        onOpenChange={setShowRejectionForm}
        onReject={onReject}
        isRejecting={isRejecting}
      />
    </>
  );
}

/**
 * Displays pending trainer eligibility requests for the selected organization.
 *
 * The organization ID scopes all requests. The backend remains authoritative
 * for authorization, approval, and rejection decisions.
 */
export function TrainerApprovalsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  // Remounting resets pagination and search when the organization changes.
  return <TrainerApprovalsContent key={organizationId} />;
}

/**
 * Owns queue data, local search, pagination, and approval mutations.
 */
function TrainerApprovalsContent() {
  const selectedOrganization = useOrganizationStore(
    (state) => state.selectedOrganization
  );

  const organizationId = selectedOrganization?.id;

  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useCollectionViewMode("trainer-approvals");

  const { data, isLoading, isError, error, refetch, isFetching } =
    usePendingTrainerApprovals({
      organizationId,
      page,
      limit: PAGE_SIZE
    });

  const approveTrainer = useApproveTrainer();
  const rejectTrainer = useRejectTrainer();

  const trainers = data?.items ?? EMPTY_TRAINERS;
  const pagination = data?.pagination;

  const totalRequests = pagination?.total ?? trainers.length;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const currentPage = pagination?.page ?? page;

  // Keep search local: the existing API returns only the current page.
  const filteredTrainers = useMemo(
    () =>
      trainers.filter((trainer) => matchesTrainerSearch(trainer, searchTerm)),
    [trainers, searchTerm]
  );

  /**
   * Approves a trainer eligibility request.
   *
   * The backend performs the authoritative eligibility transition.
   *
   * @param {string} profileId
   */
  async function handleApprove(profileId) {
    try {
      await approveTrainer.mutateAsync({
        organizationId,
        profileId
      });

      toast.success("Trainer eligibility approved.");
    } catch (mutationError) {
      toast.error(mutationError?.message || "Unable to approve this trainer.");
    }
  }

  /**
   * Rejects a trainer eligibility request with a validated reason.
   *
   * @param {string} profileId
   * @param {string} reason
   * @returns {Promise<boolean>}
   */
  async function handleReject(profileId, reason) {
    try {
      await rejectTrainer.mutateAsync({
        organizationId,
        profileId,
        reason
      });

      toast.success("Trainer eligibility rejected.");
      return true;
    } catch (mutationError) {
      toast.error(mutationError?.message || "Unable to reject this trainer.");

      return false;
    }
  }

  if (!organizationId) {
    return (
      <section className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Organization management"
          title="Trainer approvals"
          description="Review professional profiles and manage trainer eligibility applications."
        />

        <Card className="px-5 py-12">
          <div className="mx-auto max-w-md text-center">
            <div className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-xl">
              <Users className="size-5" />
            </div>

            <h2 className="text-foreground mt-4 text-sm font-semibold">
              No organization selected
            </h2>

            <p className="text-muted-foreground mt-1.5 text-sm leading-6">
              Select an organization to view its pending trainer approvals.
            </p>
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organization management"
        title="Trainer approvals"
        description="Review professional profiles, assess trainer experience, and manage eligibility applications."
        help={{
          title: "Reviewing trainer eligibility",
          content:
            "This queue contains trainers who requested eligibility in the selected organization. Search the current page, review the submitted profile, then approve or reject with a reason."
        }}
      />

      <DataToolbar
        searchId="trainer-approval-search"
        searchLabel="Search trainer applicants"
        searchPlaceholder="Search name, email, specialization..."
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        resultCount={filteredTrainers.length}
        totalCount={totalRequests}
        resultLabel="applicants"
        isBusy={isFetching}
        hasActiveFilters={Boolean(searchTerm.trim())}
        onClearFilters={() => setSearchTerm("")}
        view={viewMode}
        onViewChange={setViewMode}
        viewLabel="Trainer approval display mode"
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isFetching}
            className="w-full sm:w-auto"
            onClick={() => refetch()}
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={isFetching ? "animate-spin" : ""}
            />
            {isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      {/* Queue content */}
      <div className="min-w-0 space-y-3">
        {isLoading ? (
          <CollectionSkeleton
            label="Loading trainer approvals"
            view={viewMode}
            cardVariant="trainerApprovalCards"
            rows={5}
            columns={6}
          />
        ) : isError ? (
          <Card role="alert" className="border-destructive/30 space-y-4">
            <div className="flex items-start gap-3">
              <div className="bg-destructive/10 text-destructive grid size-9 shrink-0 place-items-center rounded-lg">
                <XCircle className="size-4" />
              </div>

              <div>
                <h3 className="text-foreground text-sm font-semibold">
                  Unable to load trainer approvals
                </h3>

                <p className="text-muted-foreground mt-1 text-sm leading-6">
                  {error?.message ||
                    "Something went wrong while retrieving trainer applications."}
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              Try again
            </Button>
          </Card>
        ) : trainers.length === 0 ? (
          <Card className="px-5 py-12 sm:py-14">
            <div className="mx-auto max-w-md text-center">
              <div className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-xl">
                <CheckCircle2 className="size-5" />
              </div>

              <h3 className="text-foreground mt-4 text-sm font-semibold">
                Your trainer review queue is clear
              </h3>

              <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                There are currently no pending trainer eligibility applications.
                New applications will appear here when trainers submit their
                profiles for review.
              </p>
            </div>
          </Card>
        ) : (
          <>
            {filteredTrainers.length === 0 ? (
              <Card className="px-5 py-12 sm:py-14">
                <div className="mx-auto max-w-md text-center">
                  <div className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-xl">
                    <Search className="size-5" />
                  </div>
                  <h3 className="text-foreground mt-4 text-sm font-semibold">
                    No matching trainers found
                  </h3>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                    No applicants on this page match "{searchTerm}". Try a
                    different name, email, or professional keyword.
                  </p>
                </div>
              </Card>
            ) : viewMode === "grid" ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {filteredTrainers.map((trainer) => {
                  const isApproving =
                    approveTrainer.isPending &&
                    approveTrainer.variables?.profileId === trainer.id;
                  const isRejecting =
                    rejectTrainer.isPending &&
                    rejectTrainer.variables?.profileId === trainer.id;

                  return (
                    <Card key={trainer.id} className="overflow-hidden p-0">
                      <TrainerApprovalCard
                        trainer={trainer}
                        isApproving={isApproving}
                        isRejecting={isRejecting}
                        onApprove={() => handleApprove(trainer.id)}
                        onReject={(reason) => handleReject(trainer.id, reason)}
                      />
                    </Card>
                  );
                })}
              </div>
            ) : (
              <DataTable
                caption="Pending trainer approvals"
                rows={filteredTrainers}
                getRowKey={(trainer) => trainer.id}
                rowHeader="trainer"
                columns={[
                  {
                    key: "trainer",
                    label: "Trainer",
                    rowHeader: true,
                    render: (trainer) => (
                      <div className="min-w-0">
                        <p className="font-medium">
                          {getTrainerName(trainer.user)}
                        </p>
                        <p className="text-muted-foreground mt-1 text-xs font-normal">
                          {trainer.user?.email || "Email unavailable"}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "specialization",
                    label: "Specialization",
                    render: (trainer) =>
                      trainer.professionalDetails?.specialization ||
                      "Not provided"
                  },
                  {
                    key: "experience",
                    label: "Experience",
                    render: (trainer) =>
                      `${trainer.experience?.industryYears ?? 0} years industry · ${trainer.experience?.teachingYears ?? 0} years teaching`
                  },
                  {
                    key: "evidence",
                    label: "Verified evidence",
                    render: (trainer) => {
                      const stats = trainer.evidenceStats ?? {};
                      return `${stats.verified ?? 0} / ${stats.total ?? 0}`;
                    }
                  },
                  {
                    key: "completion",
                    label: "Profile completion",
                    numeric: true,
                    render: (trainer) =>
                      `${Math.min(100, Math.max(0, Number(trainer.completion?.percentage) || 0))}%`
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "16rem",
                    actionMenu: false,
                    render: (trainer) => {
                      const isApproving =
                        approveTrainer.isPending &&
                        approveTrainer.variables?.profileId === trainer.id;
                      const isRejecting =
                        rejectTrainer.isPending &&
                        rejectTrainer.variables?.profileId === trainer.id;

                      return (
                        <TrainerApprovalTableActions
                          trainer={trainer}
                          isApproving={isApproving}
                          isRejecting={isRejecting}
                          onApprove={() => handleApprove(trainer.id)}
                          onReject={(reason) =>
                            handleReject(trainer.id, reason)
                          }
                        />
                      );
                    }
                  }
                ]}
              />
            )}
          </>
        )}
      </div>

      {/* Server-driven pagination remains independent of local search. */}
      {!isLoading && !isError && trainers.length > 0 && (
        <nav
          aria-label="Trainer approval pagination"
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
              disabled={currentPage <= 1 || isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={currentPage >= totalPages || isFetching}
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
            >
              Next
            </Button>
          </div>
        </nav>
      )}
    </section>
  );
}
