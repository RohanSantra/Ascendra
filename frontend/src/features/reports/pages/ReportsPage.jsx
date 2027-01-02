import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useState } from "react";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Download,
  GraduationCap,
  ListChecks,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Search,
  TrendingUp,
  UsersRound,
  Waypoints
} from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { ReportData } from "../components/ReportData.jsx";
import { getReportCsvDatasets } from "../utils/reportPresentation.js";
import {
  ORGANIZATION_REPORTS,
  REPORT_PERIODS
} from "../schemas/report.schema.js";
import { useOrganizationReport } from "../hooks/useReports.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

const REPORT_DESCRIPTIONS = {
  activity: "Monitor organisation activity and operational engagement.",
  assessmentPerformance: "Review assessment outcomes and learner performance.",
  announcements: "Explore announcement activity across your organisation.",
  feedback: "Understand learner feedback and submission patterns.",
  coursePerformance: "Evaluate course participation and completion.",
  matching: "Review trainer matching activity and outcomes.",
  evidence: "Track competency evidence and verification activity.",
  requirements: "Monitor training requirements and their progress.",
  trainerPerformance: "Review trainer activity and performance indicators.",
  learningProgress: "Understand learner progress and completion trends.",
  memberships: "Monitor organisation membership activity and status."
};

const GROUPS = [
  { title: "Overview & people", keys: ["activity", "memberships"] },
  {
    title: "Learning & quality",
    keys: [
      "coursePerformance",
      "assessmentPerformance",
      "learningProgress",
      "feedback"
    ]
  },
  {
    title: "Planning & delivery",
    keys: ["requirements", "matching", "trainerPerformance", "evidence"]
  },
  { title: "Communication", keys: ["announcements"] }
];
const ICONS = {
  activity: Activity,
  memberships: UsersRound,
  coursePerformance: BookOpen,
  assessmentPerformance: ClipboardCheck,
  learningProgress: TrendingUp,
  feedback: MessageSquare,
  requirements: ListChecks,
  matching: Waypoints,
  trainerPerformance: GraduationCap,
  evidence: BadgeCheck,
  announcements: Megaphone
};
const field =
  "min-h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
const dateTime = (value) =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(value))
    : "Not available";

function reportWindow(period, months) {
  const start = new Date(period?.startDate),
    end = new Date(period?.endDate);
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end <= start
  )
    return `${months}-month reporting window`;
  // Report aggregations use complete UTC calendar months.
  const format = new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
  return `${format.format(start)} to ${format.format(new Date(end.getTime() - 1))}`;
}

function LoadingReport() {
  return (
    <div role="status" aria-label="Loading report" className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div
            key={key}
            className="bg-muted/40 h-36 animate-pulse rounded-xl border"
          />
        ))}
      </div>
      <div className="bg-muted/40 h-80 animate-pulse rounded-xl border" />
      <span className="sr-only">Loading report data...</span>
    </div>
  );
}

