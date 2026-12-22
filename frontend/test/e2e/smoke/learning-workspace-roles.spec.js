/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111";
const course = { id: courseId, title: "Practical engineering" };
const eventId = "222222222222222222222222";

async function calendarApi(page, role) {
  await mockWorkspace(page, { role });
  await page.route("**/api/v1/calendar/events?**", async (route) => {
    const date = new Date();
    date.setHours(10, 0, 0, 0);
    const end = new Date(date.getTime() + 3600000);
    const base = {
      startsAt: date.toISOString(),
      endsAt: end.toISOString(),
      timeZone: "Asia/Kolkata",
      status: "scheduled",
      revision: 1,
      category: "session",
      reminderMinutes: 0,
      audience: "everyone",
      description: "Bring your study guide."
    };
    return route.fulfill({
      json: envelope(
        [
          {
            ...base,
            _id: eventId,
            title: "Course workshop",
            course: { _id: courseId, title: course.title },
            canManage: role !== "trainee"
          },
          {
            ...base,
            _id: "333333333333333333333333",
            title: "Organisation welcome",
            canManage: role === "admin"
          }
        ],
        { page: 1, total: 2, totalPages: 1, limit: 100 }
      )
    });
  });
}

for (const role of ["trainee", "trainer", "admin"])
  test(`calendar capabilities and canonical navigation for ${role}`, async ({
    page
  }, testInfo) => {
    await calendarApi(page, role);
    if (role === "trainee")
      await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(
      role === "trainee"
        ? "/learn/calendar?source=legacy#schedule"
        : "/workspace/calendar"
    );
    await expect(page).toHaveURL(
      role === "trainee"
        ? /\/workspace\/calendar\?source=legacy#schedule$/
        : /\/workspace\/calendar$/
    );
    await expect(
      page.getByRole("button", { name: "Schedule event", exact: true })
    ).toHaveCount(role === "trainee" ? 0 : 1);
    await page.getByRole("button", { name: /Course workshop/ }).click();
    const dialog = page.getByRole("dialog", { name: "Calendar event details" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Edit", exact: true })
    ).toHaveCount(role === "trainee" ? 0 : 1);
    await expect(
      dialog.getByRole("link", { name: "Open course", exact: true })
    ).toHaveAttribute(
      "href",
      `/workspace/${role === "trainee" ? "study" : "courses"}/${courseId}`
    );
    await expect(dialog.locator("input, select, textarea")).toHaveCount(0);
    if (role === "trainee") {
      await page.screenshot({
        path: testInfo.outputPath("learner-calendar-mobile.png"),
        fullPage: true,
        animations: "disabled"
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await page.getByRole("button", { name: /Organisation welcome/ }).click();
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Edit", exact: true })
    ).toHaveCount(role === "admin" ? 1 : 0);
    if (role === "trainer") {
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: /Course workshop/ }).click();
      await dialog.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(
        page.getByRole("dialog", { name: "Edit calendar activity" })
      ).toBeVisible();
    }
  });

for (const role of ["trainee", "trainer", "admin"])
  test(`organisation shortcuts match ${role} work`, async ({ page }) => {
    await mockWorkspace(page, { role });
    await page.goto("/workspace/organization-profile");
    const quick = page
      .getByRole("heading", { name: "Quick access", exact: true })
      .locator("xpath=ancestor::section[1]");
    const label =
      role === "trainee"
        ? "Learning overview"
        : role === "trainer"
          ? "My assignments"
          : "Organization members";
    await expect(
      quick.getByRole("link", { name: new RegExp(label) })
    ).toBeVisible();
    if (role !== "admin") {
      await expect(
        quick.getByRole("link", { name: /My journey/ })
      ).toHaveAttribute("href", "/workspace/journey");
      await expect(
        quick.getByRole("link", { name: /Trainer approvals/ })
      ).toHaveCount(0);
    } else
      await expect(
        quick.getByRole("link", { name: /Organization members/ })
      ).toHaveAttribute("href", "/workspace/members");
  });

test("learning progress separates pinned completion, resources and history on mobile", async ({
  page
}, testInfo) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.setViewportSize({ width: 390, height: 844 });
  let writes = 0;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (route.request().method() !== "GET") {
      if (path !== "/auth/refresh") writes++;
      return route.fallback();
    }
    if (path === "/enrollments")
      return route.fulfill({
        json: envelope([{ id: eventId, course, status: "in_progress" }], {
          page: 1,
          total: 1,
          totalPages: 1,
          limit: 100
        })
      });
    if (path === `/courses/${courseId}/completion`)
      return route.fulfill({
        json: envelope({
          curriculumVersion: 3,
          eligible: false,
          completionPercentage: 50,
          totalLessons: 4,
          completedLessons: 2,
          lessons: [
            { required: true, complete: true },
            { required: true, complete: false },
            { required: false, complete: true },
            { required: false, complete: false }
          ],
          pendingAssessments: ["assessment"]
        })
      });
    if (path === `/courses/${courseId}/learning-progress/summary`)
      return route.fulfill({
        json: envelope({
          completionPercentage: 75,
          totalMaterials: 4,
          completedMaterials: 3,
          inProgressMaterials: 1,
          notStartedMaterials: 0
        })
      });
    if (path === `/courses/${courseId}/learning-progress`)
      return route.fulfill({
        json: envelope(
          [
            {
              id: eventId,
              status: "in_progress",
              material: {
                id: eventId,
                title: "Engineering demonstration",
                materialType: "video"
              },
              lastAccessedAt: "2026-11-25T10:00:00Z",
              watchedSeconds: 125,
              positionSeconds: 42,
              playbackVerified: true
            }
          ],
          { pagination: { page: 1, total: 1, totalPages: 1, limit: 20 } }
        )
      });
    return route.fallback();
  });
  await page.goto(`/workspace/learning-progress?courseId=${courseId}`);
  await expect(
    page.getByRole("progressbar", { name: "Lesson completion" })
  ).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByText("Your curriculum: version 3")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open required assessments" })
  ).toHaveAttribute("href", `/workspace/assessments?courseId=${courseId}`);
  await expect(
    page.getByRole("tabpanel").getByRole("link", { name: "Continue course" })
  ).toHaveAttribute("href", `/workspace/study/${courseId}`);
  await page.screenshot({
    path: testInfo.outputPath("learning-completion-mobile.png"),
    fullPage: true,
    animations: "disabled"
  });
  await page
    .getByRole("tab", { name: "Resource activity", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Resource completion", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "Course material completion" })
  ).toHaveAttribute("aria-valuenow", "75");
  await expect(page).toHaveURL(/tab=resources/);
  await page
    .getByRole("tab", { name: "Activity history", exact: true })
    .click();
  const activityRow = page
    .getByRole("row")
    .filter({ hasText: "Engineering demonstration" });
  await activityRow
    .getByRole("button", { name: "Actions for Engineering demonstration" })
    .click();
  await page
    .getByRole("menuitem", { name: "View activity", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Learning activity details"
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("2m 5s", { exact: true })).toBeVisible();
  await expect(dialog.locator("input, select, textarea")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.keyboard.press("Escape");
  await page.goBack();
  await expect(
    page.getByRole("tab", { name: "Resource activity" })
  ).toHaveAttribute("aria-selected", "true");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Resource completion", exact: true })
  ).toBeVisible();
  expect(writes).toBe(0);
});

test("legacy study links preserve lesson, resource and hash", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.goto(
    `/learn/courses/${courseId}?lesson=intro&resource=guide#lesson`
  );
  await expect(page).toHaveURL(
    `/workspace/study/${courseId}?lesson=intro&resource=guide#lesson`
  );
});
