/** Presentation and export definitions mirror the organization report DTOs. */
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
const isNumeric = (value) =>
  typeof value === "number" && Number.isFinite(value);
const metric = (path, label, unit = "count") => ({
  path,
  key: path.split(".").at(-1),
  label,
  unit
});
const countFields = (fields) =>
  fields.map(([path, label]) => metric(path, label));
const percentFields = (fields) =>
  fields.map(([path, label]) => metric(path, label, "percentage"));
const trend = (path, title, valueKey = "count", periodKey = "period") => ({
  path,
  title,
  valueKey,
  periodKey
});
const records = (path, title, columns) => ({ path, title, columns });

const RECORD_COLUMNS = {
  assessment: [
    ["assessmentTitle", "Assessment"],
    ["courseTitle", "Course"],
    ["assessmentVersion", "Version"],
    ["passingPercentage", "Passing threshold (%)"],
    ["totalEvaluatedAttempts", "Evaluated attempts"],
    ["passedAttempts", "Passed attempts"],
    ["failedAttempts", "Failed attempts"],
    ["averageScorePercentage", "Average score (%)"],
    ["passRate", "Pass rate (%)"]
  ],
  course: [
    ["courseTitle", "Course"],
    ["totalEnrollments", "Enrollments"],
    ["enrolled", "Enrolled"],
    ["inProgress", "In progress"],
    ["completed", "Completed"],
    ["withdrawn", "Withdrawn"],
    ["cancelled", "Cancelled"],
    ["eligibleEnrollments", "Eligible enrollments"],
    ["completionRate", "Completion rate (%)"]
  ],
  trainer: [
    ["trainerName", "Trainer"],
    ["totalAssignments", "Assignments"],
    ["assigned", "Assigned"],
    ["inProgress", "In progress"],
    ["completedAssignments", "Completed assignments"],
    ["cancelledAssignments", "Cancelled assignments"],
    ["assignmentCompletionRate", "Assignment completion (%)"],
    ["totalCourses", "Courses"],
    ["totalEnrollments", "Enrollments"],
    ["completedEnrollments", "Completed enrollments"],
    ["enrollmentCompletionRate", "Enrollment completion (%)"]
  ],
  learningCourse: [
    ["courseTitle", "Course"],
    ["totalProgressRecords", "Progress records"],
    ["uniqueTraineeCount", "Unique learners"],
    ["notStarted", "Not started"],
    ["inProgress", "In progress"],
    ["completed", "Completed"],
    ["completionRate", "Completion rate (%)"]
  ]
};

