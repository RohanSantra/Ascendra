import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CircleDot,
  ShieldAlert
} from "@/components/ui/icons.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { Card } from "@/components/ui/Card.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

/**
 * Platform support operations overview.
 *
 * Data ownership:
 * - The platform operations API owns case visibility and aggregation.
 * - The frontend displays only cases returned by that API.
 * - Organization learning records are excluded from this view.
 */

const STATUS_STYLES = {
  submitted: "bg-muted text-muted-foreground",
  acknowledged: "bg-primary/10 text-primary",
  under_review: "bg-chart-2/10 text-chart-2",
  waiting_for_reporter: "bg-chart-3/10 text-chart-3",
  escalated: "bg-destructive/10 text-destructive",
  reopened: "bg-chart-4/10 text-chart-4",
  resolved: "bg-chart-1/10 text-chart-1",
  closed: "bg-muted text-muted-foreground"
};

const PRIORITY_STYLES = {
  critical: "text-destructive",
  high: "text-chart-2",
  normal: "text-muted-foreground",
  low: "text-muted-foreground"
};

function formatLabel(value) {
  return String(value ?? "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatNumber(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat().format(value)
    : "—";
}

function SummaryMetric({ label, value, description, icon: Icon, emphasis }) {
  return (
    <div
      className={[
        "min-w-0 rounded-xl border p-4",
        emphasis
          ? "border-destructive/20 bg-destructive/5"
          : "border-border bg-background/60"
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-xs font-medium">{label}</p>

        <Icon
          className={[
            "size-4 shrink-0",
            emphasis ? "text-destructive" : "text-muted-foreground"
          ].join(" ")}
          aria-hidden="true"
        />
      </div>

      <p className="text-foreground mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
        {formatNumber(value)}
      </p>

      <p className="text-muted-foreground mt-1 text-xs">{description}</p>
    </div>
  );
}

function CaseStatusItem({ row }) {
  const status = String(row.status ?? "unknown");
  const priority = String(row.priority ?? "normal");

  return (
    <div className="border-border/70 bg-background/50 flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={[
            "size-2 shrink-0 rounded-full",
            STATUS_STYLES[status]?.replace("bg-", "bg-").split(" ")[0] ??
              "bg-muted"
          ].join(" ")}
          aria-hidden="true"
        />

        <div className="min-w-0">
          <p className="text-foreground truncate text-xs font-medium">
            {formatLabel(status)}
          </p>

          <p className="text-muted-foreground mt-0.5 text-xs">
            {formatLabel(priority)} priority
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span
          className={[
            "rounded-full px-2 py-1 text-xs font-medium",
            STATUS_STYLES[status] ?? "bg-muted text-muted-foreground"
          ].join(" ")}
        >
          {formatLabel(status)}
        </span>

        <span className="text-foreground min-w-6 text-right text-sm font-semibold tabular-nums">
          {formatNumber(row.count)}
        </span>
      </div>
    </div>
  );
}

export function OperationsSummary() {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const permissions = useAuthStore((state) => state.user?.platformPermissions);

  const query = useQuery({
    queryKey: ["platform-operations-analytics", viewer, permissions],
    queryFn: async () => {
      const { data } = await apiClient.get(
        "/platform-admin/operations/analytics"
      );

      if (!Array.isArray(data.data?.cases)) {
        throw new Error("Platform operations analytics response is invalid.");
      }

      return data.data;
    }
  });

  const cases = query.data?.cases ?? [];

  return (
    <Card className="min-w-0 space-y-5 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
            <Activity className="size-5" aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-foreground font-semibold tracking-tight">
                Platform support activity
              </h2>

              <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                Operations
              </span>
            </div>

            <p className="text-muted-foreground mt-1 text-xs leading-5 sm:text-sm">
              Monitor platform support workloads and case priorities. Counts
              follow your case access permissions; organization learning records
              are excluded.
            </p>
          </div>
        </div>

        <Link
          to="/workspace/support?scope=platform"
          className="text-primary focus-visible:ring-ring inline-flex shrink-0 items-center gap-1 self-start text-xs font-medium outline-none hover:underline focus-visible:ring-2"
        >
          Open support inbox
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {query.isPending ? (
        <SectionSkeleton
          label="Loading support activity"
          variant="operationsMetrics"
        />
      ) : query.isError ? (
        <div
          className="border-destructive/20 bg-destructive/5 flex items-start gap-3 rounded-xl border p-4"
          role="alert"
        >
          <AlertCircle
            className="text-destructive mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />

          <div>
            <p className="text-foreground text-sm font-medium">
              Support metrics are unavailable
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              The platform operations summary could not be loaded.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <SummaryMetric
              label="Visible platform cases"
              value={query.data.visibleCases}
              description="Cases available to your account"
              icon={CircleDot}
            />

            <SummaryMetric
              label="Critical open cases"
              value={query.data.criticalOpenCases}
              description="Critical cases requiring attention"
              icon={ShieldAlert}
              emphasis
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-foreground text-sm font-semibold">
                  Case distribution
                </h3>

                <p className="text-muted-foreground mt-0.5 text-xs">
                  Breakdown by status and priority
                </p>
              </div>

              <span className="text-muted-foreground text-xs tabular-nums">
                {cases.length} categories
              </span>
            </div>

            {cases.length ? (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {cases.map((row, index) => (
                  <CaseStatusItem
                    key={`${row.status}:${row.priority}:${index}`}
                    row={row}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-muted/40 text-muted-foreground rounded-xl px-4 py-8 text-center text-sm">
                No support cases are currently available.
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
