import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import { Card } from "@/components/ui/Card.jsx";
import { useOrganizationReport } from "@/features/reports/hooks/useReports.js";

/**
 * Organization activity metrics returned by the activity report.
 * Each metric contains monthly period/count observations.
 */
const activityKeys = [
  ["memberships", "Memberships"],
  ["trainerProfiles", "Trainer profiles"],
  ["competencyEvidence", "Competency evidence"],
  ["trainingRequirements", "Training requirements"],
  ["matchingRuns", "Matching runs"],
  ["trainerAssignments", "Trainer assignments"],
  ["courses", "Courses"],
  ["enrollments", "Enrollments"],
  ["assessmentAttempts", "Assessment attempts"],
  ["learningProgress", "Learning progress"]
];

const numberFormatter = new Intl.NumberFormat();

const formatNumber = (value) =>
  numberFormatter.format(Number.isFinite(Number(value)) ? Number(value) : 0);

/**
 * Formats a report period for chart labels without assuming
 * that every backend period uses the same display format.
 */
function formatPeriod(period) {
  if (!period) return "Unknown period";

  const date = new Date(`${period}-01`);

  if (Number.isNaN(date.getTime())) return String(period);

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "2-digit"
  }).format(date);
}

/**
 * Builds a period-indexed activity dataset.
 *
 * Joining by period rather than array index prevents incorrect
 * chart values when individual report series have missing months.
 */
function buildActivityRows(activity) {
  const periodMap = new Map();

  activityKeys.forEach(([key]) => {
    const series = Array.isArray(activity?.[key]) ? activity[key] : [];

    series.forEach((point) => {
      if (!point?.period) return;

      const existing = periodMap.get(point.period) ?? {
        period: point.period
      };

      existing[key] = Number(point.count) || 0;
      periodMap.set(point.period, existing);
    });
  });

  return [...periodMap.values()].sort((a, b) =>
    String(a.period).localeCompare(String(b.period))
  );
}

