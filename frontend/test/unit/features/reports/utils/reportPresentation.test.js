import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  buildReportPresentation,
  getReportCsvDatasets,
  reportCsv,
  reportRecord,
  reportValue
} from "@/features/reports/utils/reportPresentation.js";
import { createOrganizationReportPdf } from "@/features/reports/utils/reportPdf.js";

const fontBytes = await Promise.all([
  readFile(
    join(
      globalThis.process.cwd(),
      "public",
      "fonts",
      "certificates",
      "NotoSans-Regular.ttf"
    )
  ),
  readFile(
    join(
      globalThis.process.cwd(),
      "public",
      "fonts",
      "certificates",
      "NotoSansDevanagari-Regular.ttf"
    )
  )
]);

describe("report presentation contracts", () => {
  it("preserves zero, unavailable values and percentage units", () => {
    expect(reportValue(0)).toBe("0");
    expect(reportValue(0, "completionRate")).toBe("0%");
    expect(reportValue(72.5, "averageScorePercentage")).toBe("72.5%");
    expect(reportValue(null)).toBe("Not available");
    expect(reportValue(false)).toBe("No");
  });

  it("presents only the explicitly defined activity series", () => {
    const result = buildReportPresentation(
      {
        activity: {
          courses: [
            { period: "2026-10", count: 0 },
            { period: "2026-11", count: 3 }
          ],
          unrecognized: [{ period: "2026-11", count: 99 }]
        },
        overview: { totalCourses: 3 }
      },
      "activity"
    );

    expect(result.metrics).toEqual([]);
    expect(result.trends).toEqual([
      {
        path: "activity.courses.count",
        title: "Courses created",
        points: [
          { period: "2026-10", count: 0 },
          { period: "2026-11", count: 3 }
        ]
      }
    ]);
    expect(result.records).toHaveLength(0);
  });

  it.each([
    [
      "assessmentPerformance",
      {
        overview: { totalEvaluatedAttempts: 8, passRate: 75 },
        assessments: [{ assessmentTitle: "Quiz", passedAttempts: 6 }]
      }
    ],
    [
      "announcements",
      {
        overview: { total: 4 },
        announcements: { byStatus: { published: 4 } },
        publicationTrends: [{ period: "2026-11", count: 4 }]
      }
    ],
    [
      "feedback",
      {
        overview: { averageRating: 4.2 },
        feedback: { byStatus: { submitted: 2 } },
        ratings: { distribution: { 4: 1, 5: 1 } }
      }
    ],
    [
      "coursePerformance",
      {
        overview: { totalCourses: 1 },
        courses: [{ courseTitle: "Course", completionRate: 50 }]
      }
    ],
    [
      "matching",
      {
        matching: {
          totalRuns: 2,
          strongOutcomeRate: 50,
          outcomes: { strong_found: 1, no_match: 1 }
        },
        assignments: { total: 1, completionRate: 0, statuses: { assigned: 1 } }
      }
    ],
    [
      "evidence",
      {
        overview: { totalEvidence: 2 },
        verification: { verified: 1, self_reported: 1 }
      }
    ],
    [
      "requirements",
      { overview: { totalRequirements: 1 }, statuses: { ready: 1 } }
    ],
    [
      "trainerPerformance",
      {
        overview: { totalTrainers: 1 },
        trainers: [{ trainerName: "Maya Trainer", completedAssignments: 1 }]
      }
    ],
    [
      "learningProgress",
      {
        overview: { uniqueTrainees: 3 },
        progressDistribution: { completed: 1 },
        monthlyActivity: [{ period: "2026-11", count: 3 }],
        coursePerformance: [{ courseTitle: "Course", completed: 1 }]
      }
    ],
    [
      "memberships",
      {
        overview: { totalMemberships: 2 },
        membershipDistribution: { trainee: { approved: 1, pending: 1 } },
        trainerApprovals: { statuses: { approved: 0 } },
        registrationTrends: [
          { period: "2026-11", admin: 0, trainer: 1, trainee: 2 }
        ]
      }
    ]
  ])(
    "supports the %s API shape without discovering arbitrary sections",
    (key, data) => {
      const result = buildReportPresentation(data, key);
      expect(result.metrics.length).toBeGreaterThan(0);
      expect(
        result.trends.length +
          result.records.length +
          result.distributions.length
      ).toBeGreaterThan(0);
      expect(result.records.flatMap((section) => section.rows)).not.toContain(
        expect.objectContaining({ email: expect.anything() })
      );
    }
  );

  it("keeps names and links while limiting table fields to the report schema", () => {
    const record = reportRecord(
      {
        trainerId: "trainer-id",
        trainerName: "Maya Trainer",
        completedAssignments: 2,
        privateEmail: "private@example.com"
      },
      0,
      [
        ["trainerName", "Trainer"],
        ["completedAssignments", "Completed assignments"]
      ]
    );
    expect(record).toEqual({
      name: "Maya Trainer",
      href: "/workspace/members/trainer-id",
      fields: [["completedAssignments", 2]]
    });
  });

  it("keeps learner PDF rows scoped to the currently displayed page", () => {
    const presentation = buildReportPresentation(
      {
        overview: { totalLearnerRecords: 24 },
        learners: [
          {
            name: "Asha Learner",
            courseTitle: "Foundations",
            status: "in_progress",
            completedResources: 2
          }
        ]
      },
      "learningInsights"
    );

    expect(presentation.records[0].rows).toHaveLength(1);
    expect(presentation.records[0].columns).toContainEqual([
      "completedResources",
      "Completed resources"
    ]);
    expect(presentation.metrics[0].value).toBe(24);
  });

  it("exports raw numeric values and blanks for unavailable metrics", () => {
    const csv = reportCsv(
      {
        generatedAt: "2026-11-24T10:00:00.000Z",
        period: {
          months: 6,
          startDate: "2026-06-01T00:00:00.000Z",
          endDate: "2026-12-01T00:00:00.000Z"
        },
        overview: {
          totalEvaluatedAttempts: 0,
          passRate: null,
          averageScorePercentage: null
        }
      },
      "assessmentPerformance",
      "Assessment performance"
    );

    const [header, row] = csv.replace(/^\uFEFF/, "").split("\r\n");
    expect(header).toContain('"total_evaluated_attempts"');
    expect(row).toContain('"2026-06-01T00:00:00.000Z"');
    expect(row).toContain(",6,");
    expect(row).toContain(",0,,,");
  });

  it("neutralizes formulas in text while leaving numeric negatives numeric", () => {
    const datasets = getReportCsvDatasets(
      {
        generatedAt: "2026-11-24T10:00:00.000Z",
        period: { months: 12 },
        overview: {},
        courses: [
          {
            courseTitle: '  =HYPERLINK("unsafe")',
            totalEnrollments: -2,
            completed: 0,
            privateEmail: "private@example.com"
          }
        ]
      },
      "coursePerformance",
      "Course performance"
    );
    const detail = datasets.find(({ type }) => type === "details").csv;

    expect(detail).toContain(`"'  =HYPERLINK(""unsafe"")"`);
    expect(detail).toContain(",-2,");
    expect(detail).not.toContain("private@example.com");
  });

  it("exports a rectangular activity trend table with all recorded categories", () => {
    const csv = reportCsv(
      {
        generatedAt: "2026-11-24T10:00:00.000Z",
        period: { months: 2 },
        activity: {
          memberships: [{ period: "2026-10", count: 0 }],
          courses: [{ period: "2026-10", count: 3 }]
        }
      },
      "activity",
      "Activity",
      "trends"
    );

    const [header, row] = csv.replace(/^\uFEFF/, "").split("\r\n");
    expect(header).toContain('"learning_progress_records"');
    expect(row).toContain('"2026-10",0');
    expect(row).toContain(",3,,,");
  });

  it("exports categorical breakdowns in their own rectangular dataset", () => {
    const csv = reportCsv(
      {
        generatedAt: "2026-11-24T10:00:00.000Z",
        period: { months: 12 },
        announcements: {
          byStatus: { published: 2, draft: 0 },
          publishedByAudience: { trainees: 2 }
        }
      },
      "announcements",
      "Announcements",
      "breakdowns"
    );

    expect(csv).toContain('"Announcement status","Published",2');
    expect(csv).toContain('"Published by audience","Trainees",2');
    expect(csv).toContain('"Announcement status","Draft",0');
  });
});

