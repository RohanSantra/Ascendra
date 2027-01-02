import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { ChevronDown, Info } from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import {
  exportLearningAnalyticsCsv,
  getLearningAnalytics
} from "@/features/reports/api/learningInsights.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourses } from "@/features/courses/hooks/useCourses.js";

const PAGE_SIZE = 20;
const COURSE_PAGE_SIZE = 50;

const fieldClassName =
  "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full min-w-0 rounded-xl border px-3.5 text-sm outline-none transition-shadow focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 sm:h-10";

function csvCell(value) {
  if (value == null || value === "") return "";
  if (typeof value === "number")
    return Number.isFinite(value) ? String(value) : "";
  if (value instanceof Date) value = value.toISOString();
  const text = String(value);
  const firstNonWhitespace = text.trimStart()[0];
  const safe =
    text.charCodeAt(0) <= 0x1f ||
    ["=", "+", "-", "@"].includes(firstNonWhitespace)
      ? `'${text}`
      : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const METRICS = [
  {
    key: "courses",
    title: "Courses",
    description: "Courses in scope",
    format: "number"
  },
  {
    key: "enrollments",
    title: "Current enrollments",
    description: "Learner enrollments",
    format: "number"
  },
  {
    key: "completedEnrollments",
    title: "Completed enrollments",
    description: "Completed learning",
    format: "number"
  },
  {
    key: "completionRate",
    title: "Completion rate",
    description: "Enrollment completion",
    format: "percentage"
  },
  {
    key: "activeLearners",
    title: "Active learners",
    description: "Active in selected period",
    format: "number"
  },
  {
    key: "assessmentAttempts",
    title: "Evaluated attempts",
    description: "Assessment activity",
    format: "number"
  },
  {
    key: "averageScore",
    title: "Average score",
    description: "Assessment performance",
    format: "percentage"
  },
  {
    key: "passRate",
    title: "Pass rate",
    description: "Attempt pass rate",
    format: "percentage"
  },
  {
    key: "certificatesIssued",
    title: "Valid certificates",
    description: "Currently valid",
    format: "number"
  },
  {
    key: "revokedCertificates",
    title: "Revoked certificates",
    description: "Revoked certificates",
    format: "number"
  },
  {
    key: "feedbackAverage",
    title: "Feedback rating",
    description: "Average learner rating",
    format: "rating"
  },
  {
    key: "feedbackCount",
    title: "Feedback received",
    description: "Feedback in selected period",
    format: "number"
  },
  {
    key: "openSupportCases",
    title: "Open support cases",
    description: "Organization cases",
    format: "number"
  }
];

/**
 * Formats numeric analytics values without inventing unavailable values.
 */
function formatNumber(value) {
  if (value == null || !Number.isFinite(Number(value))) {
    return "Unavailable";
  }

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1
  }).format(value);
}

/**
 * Formats percentage-based metrics.
 */
function formatPercentage(value) {
  if (value == null || !Number.isFinite(Number(value))) {
    return "Unavailable";
  }

  return `${formatNumber(value)}%`;
}

/**
 * Formats dates consistently throughout the analytics page.
 */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Formats elapsed seconds into a readable duration.
 */
