import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import {
  DashboardNavigation,
  SectionHeading,
  DashboardSection
} from "../components/DashboardSections.jsx";
import { StatCard } from "@/components/ui/StatCard.jsx";
import { useMemo, useState } from "react";
import { PlatformAttention } from "@/features/platform/PlatformAttention.jsx";
import { OperationsSummary } from "@/features/platform/OperationsSummary.jsx";
import {
  Activity,
  AlertCircle,
  Building2,
  CalendarDays,
  RefreshCw,
  ShieldCheck,
  Users,
  UserRoundCog
} from "@/components/ui/icons.jsx";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { usePlatformDashboard } from "@/features/reports/hooks/useReports.js";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";

/**
 * Platform dashboard chart palette.
 * Every color uses the existing semantic application theme tokens.
 */
const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)"
];

/**
 * Platform dashboard section navigation.
 * IDs must match the corresponding section elements below.
 */
const PLATFORM_SECTION_LINKS = [
  { id: "operations", label: "Operations" },
  { id: "overview", label: "Overview" },
  { id: "organizations", label: "Organizations" },
  { id: "users", label: "Users" },
  { id: "memberships", label: "Memberships" },
  { id: "growth", label: "Growth" }
];

/**
 * Known platform lifecycle and membership status colors.
 */
const STATUS_COLORS = {
  active: "var(--chart-1)",
  approved: "var(--chart-1)",
  pending: "var(--chart-2)",
  rejected: "var(--destructive)",
  suspended: "var(--chart-4)",
  deactivated: "var(--muted-foreground)",
  platform_admin: "var(--chart-4)",
  user: "var(--chart-2)"
};

/**
 * Formats finite numeric values.
 * Missing or invalid backend values remain unavailable instead of
 * being represented as zero.
 *
 * @param {number | null | undefined} value
 * @returns {string}
 */
function formatNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat().format(value);
}

/**
 * Converts backend keys into readable labels.
 *
 * @param {string} value
 * @returns {string}
 */
function formatLabel(value) {
  return String(value ?? "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Formats YYYY-MM reporting periods without local timezone shifts.
 *
 * @param {string} value
 * @returns {string}
 */
function formatPeriod(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");

  if (!match) return value ?? "Unknown period";

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) return value;

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/**
 * Formats the backend dashboard generation timestamp.
 *
 * @param {string | Date | null | undefined} value
 * @returns {string}
 */
function formatGeneratedAt(value) {
  if (!value) return "Update time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Update time unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Resolves a stable theme color for a backend category.
 *
 * @param {string} key
 * @param {number} index
 * @returns {string}
 */
function getStatusColor(key, index = 0) {
  return STATUS_COLORS[key] ?? CHART_COLORS[index % CHART_COLORS.length];
}

function MetricCard({ value, ...props }) {
  return <StatCard {...props} value={formatNumber(value)} />;
}

/**
 * Shared empty state for dashboard visualizations.
 */
function EmptyChartState({ message = "No data is currently available." }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center px-4 text-center">
      <Activity className="text-muted-foreground size-7" aria-hidden="true" />

      <p className="text-foreground mt-3 text-sm font-medium">
        No data available
      </p>

      <p className="text-muted-foreground mt-1 max-w-sm text-xs leading-5">
        {message}
      </p>
    </div>
  );
}

/**
 * Horizontal status comparison.
 * Suitable for lifecycle and account-status questions where
 * absolute category counts are more useful than composition.
 */
function StatusBarCard({ title, description, values }) {
  const chartData = useMemo(() => {
    return Object.entries(values ?? {})
      .filter(
        ([, value]) =>
          typeof value === "number" && Number.isFinite(value) && value >= 0
      )
      .map(([name, value], index) => ({
        key: name,
        name: formatLabel(name),
        value,
        color: getStatusColor(name, index)
      }))
      .sort((a, b) => b.value - a.value);
  }, [values]);

  const total = chartData.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="min-w-0 p-5">
      <div>
        <h3 className="text-foreground font-semibold">{title}</h3>

        {description && (
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {description}
          </p>
        )}
      </div>

      {!chartData.length || total === 0 ? (
        <EmptyChartState message="There are no records available for this category." />
      ) : (
        <>
          <div
            className="mt-5 h-56 w-full"
            role="img"
            aria-label={`${title}, ${formatNumber(total)} total records`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{
                  top: 4,
                  right: 12,
                  bottom: 4,
                  left: 4
                }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />

                <XAxis
                  type="number"
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "var(--muted-foreground)",
                    fontSize: 11
                  }}
                />

                <YAxis
                  type="category"
                  dataKey="name"
                  width={105}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "var(--muted-foreground)",
                    fontSize: 11
                  }}
                />

                <Tooltip
                  formatter={(value) => [formatNumber(value), "Records"]}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "0.625rem",
                    color: "var(--foreground)",
                    fontSize: "12px"
                  }}
                />

                <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={22}>
                  {chartData.map((item) => (
                    <Cell key={item.key} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="border-border mt-3 flex items-center justify-between border-t pt-3">
            <span className="text-muted-foreground text-xs">
              {chartData.length} categories
            </span>

            <span className="text-foreground text-sm font-semibold tabular-nums">
              {formatNumber(total)} records
            </span>
          </div>
        </>
      )}
    </Card>
  );
}

