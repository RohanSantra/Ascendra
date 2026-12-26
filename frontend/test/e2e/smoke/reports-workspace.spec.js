/* global document, window */
import { readFile } from "node:fs/promises";
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId
} from "../fixtures/auth.fixture.js";
const courseId = "111111111111111111111111",
  trainerId = "222222222222222222222222";
const trend = (counts) =>
  counts.map((count, index) => ({
    period: `2026-${String(index + 9).padStart(2, "0")}`,
    count
  }));
const reports = {
  activity: {
    label: "Activity",
    path: "activity",
    data: {
      activity: {
        memberships: trend([8, 12, 15]),
        courses: trend([2, 4, 5]),
        enrollments: trend([15, 22, 30]),
        assessmentAttempts: trend([8, 10, 18]),
        trainerProfiles: trend([2, 1, 3]),
        competencyEvidence: trend([3, 5, 4])
      }
    }
  },
  assessmentPerformance: {
    label: "Assessment performance",
    path: "assessment-performance",
    data: {
      overview: {
        totalAssessmentVersions: 2,
        totalEvaluatedAttempts: 24,
        passedAttempts: 18,
        failedAttempts: 6,
        passRate: 75,
        averageScorePercentage: 81.5
      },
      assessments: [
        {
          assessmentTitle: "Safety assessment",
          courseTitle: "Workplace safety",
          courseId,
          attempts: 24,
          passRate: 75
        }
      ]
    }
  },
  announcements: {
    label: "Announcements",
    path: "announcements",
    data: {
      overview: { total: 8, draft: 2, published: 5, archived: 1 },
      announcements: {
        byStatus: { draft: 2, published: 5, archived: 1 },
        publishedByAudience: { trainers: 2, trainees: 3 }
      },
      publicationTrends: trend([1, 1, 3])
    }
  },
  feedback: {
    label: "Feedback",
    path: "feedback",
    data: {
      overview: {
        total: 12,
        submitted: 10,
        hidden: 2,
        averageRating: 4.25,
        totalRatings: 12
      },
      feedback: { byStatus: { submitted: 10, hidden: 2 } },
      ratings: { distribution: { 1: 0, 2: 1, 3: 1, 4: 4, 5: 6 } },
      submissionTrends: trend([3, 4, 5])
    }
  },
  coursePerformance: {
    label: "Course performance",
    path: "course-performance",
    data: {
      overview: {
        totalCourses: 12,
        totalEnrollments: 72,
        activeEnrollments: 24,
        completedEnrollments: 48,
        eligibleEnrollments: 72,
        completionRate: 66.67
      },
      courses: Array.from({ length: 12 }, (_, index) => ({
        courseId,
        courseTitle: `Workplace safety ${index + 1}`,
        courseStatus: "published",
        totalEnrollments: 6,
        completed: 4,
        completionRate: 66.67
      }))
    }
  },
  matching: {
    label: "Matching",
    path: "matching",
    data: {
      matching: {
        totalRuns: 12,
        strongOutcomeRate: 75,
        outcomes: { strong_found: 9, partial_only: 2, no_match: 1 }
      },
      assignments: {
        total: 10,
        completionRate: 60,
        statuses: { assigned: 2, in_progress: 2, completed: 6 }
      }
    }
  },
  evidence: {
    label: "Competency evidence",
    path: "evidence",
    data: {
      overview: {
        totalEvidence: 10,
        verified: 7,
        selfReported: 2,
        rejected: 1,
        verificationRate: 87.5
      },
      verification: { verified: 7, self_reported: 2, rejected: 1 },
      submissionTrends: trend([2, 3, 5])
    }
  },
  requirements: {
    label: "Training requirements",
    path: "requirements",
    data: {
      overview: { totalRequirements: 8, draft: 2, ready: 3, assigned: 3 },
      statuses: { draft: 2, ready: 3, assigned: 3 },
      creationTrends: trend([1, 3, 4])
    }
  },
  trainerPerformance: {
    label: "Trainer performance",
    path: "trainer-performance",
    data: {
      overview: {
        totalTrainers: 1,
        totalAssignments: 8,
        completedAssignments: 6,
        totalCourses: 2
      },
      trainers: [
        {
          trainerId,
          trainerName: "Maya Trainer",
          totalAssignments: 8,
          completedAssignments: 6,
          totalCourses: 2,
          totalEnrollments: 20,
          assignmentCompletionRate: 75
        }
      ]
    }
  },
  learningProgress: {
    label: "Learning progress",
    path: "learning-progress",
    data: {
      overview: {
        totalCourses: 2,
        totalProgressRecords: 40,
        uniqueTrainees: 20,
        notStarted: 5,
        inProgress: 10,
        completed: 25,
        completionRate: 62.5
      },
      progressDistribution: { notStarted: 5, inProgress: 10, completed: 25 },
      coursePerformance: [
        {
          courseId,
          courseTitle: "Workplace safety",
          totalProgressRecords: 40,
          completed: 25,
          completionRate: 62.5
        }
      ],
      monthlyActivity: trend([8, 12, 20])
    }
  },
  memberships: {
    label: "Memberships",
    path: "memberships",
    data: {
      overview: {
        totalMemberships: 30,
        approvedMemberships: 25,
        pendingMemberships: 3,
        suspendedMemberships: 2
      },
      membershipDistribution: {
        admin: { approved: 2 },
        trainer: { approved: 3, pending: 1 },
        trainee: { approved: 20, pending: 2, suspended: 2 }
      },
      trainerApprovals: { statuses: { approved: 3, pending: 1 } },
      registrationTrends: trend([8, 10, 12])
    }
  }
};

