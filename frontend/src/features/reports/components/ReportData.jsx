import { useId, useState } from "react";
import { Link } from "react-router";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  ArrowUpRight,
  BarChart3,
  ChartNoAxesCombined,
  Layers3
} from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import {
  buildReportPresentation,
  reportLabel,
  reportRecord,
  reportValue
} from "../utils/reportPresentation.js";

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)"
];
const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--popover-foreground)",
  fontSize: 12
};
const month = (period) =>
  /^\d{4}-\d{2}$/.test(period)
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        year: "2-digit",
        timeZone: "UTC"
      }).format(new Date(`${period}-01T00:00:00Z`))
    : period;

function Metric({ metric }) {
  return (
    <Card className="min-w-0 space-y-4 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted-foreground text-xs leading-5 sm:text-sm">
          {metric.label}
        </p>
        <span className="bg-primary/10 text-primary hidden rounded-lg p-2 sm:block">
          <Layers3 size={16} aria-hidden="true" />
        </span>
      </div>
      <p className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] tabular-nums sm:text-3xl">
        {reportValue(metric.value, metric.key)}
      </p>
      <p className="text-muted-foreground text-xs leading-5">
        {metric.description ||
          (/rate|percentage/i.test(metric.key)
            ? "Calculated by the reporting service"
            : "From the current report snapshot")}
      </p>
    </Card>
  );
}