/**
 * Donut chart for a single population's composition.
 * This is reserved for relative role distribution rather than
 * operational status comparisons.
 */
function CompositionDonut({ title, description, values, centerLabel }) {
  const chartData = useMemo(() => {
    return Object.entries(values ?? {})
      .filter(
        ([, value]) =>
          typeof value === "number" && Number.isFinite(value) && value >= 0
      )
      .map(([name, value], index) => ({
        key: name,
        name: formatLabel(name),
        value,
        color: getStatusColor(name, index)
      }))
      .filter((item) => item.value > 0);
  }, [values]);

  const total = chartData.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="min-w-0 p-5">
      <div>
        <h3 className="text-foreground font-semibold">{title}</h3>

        {description && (
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {description}
          </p>
        )}
      </div>

      {!chartData.length ? (
        <EmptyChartState message="No composition records are available." />
      ) : (
        <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(120px,0.8fr)]">
          <div
            className="relative h-48 min-w-0"
            role="img"
            aria-label={`${title}, ${formatNumber(total)} total records`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="64%"
                  outerRadius="88%"
                  paddingAngle={3}
                  stroke="var(--card)"
                  strokeWidth={3}
                  isAnimationActive={false}
                >
                  {chartData.map((item) => (
                    <Cell key={item.key} fill={item.color} />
                  ))}
                </Pie>

                <Tooltip
                  formatter={(value, name) => [
                    `${formatNumber(value)} (${((value / total) * 100).toFixed(
                      1
                    )}%)`,
                    name
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "0.625rem",
                    color: "var(--foreground)",
                    fontSize: "12px"
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-foreground text-2xl font-semibold tabular-nums">
                {formatNumber(total)}
              </span>

              <span className="text-muted-foreground text-xs tracking-wider uppercase">
                {centerLabel}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {chartData.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />

                  <span className="text-muted-foreground truncate text-xs">
                    {item.name}
                  </span>
                </div>

                <span className="text-foreground text-xs font-semibold tabular-nums">
                  {formatNumber(item.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * Membership role/status matrix.
 * Keeps the detailed approval counts readable without turning
 * every role/status combination into a separate chart.
 */
function MembershipBreakdown({ values }) {
  const roles = Object.entries(values ?? {}).filter(
    ([, statuses]) =>
      statuses && typeof statuses === "object" && !Array.isArray(statuses)
  );

  const statusOrder = ["approved", "pending", "rejected", "suspended"];

  if (!roles.length) {
    return (
      <EmptyChartState message="Membership role and approval information is unavailable." />
    );
  }

  const rows = roles.map(([role, roleStatuses]) => ({
    id: role,
    role: formatLabel(role),
    statuses: roleStatuses,
    total: statusOrder.reduce((sum, status) => {
      const value = roleStatuses?.[status];
      return (
        sum +
        (typeof value === "number" && Number.isFinite(value) && value >= 0
          ? value
          : 0)
      );
    }, 0)
  }));

  return (
    <DataTable
      caption="Memberships by role and approval status"
      minWidth="38rem"
      rows={rows}
      getRowKey={(row) => row.id}
      columns={[
        { key: "role", label: "Membership role", rowHeader: true },
        ...statusOrder.map((status) => ({
          key: status,
          label: formatLabel(status),
          numeric: true,
          render: (row) => formatNumber(row.statuses?.[status])
        })),
        {
          key: "total",
          label: "Total",
          numeric: true,
          render: (row) => formatNumber(row.total)
        }
      ]}
    />
  );
}

/**
 * Custom tooltip for the independent registration trend charts.
 */
function RegistrationTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="border-border bg-card min-w-36 rounded-lg border p-3 shadow-lg">
      <p className="text-muted-foreground mb-2 text-xs font-medium">
        {formatPeriod(label)}
      </p>

      {payload.map((item) => (
        <div
          key={item.dataKey}
          className="flex items-center justify-between gap-4 text-sm"
        >
          <span className="text-muted-foreground flex items-center gap-2">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: item.color }}
            />

            {item.name}
          </span>

          <span className="text-foreground font-semibold tabular-nums">
            {formatNumber(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Independent monthly registration trend.
 * Organisation and user counts are never combined into one series.
 */
function RegistrationTrend({ title, description, records, chartId, accent }) {
  const items = useMemo(() => {
    if (!Array.isArray(records)) return [];

    return records
      .filter(
        (item) =>
          typeof item?.period === "string" &&
          /^\d{4}-\d{2}$/.test(item.period) &&
          typeof item.count === "number" &&
          Number.isFinite(item.count) &&
          item.count >= 0
      )
      .slice()
      .sort((a, b) => a.period.localeCompare(b.period));
  }, [records]);

  const total = items.reduce((sum, item) => sum + item.count, 0);

  const peak = items.reduce(
    (highest, item) => Math.max(highest, item.count),
    0
  );

  return (
    <Card className="min-w-0 p-5">
      <div>
        <h3 className="text-foreground font-semibold">{title}</h3>

        <p className="text-muted-foreground mt-1 text-xs leading-5">
          {description}
        </p>
      </div>

      {!items.length ? (
        <EmptyChartState message="There are no registration reporting points for this period." />
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-8">
            <div>
              <p className="text-muted-foreground text-xs">
                Total registrations
              </p>

              <p className="text-foreground mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(total)}
              </p>
            </div>

            <div>
              <p className="text-muted-foreground text-xs">
                Highest monthly count
              </p>

              <p className="text-foreground mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(peak)}
              </p>
            </div>
          </div>

          <div
            className="mt-5 h-64 w-full"
            role="img"
            aria-label={`${title} monthly area chart`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={items}
                margin={{
                  top: 12,
                  right: 12,
                  bottom: 4,
                  left: -16
                }}
              >
                <defs>
                  <linearGradient id={chartId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accent} stopOpacity={0.25} />

                    <stop offset="95%" stopColor={accent} stopOpacity={0} />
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
                  tick={{
                    fill: "var(--muted-foreground)",
                    fontSize: 11
                  }}
                />

                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tick={{
                    fill: "var(--muted-foreground)",
                    fontSize: 11
                  }}
                />

                <Tooltip
                  content={<RegistrationTooltip />}
                  cursor={{
                    stroke: "var(--border)",
                    strokeDasharray: "3 3"
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="count"
                  name="Registrations"
                  stroke={accent}
                  strokeWidth={2.5}
                  fill={`url(#${chartId})`}
                  activeDot={{
                    r: 5,
                    stroke: "var(--background)",
                    strokeWidth: 2
                  }}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
}

/**
 * Displays organisation lifecycle totals and distribution alongside the status chart.
 */
function LifecycleSnapshot({ values }) {
  const rows = Object.entries(values ?? {})
    .filter(
      ([, value]) =>
        typeof value === "number" && Number.isFinite(value) && value >= 0
    )
    .map(([key, value], index) => ({
      key,
      label: formatLabel(key),
      value,
      color: getStatusColor(key, index)
    }))
    .sort((first, second) => second.value - first.value);

  const total = rows.reduce((sum, item) => sum + item.value, 0);
  const leading = rows[0];

  return (
    <Card className="flex min-w-0 flex-col p-5 sm:p-6">
      {/* Panel heading */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            Lifecycle snapshot
          </p>

          <p className="text-foreground mt-1 text-sm font-medium">
            Organisation distribution
          </p>
        </div>

        <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <Building2 className="size-5" aria-hidden="true" />
        </div>
      </div>

      {!rows.length || total === 0 ? (
        <EmptyChartState message="Lifecycle totals will appear when organisation records are available." />
      ) : (
        <>
          {/* Main total */}
          <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-muted-foreground text-xs">
                Total organisations
              </p>

              <p className="text-foreground mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                {formatNumber(total)}
              </p>
            </div>

            {leading && (
              <div className="text-right">
                <p className="text-muted-foreground text-xs">Largest group</p>

                <p className="text-foreground mt-1 text-sm font-semibold">
                  {leading.label}
                </p>
              </div>
            )}
          </div>

          {/* Segmented lifecycle distribution */}
          <div
            className="bg-muted mt-6 flex h-3 w-full overflow-hidden rounded-full"
            role="img"
            aria-label={`Organisation lifecycle distribution across ${rows.length} statuses`}
          >
            {rows.map((item) => {
              const percentage = (item.value / total) * 100;

              if (percentage <= 0) return null;

              return (
                <div
                  key={item.key}
                  className="h-full transition-all"
                  style={{
                    width: `${percentage}%`,
                    backgroundColor: item.color
                  }}
                  title={`${item.label}: ${formatNumber(item.value)} (${percentage.toFixed(1)}%)`}
                />
              );
            })}
          </div>

          {/* Lifecycle breakdown */}
          <div className="mt-5 space-y-4">
            {rows.map((item) => {
              const percentage = (item.value / total) * 100;

              return (
                <div key={item.key} className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />

                      <span className="text-foreground truncate text-sm font-medium">
                        {item.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {percentage.toFixed(1)}%
                      </span>

                      <span className="text-foreground w-10 text-right text-sm font-semibold tabular-nums">
                        {formatNumber(item.value)}
                      </span>
                    </div>
                  </div>

                  <div className="bg-muted ml-5 h-1.5 overflow-hidden rounded-full">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: item.color
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer insight */}
          <div className="border-border mt-6 flex items-center justify-between gap-3 border-t pt-4">
            <span className="text-muted-foreground text-xs">
              Lifecycle categories
            </span>

            <span className="text-foreground text-xs font-semibold tabular-nums">
              {rows.length} statuses
            </span>
          </div>
        </>
      )}
    </Card>
  );
}

/**
 * Displays a recoverable refresh error without discarding previously
 * loaded dashboard data.
 */
function RefreshError({ error, onRetry, isFetching }) {
  if (!error) return null;

  return (
    <Card className="border-destructive/30 bg-destructive/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <AlertCircle
            className="text-destructive mt-0.5 size-5 shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-destructive text-sm font-medium">
              Dashboard refresh failed
            </p>

            <p className="text-muted-foreground mt-1 text-xs leading-5">
              {error?.response?.data?.message ??
                error?.message ??
                "An unexpected error occurred."}{" "}
              Previously loaded figures are still displayed.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={isFetching}
        >
          <RefreshCw
            className={`size-4 ${isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Retry
        </Button>
      </div>
    </Card>
  );
}

/**
 * Platform administrator dashboard.
 *
 * This page displays platform-wide aggregate information only.
 * Organization-specific learning, competency, assessment and matching
 * records remain within their respective organization dashboards and reports.
 *
 * Dashboard chart and presentation components are intentionally kept here.
 */
export function PlatformDashboardPage() {
  const { isPlatformAdmin } = useWorkspaceScope();

  const [periodMonths, setPeriodMonths] = useState(12);

  const dashboardQuery = usePlatformDashboard({
    periodMonths,
    enabled: isPlatformAdmin
  });

  const data = dashboardQuery.data;
  const overview = data?.overview;
  const hasData = Boolean(data);

  /**
   * Refresh the existing dashboard query without changing
   * the selected reporting period.
   */
  function handleRefresh() {
    dashboardQuery.refetch();
  }

  if (!isPlatformAdmin) {
    return (
      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="text-destructive mt-0.5 size-5 shrink-0"
            aria-hidden="true"
          />

          <div>
            <h2 className="text-foreground font-semibold">
              Platform administrator access required
            </h2>

            <p className="text-muted-foreground mt-1 text-sm leading-6">
              Platform-wide analytics are available only to platform
              administrators.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  if (!hasData && dashboardQuery.isPending) {
    return (
      <SectionSkeleton
        label="Loading platform dashboard"
        variant="platformDashboard"
      />
    );
  }

  if (!hasData && dashboardQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Platform administration"
          title="Platform overview"
          description="Monitor platform scale, organisation operations, account health and registration growth."
          icon={ShieldCheck}
        />

        <RequestErrorNotice
          title="Could not load the platform dashboard"
          error={dashboardQuery.error}
          onRetry={handleRefresh}
          retrying={dashboardQuery.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="System administration"
        title="Platform dashboard"
        description="Monitor the overall platform, organisation lifecycle, account composition, membership operations and registration growth from one place."
        icon={ShieldCheck}
        badges={
          <span className="border-border bg-muted/70 text-muted-foreground inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium">
            Ascendra platform
          </span>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={dashboardQuery.isFetching}
          >
            <RefreshCw
              className={`size-4 ${dashboardQuery.isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {dashboardQuery.isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
        meta={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            Last generated:
            <strong className="text-foreground font-medium">
              {formatGeneratedAt(data?.generatedAt)}
            </strong>
          </span>
        }
        footer={
          <>
            <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  dashboardQuery.isFetching ? "bg-chart-2" : "bg-success"
                }`}
              />
              {dashboardQuery.isFetching
                ? "Updating platform data"
                : "Platform information is up to date"}
            </div>
            <div className="flex min-w-0 items-center justify-between gap-3">
              <label
                htmlFor="platform-registration-period"
                className="text-muted-foreground text-xs font-medium"
              >
                Reporting period
              </label>
              <select
                id="platform-registration-period"
                value={periodMonths}
                onChange={(event) =>
                  setPeriodMonths(Number(event.target.value))
                }
                className="border-input bg-background text-foreground focus-visible:ring-ring min-h-9 rounded-lg border px-3 text-sm outline-none focus-visible:ring-2"
              >
                <option value={3}>3 months</option>
                <option value={6}>6 months</option>
                <option value={12}>12 months</option>
                <option value={24}>24 months</option>
              </select>
            </div>
          </>
        }
      />
      <DashboardNavigation
        sections={PLATFORM_SECTION_LINKS}
        label="Platform dashboard sections"
      />

      {/* Platform operations */}
      <DashboardSection id="operations">
        <SectionHeading
          eyebrow="Platform operations"
          title="Operational command center"
          description="Review platform support activity, organization applications, and recent administrative events."
        />

        <div className="space-y-4">
          <OperationsSummary />
          <PlatformAttention />
        </div>
      </DashboardSection>

      {/* Dashboard refresh error */}
      <RefreshError
        error={dashboardQuery.isError ? dashboardQuery.error : null}
        onRetry={handleRefresh}
        isFetching={dashboardQuery.isFetching}
      />

      {/* 1. Platform overview */}
      <DashboardSection id="overview">
        <SectionHeading
          eyebrow="At a glance"
          title="Platform overview"
          description="The essential figures that describe the current scale of the Ascendra platform."
        />

        <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Organisations"
            value={overview?.totalOrganizations}
            description="Total registered organisations"
            icon={Building2}
          />

          <MetricCard
            label="Users"
            value={overview?.totalUsers}
            description="Unique platform accounts"
            icon={Users}
          />

          <MetricCard
            label="Memberships"
            value={overview?.totalMemberships}
            description="Organisation membership records"
            icon={UserRoundCog}
          />

          <MetricCard
            label="Platform administrators"
            value={overview?.totalPlatformAdmins}
            description="Accounts with platform-level administration access"
            icon={ShieldCheck}
          />
        </div>
      </DashboardSection>

      {/* 2. Organisation lifecycle */}
      <DashboardSection id="organizations">
        <SectionHeading
          eyebrow="Organisation operations"
          title="Organisation lifecycle"
          description="Understand how registered organisations are distributed across their current operational states."
        />

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <StatusBarCard
            title="Organisation status"
            description="Current organisation counts by lifecycle state."
            values={data?.organizations?.lifecycle}
          />

          <LifecycleSnapshot values={data?.organizations?.lifecycle} />
        </div>
      </DashboardSection>

      {/* 3. User account health and platform roles */}
      <DashboardSection id="users">
        <SectionHeading
          eyebrow="Account intelligence"
          title="Users and platform access"
          description="Review account status separately from the distribution of platform-level roles."
        />

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <StatusBarCard
            title="User account health"
            description="Platform accounts grouped by their current account status."
            values={data?.users?.status}
          />

          <CompositionDonut
            title="Platform role composition"
            description="The share of standard users and platform administrators."
            values={data?.users?.platformRoles}
            centerLabel="Accounts"
          />
        </div>
      </DashboardSection>

      {/* 4. Membership operations */}
      <DashboardSection id="memberships">
        <SectionHeading
          eyebrow="Access management"
          title="Membership operations"
          description="Understand membership composition and inspect approval workloads across organisation roles."
        />

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <CompositionDonut
            title="Membership by role"
            description="The proportion of platform memberships assigned to each organisation role."
            values={Object.fromEntries(
              Object.entries(data?.memberships?.roles ?? {}).map(
                ([role, statuses]) => [
                  role,
                  Object.values(statuses ?? {}).reduce(
                    (sum, value) =>
                      sum +
                      (typeof value === "number" &&
                      Number.isFinite(value) &&
                      value >= 0
                        ? value
                        : 0),
                    0
                  )
                ]
              )
            )}
            centerLabel="Members"
          />

          <Card className="min-w-0 p-5">
            <div>
              <h3 className="text-foreground font-semibold">
                Membership status by role
              </h3>

              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Detailed approval, rejection and suspension counts for each
                membership role.
              </p>
            </div>

            <div className="mt-4">
              <MembershipBreakdown values={data?.memberships?.roles} />
            </div>
          </Card>
        </div>
      </DashboardSection>

      {/* 5. Platform registration growth */}
      <DashboardSection id="growth">
        <SectionHeading
          eyebrow="Growth analytics"
          title="Platform registration trends"
          description={`Track organisation and user registrations independently over the selected ${
            data?.period?.months ?? periodMonths
          }-month reporting period.`}
          action={
            <span className="text-muted-foreground shrink-0 text-xs">
              {data?.period?.months ?? periodMonths} months
            </span>
          }
        />

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <RegistrationTrend
            title="Organisation registrations"
            description="New organisations registered each month."
            records={data?.registrationTrends?.organizations}
            chartId="platform-organization-growth"
            accent="var(--chart-1)"
          />

          <RegistrationTrend
            title="User registrations"
            description="New user accounts registered each month."
            records={data?.registrationTrends?.users}
            chartId="platform-user-growth"
            accent="var(--chart-2)"
          />
        </div>
      </DashboardSection>

      {/* Reporting metadata */}
      <footer className="border-border flex flex-col gap-2 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground text-xs">
          Platform-wide aggregate reporting. Organisation-specific operational
          and learning data is excluded.
        </p>

        <p className="text-muted-foreground text-xs">
          Generated {formatGeneratedAt(data?.generatedAt)}
        </p>
      </footer>
    </div>
  );
}