const REPORT_DEFINITIONS = {
  activity: {
    methodology:
      "UTC monthly counts by record creation date within the organization; the current partial month is included.",
    metrics: [],
    trends: [
      trend("activity.memberships", "Memberships created"),
      trend("activity.trainerProfiles", "Trainer profiles created"),
      trend("activity.competencyEvidence", "Evidence submitted"),
      trend("activity.trainingRequirements", "Requirements created"),
      trend("activity.matchingRuns", "Matching runs"),
      trend("activity.trainerAssignments", "Trainer assignments"),
      trend("activity.courses", "Courses created"),
      trend("activity.enrollments", "Enrollments created"),
      trend("activity.assessmentAttempts", "Assessment attempts"),
      trend("activity.learningProgress", "Learning progress records")
    ],
    detail: null,
    distributions: []
  },
  assessmentPerformance: {
    methodology:
      "Evaluated attempts are grouped by course and assessment version. Pass thresholds come from attempt snapshots; average scores are weighted by evaluated attempts.",
    metrics: countFields([
      ["overview.totalAssessmentVersions", "Assessment versions"],
      ["overview.totalEvaluatedAttempts", "Evaluated attempts"],
      ["overview.passedAttempts", "Passed attempts"],
      ["overview.failedAttempts", "Failed attempts"]
    ]).concat(
      percentFields([
        ["overview.passRate", "Pass rate"],
        ["overview.averageScorePercentage", "Average score"]
      ])
    ),
    trends: [],
    detail: records(
      "assessments",
      "Assessment outcomes",
      RECORD_COLUMNS.assessment
    ),
    distributions: []
  },
  announcements: {
    methodology:
      "Current announcement status and audience counts are combined with monthly publication counts by creation date.",
    metrics: countFields([
      ["overview.total", "Announcements"],
      ["overview.draft", "Draft"],
      ["overview.published", "Published"],
      ["overview.archived", "Archived"]
    ]),
    trends: [trend("publicationTrends", "Announcements published")],
    detail: null,
    distributions: [
      ["announcements.byStatus", "Announcement status"],
      ["announcements.publishedByAudience", "Published by audience"]
    ]
  },
  feedback: {
    methodology:
      "Current submitted and hidden counts and rating distribution are combined with monthly submissions by creation date. Feedback text is excluded.",
    metrics: countFields([
      ["overview.total", "Feedback records"],
      ["overview.submitted", "Submitted"],
      ["overview.hidden", "Hidden"],
      ["overview.totalRatings", "Ratings"]
    ]).concat([metric("overview.averageRating", "Average rating", "rating")]),
    trends: [trend("submissionTrends", "Feedback submitted")],
    detail: null,
    distributions: [
      ["feedback.byStatus", "Feedback visibility"],
      ["ratings.distribution", "Rating distribution"]
    ]
  },
  coursePerformance: {
    methodology:
      "Enrollment cohorts are selected by enrollment creation date. Withdrawn and cancelled enrollments are excluded from the completion-rate denominator.",
    metrics: countFields([
      ["overview.totalCourses", "Courses"],
      ["overview.totalEnrollments", "Enrollments"],
      ["overview.activeEnrollments", "Active enrollments"],
      ["overview.completedEnrollments", "Completed enrollments"],
      ["overview.withdrawnEnrollments", "Withdrawn enrollments"],
      ["overview.cancelledEnrollments", "Cancelled enrollments"],
      ["overview.eligibleEnrollments", "Eligible enrollments"]
    ]).concat(percentFields([["overview.completionRate", "Completion rate"]])),
    trends: [],
    detail: records("courses", "Course outcomes", RECORD_COLUMNS.course),
    distributions: []
  },
  matching: {
    methodology:
      "Matching runs are grouped by creation date and assignments by assignment date. Assignment completion uses all assignment statuses, including cancelled.",
    metrics: countFields([
      ["matching.totalRuns", "Matching runs"],
      ["assignments.total", "Assignments"]
    ]).concat(
      percentFields([
        ["matching.strongOutcomeRate", "Strong-match rate"],
        ["assignments.completionRate", "Assignment completion"]
      ])
    ),
    trends: [],
    detail: null,
    distributions: [
      ["matching.outcomes", "Matching outcomes"],
      ["assignments.statuses", "Assignment status"]
    ]
  },
  evidence: {
    methodology:
      "Verification is a current active-evidence snapshot; submission trends use creation date. Verification rate is verified divided by verified plus rejected.",
    metrics: countFields([
      ["overview.totalEvidence", "Evidence records"],
      ["overview.selfReported", "Self-reported"],
      ["overview.verified", "Verified"],
      ["overview.rejected", "Rejected"],
      ["overview.reviewedEvidence", "Reviewed evidence"]
    ]).concat(
      percentFields([["overview.verificationRate", "Verification rate"]])
    ),
    trends: [trend("submissionTrends", "Evidence submitted")],
    detail: null,
    distributions: [["verification", "Evidence verification"]]
  },
  requirements: {
    methodology:
      "Status counts are current state; creation trends use creation date. Actionable requirements are ready, matched, or assigned.",
    metrics: countFields([
      ["overview.totalRequirements", "Requirements"],
      ["overview.draft", "Draft"],
      ["overview.ready", "Ready"],
      ["overview.matched", "Matched"],
      ["overview.assigned", "Assigned"],
      ["overview.cancelled", "Cancelled"],
      ["overview.archived", "Archived"],
      ["overview.actionableRequirements", "Actionable"]
    ]),
    trends: [trend("creationTrends", "Requirements created")],
    detail: null,
    distributions: [["statuses", "Requirement status"]]
  },
  trainerPerformance: {
    methodology:
      "Assignments are period-scoped, while linked course enrollments are all-time; the combined trainer metrics therefore mix periods.",
    metrics: countFields([
      ["overview.totalTrainers", "Trainers"],
      ["overview.totalAssignments", "Assignments"],
      ["overview.completedAssignments", "Completed assignments"],
      ["overview.totalCourses", "Courses"],
      ["overview.totalEnrollments", "Enrollments"],
      ["overview.completedEnrollments", "Completed enrollments"]
    ]).concat(
      percentFields([
        ["overview.assignmentCompletionRate", "Assignment completion"],
        ["overview.enrollmentCompletionRate", "Enrollment completion"]
      ])
    ),
    trends: [],
    detail: records("trainers", "Trainer outcomes", RECORD_COLUMNS.trainer),
    distributions: []
  },
  learningProgress: {
    methodology:
      "Progress distributions are current state and monthly activity uses last-access date. Learner course records sum learners across courses, so a learner may be counted more than once.",
    metrics: countFields([
      ["overview.totalCourses", "Courses"],
      ["overview.totalProgressRecords", "Progress records"],
      ["overview.uniqueTrainees", "Learner course records"],
      ["overview.notStarted", "Not started"],
      ["overview.inProgress", "In progress"],
      ["overview.completed", "Completed"]
    ]).concat(percentFields([["overview.completionRate", "Completion rate"]])),
    trends: [
      trend("monthlyActivity", "Progress records accessed", "count", "period")
    ],
    detail: records(
      "coursePerformance",
      "Course progress",
      RECORD_COLUMNS.learningCourse
    ),
    distributions: [["progressDistribution", "Resource completion status"]]
  },
  memberships: {
    methodology:
      "Membership and trainer-approval counts are current snapshots. Registration trends count membership creation dates, not invitation acceptances or unique people.",
    metrics: countFields([
      ["overview.totalMemberships", "Memberships"],
      ["overview.totalAdmins", "Administrators"],
      ["overview.totalTrainers", "Trainers"],
      ["overview.totalTrainees", "Learners"],
      ["overview.approvedMemberships", "Approved memberships"],
      ["overview.pendingMemberships", "Pending memberships"],
      ["overview.suspendedMemberships", "Suspended memberships"],
      ["trainerApprovals.total", "Trainer profiles"]
    ]),
    trends: [
      trend("registrationTrends", "Administrator memberships", "admin"),
      trend("registrationTrends", "Trainer memberships", "trainer"),
      trend("registrationTrends", "Learner memberships", "trainee")
    ],
    detail: null,
    distributions: [
      ["membershipDistribution.admin", "Administrator membership status"],
      ["membershipDistribution.trainer", "Trainer membership status"],
      ["membershipDistribution.trainee", "Learner membership status"],
      ["trainerApprovals.statuses", "Trainer approval status"]
    ]
  },
  learningInsights: {
    methodology:
      "This PDF contains only the learner rows on the currently displayed page. The full date- and course-filtered CSV is available as a separate server-streamed export.",
    metrics: countFields([
      ["overview.totalLearnerRecords", "Matching learner records"]
    ]),
    trends: [],
    detail: records("learners", "Current page learner records", [
      ["name", "Learner"],
      ["courseTitle", "Course"],
      ["status", "Enrollment status"],
      ["completedResources", "Completed resources"],
      ["watchedSeconds", "Watched seconds"],
      ["bestScore", "Best assessment score (%)"],
      ["lastActivityAt", "Last activity"],
      ["deadlineAt", "Individual deadline"]
    ]),
    distributions: []
  }
};

