import {
  CandidateMatchDetails,
  ScoreBreakdown
} from "@/features/matching/components/CandidateMatchDetails.jsx";
import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { GitCompareArrows } from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataViewToggle } from "@/components/shared/DataViewToggle.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";

import { useTrainingRequirements } from "@/features/trainingRequirements/hooks/useTrainingRequirements.js";
import {
  useExecuteTrainerMatching,
  useMatchingHistory
} from "@/features/matching/hooks/useMatching.js";

import { useCreateTrainerAssignment } from "@/features/assignments/hooks/useTrainerAssignments.js";
import { createTrainerAssignmentSchema } from "@/features/assignments/schemas/trainerAssignment.schema.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

/**
 * Converts a normalized matching score into a percentage.
 *
 * @param {number} score
 * @returns {string}
 */
function formatScore(score) {
  if (!Number.isFinite(score)) return "—";

  return `${(score * 100).toFixed(1)}%`;
}

/**
 * Maps backend result tiers to readable labels and semantic badge tones.
 *
 * @param {string} tier
 */
function getTierPresentation(tier) {
  const presentation = {
    strong: { label: "Strong match", tone: "success" },
    partial: { label: "Partial match", tone: "warning" },
    none: { label: "Not suitable", tone: "neutral" }
  };

  return (
    presentation[tier] ?? {
      label: tier ?? "Unclassified",
      tone: "neutral"
    }
  );
}

/**
 * Formats a date using local calendar values for native date inputs.
 *
 * @param {Date} date
 */
function getLocalDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/** Normalize the matching API's trainerProfile reference for assignment calls. */
function getTrainerProfileId(result) {
  const reference = result?.trainerProfileId ?? result?.trainerProfile;

  if (typeof reference === "string") return reference;
  return reference?.id ?? reference?._id ?? null;
}

/**
 * Displays the outcome of a complete matching execution.
 *
 * @param {{ outcome: string }} props
 */
function MatchOutcome({ outcome }) {
  const labels = {
    strong_found: "Strong candidates found",
    partial_only: "Only partial matches found",
    none_suitable: "No suitable candidates found"
  };

  const descriptions = {
    strong_found:
      "The matching engine identified candidates with strong alignment to the requirement.",
    partial_only:
      "Candidates were identified, but some requirement gaps remain.",
    none_suitable:
      "No candidates met the suitability criteria for this requirement."
  };

  return (
    <div className="border-border bg-muted/20 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Execution outcome
        </p>

        <h3 className="text-foreground mt-1 font-semibold">
          {labels[outcome] ?? outcome}
        </h3>

        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          {descriptions[outcome] ?? "Matching execution completed."}
        </p>
      </div>

      <Badge
        tone={
          outcome === "strong_found"
            ? "success"
            : outcome === "partial_only"
              ? "warning"
              : "neutral"
        }
      >
        {outcome === "strong_found"
          ? "Strong results"
          : outcome === "partial_only"
            ? "Partial results"
            : "No suitable results"}
      </Badge>
    </div>
  );
}

/**
 * Creates a trainer assignment from a matching candidate.
 *
 * Backend validation remains authoritative for trainer eligibility,
 * capacity, and concurrent assignment protection.
 *
 * @param {Object} props
 */