function formatDuration(seconds) {
  const totalSeconds = Number(seconds);

  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "Unavailable";
  }

  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${formatNumber(hours)} hr ${minutes} min`;
  }

  return `${totalMinutes} min`;
}

/**
 * Returns a display value for an analytics metric.
 */
function formatMetricValue(value, format) {
  switch (format) {
    case "percentage":
      return formatPercentage(value);
    case "rating":
      return value == null ? "Unavailable" : `${formatNumber(value)} / 5`;
    default:
      return formatNumber(value);
  }
}

/**
 * Converts enrollment status values into readable labels.
 */
function formatStatus(value) {
  if (!value) return "Unknown";

  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Shared section heading for consistent visual hierarchy.
 */
function SectionHeading({ title, description, action }) {
  return (
    <div className="section-heading flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

/**
 * Shared label/value display for learner activity metadata.
 */
function DetailValue({ label, value, className = "" }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="mt-1 text-sm font-medium break-words">{value || "—"}</p>
    </div>
  );
}

/**
 * Accessible filter field wrapper.
 */
function FilterField({ label, children }) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/**
 * Displays one analytics metric in a consistent dashboard card.
 */
function MetricCard({ metric, value }) {
  return (
    <Card className="flex min-h-32 flex-col justify-between gap-4">
      <div className="space-y-1">
        <p className="text-muted-foreground text-sm font-medium">
          {metric.title}
        </p>
        <p className="text-muted-foreground text-xs">{metric.description}</p>
      </div>

      <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
        {formatMetricValue(value, metric.format)}
      </p>
    </Card>
  );
}

/**
 * Displays monthly active learner counts using proportional bars.
 */
function MonthlyActivity({ activity = [] }) {
  const maximum = Math.max(
    1,
    ...activity.map((item) => Number(item.activeLearners) || 0)
  );

  return (
    <Card className="space-y-5">
      <SectionHeading
        title="Monthly participation"
        description="Active learner activity across the selected reporting period."
      />

      {activity.length === 0 ? (
        <div className="border-border rounded-xl border border-dashed px-5 py-10 text-center">
          <p className="font-medium">No activity recorded</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Monthly participation will appear here when learners are active.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activity.map((row) => {
            const count = Number(row.activeLearners) || 0;
            const width = Math.max(0, Math.min(100, (count / maximum) * 100));

            return (
              <div
                key={row.month}
                className="grid grid-cols-[5rem_minmax(0,1fr)_2.5rem] items-center gap-3 sm:grid-cols-[6rem_minmax(0,1fr)_3rem]"
              >
                <span className="text-muted-foreground truncate text-xs font-medium sm:text-sm">
                  {row.month}
                </span>

                <div
                  className="bg-muted h-3 overflow-hidden rounded-full"
                  role="meter"
                  aria-label={`${row.month} active learners`}
                  aria-valuemin={0}
                  aria-valuemax={maximum}
                  aria-valuenow={count}
                >
                  <div
                    className="bg-primary h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${width}%` }}
                  />
                </div>

                <span className="text-right text-sm font-semibold tabular-nums">
                  {formatNumber(count)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {activity.length > 0 && (
        <p className="text-muted-foreground border-border border-t pt-3 text-xs">
          Values represent active learners for each reported month.
        </p>
      )}
    </Card>
  );
}

/**
 * Presents the definitions and generation metadata supplied by the API.
 */
function AnalyticsDefinitions({ definitions, generatedAt }) {
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-semibold tracking-tight">
          Understanding these insights
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          A little context behind the reported figures.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {[
          ["Reporting totals", definitions?.totals],
          ["Activity measurements", definitions?.activity]
        ].map(([title, description]) => (
          <details
            key={title}
            className="group border-border bg-muted/25 min-w-0 rounded-xl border p-3.5"
          >
            <summary className="flex min-h-10 items-center gap-2 text-sm font-medium">
              <Info
                size={16}
                className="text-secondary shrink-0"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">{title}</span>
              <ChevronDown
                size={16}
                className="text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="text-muted-foreground border-border/70 mt-2 border-t pt-3 text-sm leading-6">
              {description ?? "Definitions are unavailable."}
            </p>
          </details>
        ))}
      </div>

      <p className="text-muted-foreground border-border border-t pt-3 text-xs">
        Report generated {formatDate(generatedAt)}
      </p>
    </Card>
  );
}

/**
 * Displays one learner's activity as a responsive record.
 */