function getDefinition(reportKey) {
  return (
    REPORT_DEFINITIONS[reportKey] ?? {
      metrics: [],
      trends: [],
      detail: null,
      distributions: []
    }
  );
}

function normalizeTrendPoints(value, path, title, valueKey, periodKey) {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (
    value.some(
      (point) =>
        typeof point?.[periodKey] !== "string" || !isNumeric(point?.[valueKey])
    )
  )
    return null;
  return {
    path: `${path}.${valueKey}`,
    title,
    points: value.map((point) => ({
      period: point[periodKey],
      count: point[valueKey]
    }))
  };
}

export function buildReportPresentation(data = {}, reportKey) {
  data = data && typeof data === "object" ? data : {};
  const definition = getDefinition(reportKey);
  const metrics = definition.metrics
    .map((item) => ({
      ...item,
      value: at(data, item.path)
    }))
    .filter((item) => isNumeric(item.value) || item.value == null);
  const trends = definition.trends
    .map(({ path, title, valueKey, periodKey }) =>
      normalizeTrendPoints(at(data, path), path, title, valueKey, periodKey)
    )
    .filter(Boolean);
  const distributions = definition.distributions
    .map(([path, title]) => ({
      path,
      title,
      values: at(data, path)
    }))
    .filter(
      (item) =>
        item.values &&
        typeof item.values === "object" &&
        !Array.isArray(item.values)
    );
  const records = definition.detail
    ? Array.isArray(at(data, definition.detail.path))
      ? [{ ...definition.detail, rows: at(data, definition.detail.path) }]
      : []
    : [];
  const emptyRecords = definition.detail
    ? Array.isArray(at(data, definition.detail.path)) &&
      at(data, definition.detail.path).length === 0
      ? [definition.detail.path]
      : []
    : [];
  return {
    metrics,
    trends,
    records,
    distributions,
    emptyRecords,
    methodology: definition.methodology
  };
}