function AssignTrainerForm({
  result,
  matchRunId,
  requirementId,
  onAssign,
  isPending,
  isAssigned,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  hideTrigger = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [validationError, setValidationError] = useState("");
  const trainerProfileId = getTrainerProfileId(result);

  const isAtCapacity = Boolean(result.atCapacity);
  const isUnsuitable = result.tier === "none";
  const panelOpen = controlledOpen ?? isOpen;
  const setPanelOpen = setControlledOpen ?? setIsOpen;

  const canAssign = Boolean(
    trainerProfileId && !isAtCapacity && !isUnsuitable && !isAssigned
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setValidationError("");

    const parsed = createTrainerAssignmentSchema.safeParse({
      matchRunId,
      trainerProfileId,
      startDate,
      endDate
    });

    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message || "Check the assignment details."
      );
      return;
    }

    const succeeded = await onAssign({
      requirementId,
      matchRunId,
      trainerProfileId,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate
    });

    if (succeeded) {
      setIsOpen(false);
      setStartDate("");
      setEndDate("");
    }
  }

  if (isAssigned) {
    return <Badge tone="success">Assignment created</Badge>;
  }

  if (isAtCapacity) {
    return (
      <span className="text-muted-foreground text-xs">
        Trainer currently at capacity
      </span>
    );
  }

  if (isUnsuitable) {
    return (
      <span className="text-muted-foreground text-xs">
        Candidate is not suitable for assignment
      </span>
    );
  }

  if (!trainerProfileId) {
    return (
      <span className="text-muted-foreground text-xs">
        Trainer profile identifier unavailable
      </span>
    );
  }

  return (
    <>
      {!hideTrigger && (
        <Button
          type="button"
          size="sm"
          onClick={() => setPanelOpen(true)}
          disabled={!canAssign || isPending}
        >
          Assign trainer
        </Button>
      )}

      <ResponsivePanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        title="Assign trainer"
        description="Choose the planned engagement dates for this trainer."
        busy={isPending}
        protectChanges
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="border-border bg-muted/20 rounded-xl border p-4">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Selected candidate
            </p>

            <p className="text-foreground mt-2 font-semibold">
              <MemberIdentity
                member={result.trainer ?? result.trainerId}
                fallback="Trainer name unavailable"
              />
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone={getTierPresentation(result.tier).tone}>
                {getTierPresentation(result.tier).label}
              </Badge>

              <span className="text-foreground text-sm font-semibold tabular-nums">
                {formatScore(result.score)} match
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`assignment-start-${trainerProfileId}`}
              className="text-foreground block text-sm font-medium"
            >
              Start date
            </label>

            <input
              id={`assignment-start-${trainerProfileId}`}
              type="date"
              required
              min={getLocalDateInputValue()}
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value);
                setValidationError("");
              }}
              className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-xl border px-3.5 py-3 text-sm outline-none focus-visible:ring-2"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`assignment-end-${trainerProfileId}`}
              className="text-foreground block text-sm font-medium"
            >
              End date
            </label>

            <input
              id={`assignment-end-${trainerProfileId}`}
              type="date"
              required
              min={startDate || getLocalDateInputValue()}
              value={endDate}
              onChange={(event) => {
                setEndDate(event.target.value);
                setValidationError("");
              }}
              className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-xl border px-3.5 py-3 text-sm outline-none focus-visible:ring-2"
            />
          </div>

          {validationError && (
            <p role="alert" className="text-destructive text-sm">
              {validationError}
            </p>
          )}

          <div className="border-border flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              loading={isPending}
              disabled={isPending || !startDate || !endDate}
            >
              Confirm assignment
            </Button>
          </div>
        </form>
      </ResponsivePanel>
    </>
  );
}

/**
 * Displays a matching candidate using the persisted matching snapshot.
 *
 * Supports grid and continuous row presentation without changing the
 * candidate's scoring or eligibility information.
 *
 * @param {Object} props
 */
