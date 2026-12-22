/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  user,
  userId,
  organizationId
} from "../fixtures/auth.fixture.js";
const courseId = "111111111111111111111111",
  caseId = "222222222222222222222222",
  handlerId = "333333333333333333333333";
const pagination = { page: 1, limit: 20, total: 1, totalPages: 1 };
async function analytics(page) {
  await mockWorkspace(page, { role: "trainer" });
  await page.route("**/api/v1/learning-analytics?*", (route) =>
    route.fulfill({
      json: envelope({
        generatedAt: new Date().toISOString(),
        definitions: {
          totals: "Current enrollment and certificate state.",
          activity: "Recorded activity within the selected period."
        },
        summary: {
          courses: 1,
          enrollments: 1,
          completedEnrollments: 0,
          completionRate: 0,
          activeLearners: 1,
          assessmentAttempts: 2,
          averageScore: 75,
          passRate: 50,
          certificatesIssued: 0,
          revokedCertificates: 0,
          feedbackAverage: null,
          feedbackCount: 0
        },
        activity: [{ month: "2026-11", activeLearners: 1 }],
        learners: [
          {
            _id: caseId,
            course: courseId,
            person: { firstName: "Learner", lastName: "One" },
            courseInfo: { title: "Safety training" },
            status: "enrolled",
            deadlineAt: null,
            progress: {
              completedMaterials: 2,
              watchedSeconds: 300,
              lastActivityAt: new Date().toISOString()
            },
            assessment: { bestScore: 75, attempts: 2 }
          }
        ],
        pagination
      })
    })
  );
}
test("trainer can review learner activity and export the current page", async ({
  page
}, testInfo) => {
  await analytics(page);
  await page.goto("/workspace/learning-insights");
  await expect(
    page.getByRole("heading", { name: "Your training performance" })
  ).toBeVisible();
  await page.getByRole("button", { name: "List view" }).click();
  const learnerList = page.getByRole("region", {
    name: "Learner activity table"
  });
  await expect(
    learnerList.getByRole("rowheader", { name: /Learner One/ })
  ).toBeVisible();
  await expect(learnerList.getByText("75% best · 2 attempts")).toBeVisible();
  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(
    page
      .getByRole("region", { name: "Learner activity cards" })
      .getByText("75% best · 2 attempts")
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export this page" }).click();
  expect((await download).suggestedFilename()).toBe(
    "learning-activity-page-1.csv"
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("learning-insights-desktop.png"),
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("learning-insights-mobile.png"),
    fullPage: true
  });
});
test("trainer sets an enrollment deadline with a reason and concurrency precondition", async ({
  page
}) => {
  await analytics(page);
  let submitted;
  await page.route("**/api/v1/enrollments/*/deadline", (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      json: envelope({ deadlineAt: submitted.deadlineAt })
    });
  });
  await page.goto("/workspace/learning-insights");
  const enrollmentRow = page.getByRole("row").filter({
    hasText: "Learner One"
  });
  await enrollmentRow.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Set deadline" }).click();
  await page.getByLabel("Deadline", { exact: true }).fill("2026-12-01T15:30");
  await page
    .getByLabel(/Reason for change/)
    .fill("Training completion date agreed with learner.");
  await page.getByRole("button", { name: "Save deadline" }).click();
  await expect(page.getByText("Learning deadline updated.")).toBeVisible();
  expect(submitted.expectedDeadlineAt).toBeNull();
  expect(submitted.deadlineAt).toContain("2026-12-01");
});
test("automatic assessment dates are read-only and link to their source", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainer" });
  const at = new Date().toISOString();
  await page.route("**/api/v1/calendar/events?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            _id: `assessment:${caseId}:closesAt`,
            title: "Subject questionnaire due",
            startsAt: at,
            endsAt: at,
            timeZone: "UTC",
            status: "scheduled",
            readOnly: true,
            path: `/workspace/assessments?courseId=${courseId}`,
            source: { type: "assessment", id: caseId }
          }
        ],
        pagination
      )
    })
  );
  await page.goto("/workspace/calendar");
  await page.getByRole("button", { name: /Subject questionnaire due/ }).click();
  await expect(page.getByRole("link", { name: "Open source" })).toHaveAttribute(
    "href",
    `/workspace/assessments?courseId=${courseId}`
  );
  await expect(
    page.getByRole("button", { name: "Edit event", exact: true })
  ).toHaveCount(0);
});
test("organization administrator can select another eligible case handler", async ({
  page
}) => {
  await mockWorkspace(page, { role: "admin" });
  let assigned;
  const item = {
    _id: caseId,
    reference: "ASC-TEST",
    scope: "organization",
    org: organizationId,
    reporter: handlerId,
    subject: "Course playback issue",
    description: "The recorded session fails to open.",
    status: "under_review",
    priority: "normal",
    revision: 2,
    resolution: "",
    history: []
  };
  await page.route("**/api/v1/support/cases/*?*", (route) => {
    if (route.request().method() === "PATCH") {
      assigned = route.request().postDataJSON();
      return route.fulfill({
        json: envelope({ ...item, assignedTo: assigned.assignedTo })
      });
    }
    return route.fulfill({
      json: envelope({
        item,
        canManage: true,
        messages: [],
        attachments: [],
        pagination: { ...pagination, total: 0 }
      })
    });
  });
  await page.route("**/api/v1/support/handlers?*", (route) =>
    route.fulfill({
      json: envelope(
        [{ _id: userId, firstName: "Sarah", lastName: "Vance" }],
        pagination
      )
    })
  );
  await page.goto(`/workspace/support?scope=organization&caseId=${caseId}`);
  await page
    .getByRole("combobox", { name: "Assigned handler", exact: true })
    .selectOption(userId);
  await page
    .getByLabel(/Reason \/ update context/)
    .fill("Assigning to the available course support administrator.");
  await page.getByRole("button", { name: "Update case", exact: true }).click();
  await expect(page.getByText("Case updated.")).toBeVisible();
  expect(assigned.assignedTo).toBe(userId);
  expect(assigned.expectedRevision).toBe(2);
});
test("failed delivery retry is explicit and does not claim the message was delivered", async ({
  page
}) => {
  await mockWorkspace(page, { role: "admin" });
  let retried = false;
  await page.route("**/api/v1/notification-operations**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/retry")) {
      retried = true;
      return route.fulfill({ json: envelope({ emailStatus: "pending" }) });
    }
    if (url.pathname.endsWith("/fanout"))
      return route.fulfill({ json: envelope([], { ...pagination, total: 0 }) });
    return route.fulfill({
      json: envelope(
        {
          items: [
            {
              _id: caseId,
              title: "Learning reminder",
              emailStatus: retried ? "pending" : "failed",
              attempts: 6,
              finished: true,
              createdAt: new Date().toISOString()
            }
          ],
          stats: { failed: retried ? 0 : 1 },
          fanoutPending: 0
        },
        pagination
      )
    });
  });
  await page.goto("/workspace/notification-operations");
  const failedDelivery = page
    .getByRole("row")
    .filter({ hasText: "Learning reminder" });
  await failedDelivery.getByRole("button", { name: /Actions for/ }).click();
  await page
    .getByRole("menuitem", { name: "Review retry", exact: true })
    .click();
  await page
    .getByLabel(/Reason for retry/)
    .fill("Provider configuration has been repaired and verified.");
  await page.getByRole("button", { name: "Queue retry", exact: true }).click();
  await expect(
    page.getByText("Notification queued for retry.", { exact: true })
  ).toBeVisible();
  expect(retried).toBe(true);
});
test("confidential routing shows metadata and saves explicit handler grants", async ({
  page
}) => {
  await mockWorkspace(page, { platformAdmin: true });
  let granted;
  await page.route("**/api/v1/auth/refresh", (route) =>
    route.fulfill({
      json: envelope({
        user: {
          ...user,
          platformRole: "platform_admin",
          platformPermissions: ["confidential_cases", "manage_administrators"]
        },
        accessToken: "test-only-access-token"
      })
    })
  );
  await page.route("**/api/v1/support/confidential-routing?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            _id: caseId,
            reference: "ASC-PRIVATE",
            category: "privacy",
            status: "submitted",
            authorizedHandlers: [handlerId],
            revision: 1
          }
        ],
        pagination
      )
    })
  );
  await page.route("**/api/v1/support/handlers?*", (route) =>
    route.fulfill({
      json: envelope(
        [{ _id: handlerId, firstName: "Restricted", lastName: "Investigator" }],
        pagination
      )
    })
  );
  await page.route("**/api/v1/support/cases/*/handlers?*", (route) => {
    granted = route.request().postDataJSON();
    return route.fulfill({ json: envelope({ revision: 2 }) });
  });
  await page.goto("/workspace/support?scope=platform");
  await page
    .getByRole("button", { name: "Manage access", exact: true })
    .click();
  await page
    .getByLabel("Reason for updating handler access", { exact: true })
    .fill("Retaining the designated privacy investigator.");
  await page
    .getByRole("button", { name: "Save handler access", exact: true })
    .click();
  await expect(
    page.getByText("Handler access updated.", { exact: true })
  ).toBeVisible();
  expect(granted.handlerIds).toEqual([handlerId]);
});