const DEFAULT_RECORD_FIELDS = Object.keys(RECORD_COLUMNS).flatMap((key) =>
  RECORD_COLUMNS[key].map(([field]) => field)
);

/** Names stay visible; identifiers belong on linked detail pages. */
export function reportRecord(row, index, columns = null) {
  const allowedFields = new Set(
    (columns ?? DEFAULT_RECORD_FIELDS).map((item) =>
      Array.isArray(item) ? item[0] : item
    )
  );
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
  const fields = (columns ?? Array.from(allowedFields)).flatMap((item) => {
    const key = Array.isArray(item) ? item[0] : item;
    return allowedFields.has(key) &&
      key !== nameKey &&
      Object.hasOwn(row ?? {}, key)
      ? [[key, row[key]]]
      : [];
  });
  return { name, href, fields };
}

const ACTIVITY_TREND_FIELDS = [
  ["memberships", "memberships"],
  ["trainerProfiles", "trainer_profiles"],
  ["competencyEvidence", "competency_evidence"],
  ["trainingRequirements", "training_requirements"],
  ["matchingRuns", "matching_runs"],
  ["trainerAssignments", "trainer_assignments"],
  ["courses", "courses"],
  ["enrollments", "enrollments"],
  ["assessmentAttempts", "assessment_attempts"],
  ["learningProgress", "learning_progress_records"]
];

const CSV_DEFINITION = {
  activity: {
    trendType: "activity",
    trendColumns: ACTIVITY_TREND_FIELDS.map(([, column]) => column)
  },
  assessmentPerformance: {
    summary: getDefinition("assessmentPerformance").metrics,
    detail: getDefinition("assessmentPerformance").detail
  },
  announcements: {
    summary: getDefinition("announcements").metrics,
    trendType: "count"
  },
  feedback: {
    summary: getDefinition("feedback").metrics,
    trendType: "count"
  },
  coursePerformance: {
    summary: getDefinition("coursePerformance").metrics,
    detail: getDefinition("coursePerformance").detail
  },
  matching: {
    summary: getDefinition("matching").metrics
  },
  evidence: {
    summary: getDefinition("evidence").metrics,
    trendType: "count"
  },
  requirements: {
    summary: getDefinition("requirements").metrics,
    trendType: "count"
  },
  trainerPerformance: {
    summary: getDefinition("trainerPerformance").metrics,
    detail: getDefinition("trainerPerformance").detail
  },
  learningProgress: {
    summary: getDefinition("learningProgress").metrics,
    trendType: "learning"
  },
  memberships: {
    summary: getDefinition("memberships").metrics,
    trendType: "membership"
  }
};