function MatchResultCard({
  result,
  configSnapshot,
  matchRunId,
  requirementId,
  onAssign,
  isAssigning,
  isAssigned,
  view
}) {
  const tier = getTierPresentation(result.tier);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const actionOnly = view === "tableActions";
  const ResultContainer = actionOnly ? "div" : "article";
  const canOpenAssignment = Boolean(
    getTrainerProfileId(result) &&
    !result.atCapacity &&
    result.tier !== "none" &&
    !isAssigned
  );

  return (
    <ResultContainer
      className={
        actionOnly
          ? "w-full min-w-0"
          : `border-border bg-card hover:bg-muted/10 min-w-0 border transition-colors ${
              view === "grid"
                ? "flex flex-col rounded-xl p-4 sm:p-5"
                : "p-4 sm:p-5"
            }`
      }
    >
      <div
        className={
          actionOnly
            ? "contents"
            : view === "grid"
              ? "flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start"
              : "flex min-w-0 flex-col gap-5 lg:flex-row lg:items-start"
        }
      >
        <div
          className={
            actionOnly ? "hidden" : "flex min-w-0 flex-1 items-start gap-3"
          }
        >
          <div className="bg-muted text-foreground flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold tabular-nums">
            #{result.rank}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground min-w-0 text-sm font-semibold break-words">
                <MemberIdentity
                  member={result.trainer ?? result.trainerId}
                  fallback="Trainer name unavailable"
                />
              </h3>

              <Badge tone={tier.tone}>{tier.label}</Badge>
            </div>

            <p className="text-muted-foreground mt-1 text-xs">
              Trainer candidate
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {result.provisional && (
                <Badge tone="warning">Provisional evidence</Badge>
              )}

              {result.atCapacity && <Badge tone="warning">At capacity</Badge>}

              {result.failedMustHave?.length > 0 && (
                <Badge tone="danger">
                  {result.failedMustHave.length} mandatory gap
                  {result.failedMustHave.length === 1 ? "" : "s"}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div
          className={`flex shrink-0 items-center gap-3 ${
            actionOnly
              ? "hidden"
              : view === "grid"
                ? "bg-primary/5 w-full rounded-lg px-3 py-2 text-right sm:w-auto"
                : "lg:flex-col lg:items-end"
          }`}
        >
          <div
            className={
              view === "grid"
                ? "flex w-full min-w-0 items-center justify-between gap-4 sm:block"
                : "min-w-0"
            }
          >
            <p className="text-muted-foreground text-xs">Match score</p>

            <p className="text-foreground mt-0.5 text-xl font-semibold tabular-nums">
              {formatScore(result.score)}
            </p>
          </div>
        </div>
      </div>

      {!actionOnly && (
        <div className="border-border mt-5 border-t pt-5">
          <h4 className="text-foreground mb-4 text-xs font-semibold tracking-wide uppercase">
            Scoring breakdown
          </h4>

          <ScoreBreakdown breakdown={result.breakdown} />
        </div>
      )}

      <ResponsivePanel
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        title="Candidate match details"
        description="Review the recorded reasons and requirement gaps for this trainer."
      >
        <CandidateMatchDetails
          result={result}
          configSnapshot={configSnapshot}
        />
      </ResponsivePanel>

      {actionOnly ? (
        <>
          <TableActionsMenu
            label={`Actions for trainer candidate ${result.rank}`}
            className="w-full sm:w-auto"
            primary={
              <Button
                type="button"
                size="sm"
                disabled={!canOpenAssignment || isAssigning}
                onClick={() => setAssignmentOpen(true)}
              >
                Assign trainer
              </Button>
            }
            actions={[
              {
                label: "View match details",
                onSelect: () => setDetailsOpen(true)
              }
            ]}
          />
          <AssignTrainerForm
            result={result}
            matchRunId={matchRunId}
            requirementId={requirementId}
            onAssign={onAssign}
            isPending={isAssigning}
            isAssigned={isAssigned}
            open={assignmentOpen}
            onOpenChange={setAssignmentOpen}
            hideTrigger
          />
        </>
      ) : (
        <div className="border-border mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDetailsOpen(true)}
            >
              View match details
            </Button>
            {result.gaps?.length > 0 && (
              <p className="text-muted-foreground mt-2 text-xs">
                {result.gaps.length} requirement{" "}
                {result.gaps.length === 1 ? "gap" : "gaps"} identified
              </p>
            )}
          </div>
          <AssignTrainerForm
            result={result}
            matchRunId={matchRunId}
            requirementId={requirementId}
            onAssign={onAssign}
            isPending={isAssigning}
            isAssigned={isAssigned}
          />
        </div>
      )}
    </ResultContainer>
  );
}

/**
 * Displays a matching execution statistic.
 *
 * @param {Object} props
 */
function MatchStat({ label, value, description }) {
  return (
    <div className="border-border bg-card min-w-0 rounded-xl border p-4">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>

      <p className="text-foreground mt-2 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>

      {description && (
        <p className="text-muted-foreground mt-1 text-xs">{description}</p>
      )}
    </div>
  );
}

/**
 * Displays a recent matching history record.
 *
 * @param {Object} props
 */
function MatchingHistoryRow({ run, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group hover:bg-muted/20 focus-visible:ring-ring flex w-full min-w-0 flex-col gap-3 px-4 py-4 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between sm:px-5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
          <span aria-hidden="true">↗</span>
        </div>

        <div className="min-w-0">
          <p className="text-foreground truncate text-sm font-medium">
            {run.requirementSnapshot?.title ?? "Training requirement"}
          </p>

          <p className="text-muted-foreground mt-1 text-xs">
            {run.stats?.candidatesEvaluated ?? 0} candidates evaluated
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <Badge
          tone={
            run.outcome === "strong_found"
              ? "success"
              : run.outcome === "partial_only"
                ? "warning"
                : "neutral"
          }
        >
          {run.outcome?.replaceAll("_", " ") ?? "Completed"}
        </Badge>

        <span className="text-muted-foreground group-hover:text-foreground text-xs">
          View
        </span>
      </div>
    </button>
  );
}

/**
 * Trainer matching workspace.
 *
 * Organization administrators can select a ready training requirement,
 * execute matching, review explainable candidate results, and create
 * trainer assignments from eligible matching results.
 *
 * Organization scoping and authorization remain enforced by the backend.
 *
 * @name MatchingPage
 */
export function MatchingPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  const requestedRequirementId = location.state?.requirementId ?? "";

  const [selectedRequirementId, setSelectedRequirementId] = useState(
    requestedRequirementId
  );

  const [createdAssignmentKeys, setCreatedAssignmentKeys] = useState(
    () => new Set()
  );

  const [view, setView] = useCollectionViewMode("trainer-matching", "grid");

  const requirementsQuery = useTrainingRequirements({
    organizationId,
    page: 1,
    limit: 100,
    status: "ready"
  });

  const matchingHistoryQuery = useMatchingHistory(organizationId, {
    page: 1,
    limit: 5
  });

  const executeMutation = useExecuteTrainerMatching();
  const createAssignmentMutation = useCreateTrainerAssignment();

  const readyRequirements = useMemo(
    () => requirementsQuery.data?.items ?? [],
    [requirementsQuery.data]
  );

  const selectedRequirement = useMemo(
    () =>
      readyRequirements.find(
        (requirement) => requirement.id === selectedRequirementId
      ),
    [readyRequirements, selectedRequirementId]
  );

  const matchRun =
    executeMutation.variables?.organizationId === organizationId
      ? executeMutation.data
      : null;
  const results = matchRun?.results ?? [];

  /**
   * Executes trainer matching for the selected requirement.
   */
  async function handleExecute() {
    if (!selectedRequirementId) {
      toast.error("Select a training requirement first.");
      return;
    }

    try {
      await executeMutation.mutateAsync({
        organizationId,
        requirementId: selectedRequirementId
      });

      toast.success("Trainer matching completed.");
    } catch (error) {
      toast.error(error?.message || "Trainer matching could not be completed.");
    }
  }

  /**
   * Creates a trainer assignment from a persisted matching result.
   *
   * The backend remains authoritative for eligibility, assignment capacity,
   * and atomic reservation of trainer availability.
   */
  async function handleAssignTrainer({
    requirementId,
    matchRunId,
    trainerProfileId,
    startDate,
    endDate
  }) {
    try {
      await createAssignmentMutation.mutateAsync({
        organizationId,
        requirementId,
        payload: {
          matchRunId,
          trainerProfileId,
          startDate,
          endDate
        }
      });

      setCreatedAssignmentKeys((current) => {
        const next = new Set(current);
        next.add(`${matchRunId}:${trainerProfileId}`);
        return next;
      });

      toast.success("Trainer assigned successfully.");
      return true;
    } catch (error) {
      toast.error(
        error?.message ||
          "The trainer could not be assigned. Their eligibility or capacity may have changed."
      );

      return false;
    }
  }

  /**
   * Opens a saved matching execution in matching history.
   *
   * @param {string} matchRunId
   */
  function openMatchingHistory(matchRunId) {
    navigate(
      `/workspace/matching-history?run=${encodeURIComponent(matchRunId)}`
    );
  }

  if (!organizationId) {
    return (
      <Card>
        <div className="py-5">
          <h2 className="text-foreground font-semibold">
            Select an organization
          </h2>

          <p className="text-muted-foreground mt-2 text-sm">
            Choose an organization before executing trainer matching.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      {/* Page heading */}
      <PageHeader
        eyebrow="Competency-driven trainer discovery"
        title="Trainer matching"
        description="Evaluate approved trainers against organizational training requirements using explainable competency-based matching."
        help={{
          title: "Compare trainers against a specific need",
          content:
            "Select a ready training requirement and run matching. Each candidate score combines the requirement criteria with verified trainer evidence; open a candidate to inspect the contributing factors before assigning them. Saved runs remain available in matching history."
        }}
        actions={
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => navigate("/workspace/matching-history")}
          >
            Matching history
          </Button>
        }
      />

      {/* Requirement selection */}
      <Card className="overflow-visible p-0">
        <div className="border-border border-b p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-foreground font-semibold">
                Matching configuration
              </h2>

              <p className="text-muted-foreground mt-1 text-sm">
                Select a ready requirement to evaluate eligible trainers.
              </p>
            </div>

            <Badge tone="neutral">Organization scoped</Badge>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          <div className="space-y-2">
            <label
              htmlFor="matching-requirement"
              className="text-foreground text-sm font-medium"
            >
              Training requirement
            </label>

            <select
              id="matching-requirement"
              value={selectedRequirementId}
              onChange={(event) => {
                setSelectedRequirementId(event.target.value);
                executeMutation.reset();
              }}
              disabled={
                requirementsQuery.isLoading || executeMutation.isPending
              }
              className="border-input bg-background text-foreground focus-visible:ring-ring h-11 w-full rounded-xl border px-3.5 text-sm outline-none focus-visible:ring-2"
            >
              <option value="">Choose a ready requirement</option>

              {readyRequirements.map((requirement) => (
                <option key={requirement.id} value={requirement.id}>
                  {requirement.title}
                </option>
              ))}
            </select>

            {requirementsQuery.isLoading && (
              <p className="text-muted-foreground text-xs" role="status">
                Loading ready requirements…
              </p>
            )}

            {requirementsQuery.isError && (
              <div className="space-y-2">
                <p className="text-destructive text-sm" role="alert">
                  {requirementsQuery.error?.message ??
                    "Unable to load training requirements."}
                </p>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => requirementsQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            )}
          </div>

          {selectedRequirement && (
            <div className="border-border bg-muted/20 rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    Selected requirement
                  </p>

                  <h3 className="text-foreground mt-1 font-semibold">
                    {selectedRequirement.title}
                  </h3>
                </div>

                <Badge tone="success">Ready</Badge>
              </div>

              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {selectedRequirement.description ||
                  "No additional description has been provided."}
              </p>
            </div>
          )}

          {!requirementsQuery.isLoading &&
            !requirementsQuery.isError &&
            readyRequirements.length === 0 && (
              <div className="border-border bg-muted/20 rounded-xl border border-dashed p-5 text-center">
                <h3 className="text-foreground text-sm font-semibold">
                  No ready requirements
                </h3>

                <p className="text-muted-foreground mt-1 text-sm">
                  Create a training requirement and mark it ready before
                  executing matching.
                </p>
              </div>
            )}

          <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground max-w-xl text-xs leading-relaxed">
              Matching evaluates approved trainer profiles using the active
              organization configuration and stored competency evidence.
            </p>

            <Button
              type="button"
              className="w-full shrink-0 sm:w-auto"
              disabled={
                !selectedRequirementId ||
                executeMutation.isPending ||
                requirementsQuery.isLoading ||
                requirementsQuery.isError
              }
              loading={executeMutation.isPending}
              onClick={handleExecute}
            >
              {!executeMutation.isPending ? (
                <GitCompareArrows size={16} aria-hidden="true" />
              ) : null}
              {executeMutation.isPending
                ? "Evaluating trainers…"
                : "Execute matching"}
            </Button>
          </div>
        </div>
      </Card>

      {/* Matching execution results */}
      {matchRun && (
        <section className="space-y-5" aria-live="polite">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                Matching execution
              </p>

              <h2 className="text-foreground mt-1 text-xl font-semibold">
                Matching results
              </h2>

              <p className="text-muted-foreground mt-1 text-sm">
                Review candidate suitability, scoring factors, and identified
                requirement gaps.
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => openMatchingHistory(matchRun.id)}
            >
              View saved run
            </Button>
          </div>

          <MatchOutcome outcome={matchRun.outcome} />

          {/* Execution metrics */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MatchStat
              label="Candidates evaluated"
              value={matchRun.stats?.candidatesEvaluated ?? 0}
              description="Eligible profiles evaluated"
            />

            <MatchStat
              label="Results returned"
              value={results.length}
              description="Candidates in this snapshot"
            />

            <MatchStat
              label="Scoring time"
              value={`${matchRun.stats?.scoringMs ?? 0} ms`}
              description="Matching calculation"
            />

            <MatchStat
              label="Total execution"
              value={`${matchRun.stats?.totalMs ?? 0} ms`}
              description="Complete execution time"
            />
          </div>

          {/* Candidate list */}
          <div className="border-border bg-card overflow-visible rounded-xl border">
            <div className="border-border flex flex-col gap-4 border-b p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-foreground font-semibold">
                  Trainer candidates
                </h3>

                <p className="text-muted-foreground mt-1 text-sm">
                  {results.length}{" "}
                  {results.length === 1 ? "candidate" : "candidates"} returned
                  by the matching engine.
                </p>
              </div>

              <DataViewToggle
                value={view}
                onChange={setView}
                label="Candidate ranking layout"
              />
            </div>

            {results.length === 0 ? (
              <div className="px-5 py-14 text-center">
                <div className="bg-muted text-muted-foreground mx-auto flex size-14 items-center justify-center rounded-2xl text-2xl">
                  ◇
                </div>

                <h3 className="text-foreground mt-4 font-semibold">
                  No suitable trainer profiles found
                </h3>

                <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-relaxed">
                  Matching completed, but no approved trainer profiles were
                  available for evaluation. Review trainer approvals and
                  availability before running matching again.
                </p>
              </div>
            ) : view === "grid" ? (
              <div className="grid items-start gap-3 p-4 sm:p-5 xl:grid-cols-2">
                {results.map((result) => {
                  const trainerProfileId = getTrainerProfileId(result);
                  const assignmentKey = `${matchRun.id}:${trainerProfileId}`;

                  return (
                    <MatchResultCard
                      key={`${trainerProfileId ?? result.rank}-${result.rank}`}
                      result={result}
                      configSnapshot={matchRun.configSnapshot}
                      matchRunId={matchRun.id}
                      requirementId={matchRun.requirementId}
                      onAssign={handleAssignTrainer}
                      isAssigning={
                        createAssignmentMutation.isPending &&
                        createAssignmentMutation.variables?.payload
                          ?.trainerProfileId === trainerProfileId
                      }
                      isAssigned={createdAssignmentKeys.has(assignmentKey)}
                      view="grid"
                    />
                  );
                })}
              </div>
            ) : (
              <DataTable
                caption="Trainer candidate rankings"
                rows={results}
                getRowKey={(result) =>
                  `${getTrainerProfileId(result) ?? result.rank}-${result.rank}`
                }
                rowHeader="candidate"
                columns={[
                  {
                    key: "candidate",
                    label: "Ranked candidate",
                    rowHeader: true,
                    render: (result) => (
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tabular-nums">
                            #{result.rank}
                          </span>
                          <div className="min-w-0 font-medium">
                            <MemberIdentity
                              member={result.trainer ?? result.trainerId}
                              fallback="Trainer name unavailable"
                            />
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {result.provisional && (
                            <Badge tone="warning">Provisional evidence</Badge>
                          )}
                          {result.atCapacity && (
                            <Badge tone="warning">At capacity</Badge>
                          )}
                        </div>
                      </div>
                    )
                  },
                  {
                    key: "score",
                    label: "Match score",
                    numeric: true,
                    render: (result) => (
                      <span className="text-base font-semibold tabular-nums">
                        {formatScore(result.score)}
                      </span>
                    )
                  },
                  {
                    key: "tier",
                    label: "Fit",
                    render: (result) => {
                      const tier = getTierPresentation(result.tier);
                      return <Badge tone={tier.tone}>{tier.label}</Badge>;
                    }
                  },
                  {
                    key: "basis",
                    label: "Scoring basis",
                    width: "22rem",
                    render: (result) => (
                      <ScoreBreakdown breakdown={result.breakdown} />
                    )
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "19rem",
                    actionMenu: false,
                    render: (result) => {
                      const trainerProfileId = getTrainerProfileId(result);
                      const assignmentKey = `${matchRun.id}:${trainerProfileId}`;

                      return (
                        <MatchResultCard
                          result={result}
                          configSnapshot={matchRun.configSnapshot}
                          matchRunId={matchRun.id}
                          requirementId={matchRun.requirementId}
                          onAssign={handleAssignTrainer}
                          isAssigning={
                            createAssignmentMutation.isPending &&
                            createAssignmentMutation.variables?.payload
                              ?.trainerProfileId === trainerProfileId
                          }
                          isAssigned={createdAssignmentKeys.has(assignmentKey)}
                          view="tableActions"
                        />
                      );
                    }
                  }
                ]}
              />
            )}

            <div className="border-border bg-muted/10 flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-muted-foreground text-xs leading-relaxed">
                Candidate scores and explanations belong to this persisted
                matching execution.
              </p>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openMatchingHistory(matchRun.id)}
              >
                View matching history
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* Recent matching history */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-primary text-xs font-semibold tracking-wide uppercase">
              Previous executions
            </p>

            <h2 className="text-foreground mt-1 text-lg font-semibold">
              Recent matching activity
            </h2>

            <p className="text-muted-foreground mt-1 text-sm">
              Revisit previously saved matching results.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => navigate("/workspace/matching-history")}
          >
            View all history
          </Button>
        </div>

        <Card className="overflow-hidden p-0">
          {matchingHistoryQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="bg-muted h-14 animate-pulse rounded-lg"
                />
              ))}
            </div>
          ) : matchingHistoryQuery.isError ? (
            <div className="p-5">
              <p className="text-muted-foreground text-sm">
                Recent matching history is currently unavailable.
              </p>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => matchingHistoryQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : (matchingHistoryQuery.data?.items ?? []).length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-foreground text-sm font-medium">
                No matching activity yet
              </p>

              <p className="text-muted-foreground mt-1 text-sm">
                Completed matching executions will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-border divide-y">
              {(matchingHistoryQuery.data?.items ?? []).map((run) => (
                <MatchingHistoryRow
                  key={run.id}
                  run={run}
                  onClick={() => openMatchingHistory(run.id)}
                />
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
