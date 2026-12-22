import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

const factorLabels = {
  competency: "Competencies",
  skills: "Skills",
  qualification: "Qualifications",
  experience: "Professional experience",
  teaching: "Teaching experience",
  certification: "Certifications"
};

const percent = (value) =>
  Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "Not recorded";

/** Displays recorded factor scores without treating missing or inapplicable data as zero. */
export function ScoreBreakdown({ breakdown, weights }) {
  const entries = Object.entries(factorLabels).filter(([key]) =>
    Object.hasOwn(breakdown ?? {}, key)
  );

  if (!entries.length) {
    return (
      <p className="text-muted-foreground text-sm">
        No scoring breakdown was recorded.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {entries.map(([key, label]) => {
        const score = breakdown[key];
        const valid = Number.isFinite(score);
        const percentage = valid ? Math.max(0, Math.min(100, score * 100)) : 0;
        return (
          <div key={key} className="min-w-0 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <span className="text-muted-foreground text-xs">{label}</span>
              <span className="text-foreground shrink-0 text-xs font-semibold tabular-nums">
                {score === null ? "Not applicable" : percent(score)}
              </span>
            </div>
            {valid && (
              <div
                className="bg-muted h-2 overflow-hidden rounded-full"
                role="progressbar"
                aria-label={`${label} score`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percentage)}
              >
                <div
                  className="bg-primary h-full rounded-full"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            )}
            {weights && (
              <p className="text-muted-foreground text-xs">
                Recorded weight:{" "}
                <span className="text-foreground tabular-nums">
                  {percent(weights[key])}
                </span>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Shared candidate explanation for a fresh execution and its immutable history record. */
export function CandidateMatchDetails({
  result,
  configSnapshot,
  historical = false
}) {
  return (
    <div className="min-w-0 space-y-5">
      <div className="border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
        <div className="min-w-0 text-sm font-semibold">
          <MemberIdentity
            member={result.trainer ?? result.trainerId}
            fallback="Trainer name unavailable"
          />
          <p className="text-muted-foreground mt-1 text-xs font-normal">
            Candidate rank #{result.rank}
          </p>
        </div>
        <div className="text-right">
          <p className="text-muted-foreground text-xs">Overall match score</p>
          <p className="text-primary mt-1 text-xl font-semibold tabular-nums">
            {percent(result.score)}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2">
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
                : result.tier === "none"
                  ? "Not suitable"
                  : "Tier not recorded"}
          </Badge>
          {result.provisional && (
            <Badge tone="warning">Provisional evidence</Badge>
          )}
          {result.atCapacity && <Badge tone="warning">At capacity</Badge>}
          {result.failedMustHave?.length > 0 && (
            <Badge tone="danger">
              {result.failedMustHave.length} mandatory{" "}
              {result.failedMustHave.length === 1 ? "gap" : "gaps"}
            </Badge>
          )}
        </div>
      </div>

      <section className="space-y-4" aria-label="Scoring basis">
        <div>
          <h3 className="text-foreground text-sm font-semibold">
            Scoring breakdown
          </h3>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {historical
              ? "These factor scores and weights belong to the saved execution, not the trainer's current profile."
              : "Recorded factor scores and the importance assigned to each factor for this execution."}
          </p>
        </div>
        <ScoreBreakdown
          breakdown={result.breakdown}
          weights={configSnapshot?.weights}
        />
        {(Number.isFinite(configSnapshot?.thresholds?.strong) ||
          Number.isFinite(configSnapshot?.thresholds?.partial)) && (
          <div className="border-border bg-muted/20 rounded-xl border p-3 text-xs">
            <p className="text-foreground font-medium">
              Recorded match thresholds
            </p>
            <p className="text-muted-foreground mt-1 leading-5">
              Strong: {percent(configSnapshot?.thresholds?.strong)} / Partial:{" "}
              {percent(configSnapshot?.thresholds?.partial)}
            </p>
            <p className="text-muted-foreground mt-1 leading-5">
              The match tier also depends on satisfying mandatory requirements.
            </p>
          </div>
        )}
      </section>

      <section className="border-border border-t pt-5">
        <h3 className="text-foreground text-sm font-semibold">
          Why this trainer matched
        </h3>
        {result.explanation?.length > 0 ? (
          <ul className="text-muted-foreground mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed break-words">
            {result.explanation.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mt-3 text-sm">
            No explanation was recorded for this candidate.
          </p>
        )}
      </section>

      <section className="border-border border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-foreground text-sm font-semibold">
            Requirement gaps
          </h3>
          {result.gaps?.length > 0 && (
            <Badge tone="warning">{result.gaps.length} identified</Badge>
          )}
        </div>
        {result.gaps?.length > 0 ? (
          <div className="mt-3 grid gap-2">
            {result.gaps.map((gap, index) => (
              <div
                key={`${gap.category}-${gap.label}-${index}`}
                className="bg-muted/30 min-w-0 space-y-2 rounded-xl p-3 break-words"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-foreground text-sm font-medium">
                    {gap.label}
                  </span>
                  {gap.mustHave && <Badge tone="danger">Mandatory</Badge>}
                </div>
                <p className="text-muted-foreground text-xs">
                  {factorLabels[gap.category] ?? gap.category}
                </p>
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  {gap.have != null && (
                    <div>
                      <dt className="text-muted-foreground">
                        Current evidence
                      </dt>
                      <dd className="text-foreground mt-1">
                        {String(gap.have)}
                      </dd>
                    </div>
                  )}
                  {gap.need != null && (
                    <div>
                      <dt className="text-muted-foreground">Required</dt>
                      <dd className="text-foreground mt-1">
                        {String(gap.need)}
                      </dd>
                    </div>
                  )}
                </dl>
                {gap.suggestion && (
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {gap.suggestion}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground mt-3 text-sm">
            No requirement gaps were recorded.
          </p>
        )}
      </section>
    </div>
  );
}
