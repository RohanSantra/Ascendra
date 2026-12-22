import { useMemo } from "react";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { useCourseLearningProgressSummary } from "@/features/learningProgress/hooks/useLearningProgress.js";

/**
 * Displays the signed-in trainee's course-level learning summary.
 *
 * Completion values are calculated by the backend using active
 * course materials. This component does not derive or estimate
 * completion from the locally loaded material list.
 */
export function CourseProgressSummary({ organizationId, courseId }) {
  const { data, isPending, isError, error, refetch, isFetching } =
    useCourseLearningProgressSummary({
      organizationId,
      courseId,
      enabled: Boolean(organizationId && courseId)
    });

  /**
   * Normalize the backend percentage for safe progress-bar rendering.
   * The original response value remains unchanged.
   */
  const completionPercentage = useMemo(() => {
    const percentage = Number(data?.completionPercentage);

    if (!Number.isFinite(percentage)) return 0;

    return Math.min(100, Math.max(0, percentage));
  }, [data?.completionPercentage]);

  const stats = [
    {
      label: "Completed",
      value: data?.completedMaterials ?? 0,
      description: "Materials finished",
      tone: "success"
    },
    {
      label: "In progress",
      value: data?.inProgressMaterials ?? 0,
      description: "Materials underway",
      tone: "warning"
    },
    {
      label: "Not started",
      value: data?.notStartedMaterials ?? 0,
      description: "Materials remaining",
      tone: "neutral"
    }
  ];

  if (isPending) {
    return (
      <Card
        className="space-y-5"
        aria-live="polite"
        aria-label="Loading resource activity"
      >
        <div className="space-y-2">
          <div className="bg-muted h-5 w-40 animate-pulse rounded" />
          <div className="bg-muted h-3 w-64 max-w-full animate-pulse rounded" />
        </div>

        <div className="bg-muted h-3 w-full animate-pulse rounded-full" />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="border-border space-y-2 rounded-lg border p-3"
            >
              <div className="bg-muted h-3 w-20 animate-pulse rounded" />
              <div className="bg-muted h-6 w-12 animate-pulse rounded" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="bg-destructive/10 text-destructive flex size-10 shrink-0 items-center justify-center rounded-lg">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="size-5"
            >
              <path
                d="M12 8v5m0 3h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.74 3h14.92a2 2 0 0 0 1.74-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="min-w-0">
            <h2 className="text-foreground font-semibold">
              Resource activity unavailable
            </h2>

            <p
              role="alert"
              className="text-destructive mt-1 max-w-[65ch] text-sm leading-6"
            >
              {error?.response?.data?.message ??
                error?.message ??
                "Unable to load your resource activity."}
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          disabled={isFetching}
          onClick={() => refetch()}
        >
          {isFetching ? "Retrying..." : "Try again"}
        </Button>
      </Card>
    );
  }

  if (!data) return null;

  const totalMaterials = Number(data.totalMaterials) || 0;
  const isComplete = totalMaterials > 0 && completionPercentage === 100;

  return (
    <Card className="space-y-5">
      {/* Summary heading and overall completion state. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="border-border bg-muted text-primary flex size-10 shrink-0 items-center justify-center rounded-lg border">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="size-5"
            >
              <path
                d="M5 19.5V5.75A2.75 2.75 0 0 1 7.75 3H20v16H7.75A2.75 2.75 0 0 0 5 21.75"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5 19.5A2.5 2.5 0 0 1 7.5 17H20M9 7h7M9 10.5h7"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="min-w-0">
            <h2 className="text-foreground font-semibold">
              Resource completion
            </h2>

            <p className="text-muted-foreground mt-1 max-w-[65ch] text-sm leading-6">
              Your completion across the active learning materials in this
              course.
            </p>
          </div>
        </div>

        <Badge tone={isComplete ? "success" : "neutral"}>
          {isComplete ? "All resources completed" : "Resources in progress"}
        </Badge>
      </div>

      {/* Overall completion percentage. */}
      <div className="border-border bg-muted/20 rounded-lg border p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-muted-foreground text-sm font-medium">
              Resource completion
            </p>

            <p className="text-foreground mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              {new Intl.NumberFormat(undefined, {
                maximumFractionDigits: 1
              }).format(completionPercentage)}
              <span className="text-muted-foreground ml-1 text-lg font-medium">
                %
              </span>
            </p>
          </div>

          <p className="text-muted-foreground text-sm">
            {data.completedMaterials ?? 0} of {totalMaterials} completed
          </p>
        </div>

        <div
          className="bg-muted mt-4 h-2.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Course material completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completionPercentage}
        >
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-300"
            style={{ width: `${completionPercentage}%` }}
          />
        </div>
      </div>

      {/* Material lifecycle breakdown. */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-foreground text-sm font-semibold">
            Material breakdown
          </h3>

          <span className="text-muted-foreground text-xs">
            {totalMaterials} total
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="border-border rounded-lg border p-3">
            <p className="text-muted-foreground text-xs font-medium">
              Total materials
            </p>

            <p className="text-foreground mt-2 text-2xl font-semibold tabular-nums">
              {totalMaterials}
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              Active materials
            </p>
          </div>

          {stats.map((stat) => (
            <div
              key={stat.label}
              className="border-border rounded-lg border p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs font-medium">
                  {stat.label}
                </p>

                <span
                  aria-hidden="true"
                  className={
                    stat.tone === "success"
                      ? "bg-primary size-2 rounded-full"
                      : stat.tone === "warning"
                        ? "bg-secondary size-2 rounded-full"
                        : "bg-muted-foreground size-2 rounded-full"
                  }
                />
              </div>

              <p className="text-foreground mt-2 text-2xl font-semibold tabular-nums">
                {stat.value}
              </p>

              <p className="text-muted-foreground mt-1 text-xs">
                {stat.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {totalMaterials === 0 && (
        <div className="border-border rounded-lg border border-dashed px-4 py-5 text-center">
          <p className="text-foreground font-medium">No active materials yet</p>

          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Your progress will be calculated when active learning materials are
            added to this course.
          </p>
        </div>
      )}

      {isComplete && (
        <div className="border-primary/20 bg-primary/5 flex items-start gap-3 rounded-lg border p-4">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="text-primary mt-0.5 size-5 shrink-0"
          >
            <path
              d="m5 12.5 4.5 4.5L19 7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div>
            <p className="text-foreground font-medium">
              All active materials completed
            </p>

            <p className="text-muted-foreground mt-1 text-sm leading-6">
              You have completed every active material currently included in
              this course's progress calculation.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
