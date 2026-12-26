/** Presentation helpers preserve API values; missing data is never invented. */
export const reportLabel = (key = "") =>
  String(key)
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/[_.]/g, " ")
    .replace(/^./, (letter) => letter.toUpperCase());
export function reportValue(value, key = "") {
  if (value == null || value === "") return "Not available";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "Not available";
    const formatted = new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 2
    }).format(value);
    return /rate|percentage/i.test(key) ? `${formatted}%` : formatted;
  }
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}/.test(value) &&
    !Number.isNaN(Date.parse(value))
  )
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
      new Date(value)
    );
  return String(value);
}
const at = (data, path) =>
  path.split(".").reduce((value, key) => value?.[key], data);
const DISTRIBUTIONS = {
  "announcements.byStatus": "Announcement status",
  "announcements.publishedByAudience": "Published by audience",
  "feedback.byStatus": "Feedback visibility",
  "ratings.distribution": "Rating distribution",
  verification: "Evidence verification",
  progressDistribution: "Resource completion status",
  statuses: "Requirement status",
  "matching.outcomes": "Matching outcomes",
  "assignments.statuses": "Assignment status",
  "trainerApprovals.statuses": "Trainer approval status"
};
const numeric = (value) => typeof value === "number" && Number.isFinite(value);
const scalarEntries = (value) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).filter(([, item]) => numeric(item) || item === null)
    : [];
export function buildReportPresentation(data = {}, reportKey) {
  data = data && typeof data === "object" ? data : {};
  const trends = [],
    records = [],
    distributions = [];
  function visit(value, path = "") {
    if (Array.isArray(value)) {
      if (
        value.length &&
        value.every(
          (point) => typeof point?.period === "string" && numeric(point.count)
        )
      )
        trends.push({
          path,
          title: reportLabel(path.split(".").at(-1)),
          points: value
        });
      else if (
        value.length &&
        value.some((item) => item && typeof item === "object")
      )
        records.push({
          path,
          title: reportLabel(path.split(".").at(-1)),
          rows: value
        });
      return;
    }
    if (value && typeof value === "object")
      Object.entries(value).forEach(([key, child]) => {
        if (!["generatedAt", "period"].includes(key))
          visit(child, path ? `${path}.${key}` : key);
      });
  }
  visit(data);
  const metrics = scalarEntries(data.overview).map(([key, value]) => ({
    key,
    label:
      key === "uniqueTrainees" ? "Learner course records" : reportLabel(key),
    value
  }));
  if (!metrics.length && reportKey === "activity") {
    for (const name of [
      "memberships",
      "courses",
      "enrollments",
      "assessmentAttempts"
    ]) {
      const series = trends.find((item) => item.path === `activity.${name}`);
      if (series)
        metrics.push({
          key: name,
          label: reportLabel(name),
          value: series.points.reduce((sum, point) => sum + point.count, 0),
          description: "Recorded in the selected period"
        });
    }
  }
  if (!metrics.length)
    for (const name of ["matching", "assignments"])
      for (const [key, value] of scalarEntries(data[name]))
        metrics.push({
          key: `${name}.${key}`,
          label: `${reportLabel(name)} · ${reportLabel(key)}`,
          value
        });
  const priority =
    {
      assessmentPerformance: [
        "totalEvaluatedAttempts",
        "passRate",
        "averageScorePercentage",
        "totalAssessmentVersions"
      ],
      coursePerformance: [
        "totalCourses",
        "totalEnrollments",
        "completedEnrollments",
        "completionRate"
      ],
      feedback: ["total", "averageRating", "totalRatings", "submitted"],
      evidence: [
        "totalEvidence",
        "verified",
        "verificationRate",
        "selfReported"
      ],
      learningProgress: [
        "totalProgressRecords",
        "completionRate",
        "completed",
        "uniqueTrainees"
      ],
      memberships: [
        "totalMemberships",
        "approvedMemberships",
        "pendingMemberships",
        "totalTrainers"
      ],
      requirements: [
        "totalRequirements",
        "actionableRequirements",
        "ready",
        "assigned"
      ],
      trainerPerformance: [
        "totalTrainers",
        "completedAssignments",
        "totalCourses",
        "totalEnrollments"
      ]
    }[reportKey] ?? [];
  const rank = (key) =>
    priority.includes(key) ? priority.indexOf(key) : priority.length;
  metrics.sort((a, b) => rank(a.key) - rank(b.key));
  const labels = {
    totalEvaluatedAttempts: "Evaluated attempts",
    averageScorePercentage: "Average score",
    "matching.totalRuns": "Matching runs",
    "matching.strongOutcomeRate": "Strong-match rate",
    "assignments.total": "Assignments",
    "assignments.completionRate": "Assignment completion"
  };
  for (const metric of metrics)
    if (labels[metric.key]) metric.label = labels[metric.key];
  for (const [path, title] of Object.entries(DISTRIBUTIONS)) {
    const values = at(data, path);
    if (values && typeof values === "object")
      distributions.push({ path, title, values });
  }
  for (const [role, values] of Object.entries(
    data.membershipDistribution ?? {}
  ))
    distributions.push({
      path: `membershipDistribution.${role}`,
      title: `${reportLabel(role)} memberships`,
      values
    });
  const emptyRecords = [
    "courses",
    "assessments",
    "trainers",
    "coursePerformance"
  ].filter((key) => Array.isArray(data[key]) && data[key].length === 0);
  return { metrics, trends, records, distributions, emptyRecords };
}
const ID_FIELD =
  /^(?:_id|id|org|orgId|organizationId|courseId|trainerId|traineeId|assessmentId)$/;
