import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import {
  DashboardNavigation,
  SectionHeading,
  DashboardSection
} from "../components/DashboardSections.jsx";
import { StatCard } from "@/components/ui/StatCard.jsx";
import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router";
import { toast } from "sonner";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Download,
  FileCheck2,
  Filter,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  UserCheck,
  UserRoundCheck,
  X,
  LoaderCircle,
  CircleHelp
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
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Skeleton } from "@/components/ui/Skeleton.jsx";
import { DashboardMetricCard } from "@/features/dashboards/components/DashboardMetricCard.jsx";
import { MemberWorkspaceOverview } from "@/features/dashboards/components/MemberWorkspaceOverview.jsx";
import { useCourses } from "@/features/courses/hooks/useCourses.js";
import { useEnrollments } from "@/features/enrollments/hooks/useEnrollments.js";
import { useMyEvidence } from "@/features/competencyEvidence/hooks/useEvidence.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import {
  useOrganizationDashboard,
  useOrganizationDashboardReports
} from "@/features/dashboards/hooks/useDashboards.js";

/**
 * Organization dashboard
 * --------------------------------------------------------------------------
 * This page is an organization-scoped operational overview.
 *
 * Data ownership:
 * - The backend owns all aggregate calculations and authorization.
 * - The overview endpoint supplies the current organization snapshot.
 * - Registered report endpoints supply historical and performance data.
 * - This page only formats and presents the returned data.
 *
 * Important:
 * - Never infer organization access from frontend state.
 * - Never calculate tenant-wide metrics from paginated frontend lists.
 * - Never treat missing report data as a real zero.
 * - Keep each report independent so one failed report does not hide
 *   the remaining dashboard.
 */

const REPORT_KEYS = [
  "activity",
  "assessmentPerformance",
  "announcements",
  "feedback",
  "coursePerformance",
  "matching",
  "evidence",
  "requirements",
  "trainerPerformance",
  "learningProgress",
  "memberships"
];

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)"
];

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  color: "var(--foreground)",
  fontSize: 12
};

const ACTIVITY_SERIES = [
  { key: "memberships", label: "Memberships" },
  { key: "trainerProfiles", label: "Trainer profiles" },
  { key: "competencyEvidence", label: "Evidence" },
  { key: "trainingRequirements", label: "Requirements" },
  { key: "matchingRuns", label: "Matching runs" },
  { key: "trainerAssignments", label: "Assignments" },
  { key: "courses", label: "Courses" },
  { key: "enrollments", label: "Enrollments" },
  { key: "assessmentAttempts", label: "Assessment attempts" },
  { key: "learningProgress", label: "Learning progress" }
];

const QUICK_LINKS = [
  {
    label: "Organization members",
    description: "Review organization members",
    href: "/workspace/members",
    icon: Users
  },
  {
    label: "Trainer approvals",
    description: "Review trainer eligibility",
    href: "/workspace/trainer-approvals",
    icon: UserCheck
  },
  {
    label: "Competencies",
    description: "Manage competency framework",
    href: "/workspace/competencies",
    icon: Target
  },
  {
    label: "Evidence verification",
    description: "Review submitted evidence",
    href: "/workspace/evidence-verification",
    icon: FileCheck2
  },
  {
    label: "Training requirements",
    description: "Manage training demand",
    href: "/workspace/training-requirements",
    icon: ClipboardList
  },
  {
    label: "Trainer matching",
    description: "Run explainable matching",
    href: "/workspace/matching",
    icon: Target
  },
  {
    label: "Assignments",
    description: "Monitor trainer assignments",
    href: "/workspace/assignments",
    icon: UserRoundCheck
  },
  {
    label: "Courses",
    description: "Manage learning programmes",
    href: "/workspace/courses",
    icon: BookOpen
  },
  {
    label: "Enrollments",
    description: "Monitor learner enrollment",
    href: "/workspace/enrollments",
    icon: GraduationCap
  },
  {
    label: "Assessments",
    description: "Manage assessments",
    href: "/workspace/assessments",
    icon: ClipboardCheck
  },
  {
    label: "Feedback",
    description: "Review submitted feedback",
    href: "/workspace/feedback",
    icon: MessageSquare
  },
  {
    label: "Announcements",
    description: "Publish organization updates",
    href: "/workspace/announcements",
    icon: MessageSquare
  }
];

const SECTION_LINKS = [
  { id: "overview", label: "Overview" },
  { id: "people", label: "People" },
  { id: "competencies", label: "Competencies" },
  { id: "training", label: "Training" },
  { id: "learning", label: "Learning" },
  { id: "performance", label: "Performance" },
  { id: "communications", label: "Communication" },
  { id: "activity", label: "Activity" }
];

/* -------------------------------------------------------------------------- */
/* Formatting and data-safety helpers                                         */
/* -------------------------------------------------------------------------- */

/** Returns true only for finite, non-negative numeric values. */
function isCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** Formats numbers without converting missing values into false zeroes. */
function formatNumber(value) {
  if (!isCount(value)) return "—";
  return new Intl.NumberFormat().format(value);
}

/** Formats percentages returned by backend reporting services. */
function formatPercent(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  return `${new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1
  }).format(value)}%`;
}

/** Converts API keys into readable labels. */
function formatLabel(value) {
  return String(value ?? "")
    .replaceAll("_", " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/** Formats generated timestamps using the user's locale. */
function formatDateTime(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/** Formats a month key without relying on local timezone conversion. */
function formatPeriod(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value ?? ""));

  if (!match) return String(value ?? "");

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) return value;

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Safely returns an array from optional report properties. */
function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

/** Safely returns a plain object from an optional report property. */
function safeObject(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

/** Sums only valid numeric values in a status object. */
function sumCounts(value) {
  return Object.values(safeObject(value)).reduce(
    (total, count) => total + (isCount(count) ? count : 0),
    0
  );
}

/** Creates a readable title from a route-independent data key. */
/**
 * Converts monthly backend series into chart rows.
 * It deliberately keeps missing values as null.
 */
function buildMonthlyRows(seriesMap) {
  const rows = new Map();

  Object.entries(safeObject(seriesMap)).forEach(([seriesKey, points]) => {
    safeArray(points).forEach((point) => {
      const period = point?.period;

      if (!/^\d{4}-\d{2}$/.test(String(period ?? ""))) {
        return;
      }

      const existing = rows.get(period) ?? { period };

      existing[seriesKey] = isCount(point.count) ? point.count : null;

      rows.set(period, existing);
    });
  });

  return [...rows.values()].sort((first, second) =>
    first.period.localeCompare(second.period)
  );
}

/** Produces chart-ready values from a status count object. */
function buildStatusRows(values) {
  return Object.entries(safeObject(values))
    .filter(([, value]) => isCount(value))
    .map(([name, value]) => ({
      name: formatLabel(name),
      value
    }))
    .sort((first, second) => second.value - first.value);
}

/** Produces a generic error message without leaking internal details. */
function getErrorMessage(error) {
  return (
    error?.response?.data?.message ??
    error?.message ??
    "This section could not be loaded."
  );
}

/* -------------------------------------------------------------------------- */
/* Reusable presentation components                                           */
/* -------------------------------------------------------------------------- */

function ReportLoadingRegion({ label, children }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Dashboard reports keep individual placeholders shaped to their own data. */
function LoadingState({
  label = "Loading report",
  variant = "activityReport"
}) {
  if (variant === "organizationOverview") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-7 w-1/2" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "membershipReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-14 rounded-xl" />
            ))}
          </div>
          <div className="border-border overflow-hidden rounded-xl border">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="border-border/70 flex items-center gap-3 border-b p-3 last:border-b-0"
              >
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "evidenceReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-lg" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="h-3 w-full" />
              <div className="flex justify-between">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "matchingReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}
          </div>
          <div className="border-border/70 bg-card rounded-xl border p-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="border-border/70 flex items-center gap-3 border-b py-3 last:border-b-0"
              >
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-4 w-12" />
              </div>
            ))}
          </div>
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "learningReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.6fr)]">
          <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-52 w-full rounded-lg" />
          </div>
          <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4">
            <Skeleton className="h-4 w-36" />
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "assessmentReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="border-border overflow-x-auto rounded-xl border">
          <div className="min-w-[36rem]">
            <div className="border-border bg-muted/40 grid grid-cols-5 gap-3 border-b p-3">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-3 w-3/4" />
              ))}
            </div>
            {Array.from({ length: 4 }, (_, row) => (
              <div
                key={row}
                className="border-border/70 grid grid-cols-5 gap-3 border-b p-4 last:border-b-0"
              >
                {Array.from({ length: 5 }, (_, column) => (
                  <Skeleton key={column} className="h-3 w-2/3" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "trainerPerformanceReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="border-border/70 bg-card space-y-4 rounded-xl border p-4">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(5rem,0.65fr)_minmax(0,1.35fr)_2.5rem] items-center gap-3"
            >
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full rounded-full" />
              <Skeleton className="h-3 w-8" />
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "coursePerformanceReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            >
              <div className="flex justify-between gap-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-6 w-12 rounded-full" />
              </div>
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 3 }, (_, cell) => (
                  <Skeleton key={cell} className="h-10 rounded-lg" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "announcementReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="space-y-2">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card flex items-center gap-3 rounded-lg border p-3"
            >
              <Skeleton className="size-9 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
              <Skeleton className="h-3 w-16" />
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "feedbackReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <div className="flex gap-1">
                {Array.from({ length: 5 }, (_, star) => (
                  <Skeleton key={star} className="size-3 rounded-sm" />
                ))}
              </div>
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  if (variant === "activityReport") {
    return (
      <ReportLoadingRegion label={label}>
        <div className="border-border/70 bg-card space-y-0 rounded-xl border p-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex gap-3 pb-4 last:pb-0">
              <div className="flex flex-col items-center">
                <Skeleton className="size-7 rounded-full" />
                {index < 3 && <span className="bg-border mt-1 h-8 w-px" />}
              </div>
              <div className="min-w-0 flex-1 space-y-2 pt-1">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-full max-w-sm" />
              </div>
            </div>
          ))}
        </div>
      </ReportLoadingRegion>
    );
  }

  return (
    <SectionSkeleton
      label={label}
      variant={variant}
      className="rounded-none border-0 bg-transparent p-0"
    />
  );
}

/** Empty state for charts and tables. */
function EmptyState({
  title = "Nothing to show yet",
  description = "There is no data available for this section."
}) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center px-5 py-8 text-center">
      <Activity className="text-muted-foreground size-7" aria-hidden="true" />
      <p className="text-foreground mt-3 text-sm font-medium">{title}</p>
      <p className="text-muted-foreground mt-1 max-w-md text-xs leading-5">
        {description}
      </p>
    </div>
  );
}

