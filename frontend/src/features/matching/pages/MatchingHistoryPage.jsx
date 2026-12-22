import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import {
  CollectionSkeleton,
  SectionSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { GitCompareArrows, RefreshCw } from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { CandidateMatchDetails } from "@/features/matching/components/CandidateMatchDetails.jsx";

import {
  useMatchingHistory,
  useMatchingRunDetails
} from "@/features/matching/hooks/useMatching.js";

import { useOrganizationStore } from "@/stores/organization.store.js";

/**
 * Formats dates consistently for matching history.
 */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

/**
 * Converts backend outcome values into readable labels.
 */
function getOutcomeLabel(outcome) {
  const labels = {
    strong_found: "Strong candidates found",
    partial_only: "Partial matches only",
    none_suitable: "No suitable candidates"
  };

  return labels[outcome] ?? outcome ?? "Unknown";
}

/**
 * Maps matching outcomes to semantic badge tones.
 */
function getOutcomeTone(outcome) {
  if (outcome === "strong_found") return "success";
  if (outcome === "partial_only") return "warning";
  return "neutral";
}

/**
 * Formats a matching score stored as a normalized decimal.
 */
function formatScore(score) {
  return typeof score === "number" && Number.isFinite(score)
    ? `${(score * 100).toFixed(1)}%`
    : "—";
}

/**
 * Displays a compact metric with a consistent visual hierarchy.
 */
function Metric({ label, value, description }) {
  return (
    <div className="border-border bg-muted/20 min-w-0 rounded-xl border p-4">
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
 * Displays one immutable matching execution in the history list.
 */
function HistoryItem({ run, selected, onSelect }) {
  const resultCount = run.results?.length ?? 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={[
        "group w-full rounded-xl border p-4 text-left transition-colors",
        "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
        selected
          ? "border-primary bg-primary/5"
          : "border-border bg-card hover:border-primary/40 hover:bg-muted/20"
      ].join(" ")}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={[
            "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border",
            selected
              ? "border-primary/20 bg-primary/10 text-primary"
              : "border-border bg-muted/40 text-muted-foreground"
          ].join(" ")}
          aria-hidden="true"
        >
          <span className="text-sm font-semibold">
            #{run.results?.[0]?.rank ?? "—"}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-foreground font-semibold break-words">
                {run.requirementSnapshot?.title ?? "Training requirement"}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {formatDate(run.createdAt)}
              </p>
            </div>

            <Badge tone={getOutcomeTone(run.outcome)}>
              {getOutcomeLabel(run.outcome)}
            </Badge>
          </div>

          <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span>
              <span className="text-foreground font-semibold tabular-nums">
                {run.stats?.candidatesEvaluated ?? 0}
              </span>{" "}
              evaluated
            </span>
            <span>
              <span className="text-foreground font-semibold tabular-nums">
                {resultCount}
              </span>{" "}
              results retained
            </span>
            <span>
              Algorithm{" "}
              <span className="text-foreground font-medium">
                {run.algorithmVersion ?? "—"}
              </span>
            </span>
          </div>
        </div>

        <span className="text-primary mt-1 shrink-0 text-xs font-medium">
          View
        </span>
      </div>
    </button>
  );
}

/**
 * Renders one configuration weight from the immutable matching snapshot.
 */
function ConfigurationWeight({ factor, weight }) {
  const percentage =
    typeof weight === "number" && Number.isFinite(weight)
      ? Math.max(0, Math.min(100, weight * 100))
      : 0;

  return (
    <div className="border-border bg-card rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground truncate text-xs font-medium capitalize">
          {factor.replace(/([A-Z])/g, " $1")}
        </p>
        <p className="text-foreground shrink-0 text-sm font-semibold tabular-nums">
          {typeof weight === "number" ? `${(weight * 100).toFixed(1)}%` : "—"}
        </p>
      </div>
      <div
        className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full"
        role="presentation"
      >
        <div
          className="bg-primary h-full rounded-full transition-[width]"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Displays the stored snapshot for a selected matching run.
 */
function MatchingRunDetail({ run }) {
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const resultCount = run.results?.length ?? 0;
  const weights = Object.entries(run.configSnapshot?.weights ?? {});
  const requirement = run.requirementSnapshot ?? {};

  return (
    <div className="min-w-0 space-y-5">
      <Card className="overflow-hidden p-0">
        <div className="border-border bg-muted/20 border-b p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Historical execution
              </p>
              <h2 className="text-foreground mt-2 text-xl font-semibold tracking-tight">
                {requirement.title ?? "Training requirement"}
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Executed {formatDate(run.createdAt)}
              </p>
            </div>

            <Badge tone={getOutcomeTone(run.outcome)}>
              {getOutcomeLabel(run.outcome)}
            </Badge>
          </div>
        </div>

        <div className="bg-border grid grid-cols-2 gap-px sm:grid-cols-4">
          <div className="bg-card p-4">
            <p className="text-muted-foreground text-xs">Evaluated</p>
            <p className="text-foreground mt-1 text-xl font-semibold tabular-nums">
              {run.stats?.candidatesEvaluated ?? 0}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Candidates</p>
          </div>
          <div className="bg-card p-4">
            <p className="text-muted-foreground text-xs">Retained</p>
            <p className="text-foreground mt-1 text-xl font-semibold tabular-nums">
              {resultCount}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Match results</p>
          </div>
          <div className="bg-card p-4">
            <p className="text-muted-foreground text-xs">Query duration</p>
            <p className="text-foreground mt-1 text-xl font-semibold tabular-nums">
              {run.stats?.queryMs ?? 0}
              <span className="text-muted-foreground ml-1 text-sm font-medium">
                ms
              </span>
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Database query</p>
          </div>
          <div className="bg-card p-4">
            <p className="text-muted-foreground text-xs">Total duration</p>
            <p className="text-foreground mt-1 text-xl font-semibold tabular-nums">
              {run.stats?.totalMs ?? 0}
              <span className="text-muted-foreground ml-1 text-sm font-medium">
                ms
              </span>
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Full execution</p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            Recorded input
          </p>
          <h3 className="text-foreground mt-1 font-semibold">
            Requirement snapshot
          </h3>
          <p className="text-muted-foreground mt-2 text-sm leading-6 whitespace-pre-wrap">
            {requirement.description || "No description was recorded."}
          </p>
        </div>

        <div className="border-border grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-3">
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-muted-foreground text-xs">Competencies</p>
            <p className="text-foreground mt-1 text-lg font-semibold tabular-nums">
              {requirement.competencies?.length ?? 0}
            </p>
          </div>
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-muted-foreground text-xs">Required skills</p>
            <p className="text-foreground mt-1 text-lg font-semibold tabular-nums">
              {requirement.requiredSkills?.length ?? 0}
            </p>
          </div>
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-muted-foreground text-xs">Certifications</p>
            <p className="text-foreground mt-1 text-lg font-semibold tabular-nums">
              {requirement.requiredCertifications?.length ?? 0}
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Matching engine
            </p>
            <h3 className="text-foreground mt-1 font-semibold">
              Configuration snapshot
            </h3>
            <p className="text-muted-foreground mt-1 text-sm">
              Version {run.configSnapshot?.version ?? "—"} · Algorithm{" "}
              {run.algorithmVersion ?? "—"}
            </p>
          </div>
          <Badge tone="neutral">Recorded configuration</Badge>
        </div>

        {weights.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {weights.map(([factor, weight]) => (
              <ConfigurationWeight
                key={factor}
                factor={factor}
                weight={weight}
              />
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            No scoring weights were recorded for this execution.
          </p>
        )}

        <div className="border-border grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-3">
          <div>
            <p className="text-muted-foreground text-xs">Strong threshold</p>
            <p className="text-foreground mt-1 font-semibold tabular-nums">
              {formatScore(run.configSnapshot?.thresholds?.strong)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Partial threshold</p>
            <p className="text-foreground mt-1 font-semibold tabular-nums">
              {formatScore(run.configSnapshot?.thresholds?.partial)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">
              Default result limit
            </p>
            <p className="text-foreground mt-1 font-semibold tabular-nums">
              {run.configSnapshot?.defaultResultLimit ?? "—"}
            </p>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b p-5">
          <div>
            <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Persisted results
            </p>
            <h3 className="text-foreground mt-1 font-semibold">
              Candidate rankings
            </h3>
          </div>
          <Badge tone="neutral">{resultCount} results</Badge>
        </div>

        {resultCount === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-foreground font-medium">
              No candidate results retained
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              This execution did not retain any candidate results.
            </p>
          </div>
        ) : (
          <ol
            className="divide-border divide-y"
            aria-label="Candidate rankings"
          >
            {run.results.map((result) => (
              <li
                key={`${result.trainerProfileId}-${result.rank}`}
                className="flex min-w-0 flex-wrap items-start gap-3 p-4 sm:p-5"
              >
                <span className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums">
                  #{result.rank}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-foreground text-sm font-semibold break-words">
                    <MemberIdentity
                      member={result.trainer ?? result.trainerId}
                      fallback="Trainer name unavailable"
                    />
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      tone={
                        result.tier === "strong"
                          ? "success"
                          : result.tier === "partial"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {result.tier === "strong"
                        ? "Strong match"
                        : result.tier === "partial"
                          ? "Partial match"
                          : "Not suitable"}
                    </Badge>
                    {result.provisional && (
                      <Badge tone="warning">Provisional</Badge>
                    )}
                    {result.atCapacity && (
                      <Badge tone="warning">At capacity</Badge>
                    )}
                    {result.failedMustHave?.length > 0 && (
                      <Badge tone="danger">
                        {result.failedMustHave.length} mandatory gaps
                      </Badge>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedCandidate(result)}
                  >
                    View score details
                  </Button>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-muted-foreground text-xs">Match score</p>
                  <p className="text-foreground mt-1 text-lg font-semibold tabular-nums">
                    {formatScore(result.score)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <ResponsivePanel
        open={Boolean(selectedCandidate)}
        onOpenChange={(open) => {
          if (!open) setSelectedCandidate(null);
        }}
        title="Candidate score details"
        description="Individual scoring factors, matching reasons and requirement gaps recorded for this historical execution."
        size="lg"
      >
        {selectedCandidate && (
          <CandidateMatchDetails
            result={selectedCandidate}
            configSnapshot={run.configSnapshot}
            historical
          />
        )}
      </ResponsivePanel>

      <div className="border-border bg-muted/20 flex items-start gap-3 rounded-xl border p-4">
        <span
          className="text-muted-foreground mt-0.5 text-sm"
          aria-hidden="true"
        >
          ⓘ
        </span>
        <p className="text-muted-foreground text-xs leading-5">
          This record is an immutable historical snapshot. Its requirement,
          configuration and candidate results reflect the data used during this
          execution, not the current state of the underlying records.
        </p>
      </div>
    </div>
  );
}

/**
 * Provides paginated matching history and an optional selected run detail.
 */
export function MatchingHistoryPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("matching-history");
  // The URL preserves the selected execution through refresh and browser navigation.
  // Legacy navigation state remains supported for existing entry points.
  const requestedRunId =
    searchParams.get("run") ?? location.state?.matchRunId ?? "";
  const selectedRunId = /^[a-f\d]{24}$/i.test(requestedRunId)
    ? requestedRunId
    : "";

  function selectRun(id) {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("run", id);
    else next.delete("run");
    setSearchParams(next, { state: null, replace: !id });
  }

  const limit = 10;

  const historyQuery = useMatchingHistory(organizationId, {
    page,
    limit
  });

  const detailQuery = useMatchingRunDetails(organizationId, selectedRunId);

  const runs = historyQuery.data?.items ?? [];
  const pagination = historyQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);

  if (!organizationId) {
    return (
      <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Audit trail"
          title="Matching history"
          description="Review previous trainer-matching executions and their recorded results."
        />
        <Card>
          <div className="py-8 text-center">
            <p className="text-foreground font-medium">
              Select an organization
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              Choose an organization to access its matching history.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Audit trail"
        title="Matching history"
        description="Review previous trainer-matching executions, scoring snapshots and retained candidate results."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/workspace/matching")}
          >
            <GitCompareArrows size={15} aria-hidden="true" />
            New matching run
          </Button>
        }
      />

      {historyQuery.isLoading && (
        <CollectionSkeleton
          label="Loading matching history"
          view={view}
          rows={5}
          columns={6}
          cardVariant="matchingRunCards"
        />
      )}

      {historyQuery.isError && (
        <Card className="border-destructive/20 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-foreground font-semibold">
                Unable to load matching history
              </p>
              <p className="text-destructive mt-1 text-sm" role="alert">
                {historyQuery.error?.message ?? "An unexpected error occurred."}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => historyQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        </Card>
      )}

      {!historyQuery.isLoading &&
        !historyQuery.isError &&
        runs.length === 0 && (
          <Card>
            <div className="mx-auto max-w-md py-10 text-center">
              <div className="border-border bg-muted/40 mx-auto flex size-12 items-center justify-center rounded-xl border">
                <span
                  className="text-muted-foreground text-lg"
                  aria-hidden="true"
                >
                  ↗
                </span>
              </div>
              <h2 className="text-foreground mt-4 font-semibold">
                No matching executions yet
              </h2>
              <p className="text-muted-foreground mt-2 text-sm leading-6">
                Completed trainer-matching executions will appear here with
                their scoring configuration and historical results.
              </p>
              <Button
                type="button"
                className="mt-5"
                onClick={() => navigate("/workspace/matching")}
              >
                <GitCompareArrows size={15} aria-hidden="true" />
                Execute first matching run
              </Button>
            </div>
          </Card>
        )}

      {runs.length > 0 && (
        <div className="min-w-0">
          <section className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-foreground font-semibold">
                  Previous executions
                </h2>
                <p className="text-muted-foreground mt-1 text-xs">
                  Select a run to inspect its historical snapshot.
                </p>
              </div>
            </div>

            <DataToolbar
              resultCount={runs.length}
              totalCount={pagination?.total}
              resultLabel="matching runs"
              isBusy={historyQuery.isFetching}
              view={view}
              onViewChange={setView}
              viewLabel="Matching history layout"
              actions={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => historyQuery.refetch()}
                  disabled={historyQuery.isFetching}
                >
                  <RefreshCw
                    size={15}
                    className={historyQuery.isFetching ? "animate-spin" : ""}
                    aria-hidden="true"
                  />
                  {historyQuery.isFetching ? "Refreshing…" : "Refresh"}
                </Button>
              }
            />

            {view === "list" ? (
              <DataTable
                caption="Matching execution history"
                minWidth="68rem"
                rows={runs}
                getRowKey={(run) => run.id}
                columns={[
                  {
                    key: "requirement",
                    label: "Requirement",
                    rowHeader: true,
                    cellClassName: "min-w-52",
                    render: (run) => (
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {run.requirementSnapshot?.title ??
                            "Training requirement"}
                        </p>
                        <p className="text-muted-foreground mt-1 text-xs font-normal">
                          {formatDate(run.createdAt)}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "outcome",
                    label: "Outcome",
                    render: (run) => (
                      <Badge tone={getOutcomeTone(run.outcome)}>
                        {getOutcomeLabel(run.outcome)}
                      </Badge>
                    )
                  },
                  {
                    key: "evaluated",
                    label: "Candidates evaluated",
                    numeric: true,
                    render: (run) => run.stats?.candidatesEvaluated ?? 0
                  },
                  {
                    key: "retained",
                    label: "Results retained",
                    numeric: true,
                    render: (run) => run.results?.length ?? 0
                  },
                  {
                    key: "algorithm",
                    label: "Algorithm",
                    render: (run) => run.algorithmVersion ?? "—"
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    render: (run) => (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-pressed={selectedRunId === run.id}
                        onClick={() => selectRun(run.id)}
                      >
                        View details
                      </Button>
                    )
                  }
                ]}
              />
            ) : (
              <div className="grid items-start gap-3 2xl:grid-cols-2">
                {runs.map((run) => (
                  <HistoryItem
                    key={run.id}
                    run={run}
                    selected={selectedRunId === run.id}
                    onSelect={() => selectRun(run.id)}
                  />
                ))}
              </div>
            )}

            <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <p className="text-muted-foreground text-xs tabular-nums">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || historyQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || historyQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </section>
        </div>
      )}

      <ResponsivePanel
        open={Boolean(requestedRunId)}
        onOpenChange={(open) => {
          if (!open) selectRun("");
        }}
        title="Execution details"
        description="Recorded inputs, scoring configuration and candidate rankings for this saved run."
        size="xl"
      >
        {requestedRunId && !selectedRunId && (
          <p role="alert" className="text-destructive text-sm">
            This matching run link is invalid. Close this panel and select an
            execution from the history.
          </p>
        )}
        {selectedRunId && detailQuery.isLoading && (
          <SectionSkeleton
            label="Loading execution details"
            variant="matchingRunDetails"
            className="py-4"
          />
        )}
        {selectedRunId && detailQuery.isError && (
          <div className="space-y-3 py-4">
            <p className="text-foreground font-medium">
              Unable to load execution details
            </p>
            <p className="text-destructive text-sm" role="alert">
              {detailQuery.error?.message ??
                "Unable to load this matching run."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => detailQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        )}
        {selectedRunId && detailQuery.data && !detailQuery.isError && (
          <MatchingRunDetail
            key={`${organizationId}:${selectedRunId}`}
            run={detailQuery.data}
          />
        )}
      </ResponsivePanel>
    </div>
  );
}