/** Only the selected, authorized report is requested. URL filters survive reload/back. */
export function ReportsPage() {
  const membership = useCurrentOrganizationMembership();
  const { organizationId, role, isPending, isError } = membership;
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [pdfExporting, setPdfExporting] = useState(false);
  const requestedReport = params.get("report");
  const reportKey = Object.hasOwn(ORGANIZATION_REPORTS, requestedReport)
    ? requestedReport
    : "activity";
  const requestedPeriod = Number(params.get("periodMonths") ?? 12);
  const periodMonths =
    Number.isInteger(requestedPeriod) &&
    requestedPeriod >= 1 &&
    requestedPeriod <= 24
      ? requestedPeriod
      : 12;
  const report = ORGANIZATION_REPORTS[reportKey];
  const query = useOrganizationReport({
    organizationId,
    reportKey,
    periodMonths,
    refetchInterval: autoRefresh ? 60_000 : false,
    enabled:
      role === "admin" && Boolean(organizationId) && !isPending && !isError
  });
  const data = query.data;
  const Icon = ICONS[reportKey];
  const csvDatasets = data
    ? getReportCsvDatasets(data, reportKey, report.label)
    : [];
  const visibleGroups = GROUPS.map((group) => ({
    ...group,
    keys: group.keys.filter((key) =>
      `${ORGANIZATION_REPORTS[key].label} ${REPORT_DESCRIPTIONS[key]}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  })).filter((group) => group.keys.length);
  function selectReport(nextReport = reportKey, nextPeriod = periodMonths) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("report", nextReport);
      next.set("periodMonths", String(nextPeriod));
      return next;
    });
  }
  function exportReport(dataset) {
    if (!data || !dataset) return;
    const url = URL.createObjectURL(
      new Blob([dataset.csv], {
        type: "text/csv;charset=utf-8"
      })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `ascendra-${reportKey}-${dataset.type}-${periodMonths}-months-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`${dataset.label} downloaded.`);
  }
  async function exportPdf() {
    if (!data || pdfExporting) return;
    setPdfExporting(true);
    try {
      const { createOrganizationReportPdf } =
        await import("../utils/reportPdf.js");
      const { bytes, filename } = await createOrganizationReportPdf({
        data,
        reportKey,
        reportTitle: report.label,
        organizationName: membership.membership?.organization?.name,
        organizationLogo: membership.membership?.organization?.logo,
        periodLabel: reportWindow(data.period, periodMonths)
      });
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Report PDF downloaded.");
    } catch (error) {
      toast.error(
        error?.message || "Unable to create the report PDF. Try again."
      );
    } finally {
      setPdfExporting(false);
    }
  }
  if (isPending)
    return (
      <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader title="Reports" />
        <LoadingReport />
      </div>
    );
  if (isError)
    return (
      <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader title="Reports" />
        <Card className="space-y-3">
          <h2 className="font-semibold">Unable to verify reporting access</h2>
          <p role="alert" className="text-muted-foreground text-sm">
            {membership.error?.message ||
              "Your organization membership could not be loaded."}
          </p>
          <Button variant="outline" onClick={() => membership.refetch()}>
            Retry access check
          </Button>
        </Card>
      </div>
    );
  if (role !== "admin" || !organizationId)
    return (
      <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader eyebrow="Organization insights" title="Reports" />
        <Card className="space-y-3 p-8">
          <h2 className="font-semibold">
            Organization administrator access required
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Select an active organization where you have an approved
            administrator membership to view its reports.
          </p>
          <Button asChild variant="outline">
            <Link to="/workspace/journey">View my journey</Link>
          </Button>
        </Card>
      </div>
    );

  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organization intelligence"
        title="Reports"
        description="Understand participation, learning outcomes and operational performance. Explore the numbers behind your organization's work."
        icon={BarChart3}
        badges={
          <>
            <span className="border-border bg-muted/70 text-muted-foreground inline-flex max-w-full items-center truncate rounded-full border px-3 py-1.5 text-xs font-medium">
              {membership.membership?.organization?.name ||
                "Organization reporting"}
            </span>
            <Badge>
              {Object.keys(ORGANIZATION_REPORTS).length} reports available
            </Badge>
          </>
        }
        meta={
          <span>
            {data
              ? `Report generated ${dateTime(data.generatedAt)}`
              : "Choose a report to explore your organization data."}
          </span>
        }
        footer={
          <>
            <button
              type="button"
              role="switch"
              aria-checked={autoRefresh}
              aria-label="Auto refresh reports"
              onClick={() => setAutoRefresh((value) => !value)}
              className="bg-background focus-visible:ring-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium outline-none focus-visible:ring-2"
            >
              <span
                className={`size-1.5 rounded-full ${autoRefresh ? "bg-primary" : "bg-muted-foreground"}`}
              />
              Auto refresh {autoRefresh ? "on" : "off"}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => query.refetch()}
                disabled={query.isFetching}
              >
                <RefreshCw
                  size={14}
                  className={
                    query.isFetching
                      ? "animate-spin motion-reduce:animate-none"
                      : ""
                  }
                  aria-hidden="true"
                />
                Refresh report
              </Button>
              {csvDatasets.map((dataset) => (
                <Button
                  key={dataset.type}
                  size="sm"
                  variant="outline"
                  onClick={() => exportReport(dataset)}
                  title={`Download ${dataset.type} data for the selected report and period`}
                >
                  <Download size={14} aria-hidden="true" />
                  {dataset.label}
                </Button>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={exportPdf}
                title="Download a formatted PDF of the selected report and period"
                disabled={!data || pdfExporting}
              >
                <Download size={14} aria-hidden="true" />
                {pdfExporting ? "Preparing PDF..." : "Export PDF"}
              </Button>
            </div>
          </>
        }
      />
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="bg-card hidden max-h-[calc(100dvh-6rem)] min-w-0 overflow-y-auto rounded-xl border p-3 lg:sticky lg:top-5 lg:block">
          <div className="px-2 pb-3">
            <h2 className="text-sm font-semibold">Report library</h2>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Find the perspective you need.
            </p>
          </div>
          <label className="relative mb-4 block">
            <span className="sr-only">Search reports</span>
            <Search
              size={15}
              className="text-muted-foreground absolute top-3 left-3"
              aria-hidden="true"
            />
            <input
              className={`${field} pl-9`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find a report..."
              type="search"
            />
          </label>
          <nav aria-label="Organization reports" className="space-y-5">
            {visibleGroups.map((group) => (
              <section key={group.title}>
                <h3 className="text-muted-foreground px-2 pb-2 text-xs font-semibold tracking-wider uppercase">
                  {group.title}
                </h3>
                <div className="space-y-1">
                  {group.keys.map((key) => {
                    const ItemIcon = ICONS[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={reportKey === key}
                        onClick={() => selectReport(key)}
                        className={`focus-visible:ring-ring flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors outline-none focus-visible:ring-2 ${reportKey === key ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                      >
                        <ItemIcon
                          size={16}
                          className="shrink-0"
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          {ORGANIZATION_REPORTS[key].label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </nav>
          {!visibleGroups.length && (
            <div className="text-muted-foreground space-y-3 p-2 text-xs">
              <p>No reports match your search.</p>
              <button
                className="text-primary focus-visible:ring-ring inline-flex min-h-9 items-center rounded-sm underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                type="button"
                onClick={() => setSearch("")}
              >
                Clear search
              </button>
            </div>
          )}
          <div className="mt-5 border-t px-2 pt-4">
            <Link
              to="/workspace/learning-insights"
              className="text-primary focus-visible:ring-ring inline-flex min-h-9 items-center gap-2 rounded-sm text-xs font-medium hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              Learner-level insights
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </aside>

        <section aria-label="Selected report" className="min-w-0 space-y-5">
          <Card className="min-w-0 space-y-4 p-5 sm:p-6">
            <label className="text-muted-foreground block space-y-2 text-xs font-medium lg:hidden">
              <span>Select report</span>
              <select
                className={field}
                value={reportKey}
                onChange={(event) => selectReport(event.target.value)}
              >
                {Object.entries(ORGANIZATION_REPORTS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-start">
              <div className="flex min-w-0 items-start gap-3">
                <span className="bg-primary/10 text-primary rounded-lg p-2.5">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">{report.label}</h2>
                  <p className="text-muted-foreground mt-1 max-w-xl text-sm leading-6">
                    {REPORT_DESCRIPTIONS[reportKey]}
                  </p>
                </div>
              </div>
              <label className="text-muted-foreground block shrink-0 space-y-2 text-xs font-medium">
                <span>Reporting period</span>
                <span className="relative block">
                  <CalendarRange
                    size={15}
                    className="text-muted-foreground absolute top-3 left-3"
                    aria-hidden="true"
                  />
                  <select
                    className={`${field} pl-9 xl:w-44`}
                    value={periodMonths}
                    onChange={(event) =>
                      selectReport(reportKey, Number(event.target.value))
                    }
                  >
                    {[...new Set([...REPORT_PERIODS, periodMonths])]
                      .sort((a, b) => a - b)
                      .map((period) => (
                        <option key={period} value={period}>
                          Last {period} months
                        </option>
                      ))}
                  </select>
                </span>
              </label>
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                {query.isFetching ? (
                  <>
                    <RefreshCw
                      size={12}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                    {data ? "Updating report..." : "Loading report..."}
                  </>
                ) : data ? (
                  <>
                    <CheckCircle2
                      size={12}
                      className="text-primary"
                      aria-hidden="true"
                    />
                    Latest available snapshot
                  </>
                ) : (
                  "Report not loaded"
                )}
              </span>
              <span>
                {autoRefresh
                  ? "Refreshes every minute while this page is visible"
                  : "Automatic refresh is paused"}
              </span>
            </div>
          </Card>
          {query.isError && (
            <RequestErrorNotice
              title="Could not load this report"
              error={query.error}
              onRetry={query.refetch}
              retrying={query.isFetching}
              stale={Boolean(data)}
            />
          )}
          {query.isPending ? (
            <LoadingReport />
          ) : data ? (
            <ReportData
              key={`${organizationId}:${reportKey}:${periodMonths}`}
              data={data}
              reportKey={reportKey}
            />
          ) : null}
          {data && (
            <footer className="text-muted-foreground flex flex-wrap justify-between gap-3 border-t pt-4 text-xs leading-5">
              <span>Organization-scoped aggregates | {report.label}</span>
              <span>{reportWindow(data.period, periodMonths)}</span>
            </footer>
          )}
        </section>
      </div>
    </div>
  );
}