function csvCell(value) {
  if (value == null || value === "") return "";
  if (typeof value === "number")
    return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  const text = value instanceof Date ? value.toISOString() : String(value);
  const firstNonWhitespace = text.trimStart()[0];
  const safe =
    text.charCodeAt(0) <= 0x1f ||
    ["=", "+", "-", "@"].includes(firstNonWhitespace)
      ? `'${text}`
      : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function metadataColumns() {
  return [
    ["report_key", "report_key"],
    ["report_title", "report_title"],
    ["period_start_utc", "period_start_utc"],
    ["period_end_exclusive_utc", "period_end_exclusive_utc"],
    ["period_months", "period_months"],
    ["generated_at_utc", "generated_at_utc"],
    ["methodology", "methodology"]
  ];
}

const toSnakeCase = (value) =>
  String(value)
    .replace(/([a-z\d])([A-Z])/g, "$1_$2")
    .toLowerCase();

function metadataValues(data, reportKey, reportTitle) {
  return [
    reportKey,
    reportTitle,
    data?.period?.startDate,
    data?.period?.endDate,
    data?.period?.months,
    data?.generatedAt,
    getDefinition(reportKey).methodology
  ];
}

function trendTable(data, reportKey) {
  const config = CSV_DEFINITION[reportKey];
  const table = config?.trendType;
  if (!table) return null;
  if (table === "activity") {
    const series = ACTIVITY_TREND_FIELDS.map(([key]) => [
      key,
      data?.activity?.[key]
    ]);
    if (!series.some(([, points]) => Array.isArray(points))) return null;
    const periods = [
      ...new Set(
        series.flatMap(([, points]) =>
          Array.isArray(points) ? points.map((point) => point.period) : []
        )
      )
    ].sort();
    if (!periods.length) return null;
    const rows = periods.map((period) => {
      const values = Object.fromEntries(
        series.map(([key, points]) => [
          key,
          Array.isArray(points)
            ? (points.find((point) => point.period === period)?.count ?? null)
            : null
        ])
      );
      return [period, ...ACTIVITY_TREND_FIELDS.map(([key]) => values[key])];
    });
    return {
      columns: ["period_utc", ...config.trendColumns],
      rows
    };
  }
  const path =
    table === "membership"
      ? "registrationTrends"
      : table === "learning"
        ? "monthlyActivity"
        : {
            announcements: "publicationTrends",
            feedback: "submissionTrends",
            evidence: "submissionTrends",
            requirements: "creationTrends"
          }[reportKey];
  const points = at(data, path);
  if (!Array.isArray(points) || points.length === 0) return null;
  if (table === "membership")
    return {
      columns: [
        "period_utc",
        "admin_memberships",
        "trainer_memberships",
        "trainee_memberships"
      ],
      rows: points.map((point) => [
        point.period,
        point.admin,
        point.trainer,
        point.trainee
      ])
    };
  if (table === "learning")
    return {
      columns: ["period_utc", "progress_records"],
      rows: points.map((point) => [point.period, point.count])
    };
  return {
    columns: ["period_utc", "count"],
    rows: points.map((point) => [point.period, point.count])
  };
}

function breakdownTable(data, reportKey) {
  const definition = getDefinition(reportKey);
  const rows = definition.distributions.flatMap(([path, title]) => {
    const values = at(data, path);
    if (!values || typeof values !== "object" || Array.isArray(values))
      return [];
    return Object.entries(values)
      .filter(([, value]) => isNumeric(value))
      .map(([category, value]) => [title, reportLabel(category), value]);
  });
  return rows.length
    ? { columns: ["breakdown", "category", "count"], rows }
    : null;
}

function csvRows(data, reportKey, reportTitle, datasetType) {
  const definition = CSV_DEFINITION[reportKey];
  if (!definition) return null;
  const metadata = metadataColumns();
  const metadataValuesForRow = metadataValues(data, reportKey, reportTitle);
  if (datasetType === "summary" && definition.summary?.length) {
    const fields = definition.summary;
    return {
      columns: [
        ...metadata.map(([, key]) => key),
        ...fields.map(({ key }) => toSnakeCase(key))
      ],
      rows: [
        [...metadataValuesForRow, ...fields.map(({ path }) => at(data, path))]
      ]
    };
  }
  if (datasetType === "trends") {
    const table = trendTable(data, reportKey);
    if (!table) return null;
    return {
      columns: [...metadata.map(([, key]) => key), ...table.columns],
      rows: table.rows.map((row) => [...metadataValuesForRow, ...row])
    };
  }
  if (datasetType === "breakdowns") {
    const table = breakdownTable(data, reportKey);
    if (!table) return null;
    return {
      columns: [...metadata.map(([, key]) => key), ...table.columns],
      rows: table.rows.map((row) => [...metadataValuesForRow, ...row])
    };
  }
  if (
    datasetType === "details" &&
    definition.detail &&
    Array.isArray(at(data, definition.detail.path))
  ) {
    const rows = at(data, definition.detail.path);
    return {
      columns: [
        ...metadata.map(([, key]) => key),
        ...definition.detail.columns.map(([, label]) =>
          label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_|_$/g, "")
        )
      ],
      rows: rows.map((row) => [
        ...metadataValuesForRow,
        ...definition.detail.columns.map(([key]) => row?.[key])
      ])
    };
  }
  return null;
}

/** Returns the available report-specific flat CSV downloads. */
export function getReportCsvDatasets(
  data,
  reportKey,
  reportTitle = reportLabel(reportKey)
) {
  const config = CSV_DEFINITION[reportKey];
  if (!config || !data) return [];
  return ["summary", "trends", "breakdowns", "details"]
    .map((type) => {
      const table = csvRows(data, reportKey, reportTitle, type);
      if (!table || (type === "details" && table.rows.length === 0))
        return null;
      return {
        type,
        label: {
          summary: "Summary CSV",
          trends: "Trend CSV",
          breakdowns: "Breakdown CSV",
          details: "Detail CSV"
        }[type],
        csv:
          "\uFEFF" +
          [table.columns, ...table.rows]
            .map((row) => row.map(csvCell).join(","))
            .join("\r\n")
      };
    })
    .filter(Boolean);
}

/** Export one report-specific rectangular CSV dataset. */
export function reportCsv(
  data,
  reportKey,
  reportTitle = reportLabel(reportKey),
  datasetType = "summary"
) {
  return (
    getReportCsvDatasets(data, reportKey, reportTitle).find(
      (dataset) => dataset.type === datasetType
    )?.csv ?? ""
  );
}
