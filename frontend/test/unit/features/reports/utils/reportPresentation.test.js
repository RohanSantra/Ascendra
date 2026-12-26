import { describe, expect, it } from "vitest";
import {
  buildReportPresentation,
  reportCsv,
  reportRecord,
  reportValue
} from "@/features/reports/utils/reportPresentation.js";
import { createOrganizationReportPdf } from "@/features/reports/utils/reportPdf.js";

describe("report presentation contracts", () => {
  it("preserves zero, unavailable values and percentage units", () => {
    expect(reportValue(0)).toBe("0");
    expect(reportValue(0, "completionRate")).toBe("0%");
    expect(reportValue(72.5, "averageScorePercentage")).toBe("72.5%");
    expect(reportValue(null)).toBe("Not available");
    expect(reportValue(false)).toBe("No");
  });
  it("derives activity counters from actual period points without inventing missing categories", () => {
    const data = {
      generatedAt: "2026-11-24",
      activity: {
        courses: [
          { period: "2026-10", count: 0 },
          { period: "2026-11", count: 3 }
        ]
      }
    };
    const result = buildReportPresentation(data, "activity");
    expect(result.metrics).toEqual([
      {
        key: "courses",
        label: "Courses",
        value: 3,
        description: "Recorded in the selected period"
      }
    ]);
    expect(result.trends).toHaveLength(1);
    expect(result.records).toHaveLength(0);
  });
  it.each([
    [
      "assessmentPerformance",
      {
        overview: { totalEvaluatedAttempts: 8, passRate: 75 },
        assessments: [
          { assessmentTitle: "Quiz", courseId: "course", passed: 6 }
        ]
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
        coursePerformance: [{ courseTitle: "Course", completed: 1 }]
      }
    ],
    [
      "memberships",
      {
        overview: { totalMemberships: 2 },
        membershipDistribution: { trainee: { approved: 1, pending: 1 } },
        trainerApprovals: { statuses: { approved: 0 } }
      }
    ]
  ])("supports the %s API shape", (key, data) => {
    const result = buildReportPresentation(data, key);
    expect(result.metrics.length).toBeGreaterThan(0);
    expect(
      result.trends.length + result.records.length + result.distributions.length
    ).toBeGreaterThan(0);
  });
  it("keeps human names and record links instead of raw ID columns", () => {
    const record = reportRecord(
      {
        trainerId: "trainer-id",
        trainerName: "Maya Trainer",
        completedAssignments: 2
      },
      0
    );
    expect(record).toEqual({
      name: "Maya Trainer",
      href: "/workspace/members/trainer-id",
      fields: [["completedAssignments", 2]]
    });
    expect(
      reportRecord(
        {
          assessmentTitle: "Quiz A",
          courseTitle: "Course A",
          courseId: "course-id"
        },
        0
      ).name
    ).toBe("Quiz A");
  });
  it("exports report sections without array indexes or identifiers and protects formulas", () => {
    const csv = reportCsv(
      {
        records: [
          {
            title: '  =HYPERLINK("unsafe")',
            score: 0,
            courseId: "course-internal-001",
            trainerAssignmentId: "assignment-internal-001"
          },
          { title: "Safe, named course", score: null }
        ]
      },
      "coursePerformance",
      "Course performance"
    );
    expect(csv).toContain(`"'  =HYPERLINK(""unsafe"")"`);
    expect(csv).toContain('"Safe, named course"');
    expect(csv).toContain(
      '"Records: Records","\'  =HYPERLINK(""unsafe"")","Score","0"'
    );
    expect(csv).toContain(
      '"Records: Records","Safe, named course","Score","Not available"'
    );
    expect(csv).not.toContain("course-internal-001");
    expect(csv).not.toContain("assignment-internal-001");
    expect(csv).not.toContain('"Records: Records","0",');
  });
  it("exports metrics, trend periods, and distribution labels as structured rows", () => {
    const csv = reportCsv(
      {
        generatedAt: "2026-11-24T10:00:00.000Z",
        period: { months: 6 },
        overview: { totalCourses: 2 },
        activity: { courses: [{ period: "2026-10", count: 0 }] },
        statuses: { ready: 1, assigned: 1 }
      },
      "requirements",
      "Training requirements"
    );
    expect(csv).toContain('"Summary","","Total Courses","2"');
    expect(csv).toContain('"Trend: Courses","2026-10","Count","0"');
    expect(csv).toContain(
      '"Breakdown: Requirement status","Ready","Count","1"'
    );
    expect(csv).toContain('"Report","","Reporting period","6"');
  });
});

describe("organization report PDF", () => {
  it("generates a multi-section report using the supplied reporting scope", async () => {
    const result = await createOrganizationReportPdf({
      data: {
        generatedAt: "2026-12-26T09:00:00.000Z",
        period: { startDate: "2026-12-01", endDate: "2027-01-01" },
        overview: { totalCourses: 2, completedEnrollments: 5 },
        courses: [
          {
            courseTitle: "Data Foundations",
            enrollmentCount: 8,
            completionRate: 62.5
          }
        ]
      },
      reportKey: "coursePerformance",
      reportTitle: "Course performance",
      organizationName: "Example Institute",
      periodLabel: "Dec 2026"
    });

    expect(result.filename).toMatch(/^ascendra-courseperformance-dec-2026-/);
    expect(new TextDecoder().decode(result.bytes.slice(0, 8))).toContain(
      "%PDF-"
    );
  });
});