/**
 * Creates a consistent tooltip for both activity charts.
 */
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="border-border bg-card rounded-lg border px-3 py-2 shadow-lg">
      <p className="text-muted-foreground mb-2 text-xs font-medium">
        {formatPeriod(label)}
      </p>

      {payload.map((item) => (
        <div
          key={item.dataKey}
          className="flex items-center justify-between gap-6 py-0.5"
        >
          <span className="text-muted-foreground text-sm">{item.name}</span>

          <span className="text-foreground text-sm font-semibold tabular-nums">
            {formatNumber(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Compact reporting indicator used above the charts.
 */
function ReportStat({ label, value, description }) {
  return (
    <Card className="min-w-0 space-y-3 p-4 sm:p-5">
      <p className="text-muted-foreground text-sm font-medium">{label}</p>

      <p className="text-foreground text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>

      <p className="text-muted-foreground text-xs">{description}</p>
    </Card>
  );
}

/**
 * Reusable chart card heading.
 */
function ChartHeading({ title, description, action }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-foreground font-semibold">{title}</h2>

        <p className="text-muted-foreground mt-1 text-sm">{description}</p>
      </div>

      {action}
    </div>
  );
}

/**
 * Displays organization activity analytics for the selected organization.
 *
 * The activity report is shared across both charts to avoid duplicate
 * requests and keep all visualizations based on the same reporting period.
 */
export function DashboardCharts({ organizationId }) {
  const [selectedMetric, setSelectedMetric] = useState("memberships");

  const query = useOrganizationReport({
    organizationId,
    reportKey: "activity",
    periodMonths: 12
  });

  const activity = useMemo(() => query.data?.activity ?? {}, [query.data]);

  const rows = useMemo(() => buildActivityRows(activity), [activity]);

  const selectedMetricLabel =
    activityKeys.find(([key]) => key === selectedMetric)?.[1] ?? "Memberships";

  /**
   * Calculates reporting indicators and category totals from
   * the available observations. Missing values are treated as zero.
   */
  const analytics = useMemo(() => {
    const categoryTotals = activityKeys.map(([key, label]) => {
      const total = rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);

      return {
        key,
        label,
        total
      };
    });

    const latestRow = rows.at(-1);

    const latestTotal = latestRow
      ? activityKeys.reduce(
          (sum, [key]) => sum + (Number(latestRow[key]) || 0),
          0
        )
      : 0;

    const peakMonth = rows.reduce(
      (peak, row) => {
        const total = activityKeys.reduce(
          (sum, [key]) => sum + (Number(row[key]) || 0),
          0
        );

        return total > peak.total ? { period: row.period, total } : peak;
      },
      { period: null, total: 0 }
    );

    return {
      categoryTotals,
      latestTotal,
      latestPeriod: latestRow?.period ?? null,
      peakMonth,
      monthsReported: rows.length
    };
  }, [rows]);

  const hasData = rows.length > 0;

  const selectedMetricHasData = rows.some((row) =>
    Number.isFinite(Number(row[selectedMetric]))
  );

  const chartRows = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        [selectedMetric]: Number(row[selectedMetric]) || 0
      })),
    [rows, selectedMetric]
  );

  const categoryRows = analytics.categoryTotals
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  const selectMetric = (
    <label className="flex min-w-0 flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
      <span className="text-muted-foreground text-xs font-medium">Metric</span>

      <select
        value={selectedMetric}
        onChange={(event) => setSelectedMetric(event.target.value)}
        className="border-input bg-background text-foreground focus-visible:ring-ring min-h-11 w-full min-w-0 rounded-xl border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 sm:w-auto"
      >
        {activityKeys.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );

  if (query.isPending) {
    return (
      <Card className="min-w-0 space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="text-foreground font-semibold">
            Organization analytics
          </h2>

          <p className="text-muted-foreground mt-1 text-sm">
            Loading organization activity reports…
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {activityKeys.slice(0, 4).map(([key]) => (
            <div key={key} className="bg-muted h-24 animate-pulse rounded-lg" />
          ))}
        </div>

        <div className="bg-muted h-72 animate-pulse rounded-lg" />
      </Card>
    );
  }

  if (query.isError) {
    return (
      <RequestErrorNotice
        title="Could not load organization activity reports"
        error={query.error}
        onRetry={query.refetch}
        retrying={query.isFetching}
      />
    );
  }

  if (!hasData) {
    return (
      <Card className="min-w-0 space-y-3 p-4 sm:p-5">
        <h2 className="text-foreground font-semibold">
          Organization analytics
        </h2>

        <p className="text-muted-foreground text-sm">
          No activity trend data is available for this reporting period.
          Activity charts will appear as organization data becomes available.
        </p>
      </Card>
    );
  }

  return (
    <section className="min-w-0 space-y-6" aria-label="Organization analytics">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            Performance insights
          </p>

          <h2 className="text-foreground mt-1 text-xl font-semibold tracking-tight">
            Organization analytics
          </h2>

          <p className="text-muted-foreground mt-1 text-sm">
            A consolidated view of training, membership and learning activity.
          </p>
        </div>

        <span className="text-muted-foreground text-xs">
          Last 12 months · Monthly reporting
        </span>
      </div>

      {/* Reporting indicators */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Activity categories"
          value={formatNumber(activityKeys.length)}
          description="Tracked organization metrics"
        />

        <ReportStat
          label="Reporting periods"
          value={formatNumber(analytics.monthsReported)}
          description="Months with reported activity"
        />

        <ReportStat
          label="Latest period activity"
          value={formatNumber(analytics.latestTotal)}
          description={
            analytics.latestPeriod
              ? `Combined recorded activity · ${formatPeriod(analytics.latestPeriod)}`
              : "No latest-period data"
          }
        />

        <ReportStat
          label="Peak activity period"
          value={
            analytics.peakMonth.period
              ? formatPeriod(analytics.peakMonth.period)
              : "—"
          }
          description={`${formatNumber(analytics.peakMonth.total)} combined recorded events`}
        />
      </div>

      {/* Monthly activity trend */}
      <Card className="min-w-0 space-y-5 p-4 sm:p-5">
        <ChartHeading
          title="Monthly activity trends"
          description={`Track ${selectedMetricLabel.toLowerCase()} over the reporting period.`}
          action={selectMetric}
        />

        {selectedMetricHasData ? (
          <div
            className="h-72 w-full sm:h-80"
            role="img"
            aria-label={`Monthly ${selectedMetricLabel.toLowerCase()} activity trend`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartRows}
                margin={{ top: 12, right: 12, bottom: 0, left: -18 }}
              >
                <defs>
                  <linearGradient
                    id="organizationActivityGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="var(--chart-1)"
                      stopOpacity={0.24}
                    />

                    <stop
                      offset="95%"
                      stopColor="var(--chart-1)"
                      stopOpacity={0.01}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="period"
                  tickFormatter={formatPeriod}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />

                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />

                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{
                    stroke: "var(--border)",
                    strokeDasharray: "4 4"
                  }}
                />

                <Area
                  type="monotone"
                  dataKey={selectedMetric}
                  name={selectedMetricLabel}
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill="url(#organizationActivityGradient)"
                  activeDot={{
                    r: 5,
                    stroke: "var(--background)",
                    strokeWidth: 2
                  }}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-muted-foreground py-12 text-center text-sm">
            No data is available for {selectedMetricLabel.toLowerCase()}. Select
            another metric to explore its activity.
          </p>
        )}
      </Card>

      {/* Activity category comparison */}
      <Card className="min-w-0 space-y-5 p-4 sm:p-5">
        <ChartHeading
          title="Activity by category"
          description="Compare recorded activity across organization functions over the reporting period."
        />

        {categoryRows.length > 0 ? (
          <div
            className="h-80 w-full sm:h-96"
            role="img"
            aria-label="Total organization activity by category over the reporting period"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryRows}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />

                <XAxis
                  type="number"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />

                <YAxis
                  type="category"
                  dataKey="label"
                  width={138}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />

                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "var(--muted)" }}
                />

                <Bar
                  dataKey="total"
                  name="Recorded activity"
                  fill="var(--chart-2)"
                  radius={[0, 5, 5, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-muted-foreground py-12 text-center text-sm">
            No category activity is available for this reporting period.
          </p>
        )}

        <p className="border-border text-muted-foreground border-t pt-3 text-xs">
          Category totals represent the sum of monthly observations returned by
          the activity report. Different categories represent different types of
          recorded activity and should not be interpreted as unique users.
        </p>
      </Card>
    </section>
  );
}
