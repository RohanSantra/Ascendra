import {
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  Save,
  X
} from "@/components/ui/icons.jsx";

import { Button } from "@/components/ui/Button.jsx";

/**
 * Navigation controls for the onboarding wizard.
 *
 * This component handles presentation and action dispatch only.
 * The parent wizard remains responsible for validation, deciding when
 * navigation is permitted, and handling cancellation confirmation.
 *
 * @param {object} props Component properties.
 * @param {Function} [props.onPrevious] Navigate to the previous step.
 * @param {Function} [props.onNext] Continue or submit the current step.
 * @param {Function} [props.onSaveAndExit] Persist progress and exit.
 * @param {Function} [props.onCancel] Request cancellation confirmation.
 * @param {boolean} [props.isFirstStep] Whether this is the first step.
 * @param {boolean} [props.isLastStep] Whether this is the final step.
 * @param {boolean} [props.isNextDisabled] Whether forward navigation is disabled.
 * @param {boolean} [props.isSubmitting] Whether a submission is in progress.
 * @param {boolean} [props.showSaveAndExit] Whether to show save-and-exit.
 * @param {boolean} [props.showCancel] Whether to show the cancel action.
 * @param {string} [props.nextLabel] Custom forward action label.
 * @param {string} [props.submitLabel] Custom final action label.
 * @param {string} [props.className] Optional additional classes.
 */
export function OnboardingNavigation({
  onPrevious,
  onNext,
  onSaveAndExit,
  onCancel,
  isFirstStep = false,
  isLastStep = false,
  isNextDisabled = false,
  isSubmitting = false,
  showSaveAndExit = true,
  showCancel = false,
  nextLabel = "Continue",
  submitLabel = "Submit application",
  className = ""
}) {
  const forwardLabel = isLastStep ? submitLabel : nextLabel;

  return (
    <div
      className={`border-border flex flex-col-reverse gap-4 border-t pt-5 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {!isFirstStep && onPrevious ? (
          <Button
            variant="outline"
            onClick={onPrevious}
            disabled={isSubmitting}
            aria-label="Go to previous onboarding step"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Previous
          </Button>
        ) : null}

        {showCancel && onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            <X size={16} aria-hidden="true" />
            Cancel
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {showSaveAndExit && onSaveAndExit ? (
          <Button
            variant="ghost"
            onClick={onSaveAndExit}
            disabled={isSubmitting}
          >
            <Save size={15} aria-hidden="true" />
            Save and exit
          </Button>
        ) : null}

        {onNext ? (
          <Button
            variant="primary"
            onClick={onNext}
            disabled={isNextDisabled || isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <LoaderCircle
                  size={16}
                  className="animate-spin"
                  aria-hidden="true"
                />
                <span>{isLastStep ? "Submitting..." : "Please wait..."}</span>
              </>
            ) : (
              <>
                <span>{forwardLabel}</span>
                {!isLastStep ? (
                  <ArrowRight size={16} aria-hidden="true" />
                ) : null}
              </>
            )}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