/** Displays a report-specific error without hiding other dashboard sections. */
function ReportError({ title, query, stale = false }) {
  return (
    <RequestErrorNotice
      title={title + " unavailable"}
      error={query.error}
      onRetry={query.refetch}
      retrying={query.isFetching}
      stale={stale}
    />
  );
}

/** Small summary tile for secondary operational figures. */
function SummaryTile({ value, href, ...props }) {
  const tile = (
    <StatCard
      {...props}
      value={formatNumber(value)}
      className={
        href ? "hover:border-primary/40 h-full transition-colors" : undefined
      }
    />
  );
  return href ? (
    <Link className="min-w-0 rounded-2xl" to={href}>
      {tile}
    </Link>
  ) : (
    tile
  );
}

/** Displays a compact percentage progress indicator. */
function ProgressMetric({ title, value, description, icon: Icon }) {
  const valid = typeof value === "number" && Number.isFinite(value);
  const progress = valid ? Math.min(100, Math.max(0, value)) : 0;

  return (
    <Card className="min-w-0 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-foreground text-sm font-semibold">{title}</p>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {description}
          </p>
        </div>

        {Icon && (
          <div className="bg-muted/60 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
            <Icon className="size-4" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <span className="text-foreground text-3xl font-semibold tabular-nums">
          {formatPercent(value)}
        </span>
        <span className="text-muted-foreground text-xs">Rate</span>
      </div>

      <div
        className="bg-muted mt-3 h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={valid ? progress : undefined}
      >
        <div
          className="bg-primary h-full rounded-full transition-[width]"
          style={{ width: `${progress}%` }}
        />
      </div>
    </Card>
  );
}

/** A responsive horizontal status chart with a readable legend. */
function StatusChart({ title, description, values, color = CHART_COLORS[0] }) {
  const rows = buildStatusRows(values);
  const total = rows.reduce((sum, item) => sum + item.value, 0);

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

      {!rows.length || total === 0 ? (
        <EmptyState
          title="No status records"
          description="No records were returned for this status breakdown."
        />
      ) : (
        <>
          <div
            className="mt-5 h-52"
            role="img"
            aria-label={`${title}, ${formatNumber(total)} records`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ top: 4, right: 12, bottom: 4, left: 4 }}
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
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => [formatNumber(value), "Records"]}
                />
                <Bar
                  dataKey="value"
                  fill={color}
                  radius={[0, 5, 5, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="border-border mt-3 flex items-center justify-between border-t pt-3">
            <span className="text-muted-foreground text-xs">
              {rows.length} status categories
            </span>
            <span className="text-foreground text-sm font-semibold tabular-nums">
              {formatNumber(total)} total
            </span>
          </div>
        </>
      )}
    </Card>
  );
}

/** A small distribution chart for role and progress breakdowns. */
function DistributionChart({ title, description, values }) {
  const rows = buildStatusRows(values);
  const total = rows.reduce((sum, item) => sum + item.value, 0);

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

      {!rows.length || total === 0 ? (
        <EmptyState />
      ) : (
        <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(120px,0.8fr)]">
          <div
            className="relative h-48 min-w-0"
            role="img"
            aria-label={`${title}, ${formatNumber(total)} records`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="88%"
                  paddingAngle={3}
                  stroke="var(--card)"
                  strokeWidth={3}
                >
                  {rows.map((item, index) => (
                    <Cell
                      key={item.name}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value, name) => [
                    `${formatNumber(value)} (${formatPercent(
                      (value / total) * 100
                    )})`,
                    name
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-foreground text-2xl font-semibold tabular-nums">
                {formatNumber(total)}
              </span>
              <span className="text-muted-foreground text-xs tracking-wider uppercase">
                Total
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {rows.map((item, index) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: CHART_COLORS[index % CHART_COLORS.length]
                    }}
                  />
                  <span className="text-muted-foreground truncate text-xs">
                    {item.name}
                  </span>
                </div>
                <span className="text-foreground shrink-0 text-xs font-medium tabular-nums">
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

/** A monthly activity trend chart with a selectable metric. */
function ActivityTrend({ activity, selectedMetric, setSelectedMetric }) {
  const chartRows = useMemo(() => buildMonthlyRows(activity), [activity]);

  const activeSeries = ACTIVITY_SERIES.find(
    (series) => series.key === selectedMetric
  );

  return (
    <Card className="min-w-0 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-foreground font-semibold">
            Monthly activity trend
          </h3>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Activity counts returned by the organization reporting endpoint.
          </p>
        </div>

        <label className="flex items-center gap-2">
          <span className="text-muted-foreground text-xs">Metric</span>
          <select
            value={selectedMetric}
            onChange={(event) => setSelectedMetric(event.target.value)}
            className="border-border bg-background text-foreground focus-visible:ring-ring min-h-10 rounded-lg border px-3 text-sm outline-none focus-visible:ring-2"
          >
            {ACTIVITY_SERIES.map((series) => (
              <option key={series.key} value={series.key}>
                {series.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!chartRows.length ? (
        <EmptyState
          title="No monthly activity"
          description="The reporting endpoint did not return monthly activity points for this period."
        />
      ) : (
        <div
          className="mt-5 h-72 min-w-0"
          role="img"
          aria-label={`Monthly ${(activeSeries?.label ?? "activity").toLowerCase()} activity trend`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartRows}
              margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            >
              <defs>
                <linearGradient
                  id="ascendraActivityGradient"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="var(--chart-1)"
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--chart-1)"
                    stopOpacity={0.02}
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
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelFormatter={formatPeriod}
                formatter={(value) => [
                  value === null ? "No data" : formatNumber(value),
                  activeSeries?.label ?? "Activity"
                ]}
              />
              <Area
                type="monotone"
                dataKey={selectedMetric}
                stroke="var(--chart-1)"
                strokeWidth={2.5}
                fill="url(#ascendraActivityGradient)"
                connectNulls={false}
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

/**
 * Reusable report table for displaying backend-generated report data.
 *
 * Features:
 * - Configurable columns and custom cell rendering.
 * - Client-side search across displayed column values.
 * - Responsive horizontal scrolling for smaller screens.
 * - Record counts and contextual empty states.
 * - Safe handling of missing or invalid report data.
 */
const EMPTY_REPORT_ROWS = Object.freeze([]);
const EMPTY_REPORT_COLUMNS = Object.freeze([]);

function ReportTable({
  title,
  description,
  rows = EMPTY_REPORT_ROWS,
  columns = EMPTY_REPORT_COLUMNS,
  emptyMessage = "No records were returned for this report."
}) {
  const [search, setSearch] = useState("");

  // Normalize inputs so unexpected API responses cannot break the table.
  const safeRows = Array.isArray(rows) ? rows : EMPTY_REPORT_ROWS;
  const safeColumns = Array.isArray(columns) ? columns : EMPTY_REPORT_COLUMNS;

  /**
   * Extracts a searchable value from a row.
   * Custom render functions are intentionally excluded because they may return JSX.
   */
  const getSearchValue = (row, column) => {
    const value = column.getValue ? column.getValue(row) : row?.[column.key];

    return String(value ?? "").toLowerCase();
  };

  // Filter locally using the values defined by the column configuration.
  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return safeRows;

    return safeRows.filter((row) =>
      safeColumns.some((column) => getSearchValue(row, column).includes(query))
    );
  }, [safeRows, safeColumns, search]);

  const hasRows = safeRows.length > 0;
  const hasResults = filteredRows.length > 0;
  const isSearching = search.trim().length > 0;

  return (
    <section className="min-w-0 space-y-3">
      {/* Table heading and search controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-foreground text-sm font-semibold tracking-tight">
            {title}
          </h3>

          {description && (
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              {description}
            </p>
          )}
        </div>
      </div>

      {hasRows ? (
        <DataToolbar
          searchId={`report-search-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          searchLabel={`Search ${title}`}
          searchPlaceholder="Search report records..."
          searchValue={search}
          onSearchChange={setSearch}
          resultCount={filteredRows.length}
          totalCount={safeRows.length}
          resultLabel="records"
          hasActiveFilters={isSearching}
          onClearFilters={() => setSearch("")}
        />
      ) : null}

      {/* Report table content */}
      {!hasResults ? (
        <Card className="px-4 py-10 sm:px-5">
          <EmptyState
            title={isSearching ? "No matching records" : "No report data"}
            description={
              isSearching
                ? "Try a different search term or clear your search."
                : emptyMessage
            }
          />
        </Card>
      ) : (
        <>
          <DataTable
            caption={title}
            minWidth="35rem"
            rows={filteredRows}
            getRowKey={(row, index) => row?._id ?? row?.id ?? row?.key ?? index}
            columns={safeColumns.map((column, index) => ({
              key: column.key,
              label: column.label,
              rowHeader: index === 0,
              headerClassName: column.headerClassName,
              cellClassName: column.cellClassName,
              render: (row) => {
                const value = column.getValue
                  ? column.getValue(row)
                  : row?.[column.key];
                return column.render
                  ? column.render(row)
                  : String(value ?? "?");
              }
            }))}
          />
        </>
      )}
    </section>
  );
}

/** A navigation shortcut card. */
function QuickLinkCard({ item }) {
  const Icon = item.icon;

  return (
    <Link
      to={item.href}
      className="border-border bg-card hover:border-primary/40 hover:bg-accent/40 group focus-visible:ring-ring flex min-w-0 items-start gap-3 rounded-lg border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      <div className="bg-muted/60 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-foreground text-sm font-semibold">{item.label}</p>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          {item.description}
        </p>
      </div>

      <ArrowRight
        className="text-muted-foreground group-hover:text-primary mt-1 size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

/** Membership role/status table. The backend returns an object, not an array. */
function MembershipBreakdown({ values }) {
  const roles = Object.entries(safeObject(values)).filter(
    ([, statuses]) =>
      statuses && typeof statuses === "object" && !Array.isArray(statuses)
  );

  const statuses = [
    ...new Set(roles.flatMap(([, roleStatuses]) => Object.keys(roleStatuses)))
  ];

  if (!roles.length || !statuses.length) {
    return <EmptyState title="No membership breakdown available" />;
  }

  const rows = roles.map(([roleName, roleStatuses]) => ({
    id: roleName,
    role: formatLabel(roleName),
    statuses: roleStatuses,
    total: sumCounts(roleStatuses)
  }));

  return (
    <DataTable
      caption="Memberships by role and status"
      minWidth="40rem"
      rows={rows}
      getRowKey={(row) => row.id}
      columns={[
        { key: "role", label: "Role", rowHeader: true },
        ...statuses.map((status) => ({
          key: status,
          label: formatLabel(status),
          numeric: true,
          render: (row) => formatNumber(row.statuses[status])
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

/** Displays the current report period in a compact control. */
function PeriodControl({ value, onChange }) {
  return (
    <label className="flex items-center gap-2">
      <span className="text-muted-foreground sr-only text-sm sm:not-sr-only">
        Reporting period
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="border-border bg-background text-foreground focus-visible:ring-ring min-h-9 rounded-md border px-3 text-xs outline-none focus-visible:ring-2"
      >
        <option value="3">Last 3 months</option>
        <option value="6">Last 6 months</option>
        <option value="12">Last 12 months</option>
        <option value="18">Last 18 months</option>
        <option value="24">Last 24 months</option>
      </select>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* Dashboard page                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Main route component.
 *
 * Organization admins receive the full organization dashboard.
 * Trainers and trainees continue to receive their role-specific overview.
 * Platform administrators are redirected to the separate platform dashboard.
 */
export function DashboardPage() {
  const {
    membership: currentMembership,
    organizationId,
    role,
    isPlatformAdmin,
    isPending: membershipPending,
    isError: membershipError,
    error: membershipErrorDetails,
    refetch: refetchMembership
  } = useCurrentOrganizationMembership();

  const [periodMonths, setPeriodMonths] = useState("12");
  const [activityPdfExporting, setActivityPdfExporting] = useState(false);
  const [selectedActivityMetric, setSelectedActivityMetric] =
    useState("memberships");

  const trainerCourses = useCourses({
    organizationId,
    page: 1,
    limit: 5,
    enabled: role === "trainer"
  });

  const pendingTrainerEvidence = useMyEvidence({
    organizationId,
    page: 1,
    limit: 1,
    verificationStatus: "self_reported",
    enabled: role === "trainer"
  });

  const traineeEnrollments = useEnrollments({
    organizationId,
    page: 1,
    limit: 5,
    enabled: role === "trainee"
  });

  const dashboard = useOrganizationDashboard({
    organizationId,
    enabled: role === "admin"
  });

  /**
   * Each report has its own query/cache/error state.
   * The report endpoints are already registered by the backend.
   */
  const reportCollection = useOrganizationDashboardReports({
    organizationId,
    periodMonths: Number(periodMonths),
    reportKeys: REPORT_KEYS,
    enabled: role === "admin"
  });

  const reports = reportCollection.reports;
  const data = dashboard.data;
  const overview = data?.overview;

  const isRefreshing = dashboard.isFetching || reportCollection.isFetching;

  const activityData = reports.activity?.data?.activity ?? {};

  const reportData = useMemo(
    () =>
      Object.fromEntries(
        REPORT_KEYS.map((key) => [key, reports[key]?.data ?? null])
      ),
    [reports]
  );

  const trainerRows = safeArray(reportData.trainerPerformance?.trainers);

  const courseRows = safeArray(reportData.coursePerformance?.courses);

  const assessmentRows = safeArray(
    reportData.assessmentPerformance?.assessments
  );

  const learningOverview = reportData.learningProgress?.overview ?? {};

  const requirementOverview = reportData.requirements?.overview ?? {};

  const evidenceOverview = reportData.evidence?.overview ?? {};

  const matchingOverview = reportData.matching?.matching ?? {};

  const assignmentOverview = reportData.matching?.assignments ?? {};

  const membershipOverview = reportData.memberships?.overview ?? {};

  const feedbackOverview = reportData.feedback?.overview ?? {};

  const announcementOverview = reportData.announcements?.overview ?? {};

  const assessmentOverview = reportData.assessmentPerformance?.overview ?? {};

  const courseOverview = reportData.coursePerformance?.overview ?? {};

  const trainerOverview = reportData.trainerPerformance?.overview ?? {};

  /** Refresh the snapshot and every registered report independently. */
  async function handleRefresh() {
    await Promise.allSettled([
      dashboard.refetch(),
      ...Object.values(reports).map((query) => query.refetch())
    ]);
  }

  /** Creates a CSV download for the current activity series. */
  function exportActivityCsv() {
    const rows = buildMonthlyRows(activityData);
    if (!rows.length) return;

    const keys = ["period", ...ACTIVITY_SERIES.map((item) => item.key)];
    const csv = [
      keys.join(","),
      ...rows.map((row) =>
        keys
          .map((key) => {
            const value = key === "period" ? row.period : (row[key] ?? "");
            return `"${String(value).replaceAll('"', '""')}"`;
          })
          .join(",")
      )
    ].join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ascendra-activity-${periodMonths}-months.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success("Activity CSV downloaded.");
  }

  async function exportActivityPdf() {
    const rows = buildMonthlyRows(activityData);
    if (!rows.length || activityPdfExporting) return;
    setActivityPdfExporting(true);
    const activity = Object.fromEntries(
      ACTIVITY_SERIES.map(({ key }) => [
        key,
        rows.map((row) => ({ period: row.period, count: row[key] ?? 0 }))
      ])
    );
    try {
      const { createOrganizationReportPdf } =
        await import("@/features/reports/utils/reportPdf.js");
      const { bytes, filename } = await createOrganizationReportPdf({
        data: { generatedAt: new Date().toISOString(), activity },
        reportKey: "activity",
        reportTitle: "Organization activity",
        organizationName: currentMembership?.organization?.name,
        organizationLogo: currentMembership?.organization?.logo,
        periodLabel: `Last ${periodMonths} months`
      });
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" })
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Activity report PDF downloaded.");
    } catch {
      toast.error("Unable to export the activity report PDF.");
    } finally {
      setActivityPdfExporting(false);
    }
  }

  if (membershipPending) {
    return (
      <Card className="flex min-h-48 items-center justify-center">
        <div className="text-muted-foreground flex items-center gap-3 text-sm">
          <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
          Checking organization access…
        </div>
      </Card>
    );
  }

  if (membershipError) {
    return (
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle
            className="text-destructive mt-0.5 size-5 shrink-0"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-foreground font-semibold">
              Unable to verify organization access
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {getErrorMessage(membershipErrorDetails)}
            </p>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={() => refetchMembership()}>
          <RefreshCw className="size-4" />
          Retry
        </Button>
      </Card>
    );
  }

  if (role !== "admin" || !organizationId) {
    if (isPlatformAdmin) {
      return <Navigate to="/workspace/platform-dashboard" replace />;
    }

    return (
      <div className="space-y-6">
        <MemberWorkspaceOverview
          role={role}
          trainerCourses={trainerCourses}
          pendingTrainerEvidence={pendingTrainerEvidence}
          traineeEnrollments={traineeEnrollments}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organization workspace"
        title="Dashboard overview"
        description="Track membership, training activity and learning outcomes across your organization."
        icon={LayoutDashboard}
        actions={
          <>
            <PeriodControl value={periodMonths} onChange={setPeriodMonths} />
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw
                className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </>
        }
        meta={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {dashboard.isFetching ? "Updating dashboard" : "Last updated"}
            <strong className="text-foreground font-medium">
              {formatDateTime(data?.generatedAt)}
            </strong>
          </span>
        }
      />

      {data && (
        <DashboardNavigation
          sections={SECTION_LINKS}
          label="Dashboard section navigation"
        />
      )}

      {/* Snapshot loading and error states */}
      {dashboard.isPending && (
        <Card>
          <LoadingState
            label="Loading organization overview…"
            variant="organizationOverview"
          />
        </Card>
      )}

      {dashboard.isError && (
        <ReportError
          title="Organization overview"
          query={dashboard}
          stale={Boolean(data)}
        />
      )}

      {data && (
        <>
          {/* ---------------------------------------------------------------- */}
          {/* 1. Executive overview                                            */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="overview">
            <SectionHeading
              eyebrow="At a glance"
              title="Organization overview"
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <DashboardMetricCard
                label="Total memberships"
                value={formatNumber(overview?.totalMemberships)}
                description="Organization membership records"
                icon={Users}
              />
              <DashboardMetricCard
                label="Total trainers"
                value={formatNumber(overview?.totalTrainers)}
                description="Trainer profiles in this organization"
                icon={UserCheck}
              />
              <DashboardMetricCard
                label="Total trainees"
                value={formatNumber(overview?.totalTrainees)}
                description="Trainee membership records"
                icon={GraduationCap}
              />
              <DashboardMetricCard
                label="Approved trainers"
                value={formatNumber(overview?.approvedTrainers)}
                description="Trainers approved for eligibility"
                icon={ShieldCheck}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Active courses"
                value={overview?.activeCourses}
                description="Courses currently active"
                icon={BookOpen}
                href="/workspace/courses"
              />
              <SummaryTile
                label="Completed courses"
                value={overview?.completedCourses}
                description="Courses marked completed"
                icon={CheckCircle2}
                href="/workspace/courses"
              />
              <SummaryTile
                label="Active enrollments"
                value={overview?.activeEnrollments}
                description="Enrolled and in-progress learners"
                icon={Users}
                href="/workspace/enrollments"
              />
              <SummaryTile
                label="Completed enrollments"
                value={overview?.completedEnrollments}
                description="Completed enrollment records"
                icon={Award}
                href="/workspace/enrollments"
              />
            </div>

            <div className="grid min-w-0 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
              {/* Operational snapshot */}
              <Card className="min-w-0 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-foreground text-sm font-semibold">
                      Operational snapshot
                    </h3>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Work requiring attention
                    </p>
                  </div>

                  <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2.5 py-1 text-xs font-medium">
                    Live
                  </span>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Link
                    to="/workspace/trainer-approvals"
                    className="border-border hover:bg-accent/50 flex min-w-0 items-center gap-3 rounded-lg border p-3 transition-colors"
                  >
                    <div className="bg-muted text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                      <Clock3 className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-foreground text-xs font-medium">
                        Trainer approvals
                      </p>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        Pending review
                      </p>
                    </div>

                    <span className="text-foreground text-lg font-semibold tabular-nums">
                      {formatNumber(overview?.pendingTrainerApprovals)}
                    </span>
                  </Link>

                  <Link
                    to="/workspace/evidence-verification"
                    className="border-border hover:bg-accent/50 flex min-w-0 items-center gap-3 rounded-lg border p-3 transition-colors"
                  >
                    <div className="bg-muted text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                      <FileCheck2 className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-foreground text-xs font-medium">
                        Evidence verification
                      </p>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        Self-reported evidence
                      </p>
                    </div>

                    <span className="text-foreground text-lg font-semibold tabular-nums">
                      {formatNumber(
                        data.competencyEvidence?.byVerificationStatus
                          ?.self_reported
                      )}
                    </span>
                  </Link>
                </div>
              </Card>

              {/* Dashboard data health */}
              <Card className="min-w-0 overflow-hidden p-4">
                {(() => {
                  const available = REPORT_KEYS.filter(
                    (key) =>
                      reports[key] &&
                      !reports[key].isError &&
                      !reports[key].isPending
                  ).length;

                  const loading = REPORT_KEYS.filter(
                    (key) => reports[key]?.isPending
                  ).length;

                  const failed = REPORT_KEYS.filter(
                    (key) => reports[key]?.isError
                  ).length;

                  const total = REPORT_KEYS.length;
                  const isChecking = loading > 0;
                  const allHealthy = available === total;

                  return (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                            <Activity className="size-4" />
                          </div>

                          <div className="min-w-0">
                            <h3 className="text-foreground text-sm font-semibold">
                              Dashboard data health
                            </h3>
                            <p className="text-muted-foreground text-xs">
                              {total} monitored reports
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                            failed > 0
                              ? "bg-destructive/10 text-destructive"
                              : isChecking
                                ? "bg-muted text-muted-foreground"
                                : allHealthy
                                  ? "bg-primary/10 text-primary"
                                  : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {failed > 0
                            ? `${failed} issue${failed === 1 ? "" : "s"}`
                            : isChecking
                              ? "Checking"
                              : allHealthy
                                ? "Healthy"
                                : "Checking status"}
                        </span>
                      </div>

                      <div className="border-border mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-y py-2.5">
                        <span className="flex items-center gap-1.5 text-xs">
                          <span className="bg-primary size-2 rounded-full" />
                          <span className="text-muted-foreground">
                            Available
                          </span>
                          <span className="text-foreground font-semibold tabular-nums">
                            {available}
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5 text-xs">
                          <span className="bg-muted-foreground size-2 rounded-full" />
                          <span className="text-muted-foreground">Loading</span>
                          <span className="text-foreground font-semibold tabular-nums">
                            {loading}
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5 text-xs">
                          <span className="bg-destructive size-2 rounded-full" />
                          <span className="text-muted-foreground">
                            Unavailable
                          </span>
                          <span className="text-foreground font-semibold tabular-nums">
                            {failed}
                          </span>
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1">
                        {REPORT_KEYS.map((key) => {
                          const query = reports[key];
                          const isError = Boolean(query?.isError);
                          const isPending = Boolean(query?.isPending);
                          const isMissing = !query;

                          const status = isError
                            ? "Unavailable"
                            : isPending || isMissing
                              ? "Loading"
                              : "Available";

                          const statusColor = isError
                            ? "text-destructive"
                            : isPending || isMissing
                              ? "text-muted-foreground"
                              : "text-primary";

                          const StatusIcon = isError
                            ? AlertCircle
                            : isPending || isMissing
                              ? LoaderCircle
                              : CheckCircle2;

                          return (
                            <div
                              key={key}
                              className="flex min-w-0 items-center justify-between gap-2 rounded-md py-1.5"
                            >
                              <span className="text-muted-foreground truncate text-xs">
                                {formatLabel(key)}
                              </span>

                              <span
                                className={`flex shrink-0 items-center gap-1 ${statusColor}`}
                              >
                                <StatusIcon
                                  className={`size-3 ${
                                    isPending || isMissing ? "animate-spin" : ""
                                  }`}
                                />
                                <span className="text-xs font-medium">
                                  {status}
                                </span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </Card>
            </div>
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 2. People and memberships                                        */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="people">
            <SectionHeading
              eyebrow="People and access"
              title="Membership and trainer overview"
              description="Understand the organization's membership composition, approval pipeline, and trainer availability."
              action={
                <Link
                  to="/workspace/members"
                  className="text-primary inline-flex items-center gap-2 text-xs font-medium hover:underline"
                >
                  Manage memberships
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />

            <div className="grid gap-4 xl:grid-cols-2">
              <Card className="min-w-0 p-5">
                <div>
                  <h3 className="text-foreground font-semibold">
                    Membership by role and status
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Membership counts returned by the organization dashboard.
                  </p>
                </div>

                <div className="mt-4">
                  <MembershipBreakdown
                    values={data.memberships?.byRoleAndStatus}
                  />
                </div>
              </Card>

              <DistributionChart
                title="Trainer approval distribution"
                description="Current trainer profile approval statuses."
                values={data.trainers?.approval?.byStatus}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Total memberships"
                value={
                  membershipOverview.totalMemberships ?? data.memberships?.total
                }
                description="Membership records"
                icon={Users}
                href="/workspace/members"
              />
              <SummaryTile
                label="Approved memberships"
                value={membershipOverview.approvedMemberships}
                description="Approved organization members"
                icon={UserCheck}
              />
              <SummaryTile
                label="Pending memberships"
                value={membershipOverview.pendingMemberships}
                description="Membership requests pending"
                icon={Clock3}
              />
              <SummaryTile
                label="Suspended memberships"
                value={membershipOverview.suspendedMemberships}
                description="Suspended membership records"
                icon={AlertCircle}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <StatusChart
                title="Trainer availability"
                description="Availability status distribution."
                values={data.trainers?.availability?.byStatus}
              />

              {reports.memberships?.isError ? (
                <ReportError
                  title="Membership report"
                  query={reports.memberships}
                />
              ) : reports.memberships?.isPending ? (
                <Card>
                  <LoadingState
                    label="Loading membership report…"
                    variant="membershipReport"
                  />
                </Card>
              ) : (
                <Card className="min-w-0 p-5">
                  <h3 className="text-foreground font-semibold">
                    Membership report
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Role totals and membership registrations for the selected
                    reporting period.
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <SummaryTile
                      label="Administrators"
                      value={membershipOverview.totalAdmins}
                      icon={ShieldCheck}
                    />
                    <SummaryTile
                      label="Trainers"
                      value={membershipOverview.totalTrainers}
                      icon={UserCheck}
                    />
                    <SummaryTile
                      label="Trainees"
                      value={membershipOverview.totalTrainees}
                      icon={GraduationCap}
                    />
                    <SummaryTile
                      label="Trainer approvals"
                      value={reportData.memberships?.trainerApprovals?.total}
                      icon={ClipboardCheck}
                    />
                  </div>
                </Card>
              )}
            </div>

            <ProgressMetric
              title="Trainer assignment completion"
              value={trainerOverview.assignmentCompletionRate}
              description="Completed trainer assignments relative to recorded assignments."
              icon={CheckCircle2}
            />
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 3. Competencies and evidence                                      */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="competencies">
            <SectionHeading
              eyebrow="Competency framework"
              title="Competencies and evidence"
              description="Monitor the competency framework and the evidence submitted to demonstrate trainer capabilities."
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Competencies"
                value={data.competencies?.total}
                description="Organization competencies"
                icon={Target}
                href="/workspace/competencies"
              />
              <SummaryTile
                label="Skills"
                value={data.skills?.total}
                description="Skills mapped to competencies"
                icon={Award}
                href="/workspace/skills"
              />
              <SummaryTile
                label="Evidence records"
                value={data.competencyEvidence?.total}
                description="All evidence verification records"
                icon={FileCheck2}
                href="/workspace/evidence-verification"
              />
              <SummaryTile
                label="Verified evidence"
                value={data.competencyEvidence?.byVerificationStatus?.verified}
                description="Evidence accepted by reviewers"
                icon={ShieldCheck}
                href="/workspace/evidence-verification"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <StatusChart
                title="Evidence verification status"
                description="Evidence records grouped by verification status."
                values={data.competencyEvidence?.byVerificationStatus}
              />

              {reports.evidence?.isError ? (
                <ReportError title="Evidence report" query={reports.evidence} />
              ) : reports.evidence?.isPending ? (
                <Card>
                  <LoadingState
                    label="Loading evidence report…"
                    variant="evidenceReport"
                  />
                </Card>
              ) : (
                <Card className="min-w-0 p-5">
                  <h3 className="text-foreground font-semibold">
                    Evidence verification performance
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Verification figures for the selected reporting period.
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <SummaryTile
                      label="Total evidence"
                      value={evidenceOverview.totalEvidence}
                      icon={FileCheck2}
                    />
                    <SummaryTile
                      label="Self-reported"
                      value={evidenceOverview.selfReported}
                      icon={Clock3}
                    />
                    <SummaryTile
                      label="Verified"
                      value={evidenceOverview.verified}
                      icon={CheckCircle2}
                    />
                    <SummaryTile
                      label="Rejected"
                      value={evidenceOverview.rejected}
                      icon={AlertCircle}
                    />
                  </div>

                  <div className="mt-5">
                    <ProgressMetric
                      title="Verification rate"
                      value={evidenceOverview.verificationRate}
                      description="Verified evidence relative to reviewed evidence."
                      icon={ShieldCheck}
                    />
                  </div>
                </Card>
              )}
            </div>
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 4. Training requirements and matching                            */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="training">
            <SectionHeading
              eyebrow="Training operations"
              title="Requirements, matching, and assignments"
              description="Follow the workflow from a training need through trainer matching and assignment."
              action={
                <Link
                  to="/workspace/training-requirements"
                  className="text-primary inline-flex items-center gap-2 text-xs font-medium hover:underline"
                >
                  Open requirements
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Training requirements"
                value={data.trainingRequirements?.total}
                description="Recorded training needs"
                icon={ClipboardList}
                href="/workspace/training-requirements"
              />
              <SummaryTile
                label="Matching runs"
                value={data.matching?.totalRuns}
                description="Executed matching operations"
                icon={Target}
                href="/workspace/matching-history"
              />
              <SummaryTile
                label="Trainer assignments"
                value={data.trainerAssignments?.total}
                description="Recorded trainer assignments"
                icon={UserRoundCheck}
                href="/workspace/assignments"
              />
              <SummaryTile
                label="Actionable requirements"
                value={requirementOverview.actionableRequirements}
                description="Ready, matched, or assigned"
                icon={CheckCircle2}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <StatusChart
                title="Training requirement lifecycle"
                description="Requirements grouped by their current workflow status."
                values={data.trainingRequirements?.byStatus}
              />
              <StatusChart
                title="Trainer assignment lifecycle"
                description="Assignments grouped by current status."
                values={data.trainerAssignments?.byStatus}
              />
              <StatusChart
                title="Matching outcomes"
                description="Matching runs grouped by their outcome."
                values={data.matching?.byOutcome}
              />
              <StatusChart
                title="Requirement report statuses"
                description="Detailed requirement status counts for the selected period."
                values={reportData.requirements?.statuses}
              />
            </div>

            {reports.matching?.isError ? (
              <ReportError title="Matching report" query={reports.matching} />
            ) : reports.matching?.isPending ? (
              <Card>
                <LoadingState
                  label="Loading matching report…"
                  variant="matchingReport"
                />
              </Card>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <SummaryTile
                  label="Matching runs"
                  value={matchingOverview.totalRuns}
                  description="Runs in reporting period"
                  icon={Target}
                />
                <ProgressMetric
                  title="Strong outcome rate"
                  value={matchingOverview.strongOutcomeRate}
                  description="Runs returning a strong trainer outcome."
                  icon={TrendingUp}
                />
                <SummaryTile
                  label="Assignments"
                  value={assignmentOverview.total}
                  description="Assignments in reporting period"
                  icon={UserRoundCheck}
                />
                <ProgressMetric
                  title="Assignment completion"
                  value={assignmentOverview.completionRate}
                  description="Completed assignments relative to all assignments."
                  icon={CheckCircle2}
                />
              </div>
            )}
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 5. Learning and course delivery                                   */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="learning">
            <SectionHeading
              eyebrow="Learning delivery"
              title="Courses, enrollments, and progress"
              description="Monitor the learning catalogue, course participation, and completion outcomes."
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Courses"
                value={data.courses?.total}
                description="Organization course records"
                icon={BookOpen}
                href="/workspace/courses"
              />
              <SummaryTile
                label="Course materials"
                value={data.courseMaterials?.total}
                description="Uploaded learning resources"
                icon={FileCheck2}
                href="/workspace/course-materials"
              />
              <SummaryTile
                label="Enrollments"
                value={data.enrollments?.total}
                description="Learner enrollment records"
                icon={GraduationCap}
                href="/workspace/enrollments"
              />
              <SummaryTile
                label="Learning records"
                value={data.learningProgress?.total}
                description="Course progress records"
                icon={TrendingUp}
                href="/workspace/learning-progress"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <StatusChart
                title="Course lifecycle"
                description="Courses grouped by lifecycle status."
                values={data.courses?.byStatus}
              />
              <StatusChart
                title="Course material status"
                description="Learning materials grouped by status."
                values={data.courseMaterials?.byStatus}
              />
              <StatusChart
                title="Enrollment lifecycle"
                description="Enrollment records grouped by status."
                values={data.enrollments?.byStatus}
              />
              <DistributionChart
                title="Learning progress distribution"
                description="Progress records grouped by learning state."
                values={
                  reportData.learningProgress?.progressDistribution ??
                  data.learningProgress?.byStatus
                }
              />
            </div>

            <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
              <ProgressMetric
                title="Enrollment completion"
                value={
                  courseOverview.completionRate ??
                  data.enrollments?.completionRate
                }
                description="Completed enrollments relative to eligible enrollments."
                icon={GraduationCap}
              />
              <ProgressMetric
                title="Learning completion"
                value={
                  learningOverview.completionRate ??
                  data.learningProgress?.completionRate
                }
                description="Completed progress records relative to all progress records."
                icon={CheckCircle2}
              />
              <SummaryTile
                label="Active learners"
                value={learningOverview.uniqueTrainees}
                description="Unique learners in the reporting period"
                icon={Users}
              />
            </div>

            {reports.learningProgress?.isError ? (
              <ReportError
                title="Learning progress report"
                query={reports.learningProgress}
              />
            ) : reports.learningProgress?.isPending ? (
              <Card>
                <LoadingState
                  label="Loading learning report…"
                  variant="learningReport"
                />
              </Card>
            ) : (
              <ReportTable
                title="Course learning performance"
                description="Course-level progress records returned by the learning report."
                rows={safeArray(reportData.learningProgress?.coursePerformance)}
                columns={[
                  {
                    key: "course",
                    label: "Course",
                    getValue: (row) =>
                      row.courseTitle ?? row.title ?? row.courseName ?? "—"
                  },
                  {
                    key: "learners",
                    label: "Learners",
                    getValue: (row) =>
                      row.uniqueTrainees ?? row.totalLearners ?? "—"
                  },
                  {
                    key: "progress",
                    label: "Progress records",
                    getValue: (row) =>
                      row.totalProgressRecords ?? row.totalRecords ?? "—"
                  },
                  {
                    key: "completed",
                    label: "Completed",
                    getValue: (row) => row.completed ?? "—"
                  }
                ]}
                emptyMessage="No course-level progress records were returned."
              />
            )}
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 6. Assessment and performance                                     */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="performance">
            <SectionHeading
              eyebrow="Assessment and performance"
              title="Assessment outcomes and trainer performance"
              description="Review assessment activity, pass rates, average scores, and trainer workload."
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Assessment versions"
                value={data.assessments?.totalVersions}
                description="Assessment versions in the organization"
                icon={ClipboardCheck}
                href="/workspace/assessments"
              />
              <SummaryTile
                label="Published assessments"
                value={data.assessments?.published}
                description="Currently published versions"
                icon={CheckCircle2}
                href="/workspace/assessments"
              />
              <SummaryTile
                label="Assessment attempts"
                value={data.assessmentAttempts?.total}
                description="All recorded attempts"
                icon={ClipboardList}
                href="/workspace/assessment-attempts"
              />
              <SummaryTile
                label="Pending evaluation"
                value={data.assessmentAttempts?.pendingEvaluation}
                description="Submitted attempts awaiting evaluation"
                icon={Clock3}
                href="/workspace/assessment-attempts"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Evaluated attempts"
                value={assessmentOverview.totalEvaluatedAttempts}
                description="Attempts included in performance report"
                icon={FileCheck2}
              />
              <SummaryTile
                label="Passed attempts"
                value={assessmentOverview.passedAttempts}
                description="Evaluated attempts marked as passed"
                icon={CheckCircle2}
              />
              <SummaryTile
                label="Failed attempts"
                value={assessmentOverview.failedAttempts}
                description="Evaluated attempts marked as failed"
                icon={AlertCircle}
              />
              <ProgressMetric
                title="Assessment pass rate"
                value={assessmentOverview.passRate}
                description="Passed attempts relative to evaluated attempts."
                icon={Award}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <ProgressMetric
                title="Average assessment score"
                value={assessmentOverview.averageScorePercentage}
                description="Weighted average score across evaluated attempts."
                icon={BarChart3}
              />

              <ProgressMetric
                title="Trainer enrollment completion"
                value={trainerOverview.enrollmentCompletionRate}
                description="Completed enrollments across trainer-managed courses."
                icon={GraduationCap}
              />
            </div>

            {reports.assessmentPerformance?.isError ? (
              <ReportError
                title="Assessment performance report"
                query={reports.assessmentPerformance}
              />
            ) : reports.assessmentPerformance?.isPending ? (
              <Card>
                <LoadingState
                  label="Loading assessment report…"
                  variant="assessmentReport"
                />
              </Card>
            ) : (
              <ReportTable
                title="Assessment performance"
                description="Assessment-level evaluated attempt totals and outcomes."
                rows={assessmentRows}
                columns={[
                  {
                    key: "assessment",
                    label: "Assessment",
                    getValue: (row) =>
                      row.assessmentTitle ??
                      row.title ??
                      row.name ??
                      "Assessment"
                  },
                  {
                    key: "attempts",
                    label: "Evaluated",
                    getValue: (row) => row.totalEvaluatedAttempts ?? "—"
                  },
                  {
                    key: "passed",
                    label: "Passed",
                    getValue: (row) => row.passedAttempts ?? "—"
                  },
                  {
                    key: "failed",
                    label: "Failed",
                    getValue: (row) => row.failedAttempts ?? "—"
                  },
                  {
                    key: "score",
                    label: "Average score",
                    getValue: (row) =>
                      row.averageScorePercentage == null
                        ? "—"
                        : formatPercent(row.averageScorePercentage)
                  }
                ]}
                emptyMessage="No assessment performance records were returned."
              />
            )}

            {reports.trainerPerformance?.isError ? (
              <ReportError
                title="Trainer performance report"
                query={reports.trainerPerformance}
              />
            ) : reports.trainerPerformance?.isPending ? (
              <Card>
                <LoadingState
                  label="Loading trainer performance…"
                  variant="trainerPerformanceReport"
                />
              </Card>
            ) : (
              <ReportTable
                title="Trainer workload"
                description="Trainer-level assignment, course, and enrollment performance."
                rows={trainerRows}
                columns={[
                  {
                    key: "trainer",
                    label: "Trainer",
                    getValue: (row) =>
                      row.trainerName ??
                      row.name ??
                      row.trainer?.name ??
                      "Trainer"
                  },
                  {
                    key: "assignments",
                    label: "Assignments",
                    getValue: (row) => row.totalAssignments ?? "—"
                  },
                  {
                    key: "completedAssignments",
                    label: "Completed",
                    getValue: (row) => row.completedAssignments ?? "—"
                  },
                  {
                    key: "courses",
                    label: "Courses",
                    getValue: (row) => row.totalCourses ?? "—"
                  },
                  {
                    key: "completion",
                    label: "Assignment completion",
                    getValue: (row) =>
                      row.assignmentCompletionRate == null
                        ? "—"
                        : formatPercent(row.assignmentCompletionRate)
                  }
                ]}
                emptyMessage="No trainer performance records were returned."
              />
            )}

            {reports.coursePerformance?.isError ? (
              <ReportError
                title="Course performance report"
                query={reports.coursePerformance}
              />
            ) : reports.coursePerformance?.isPending ? (
              <Card>
                <LoadingState
                  label="Loading course performance…"
                  variant="coursePerformanceReport"
                />
              </Card>
            ) : (
              <ReportTable
                title="Course performance"
                description="Enrollment outcomes grouped by course."
                rows={courseRows}
                columns={[
                  {
                    key: "course",
                    label: "Course",
                    getValue: (row) =>
                      row.courseTitle ?? row.title ?? row.name ?? "Course"
                  },
                  {
                    key: "enrollments",
                    label: "Enrollments",
                    getValue: (row) => row.totalEnrollments ?? "—"
                  },
                  {
                    key: "active",
                    label: "Active",
                    getValue: (row) =>
                      (row.enrolled ?? 0) + (row.inProgress ?? 0)
                  },
                  {
                    key: "completed",
                    label: "Completed",
                    getValue: (row) => row.completed ?? "—"
                  },
                  {
                    key: "completion",
                    label: "Completion rate",
                    getValue: (row) =>
                      row.completionRate == null
                        ? "—"
                        : formatPercent(row.completionRate)
                  }
                ]}
                emptyMessage="No course performance records were returned."
              />
            )}
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 7. Feedback, announcements, and notifications                   */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection id="communications">
            <SectionHeading
              eyebrow="Organization communication"
              title="Feedback and announcements"
              description="Keep track of feedback submissions, organization announcements, and notification activity."
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <SummaryTile
                label="Feedback records"
                value={data.feedback?.total}
                description="Feedback records in the organization"
                icon={MessageSquare}
                href="/workspace/feedback"
              />
              <SummaryTile
                label="Announcements"
                value={data.announcements?.total}
                description="Organization announcement records"
                icon={MessageSquare}
                href="/workspace/announcements"
              />
              <SummaryTile
                label="Unread notifications"
                value={data.notifications?.unread}
                description="Unread notification records"
                icon={AlertCircle}
                href="/workspace/notifications"
              />
              <SummaryTile
                label="Published announcements"
                value={announcementOverview.published}
                description="Published in the selected reporting period"
                icon={CheckCircle2}
                href="/workspace/announcements"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <StatusChart
                title="Feedback status"
                description="Feedback records grouped by status."
                values={data.feedback?.byStatus}
              />
              <StatusChart
                title="Announcement status"
                description="Announcement records grouped by status."
                values={data.announcements?.byStatus}
              />
              <StatusChart
                title="Notification status"
                description="Notification records grouped by status."
                values={data.notifications?.byStatus}
              />
              <Card className="min-w-0 p-5">
                <h3 className="text-foreground font-semibold">
                  Feedback summary
                </h3>
                <p className="text-muted-foreground mt-1 text-xs leading-5">
                  Feedback ratings and submission totals for this period.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <SummaryTile
                    label="Submitted"
                    value={feedbackOverview.submitted}
                    icon={MessageSquare}
                  />
                  <SummaryTile
                    label="Hidden"
                    value={feedbackOverview.hidden}
                    icon={AlertCircle}
                  />
                  <SummaryTile
                    label="Average rating"
                    value={
                      typeof feedbackOverview.averageRating === "number"
                        ? feedbackOverview.averageRating.toFixed(1)
                        : "—"
                    }
                    icon={Award}
                  />
                  <SummaryTile
                    label="Total ratings"
                    value={feedbackOverview.totalRatings}
                    icon={BarChart3}
                  />
                </div>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              {reports.announcements?.isError ? (
                <ReportError
                  title="Announcement report"
                  query={reports.announcements}
                />
              ) : reports.announcements?.isPending ? (
                <Card>
                  <LoadingState
                    label="Loading announcement report…"
                    variant="announcementReport"
                  />
                </Card>
              ) : (
                <Card className="min-w-0 p-5">
                  <h3 className="text-foreground font-semibold">
                    Announcement report
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Publication activity and audience distribution.
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <SummaryTile
                      label="Total"
                      value={announcementOverview.total}
                      icon={MessageSquare}
                    />
                    <SummaryTile
                      label="Draft"
                      value={announcementOverview.draft}
                      icon={ClipboardList}
                    />
                    <SummaryTile
                      label="Published"
                      value={announcementOverview.published}
                      icon={CheckCircle2}
                    />
                    <SummaryTile
                      label="Archived"
                      value={announcementOverview.archived}
                      icon={Clock3}
                    />
                  </div>
                </Card>
              )}

              {reports.feedback?.isError ? (
                <ReportError title="Feedback report" query={reports.feedback} />
              ) : reports.feedback?.isPending ? (
                <Card>
                  <LoadingState
                    label="Loading feedback report…"
                    variant="feedbackReport"
                  />
                </Card>
              ) : (
                <Card className="min-w-0 p-5">
                  <h3 className="text-foreground font-semibold">
                    Feedback rating distribution
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Rating counts returned by the feedback reporting service.
                  </p>

                  <div className="mt-5">
                    <StatusChart
                      title="Ratings"
                      values={reportData.feedback?.ratings?.distribution}
                    />
                  </div>
                </Card>
              )}
            </div>
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 8. Activity and reporting                                        */}
          {/* ---------------------------------------------------------------- */}

          <DashboardSection id="activity">
            <SectionHeading
              eyebrow="Activity analytics"
              title="Organization activity"
              description="Track monthly changes across your organization's workflows over the selected reporting period."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="activity-period"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    Time frame
                  </label>

                  <select
                    id="activity-period"
                    value={periodMonths}
                    onChange={(event) => setPeriodMonths(event.target.value)}
                    className="border-border bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 h-9 rounded-md border px-3 text-xs transition-colors outline-none focus-visible:ring-2"
                  >
                    <option value="6">Last 6 months</option>
                    <option value="12">Last 12 months</option>
                    <option value="24">Last 24 months</option>
                  </select>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportActivityCsv}
                    disabled={
                      !activityData || !Object.keys(activityData).length
                    }
                  >
                    <Download className="size-3.5" />
                    Export CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportActivityPdf}
                    disabled={
                      activityPdfExporting ||
                      !activityData ||
                      !Object.keys(activityData).length
                    }
                  >
                    <Download className="size-3.5" />
                    {activityPdfExporting ? "Preparing PDF..." : "Export PDF"}
                  </Button>
                </div>
              }
            />

            {reports.activity?.isError ? (
              <ReportError title="Activity report" query={reports.activity} />
            ) : reports.activity?.isPending ? (
              <Card>
                <LoadingState
                  label="Loading organization activity…"
                  variant="activityReport"
                  rows={4}
                />
              </Card>
            ) : (
              <ActivityTrend
                activity={activityData}
                selectedMetric={selectedActivityMetric}
                setSelectedMetric={setSelectedActivityMetric}
              />
            )}
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 9. Quick navigation                                              */}
          {/* ---------------------------------------------------------------- */}
          <DashboardSection>
            <SectionHeading
              eyebrow="Workspace shortcuts"
              title="Quick access"
              description="Jump directly to the areas used most frequently by organization administrators."
            />

            <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
              {QUICK_LINKS.map((item) => (
                <QuickLinkCard key={item.href} item={item} />
              ))}
            </div>
          </DashboardSection>

          {/* ---------------------------------------------------------------- */}
          {/* 10. Data freshness and report status                              */}
          {/* ---------------------------------------------------------------- */}

          <DashboardSection id="system-information">
            <SectionHeading
              eyebrow="System information"
              title="Dashboard reporting status"
              description="Monitor report availability, data freshness, and reporting errors across your organization."
            />

            <Card className="min-w-0 overflow-hidden p-0">
              {(() => {
                const available = REPORT_KEYS.filter(
                  (key) => Boolean(reports[key]?.data) && !reports[key]?.isError
                ).length;

                const loading = REPORT_KEYS.filter(
                  (key) => reports[key]?.isPending
                ).length;

                const failed = REPORT_KEYS.filter(
                  (key) => reports[key]?.isError
                ).length;

                const notLoaded =
                  REPORT_KEYS.length - available - loading - failed;

                const total = REPORT_KEYS.length;

                const generatedAt = reports.activity?.data?.generatedAt;

                const formattedGeneratedAt = generatedAt
                  ? new Date(generatedAt).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short"
                    })
                  : "Not available";

                const overallStatus =
                  failed > 0
                    ? "Issues detected"
                    : loading > 0
                      ? "Updating reports"
                      : notLoaded > 0
                        ? "Partially loaded"
                        : "All reports healthy";

                const statusStyle =
                  failed > 0
                    ? "bg-destructive/10 text-destructive"
                    : loading > 0 || notLoaded > 0
                      ? "bg-muted text-muted-foreground"
                      : "bg-primary/10 text-primary";

                return (
                  <>
                    {/* Overall reporting status */}
                    <div className="border-border flex flex-col gap-4 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                          <Activity className="size-5" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-foreground text-sm font-semibold">
                              Reporting overview
                            </h3>

                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle}`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  failed > 0
                                    ? "bg-destructive"
                                    : loading > 0 || notLoaded > 0
                                      ? "bg-muted-foreground"
                                      : "bg-primary"
                                }`}
                              />
                              {overallStatus}
                            </span>
                          </div>

                          <p className="text-muted-foreground mt-1 text-xs">
                            {total} monitored report datasets
                          </p>
                        </div>
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRefresh}
                        disabled={isRefreshing}
                        className="shrink-0"
                      >
                        <RefreshCw
                          className={`size-3.5 ${
                            isRefreshing ? "animate-spin" : ""
                          }`}
                        />
                        {isRefreshing ? "Refreshing..." : "Refresh all"}
                      </Button>
                    </div>

                    {/* Availability summary */}
                    <div className="border-border bg-muted/20 grid grid-cols-2 gap-3 border-b p-4 sm:grid-cols-4">
                      {[
                        {
                          label: "Available",
                          count: available,
                          icon: CheckCircle2,
                          color: "text-primary"
                        },
                        {
                          label: "Loading",
                          count: loading,
                          icon: LoaderCircle,
                          color: "text-muted-foreground"
                        },
                        {
                          label: "Failed",
                          count: failed,
                          icon: AlertCircle,
                          color: "text-destructive"
                        },
                        {
                          label: "Not loaded",
                          count: notLoaded,
                          icon: CircleHelp,
                          color: "text-muted-foreground"
                        }
                      ].map(({ label, count, icon: Icon, color }) => (
                        <div
                          key={label}
                          className="border-border bg-card min-w-0 rounded-lg border p-3"
                        >
                          <div className={`flex items-center gap-1.5 ${color}`}>
                            <Icon className="size-3.5" />
                            <span className="text-xs font-medium">{label}</span>
                          </div>

                          <p className="text-foreground mt-2 text-xl font-semibold tabular-nums">
                            {count}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Individual report availability */}
                    <div className="p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-foreground text-xs font-semibold">
                            Individual report status
                          </h4>
                          <p className="text-muted-foreground mt-0.5 text-xs">
                            Each report is monitored independently.
                          </p>
                        </div>

                        <span className="text-muted-foreground text-xs">
                          {total} reports
                        </span>
                      </div>

                      <div className="grid gap-x-5 sm:grid-cols-2 xl:grid-cols-3">
                        {REPORT_KEYS.map((key) => {
                          const query = reports[key];

                          const isFailed = Boolean(query?.isError);
                          const isLoading = Boolean(query?.isPending || !query);
                          const isAvailable = Boolean(query?.data && !isFailed);

                          const label = formatLabel(key);

                          const status = isFailed
                            ? "Unavailable"
                            : isLoading
                              ? "Loading"
                              : isAvailable
                                ? "Available"
                                : "No data";

                          const StatusIcon = isFailed
                            ? AlertCircle
                            : isLoading
                              ? LoaderCircle
                              : isAvailable
                                ? CheckCircle2
                                : CircleHelp;

                          const statusColor = isFailed
                            ? "text-destructive"
                            : isLoading
                              ? "text-muted-foreground"
                              : isAvailable
                                ? "text-primary"
                                : "text-muted-foreground";

                          return (
                            <div
                              key={key}
                              className="border-border/70 flex min-w-0 items-center justify-between gap-3 border-b py-3 last:border-0 sm:nth-last-2:border-0 xl:nth-last-3:border-0"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <StatusIcon
                                  className={`size-4 shrink-0 ${statusColor} ${
                                    isLoading ? "animate-spin" : ""
                                  }`}
                                />

                                <span className="text-foreground truncate text-xs font-medium">
                                  {label}
                                </span>
                              </div>

                              <span
                                className={`shrink-0 text-xs font-medium ${statusColor}`}
                              >
                                {status}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Reporting metadata */}
                    <div className="bg-muted/30 border-border flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <Clock3 className="text-muted-foreground size-3.5 shrink-0" />

                        <span className="text-muted-foreground text-xs">
                          Last generated
                        </span>

                        <span className="text-foreground text-xs font-medium">
                          {formattedGeneratedAt}
                        </span>
                      </div>

                      <span className="text-muted-foreground text-xs">
                        Report availability is updated independently.
                      </span>
                    </div>
                  </>
                );
              })()}
            </Card>
          </DashboardSection>
        </>
      )}
    </div>
  );
}

export default DashboardPage;
