import { ArrowRight, Clock3, FileEdit } from "@/components/ui/icons.jsx";

import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

/**
 * Human-readable labels for the public onboarding paths.
 */
const PATH_LABELS = {
  individual: "Individual onboarding",
  organization: "Organisation onboarding"
};

/**
 * Displays a saved onboarding draft and provides a resume action.
 *
 * This component only presents locally persisted progress. It does not
 * verify application submission, membership approval, or server status.
 * Those states must be displayed separately using OnboardingStatusCard.
 *
 * @param {object} props Component properties.
 * @param {string | null} props.path Saved onboarding path.
 * @param {number} props.step Saved zero-based step index.
 * @param {number} [props.totalSteps] Total steps in the selected path.
 * @param {Function} props.onResume Resume the saved onboarding flow.
 * @param {Function} [props.onStartOver] Start a new onboarding draft.
 * @param {boolean} [props.disabled] Disable available actions.
 * @param {string} [props.className] Optional additional classes.
 */
export function OnboardingResumeCard({
  path,
  step = 0,
  totalSteps,
  onResume,
  onStartOver,
  disabled = false,
  className = ""
}) {
  const pathLabel = PATH_LABELS[path];

  if (!pathLabel || typeof onResume !== "function") {
    return null;
  }

  const safeStep = Number.isInteger(step) && step >= 0 ? step : 0;

  const hasValidTotalSteps = Number.isInteger(totalSteps) && totalSteps > 0;

  const progressLabel = hasValidTotalSteps
    ? `Step ${Math.min(safeStep + 1, totalSteps)} of ${totalSteps}`
    : `Continue from step ${safeStep + 1}`;

  return (
    <Card className={`border-primary/20 space-y-5 ${className}`}>
      <div className="flex items-start gap-3">
        <span
          className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-lg"
          aria-hidden="true"
        >
          <FileEdit size={21} strokeWidth={1.8} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-foreground text-base font-semibold">
              Continue where you left off
            </h2>

            <span className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium">
              <Clock3 size={12} aria-hidden="true" />
              Saved draft
            </span>
          </div>

          <p className="text-muted-foreground mt-2 text-sm leading-6">
            You have an unfinished onboarding draft. Pick up where you stopped
            without entering your details again.
          </p>
        </div>
      </div>

      <div className="bg-muted/50 flex flex-col gap-2 rounded-lg p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs font-medium">
            Selected journey
          </p>

          <p className="text-foreground mt-1 text-sm font-semibold">
            {pathLabel}
          </p>
        </div>

        <p className="text-muted-foreground shrink-0 text-xs font-medium tabular-nums">
          {progressLabel}
        </p>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onStartOver ? (
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={onStartOver}
          >
            Start over
          </Button>
        ) : null}

        <Button
          type="button"
          variant="primary"
          disabled={disabled}
          onClick={onResume}
        >
          Resume onboarding
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
}