const isIdentifierField = (key) =>
  ID_FIELD.test(key) || /(?:Id|Ids)$/.test(key);
/** Names stay visible; identifiers belong on the linked detail pages. */
export function reportRecord(row, index) {
  const nameKey = [
    "trainerName",
    "assessmentTitle",
    "courseTitle",
    "name",
    "title"
  ].find((key) => typeof row?.[key] === "string" && row[key]);
  const name = nameKey ? row[nameKey] : `Record ${index + 1}`;
  const href =
    row?.trainerId && row.trainerName
      ? `/workspace/members/${row.trainerId}`
      : row?.courseId
        ? `/workspace/courses/${row.courseId}`
        : null;
  const fields = Object.entries(row ?? {}).filter(
    ([key, value]) =>
      !isIdentifierField(key) &&
      key !== nameKey &&
      (value == null || typeof value !== "object")
  );
  return { name, href, fields };
}
/** Export the same report sections shown in the UI and neutralize formulas. */
export function reportCsv(
  data,
  reportKey,
  reportTitle = reportLabel(reportKey)
) {
  const presentation = buildReportPresentation(data, reportKey);
  const rows = [
    ["Section", "Record", "Field", "Value"],
    ["Report", "", "Title", reportTitle],
    ["Report", "", "Generated", reportValue(data?.generatedAt)],
    [
      "Report",
      "",
      "Reporting period",
      reportValue(data?.period?.months, "months")
    ]
  ];

  for (const metric of presentation.metrics)
    rows.push([
      "Summary",
      "",
      metric.label,
      reportValue(metric.value, metric.key)
    ]);

  for (const trend of presentation.trends)
    for (const point of trend.points)
      rows.push([
        `Trend: ${trend.title}`,
        point.period,
        "Count",
        reportValue(point.count)
      ]);

  for (const distribution of presentation.distributions)
    for (const [category, value] of Object.entries(distribution.values))
      if (numeric(value))
        rows.push([
          `Breakdown: ${distribution.title}`,
          reportLabel(category),
          "Count",
          reportValue(value)
        ]);

  for (const section of presentation.records)
    section.rows.forEach((row, index) => {
      const record = reportRecord(row, index);
      if (!record.fields.length)
        rows.push([`Records: ${section.title}`, record.name, "", ""]);
      for (const [key, value] of record.fields)
        rows.push([
          `Records: ${section.title}`,
          record.name,
          reportLabel(key),
          reportValue(value, key)
        ]);
    });

  const cell = (value) => {
    const text = String(value);
    const safe =
      /^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