function TrendPanel({ series }) {
  const chartId = useId().replaceAll(":", "");
  const [selection, setSelection] = useState(() =>
    series
      .slice()
      .sort(
        (a, b) =>
          b.points.reduce((s, p) => s + p.count, 0) -
          a.points.reduce((s, p) => s + p.count, 0)
      )
      .slice(0, 3)
      .map((item) => item.path)
  );
  const seriesColor = (item) =>
    COLORS[Math.max(0, selection.indexOf(item.path)) % COLORS.length];
  const periods = [
    ...new Set(
      series.flatMap((item) => item.points.map((point) => point.period))
    )
  ].sort();
  const data = periods.map((period) =>
    Object.fromEntries([
      ["period", period],
      ...series.map((item, index) => [
        `series${index}`,
        item.points.find((point) => point.period === period)?.count ?? null
      ])
    ])
  );
  const visible = series.filter((item) => selection.includes(item.path));
  return (
    <Card className="min-w-0 space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <ChartNoAxesCombined
              size={18}
              className="text-primary"
              aria-hidden="true"
            />
            Activity over time
          </h3>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Monthly counts in the selected reporting window. Compare up to five
            categories.
          </p>
        </div>
        <span className="text-muted-foreground rounded-full border px-3 py-1 text-xs">
          {periods.length} months
        </span>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Chart categories">
        {series.map((item) => (
          <button
            key={item.path}
            type="button"
            aria-pressed={selection.includes(item.path)}
            disabled={
              (selection.length === 1 && selection.includes(item.path)) ||
              (selection.length >= 5 && !selection.includes(item.path))
            }
            onClick={() =>
              setSelection((current) =>
                current.includes(item.path)
                  ? current.filter((key) => key !== item.path)
                  : [...current, item.path]
              )
            }
            className={`focus-visible:ring-ring inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default ${selection.includes(item.path) ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            <span
              className="size-2 shrink-0 rounded-full"
              style={{
                backgroundColor: selection.includes(item.path)
                  ? seriesColor(item)
                  : "var(--muted-foreground)"
              }}
            />
            {item.title}
          </button>
        ))}
      </div>
      <div
        className="h-64 min-w-0 sm:h-80"
        role="img"
        aria-label={`Monthly report chart: ${visible.map((item) => item.title).join(", ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
          >
            <defs>
              {series.map((item, index) => (
                <linearGradient
                  key={item.path}
                  id={`${chartId}-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={seriesColor(item)}
                    stopOpacity={0.2}
                  />
                  <stop
                    offset="100%"
                    stopColor={seriesColor(item)}
                    stopOpacity={0.01}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="period"
              tickFormatter={month}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelFormatter={month}
              formatter={(value, name) => [reportValue(value), name]}
            />
            {series.map(
              (item, index) =>
                selection.includes(item.path) && (
                  <Area
                    key={item.path}
                    type="linear"
                    dataKey={`series${index}`}
                    name={item.title}
                    stroke={seriesColor(item)}
                    fill={`url(#${chartId}-${index})`}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                )
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-muted-foreground text-xs leading-5">
          Zero means no recorded activity. Missing values are left blank.
        </p>
        <PanelDisclosure title="View monthly data">
          <DataTable
            caption="Monthly report counts"
            minWidth={`${Math.max(40, (series.length + 1) * 9)}rem`}
            rows={data}
            getRowKey={(point) => point.period}
            empty={
              <p className="text-muted-foreground px-4 py-8 text-center text-sm">
                No monthly data is available for this reporting period.
              </p>
            }
            columns={[
              {
                key: "period",
                label: "Month",
                rowHeader: true,
                render: (point) => month(point.period)
              },
              ...series.map((item, index) => ({
                key: item.path,
                label: item.title,
                numeric: true,
                render: (point) => reportValue(point[`series${index}`])
              }))
            ]}
          />
        </PanelDisclosure>
      </div>
    </Card>
  );
}

function Distribution({ title, values, path }) {
  const rows = Object.entries(values ?? {})
    .filter(
      ([, value]) =>
        typeof value === "number" && Number.isFinite(value) && value >= 0
    )
    .sort((a, b) =>
      path === "ratings.distribution"
        ? Number(b[0]) - Number(a[0])
        : b[1] - a[1]
    );
  const total = rows.reduce((sum, [, value]) => sum + value, 0);
  return (
    <Card className="min-w-0 space-y-5 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <BarChart3
          size={18}
          className="text-muted-foreground shrink-0"
          aria-hidden="true"
        />
      </div>
      {total === 0 ? (
        <p className="bg-muted/30 text-muted-foreground rounded-lg p-4 text-sm leading-6">
          No records in this breakdown for the selected report.
        </p>
      ) : (
        <div className="space-y-4">
          {rows.map(([key, value], index) => (
            <div key={key}>
              <div className="mb-2 flex items-start justify-between gap-3 text-sm">
                <span className="text-muted-foreground min-w-0 [overflow-wrap:anywhere]">
                  {path === "ratings.distribution"
                    ? `${key} ${key === "1" ? "star" : "stars"}`
                    : reportLabel(key)}
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {reportValue(value)}{" "}
                  <span className="text-muted-foreground ml-2 text-xs font-normal">
                    {((value / total) * 100).toFixed(1)}%
                  </span>
                </span>
              </div>
              <div className="bg-muted h-2 overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(value / total) * 100}%`,
                    background: COLORS[index % COLORS.length]
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="text-muted-foreground flex justify-between gap-3 border-t pt-4 text-xs">
        <span>{rows.length} categories</span>
        <span className="text-foreground font-medium">
          {reportValue(total)} total
        </span>
      </div>
    </Card>
  );
}

function Records({ title, rows, columns }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const viewKey = `report-records-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const [view, setView] = useCollectionViewMode(viewKey);
  const prepared = rows.map((row, index) => reportRecord(row, index, columns));
  const filtered = prepared.filter((row) =>
    row.name.toLowerCase().includes(search.trim().toLowerCase())
  );
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / 10))
  );
  const visible = filtered.slice((currentPage - 1) * 10, currentPage * 10);
  const fieldKeys = (columns ?? []).map(([key]) => key);
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-muted-foreground mt-1 text-xs">
            Search and inspect the records included in this report snapshot.
          </p>
        </div>
      </div>
      <DataToolbar
        searchId={`report-record-search-${viewKey}`}
        searchLabel={`Search ${title.toLowerCase()}`}
        searchPlaceholder="Search report records..."
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        resultCount={visible.length}
        totalCount={filtered.length}
        resultLabel="records"
        view={view}
        onViewChange={setView}
        viewLabel={`${title} layout`}
      />
      {!visible.length && (
        <p className="text-muted-foreground text-sm">
          No matching records. Try another name.
        </p>
      )}
      {visible.length > 0 && (
        <DataTable
          caption={title}
          minWidth={`${Math.max(44, (fieldKeys.length + 1) * 9)}rem`}
          view={view}
          rows={visible}
          getRowKey={(row, index) => `${row.name}-${index}`}
          columns={[
            {
              key: "name",
              label: "Record",
              rowHeader: true,
              cellClassName: "min-w-48",
              render: (row) =>
                row.href ? (
                  <Link
                    to={row.href}
                    className="text-primary inline-flex max-w-full items-start gap-2 font-medium hover:underline"
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {row.name}
                    </span>
                    <ArrowUpRight
                      size={16}
                      className="mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                ) : (
                  row.name
                )
            },
            ...fieldKeys.map((key) => ({
              key,
              label:
                columns?.find(([field]) => field === key)?.[1] ??
                reportLabel(key),
              render: (row) => {
                const value = row.fields.find(([field]) => field === key)?.[1];
                return value == null ? "—" : reportValue(value, key);
              }
            }))
          ]}
        />
      )}
      {filtered.length > 10 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm">
          <span className="text-muted-foreground text-xs">
            Page {currentPage} of {Math.ceil(filtered.length / 10)}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
              className="min-h-9 rounded-lg border px-3 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentPage * 10 >= filtered.length}
              onClick={() => setPage(currentPage + 1)}
              className="min-h-9 rounded-lg border px-3 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function ReportData({ data, reportKey }) {
  const { metrics, trends, distributions, records, emptyRecords, methodology } =
    buildReportPresentation(data, reportKey);
  const content =
    metrics.length ||
    trends.length ||
    distributions.length ||
    records.length ||
    emptyRecords.length ||
    methodology;
  return (
    <div className="min-w-0 space-y-6">
      {metrics.length > 0 && (
        <section
          aria-label="Key report indicators"
          className="grid min-w-0 grid-cols-2 gap-4 xl:grid-cols-4"
        >
          {metrics.slice(0, 4).map((metric) => (
            <Metric key={metric.key} metric={metric} />
          ))}
        </section>
      )}
      {trends.length > 0 && <TrendPanel series={trends} />}
      {distributions.length > 0 && (
        <section
          aria-label="Report breakdowns"
          className="grid min-w-0 gap-5 xl:grid-cols-2"
        >
          {distributions.map((item) => (
            <Distribution key={item.path} {...item} />
          ))}
        </section>
      )}
      {metrics.length > 4 && (
        <Card className="min-w-0 space-y-5">
          <h3 className="font-semibold">Additional indicators</h3>
          <dl className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {metrics.slice(4).map((metric) => (
              <div key={metric.key} className="min-w-0">
                <dt className="text-muted-foreground text-xs leading-5">
                  {metric.label}
                </dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {reportValue(metric.value, metric.key)}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
      {emptyRecords.map((key) => (
        <Card key={key} className="space-y-2 p-6">
          <h3 className="font-semibold">{reportLabel(key)}</h3>
          <p className="text-muted-foreground text-sm leading-6">
            No records are included in this report snapshot.
          </p>
        </Card>
      ))}
      {records.map((item) => (
        <Records
          key={item.path}
          title={item.title}
          rows={item.rows}
          columns={item.columns}
        />
      ))}
      {reportKey === "learningProgress" && (
        <p className="text-muted-foreground text-xs leading-6">
          Learner course records sum the unique learners in each course. The
          same learner can appear in multiple courses.
        </p>
      )}
      {methodology && (
        <aside className="bg-muted/30 text-muted-foreground rounded-xl border p-4 text-xs leading-5">
          <h3 className="text-foreground font-medium">
            How to read this report
          </h3>
          <p className="mt-1">{methodology}</p>
        </aside>
      )}
      {!content && (
        <Card className="p-8 text-center">
          <BarChart3
            className="text-muted-foreground mx-auto mb-3"
            aria-hidden="true"
          />
          <h3 className="font-semibold">No report activity yet</h3>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            Try a longer reporting period or return after your organization
            records activity.
          </p>
        </Card>
      )}
    </div>
  );
}