async function reportingApi(page) {
  await mockWorkspace(page);
  const requests = [];
  await page.route(
    "**/api/v1/organization-admin/reports/*?*",
    async (route) => {
      const url = new URL(route.request().url());
      const report = Object.values(reports).find((item) =>
        url.pathname.endsWith(`/${item.path}`)
      );
      requests.push({
        report: report.path,
        period: url.searchParams.get("periodMonths"),
        organization: route.request().headers()["x-organization-id"]
      });
      await route.fulfill({
        json: envelope({
          ...report.data,
          generatedAt: new Date().toISOString(),
          period: {
            months: Number(url.searchParams.get("periodMonths")),
            startDate: "2026-09-01T00:00:00Z",
            endDate: "2026-12-01T00:00:00Z"
          }
        })
      });
    }
  );
  return requests;
}

for (const width of [390, 1440]) {
  test(`reports remain readable and connected at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const requests = await reportingApi(page);
    await page.goto("/workspace/reports?report=activity&periodMonths=12");
    await expect(
      page.getByRole("img", { name: /Monthly report chart/ })
    ).toBeVisible();
    await page.getByRole("switch", { name: "Auto refresh reports" }).click();
    expect(requests.every((request) => request.report === "activity")).toBe(
      true
    );
    await page.screenshot({
      path: testInfo.outputPath("reports-activity.png"),
      fullPage: true
    });
    await page.getByRole("button", { name: "View monthly data" }).click();
    const monthlyData = page.getByRole("region", {
      name: "Monthly report counts table"
    });
    await expect(monthlyData).toBeVisible();
    await expect(
      monthlyData.getByRole("rowheader", { name: "Sep 26" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Close panel" }).click();

    if (width >= 1024) {
      await page.getByLabel("Search reports").fill("trainer performance");
      await expect(
        page
          .getByRole("navigation", { name: "Organization reports" })
          .getByRole("button")
      ).toHaveCount(1);
      await page.getByLabel("Search reports").fill("");
    }
    async function choose(key) {
      if (width < 1024)
        await page.getByLabel("Select report").selectOption(key);
      else
        await page
          .getByRole("navigation", { name: "Organization reports" })
          .getByRole("button", { name: reports[key].label, exact: true })
          .click();
      await expect(
        page.getByRole("heading", {
          name: reports[key].label,
          level: 2,
          exact: true
        })
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Key report indicators" })
      ).toBeVisible();
    }
    for (const key of Object.keys(reports)) {
      await choose(key);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true);
    }
    expect(
      requests.every((request) => request.organization === organizationId)
    ).toBe(true);
    await choose("trainerPerformance");
    await expect(
      page.getByRole("link", { name: "Maya Trainer" })
    ).toHaveAttribute("href", `/workspace/members/${trainerId}`);
    await expect(page.getByText(trainerId, { exact: true })).toHaveCount(0);
    await choose("coursePerformance");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Page 2 of 2")).toBeVisible();
    await page.getByLabel("Search courses").fill("Workplace safety 12");
    await expect(
      page.getByRole("link", { name: "Workplace safety 12", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Workplace safety 1", exact: true })
    ).toHaveCount(0);
    await page.getByLabel("Reporting period").selectOption("6");
    await expect.poll(() => requests.at(-1).period).toBe("6");
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe(
      `ascendra-coursePerformance-6-months-${new Date().toISOString().slice(0, 10)}.csv`
    );
    expect(await readFile(await download.path(), "utf-8")).toContain(
      "Workplace safety 12"
    );
    await page.reload();
    await expect(page.getByLabel("Reporting period")).toHaveValue("6");
    await choose("feedback");
    await page.getByRole("button", { name: /Theme preference:/ }).click();
    await page.getByRole("menuitemradio", { name: /^Dark/ }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath("reports-feedback-dark.png"),
      fullPage: true
    });
  });
}

test("a failed refresh preserves the report and supports retry", async ({
  page
}) => {
  await reportingApi(page);
  let failing = false;
  await page.route(
    "**/api/v1/organization-admin/reports/activity?*",
    (route) =>
      failing
        ? route.fulfill({
            status: 503,
            json: {
              success: false,
              message: "Report service is temporarily unavailable."
            }
          })
        : route.fallback()
  );
  await page.goto("/workspace/reports");
  const indicators = page.getByRole("region", {
    name: "Key report indicators"
  });
  await expect(indicators.getByText("35", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: "Auto refresh reports" }).click();
  failing = true;
  await page.getByRole("button", { name: "Refresh report" }).click();
  const refreshNotice = page
    .getByRole("status")
    .filter({ hasText: "last loaded information" });
  await expect(refreshNotice).toBeVisible();
  await expect(indicators.getByText("35", { exact: true })).toBeVisible();
  failing = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(refreshNotice).toHaveCount(0);
});

test("report auto refresh runs every minute and can be paused", async ({
  page
}) => {
  await page.clock.install({ time: new Date("2026-11-24T10:00:00Z") });
  const requests = await reportingApi(page);
  await page.goto("/workspace/reports");
  await expect(
    page.getByRole("img", { name: /Monthly report chart/ })
  ).toBeVisible();
  const before = requests.length;
  await page.clock.runFor(61000);
  await expect.poll(() => requests.length).toBeGreaterThan(before);
  await page.getByRole("switch", { name: "Auto refresh reports" }).click();
  const paused = requests.length;
  await page.clock.runFor(61000);
  expect(requests.length).toBe(paused);
  await page.getByRole("button", { name: "Refresh report" }).click();
  await expect.poll(() => requests.length).toBeGreaterThan(paused);
});