function LearnerActivityCard({ row }) {
  const learner = row.person || row.trainee;
  const courseTitle = row.courseInfo?.title ?? "Course";
  const courseId = row.course;

  return (
    <article className="border-border hover:bg-muted/20 rounded-xl border p-4 transition-colors sm:p-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="font-medium">
              <MemberIdentity
                member={learner}
                fallback="Learner name unavailable"
              />
            </div>

            <Link
              className="text-primary inline-flex max-w-full text-sm font-medium underline-offset-4 hover:underline"
              to={`/workspace/courses/${courseId}`}
            >
              <span className="truncate">{courseTitle}</span>
            </Link>
          </div>

          <span className="bg-muted text-muted-foreground inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium">
            {formatStatus(row.status)}
          </span>
        </div>

        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2 xl:grid-cols-4">
          <DetailValue
            label="Learning progress"
            value={`${formatNumber(row.progress?.completedMaterials ?? 0)} resources completed`}
          />

          <DetailValue
            label="Time spent"
            value={formatDuration(row.progress?.watchedSeconds ?? 0)}
          />

          <DetailValue
            label="Assessment performance"
            value={
              row.assessment
                ? `${formatPercentage(row.assessment.bestScore)} best · ${formatNumber(row.assessment.attempts ?? 0)} attempts`
                : "No evaluated attempts"
            }
          />

          <DetailValue
            label="Last activity"
            value={
              row.progress?.lastActivityAt
                ? formatDate(row.progress.lastActivityAt)
                : "No recorded activity"
            }
          />
        </div>

        <div className="bg-muted/40 flex flex-col gap-3 rounded-lg px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs">Individual deadline</p>
            <p className="mt-1 text-sm font-medium">
              {row.deadlineAt
                ? formatDate(row.deadlineAt)
                : "No individual deadline"}
            </p>
          </div>

          {["enrolled", "in_progress"].includes(row.status) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => row.onEditDeadline(row)}
            >
              {row.deadlineAt ? "Update deadline" : "Set deadline"}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Displays the learner activity collection and its pagination controls.
 */
function LearnerActivity({
  learners,
  pagination,
  onPageChange,
  onExport,
  onExportAll,
  onExportPdf,
  onEditDeadline,
  exporting,
  view,
  onViewChange
}) {
  return (
    <section className="min-w-0 space-y-3">
      <SectionHeading
        title="Learner activity"
        description="Individual enrollment progress, assessment performance and learning deadlines."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExport}
              disabled={!learners.length || exporting}
            >
              {exporting ? "Preparing export…" : "Current page CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportAll}
              disabled={!pagination?.total || exporting}
            >
              {exporting ? "Preparing export…" : "Export all filtered CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportPdf}
              disabled={!learners.length || exporting}
            >
              {exporting ? "Preparing PDF…" : "Current page PDF"}
            </Button>
          </div>
        }
      />

      <DataToolbar
        resultCount={learners.length}
        totalCount={pagination?.total}
        resultLabel="learner records"
        view={view}
        onViewChange={onViewChange}
        viewLabel="Learner activity layout"
      />

      {learners.length === 0 ? (
        <div className="border-border rounded-xl border border-dashed px-5 py-12 text-center">
          <h3 className="font-medium">No learner activity found</h3>
          <p className="text-muted-foreground mt-1 text-sm">
            No enrollments match the selected reporting period and course.
          </p>
        </div>
      ) : view === "grid" ? (
        <div
          className="grid gap-3 lg:grid-cols-2"
          role="region"
          aria-label="Learner activity cards"
        >
          {learners.map((row) => (
            <LearnerActivityCard
              key={row._id}
              row={{
                ...row,
                onEditDeadline
              }}
            />
          ))}
        </div>
      ) : (
        <DataTable
          caption="Learner activity"
          minWidth="76rem"
          rows={learners}
          getRowKey={(row) => row._id}
          columns={[
            {
              key: "learner",
              label: "Learner",
              rowHeader: true,
              render: (row) => (
                <MemberIdentity
                  member={row.person || row.trainee}
                  fallback="Learner name unavailable"
                />
              )
            },
            {
              key: "course",
              label: "Course",
              render: (row) => (
                <Link
                  className="text-primary font-medium underline-offset-4 hover:underline"
                  to={`/workspace/courses/${row.course}`}
                >
                  {row.courseInfo?.title ?? "Course unavailable"}
                </Link>
              )
            },
            {
              key: "status",
              label: "Status",
              render: (row) => formatStatus(row.status)
            },
            {
              key: "progress",
              label: "Learning progress",
              render: (row) =>
                `${formatNumber(row.progress?.completedMaterials ?? 0)} resources completed`
            },
            {
              key: "timeSpent",
              label: "Time spent",
              render: (row) => formatDuration(row.progress?.watchedSeconds ?? 0)
            },
            {
              key: "assessment",
              label: "Assessment performance",
              render: (row) =>
                row.assessment
                  ? `${formatPercentage(row.assessment.bestScore)} best · ${formatNumber(row.assessment.attempts ?? 0)} attempts`
                  : "No evaluated attempts"
            },
            {
              key: "lastActivity",
              label: "Last activity",
              render: (row) =>
                row.progress?.lastActivityAt
                  ? formatDate(row.progress.lastActivityAt)
                  : "No recorded activity"
            },
            {
              key: "deadline",
              label: "Individual deadline",
              render: (row) =>
                row.deadlineAt
                  ? formatDate(row.deadlineAt)
                  : "No individual deadline"
            },
            {
              key: "actions",
              label: "Actions",
              render: (row) =>
                ["enrolled", "in_progress"].includes(row.status) ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onEditDeadline(row)}
                  >
                    {row.deadlineAt ? "Update deadline" : "Set deadline"}
                  </Button>
                ) : null
            }
          ]}
        />
      )}

      {pagination && (
        <div className="border-border border-t pt-4">
          <Pagination {...pagination} onChange={onPageChange} />
        </div>
      )}
    </section>
  );
}