describe("organization report PDF", () => {
  it("generates a report using the supplied reporting scope", async () => {
    const result = await createOrganizationReportPdf({
      data: {
        generatedAt: "2026-12-26T09:00:00.000Z",
        period: { startDate: "2026-12-01", endDate: "2027-01-01" },
        overview: {
          totalCourses: 2,
          totalEnrollments: 8,
          activeEnrollments: 2,
          completedEnrollments: 5,
          withdrawnEnrollments: 0,
          cancelledEnrollments: 1,
          eligibleEnrollments: 7,
          completionRate: 71.43
        },
        courses: [
          {
            courseTitle: "Data Foundations",
            totalEnrollments: 8,
            completionRate: 62.5
          }
        ]
      },
      reportKey: "coursePerformance",
      reportTitle: "Course performance",
      organizationName: "Example Institute",
      periodLabel: "Dec 2026",
      fontBytes
    });

    expect(result.filename).toMatch(/^ascendra-courseperformance-dec-2026-/);
    expect(new TextDecoder().decode(result.bytes.slice(0, 8))).toContain(
      "%PDF-"
    );
  });

  it("preserves supported Unicode and rejects unsupported glyphs", async () => {
    await expect(
      createOrganizationReportPdf({
        data: { period: { startDate: "2026-12-01", endDate: "2027-01-01" } },
        reportKey: "activity",
        reportTitle: "Activity",
        organizationName: "संस्था",
        periodLabel: "Dec 2026",
        fontBytes
      })
    ).resolves.toMatchObject({ filename: expect.any(String) });

    await expect(
      createOrganizationReportPdf({
        data: { period: { startDate: "2026-12-01", endDate: "2027-01-01" } },
        reportKey: "activity",
        reportTitle: "Activity",
        organizationName: "Unsupported 🚀",
        periodLabel: "Dec 2026",
        fontBytes
      })
    ).rejects.toThrow("does not support");
  });
});
