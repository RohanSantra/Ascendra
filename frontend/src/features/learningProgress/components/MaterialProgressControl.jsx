import { useState } from "react";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

const PROGRESS_STATUSES = {
  not_started: {
    label: "Not started",
    tone: "neutral",
    description: "You have not started this material yet."
  },
  in_progress: {
    label: "In progress",
    tone: "warning",
    description: "You have started working through this material."
  },
  completed: {
    label: "Completed",
    tone: "success",
    description: "You have marked this material as completed."
  }
};

/**
 * Presents a trainee's learning-material progress and available
 * status actions.
 *
 * The parent owns persistence and supplies onStatusChange. This
 * component does not assume an API endpoint or mutate server data.
 *
 * @param {Object} props
 * @param {string} props.status Current backend progress status.
 * @param {Function} props.onStatusChange Callback receiving the next status.
 * @param {boolean} [props.isUpdating=false] Whether an update is pending.
 * @param {boolean} [props.disabled=false] Whether status actions are disabled.
 */
export function MaterialProgressControl({
  status = "not_started",
  onStatusChange,
  isUpdating = false,
  disabled = false
}) {
  const [pendingStatus, setPendingStatus] = useState(null);

  const currentStatus = PROGRESS_STATUSES[status] ? status : "not_started";

  const statusDetails = PROGRESS_STATUSES[currentStatus];

  const isDisabled =
    disabled || isUpdating || typeof onStatusChange !== "function";

  /**
   * Submit a status transition through the parent-owned handler.
   * The component never assumes that a transition has succeeded.
   */
  async function handleStatusChange(nextStatus) {
    if (
      isDisabled ||
      !PROGRESS_STATUSES[nextStatus] ||
      nextStatus === currentStatus
    ) {
      return;
    }

    try {
      setPendingStatus(nextStatus);
      await onStatusChange(nextStatus);
    } finally {
      setPendingStatus(null);
    }
  }

  const actions = {
    not_started: {
      label: "Start learning",
      nextStatus: "in_progress",
      variant: "primary"
    },
    in_progress: {
      label: "Mark as completed",
      nextStatus: "completed",
      variant: "primary"
    },
    completed: {
      label: "Completed",
      nextStatus: null,
      variant: "secondary"
    }
  };

  const primaryAction = actions[currentStatus];

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-foreground font-semibold">Material progress</h3>

          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Keep your learning progress up to date as you work through this
            material.
          </p>
        </div>

        <Badge tone={statusDetails.tone}>{statusDetails.label}</Badge>
      </div>

      <div className="border-border bg-muted/20 flex items-start gap-3 rounded-lg border p-3">
        <div className="border-border bg-background text-primary flex size-9 shrink-0 items-center justify-center rounded-lg border">
          {currentStatus === "completed" ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="size-5"
            >
              <path
                d="m5 12.5 4.5 4.5L19 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="size-5"
            >
              <path
                d="M12 7v5l3 2"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                strokeWidth="1.7"
              />
            </svg>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-foreground text-sm font-medium">
            {statusDetails.label}
          </p>

          <p className="text-muted-foreground mt-1 text-sm leading-6">
            {statusDetails.description}
          </p>
        </div>
      </div>

      {primaryAction.nextStatus && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant={primaryAction.variant}
            disabled={isDisabled}
            onClick={() => handleStatusChange(primaryAction.nextStatus)}
          >
            {pendingStatus === primaryAction.nextStatus || isUpdating
              ? "Updating..."
              : primaryAction.label}
          </Button>

          {currentStatus === "in_progress" && (
            <p className="text-muted-foreground text-xs leading-5">
              Only mark this material complete when you have finished working
              through it.
            </p>
          )}
        </div>
      )}

      {currentStatus === "completed" && (
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="text-primary size-4"
          >
            <path
              d="m5 12.5 4.5 4.5L19 7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          This material is marked as completed.
        </div>
      )}
    </Card>
  );
}

export default MaterialProgressControl;
