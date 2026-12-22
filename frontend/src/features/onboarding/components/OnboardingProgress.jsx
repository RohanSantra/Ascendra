import { Check } from "@/components/ui/icons.jsx";

/**
 * Responsive onboarding step indicator.
 *
 * Step indexes are zero-based. Navigation and step validation remain
 * the responsibility of the onboarding page and its path-specific flow.
 *
 * @param {object} props Component properties.
 * @param {Array<string | { label?: string, title?: string }>} props.steps
 *   Ordered step labels for the selected onboarding path.
 * @param {number} props.currentStep Current zero-based step index.
 * @param {string} [props.className] Optional layout classes.
 */
export function OnboardingProgress({
  steps = [],
  currentStep = 0,
  className = ""
}) {
  const normalizedSteps = steps
    .map((step) => {
      if (typeof step === "string") {
        return step.trim();
      }

      if (step && typeof step === "object") {
        return (
          (typeof step.label === "string" && step.label.trim()) ||
          (typeof step.title === "string" && step.title.trim()) ||
          ""
        );
      }

      return "";
    })
    .filter(Boolean);

  if (normalizedSteps.length === 0) {
    return null;
  }

  const safeCurrentStep = Math.min(
    Math.max(Number.isInteger(currentStep) ? currentStep : 0, 0),
    normalizedSteps.length - 1
  );

  const progressPercentage =
    normalizedSteps.length > 1
      ? (safeCurrentStep / (normalizedSteps.length - 1)) * 100
      : 0;

  const activeLabel = normalizedSteps[safeCurrentStep];

  return (
    <section aria-label="Onboarding progress" className={`w-full ${className}`}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Your progress
          </p>

          <p className="text-foreground mt-1 truncate text-sm font-semibold">
            {activeLabel}
          </p>
        </div>

        <span className="text-muted-foreground shrink-0 text-xs font-medium tabular-nums">
          Step {safeCurrentStep + 1} of {normalizedSteps.length}
        </span>
      </div>

      <div
        className="relative"
        role="progressbar"
        aria-label="Onboarding completion"
        aria-valuemin={1}
        aria-valuemax={normalizedSteps.length}
        aria-valuenow={safeCurrentStep + 1}
        aria-valuetext={`Step ${safeCurrentStep + 1} of ${normalizedSteps.length}: ${activeLabel}`}
      >
        <div
          className="bg-muted absolute top-4 right-0 left-0 h-0.5"
          aria-hidden="true"
        >
          <div
            className="bg-primary h-full transition-[width] duration-300 ease-out"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>

        <ol
          className="relative grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${normalizedSteps.length}, minmax(0, 1fr))`
          }}
        >
          {normalizedSteps.map((label, index) => {
            const isCompleted = index < safeCurrentStep;
            const isCurrent = index === safeCurrentStep;

            return (
              <li
                key={`${index}-${label}`}
                className="flex min-w-0 flex-col items-center"
              >
                <span
                  className={[
                    "relative z-10 flex size-8 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                    isCompleted
                      ? "border-primary bg-primary text-primary-foreground"
                      : isCurrent
                        ? "border-primary bg-background text-primary ring-ring/20 ring-4"
                        : "border-border bg-background text-muted-foreground"
                  ].join(" ")}
                  aria-hidden="true"
                >
                  {isCompleted ? (
                    <Check size={15} strokeWidth={2.5} />
                  ) : (
                    index + 1
                  )}
                </span>

                <span
                  className={[
                    "mt-2 hidden max-w-full truncate text-center text-xs sm:block",
                    isCurrent
                      ? "text-foreground font-semibold"
                      : "text-muted-foreground font-medium"
                  ].join(" ")}
                  aria-hidden="true"
                >
                  {label}
                </span>

                {isCurrent ? (
                  <span className="sr-only" aria-current="step">
                    Current step: {label}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