/**
 * Main learning insights page.
 *
 * Keeps analytics scoped to the selected organisation and the current
 * viewer's authorised role. The learner list and its export are limited
 * to the currently returned page.
 */
export function LearningInsightsPage() {
  const membership = useCurrentOrganizationMembership();

  if (membership.isPending) {
    return (
      <SectionSkeleton
        label="Loading learning insights"
        variant="learningInsightsPage"
      />
    );
  }

  return (
    <Insights
      key={`${membership.organizationId}:${membership.role}`}
      {...membership}
    />
  );
}

function Insights({ organizationId, role, membership }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const [days, setDays] = useState(90);
  const [courseId, setCourseId] = useState("");
  const [page, setPage] = useState(1);
  const [coursePage, setCoursePage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [activityView, setActivityView] = useCollectionViewMode(
    "learning-insights-activity-table-first"
  );

  // Keep the reporting end date fixed during this page session.
  const [rangeEnd] = useState(() => new Date());

  const from = useMemo(
    () => new Date(rangeEnd.getTime() - days * 86400000).toISOString(),
    [rangeEnd, days]
  );

  const canViewInsights = ["admin", "trainer"].includes(role);

  const courses = useCourses({
    organizationId,
    page: coursePage,
    limit: COURSE_PAGE_SIZE,
    enabled: Boolean(organizationId && canViewInsights)
  });

  const query = useQuery({
    queryKey: [
      "learning-insights",
      organizationId,
      viewer,
      role,
      days,
      courseId,
      page
    ],
    enabled: Boolean(organizationId && canViewInsights),
    queryFn: () =>
      getLearningAnalytics({
        organizationId,
        params: {
          from,
          to: rangeEnd.toISOString(),
          page,
          limit: PAGE_SIZE,
          ...(courseId && { courseId })
        }
      })
  });

  const data = query.data;

  /**
   * Creates an explicitly page-scoped CSV using the current filtered data.
   */
  function download() {
    if (!data?.learners?.length) return;

    setExporting(true);

    try {
      const rows = [
        [
          "period_start_utc",
          "period_end_exclusive_utc",
          "learner_name",
          "course_name",
          "enrollment_status",
          "enrolled_at_utc",
          "deadline_at_utc",
          "completed_resources",
          "watched_seconds",
          "best_assessment_score_pct",
          "evaluated_attempts",
          "last_activity_at_utc"
        ],
        ...data.learners.map((row) => [
          from,
          rangeEnd.toISOString(),
          [row.person?.firstName, row.person?.lastName]
            .filter(Boolean)
            .join(" "),
          row.courseInfo?.title,
          row.status,
          row.enrolledAt,
          row.deadlineAt,
          row.progress?.completedMaterials ?? 0,
          row.progress?.watchedSeconds ?? 0,
          row.assessment?.bestScore,
          row.assessment?.attempts ?? 0,
          row.progress?.lastActivityAt
        ])
      ];

      const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

      const blob = new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8"
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `learning-activity-current-page-${page}-${new Date().toISOString().slice(0, 10)}.csv`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Learner activity exported.");
    } catch {
      toast.error("Unable to export learner activity.");
    } finally {
      setExporting(false);
    }
  }

  async function downloadAll() {
    if (!organizationId || !data?.pagination?.total || exporting) return;
    setExporting(true);
    try {
      const blob = await exportLearningAnalyticsCsv({
        organizationId,
        params: {
          from,
          to: rangeEnd.toISOString(),
          ...(courseId && { courseId })
        }
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `learning-insights-all-filtered-${days}-days-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("All filtered learner records exported.");
    } catch (error) {
      toast.error(
        error?.message || "Unable to export all filtered learner records."
      );
    } finally {
      setExporting(false);
    }
  }

  async function downloadPdf() {
    if (!data?.learners?.length) return;
    setExporting(true);
    try {
      const { createOrganizationReportPdf } =
        await import("@/features/reports/utils/reportPdf.js");
      const learners = data.learners.map((row) => ({
        name:
          [row.person?.firstName, row.person?.lastName]
            .filter(Boolean)
            .join(" ") || "Learner name unavailable",
        courseTitle: row.courseInfo?.title ?? "Course unavailable",
        status: row.status,
        completedResources: row.progress?.completedMaterials ?? 0,
        watchedSeconds: row.progress?.watchedSeconds ?? 0,
        bestScore: row.assessment?.bestScore,
        lastActivityAt: row.progress?.lastActivityAt,
        deadlineAt: row.deadlineAt
      }));
      const { bytes, filename } = await createOrganizationReportPdf({
        data: {
          generatedAt: new Date().toISOString(),
          period: { startDate: from, endDate: rangeEnd.toISOString() },
          overview: {
            totalLearnerRecords: data.pagination?.total ?? learners.length
          },
          learners
        },
        reportKey: "learningInsights",
        reportTitle: `Learning insights - learner activity, page ${page}`,
        organizationName: membership?.organization?.name,
        organizationLogo: membership?.organization?.logo,
        periodLabel: `${days}-day window, page ${page}`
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
      toast.success("Learner activity PDF exported.");
    } catch {
      toast.error("Unable to export learner activity PDF.");
    } finally {
      setExporting(false);
    }
  }

  if (!canViewInsights) {
    return (
      <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Reports"
          title="Learning insights"
          description="Review learning participation and outcomes across your organisation."
        />

        <Card className="px-6 py-12 text-center">
          <h2 className="font-semibold">Insights unavailable</h2>
          <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">
            Your current organisation role does not have access to learning
            analytics.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Participation & outcomes"
        title={
          role === "trainer" ? "Your training performance" : "Learning insights"
        }
        description={
          role === "trainer"
            ? "Understand learner participation, course progress and assessment outcomes across your authorised training."
            : "Monitor course participation, learner progress, assessment performance and organisation-wide outcomes."
        }
      />

      {/* Reporting controls */}
      <Card className="min-w-0 space-y-5 p-4 sm:p-5">
        <SectionHeading
          title="Report filters"
          description="Choose the reporting period and course scope for your insights."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
          <FilterField label="Activity period">
            <select
              className={fieldClassName}
              value={days}
              onChange={(event) => {
                setDays(Number(event.target.value));
                setPage(1);
              }}
            >
              {[30, 90, 180, 365].map((value) => (
                <option key={value} value={value}>
                  Last {value} days
                </option>
              ))}
            </select>
          </FilterField>

          <FilterField label="Course">
            <select
              className={fieldClassName}
              value={courseId}
              onChange={(event) => {
                setCourseId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All authorised courses</option>
              {(courses.data?.items ?? []).map((course) => (
                <option
                  key={course.id ?? course._id}
                  value={course.id ?? course._id}
                >
                  {course.title ?? "Untitled course"}
                </option>
              ))}
            </select>
          </FilterField>
        </div>

        <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Reporting window</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {formatDate(from)} – {formatDate(rangeEnd)}
            </p>
          </div>

          {courses.data?.pagination?.totalPages > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground mr-1 text-xs">
                Course list · Page {coursePage} of{" "}
                {courses.data.pagination.totalPages}
              </span>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={coursePage <= 1 || courses.isFetching}
                onClick={() => setCoursePage((current) => current - 1)}
              >
                Previous
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  coursePage >= courses.data.pagination.totalPages ||
                  courses.isFetching
                }
                onClick={() => setCoursePage((current) => current + 1)}
              >
                More courses
              </Button>
            </div>
          )}
        </div>

        {courses.isError && (
          <p role="alert" className="text-destructive text-sm">
            Course filters are unavailable. You can still view insights for all
            authorised courses.
          </p>
        )}
      </Card>

      {/* Analytics content */}
      <QueryState
        query={query}
        label="Loading learning analytics"
        variant="learningAnalyticsPanel"
      >
        {data && (
          <div className="space-y-6">
            {/* Metric overview */}
            <section className="space-y-4">
              <SectionHeading
                title="Performance overview"
                description="A snapshot of learning and training outcomes for the selected reporting scope."
              />

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {METRICS.filter(
                  (metric) =>
                    data.summary &&
                    Object.prototype.hasOwnProperty.call(
                      data.summary,
                      metric.key
                    )
                ).map((metric) => (
                  <MetricCard
                    key={metric.key}
                    metric={metric}
                    value={data.summary[metric.key]}
                  />
                ))}
              </div>
            </section>

            {/* Participation and definitions */}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <MonthlyActivity activity={data.activity ?? []} />

              <AnalyticsDefinitions
                definitions={data.definitions}
                generatedAt={data.generatedAt}
              />
            </div>

            {/* Learner records */}
            <LearnerActivity
              learners={data.learners ?? []}
              pagination={data.pagination}
              onPageChange={setPage}
              onExport={download}
              onExportAll={downloadAll}
              onExportPdf={downloadPdf}
              exporting={exporting}
              onEditDeadline={setEditing}
              view={activityView}
              onViewChange={setActivityView}
            />
          </div>
        )}
      </QueryState>

      {/* Deadline editor */}
      {editing && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setEditing(null);
          }}
          title="Update learning deadline"
          busy={false}
          protectChanges
          size="lg"
        >
          <DeadlineEditor
            key={editing._id}
            item={editing}
            organizationId={organizationId}
            onClose={() => setEditing(null)}
          />
        </ResponsivePanel>
      )}
    </div>
  );
}

/**
 * Allows an authorised user to set, update or remove an individual
 * enrollment deadline.
 *
 * The mutation retains optimistic concurrency through expectedDeadlineAt
 * and sends the supplied reason to the backend.
 */
function DeadlineEditor({ item, organizationId, onClose }) {
  const [deadline, setDeadline] = useState(() => {
    if (!item.deadlineAt) return "";

    const date = new Date(item.deadlineAt);

    if (Number.isNaN(date.getTime())) return "";

    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  });

  const [reason, setReason] = useState("");

  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: () =>
      apiClient.patch(
        `/enrollments/${item._id}/deadline`,
        {
          deadlineAt: deadline ? new Date(deadline).toISOString() : null,
          expectedDeadlineAt: item.deadlineAt ?? null,
          reason: reason.trim()
        },
        { organizationId }
      ),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ["learning-insights", organizationId]
      });

      client.invalidateQueries({
        queryKey: ["calendar", organizationId]
      });

      toast.success("Learning deadline updated.");
      onClose();
    },
    onError: (error) => {
      toast.error(
        error?.response?.data?.message ??
          error?.message ??
          "Unable to update the learning deadline."
      );
    }
  });

  const isValidReason = reason.trim().length >= 10;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Enrollment deadline
        </h2>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          Set an individual deadline for this learner's enrollment. The updated
          schedule will be reflected in the learning calendar.
        </p>
      </div>

      <Card className="space-y-3">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Selected learner
        </p>

        <div className="font-medium">
          <MemberIdentity
            member={item.person || item.trainee}
            fallback="Learner name unavailable"
          />
        </div>

        <p className="text-muted-foreground text-sm">
          {item.courseInfo?.title ?? "Course"}
        </p>
      </Card>

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();

          if (!isValidReason || mutation.isPending) return;

          mutation.mutate();
        }}
      >
        <div className="space-y-2">
          <label htmlFor="learning-deadline" className="text-sm font-medium">
            Deadline
          </label>

          <input
            id="learning-deadline"
            className={fieldClassName}
            type="datetime-local"
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />

          <p className="text-muted-foreground text-xs leading-relaxed">
            Enter the deadline in your local time. Leave this field empty to
            remove the individual deadline.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="deadline-reason" className="text-sm font-medium">
            Reason for change
            <span className="text-destructive ml-1">*</span>
          </label>

          <textarea
            id="deadline-reason"
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 min-h-28 w-full resize-y rounded-lg border px-3 py-2.5 text-sm transition-shadow outline-none focus-visible:ring-2"
            required
            minLength={10}
            maxLength={1000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why this learning deadline is being changed..."
          />

          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-xs">
              Minimum 10 characters. Maximum 1,000.
            </p>

            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
              {reason.length}/1000
            </span>
          </div>
        </div>

        <div className="border-border flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            loading={mutation.isPending}
            disabled={!isValidReason || mutation.isPending}
          >
            Save deadline
          </Button>
        </div>
      </form>
    </div>
  );
}
