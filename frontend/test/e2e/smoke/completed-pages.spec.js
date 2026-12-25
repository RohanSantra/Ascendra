/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  pagination
} from "../fixtures/auth.fixture.js";

for (const width of [1440, 390]) {
  test(`organization details and appearance settings work at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/workspace/organization-profile");
    await expect(
      page.getByRole("heading", { name: "Apex Global Technologies" })
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Current organization" })
      .selectOption("cccccccccccccccccccccccc");
    await expect(
      page.getByRole("heading", { name: "Northstar Learning" })
    ).toBeVisible();
    await page.goto("/workspace/account-settings?section=appearance");
    await page.locator('[data-theme-option="dark"]').click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    const toast = page
      .locator('[data-sonner-toast][data-type="success"]')
      .filter({
        hasText: "Appearance preference saved."
      });
    await expect(toast).toBeVisible();
    expect(
      await toast.evaluate((element) => {
        const { left, right } = element.getBoundingClientRect();
        return left >= 0 && right <= window.innerWidth;
      })
    ).toBe(true);
    await toast.getByRole("button", { name: "Dismiss notification" }).click();
    await expect(toast).toHaveCount(0);
    await page.reload();
    await expect(page.locator('[data-theme-option="dark"]')).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await page.locator('[data-theme-option="light"]').click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(toast).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  });
}

test("course lifecycle changes use a confirmed backend action", async ({
  page
}) => {
  const course = {
    id: "222222222222222222222222",
    title: "Practical leadership",
    status: "draft"
  };
  let updates = 0;
  await page.route("**/api/v1/courses?*", (route) =>
    route.fulfill({
      json: envelope([course], {
        pagination: { ...pagination, total: 1, totalPages: 1 }
      })
    })
  );
  await page.route(`**/api/v1/courses/${course.id}/status`, async (route) => {
    updates++;
    course.status = route.request().postDataJSON().status;
    await route.fulfill({ json: envelope({ course }) });
  });
  await page.goto("/workspace/courses");
  await page
    .getByRole("button", { name: `Actions for ${course.title}` })
    .click();
  await page.getByRole("menuitem", { name: "Publish course" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "Update course status?"
  });
  await expect(dialog).toBeVisible();
  expect(updates).toBe(0);
  await dialog.getByRole("button", { name: "Update status" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.locator('[data-slot="badge"]').filter({ hasText: /^Published$/ })
  ).toBeVisible();
  expect(updates).toBe(1);
});

test("account session revocation requires explicit confirmation", async ({
  page
}) => {
  let revoked = false;
  await page.route("**/api/v1/auth/logout-all", async (route) => {
    revoked = true;
    await route.fulfill({ json: envelope({ revokedSessions: 3 }) });
  });
  await page.goto("/workspace/account-settings?section=security");
  await page
    .getByRole("button", { name: "Sign out everywhere", exact: true })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: "Sign out all sessions?"
  });
  await expect(dialog).toBeVisible();
  expect(revoked).toBe(false);
  await dialog
    .getByRole("button", { name: "Sign out all sessions", exact: true })
    .click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(revoked).toBe(true);
});

test("approvals switch between independent backend queues", async ({
  page
}) => {
  await page.goto("/workspace/membership-requests");
  await expect(
    page.getByRole("heading", { name: "Your review queue is clear" })
  ).toBeVisible();
  const nav = page.getByRole("navigation", {
    name: "Workspace navigation",
    exact: true
  });
  await nav
    .getByRole("link", { name: "Trainer approvals", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Trainer approvals", exact: true })
  ).toBeVisible();
  await nav
    .getByRole("link", { name: "Evidence verification", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: /Evidence verification/i })
  ).toBeVisible();
});

test("learner hub filters enrollments and clears filters on organization switch", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/enrollments?*", async (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: "111111111111111111111111",
            status: "in_progress",
            course: {
              id: "222222222222222222222222",
              title: "Practical leadership"
            }
          }
        ],
        { pagination: { ...pagination, total: 1, totalPages: 1 } }
      )
    })
  );
  await page.goto("/workspace/my-learning");
  await expect(
    page.getByRole("link", { name: "Practical leadership", exact: true })
  ).toBeVisible();
  await page
    .getByLabel("Filter courses by enrollment status")
    .selectOption("completed");
  await page
    .getByRole("combobox", { name: "Current organization" })
    .selectOption("cccccccccccccccccccccccc");
  await expect(
    page.getByLabel("Filter courses by enrollment status")
  ).toHaveValue("");
});

test("course details retry a failed request", async ({ page }) => {
  let failed = true;
  await page.route("**/api/v1/courses/222222222222222222222222", (route) =>
    failed
      ? route.fulfill({
          status: 503,
          json: { message: "Course temporarily unavailable" }
        })
      : route.fulfill({
          json: envelope({
            id: "222222222222222222222222",
            title: "Practical leadership",
            status: "published",
            description: "Develop effective teams."
          })
        })
  );
  await page.goto("/workspace/courses/222222222222222222222222");
  await expect(page.getByRole("alert")).toContainText(
    "This information is temporarily unavailable"
  );
  failed = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Practical leadership" })
  ).toBeVisible();
});

test("trainee can start, answer and submit an assessment through the new route", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  const id = "333333333333333333333333";
  const attempt = {
    id,
    attemptNumber: 1,
    assessmentVersion: 1,
    totalMarks: 1,
    status: "in_progress",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    answers: [],
    assessmentSnapshot: {
      title: "Leadership evaluation",
      totalMarks: 1,
      passingPercentage: 50,
      durationMinutes: 60,
      questions: [
        {
          questionId: "q1",
          questionText: "Choose the collaborative approach",
          marks: 1,
          options: [
            { optionId: "a", text: "Listen to the team" },
            { optionId: "b", text: "Ignore feedback" }
          ]
        }
      ]
    }
  };
  await page.route(
    "**/assessments/222222222222222222222222/attempts",
    (route) => route.fulfill({ json: envelope(attempt) })
  );
  await page.route(
    new RegExp(`/api/v1/assessment-attempts/${id}(?:/.*)?$`),
    async (route) => {
      if (route.request().url().endsWith("/answers"))
        attempt.answers = route.request().postDataJSON().answers;
      if (route.request().url().endsWith("/submit"))
        Object.assign(attempt, {
          status: "evaluated",
          score: 1,
          percentage: 100
        });
      await route.fulfill({ json: envelope(attempt) });
    }
  );
  await page.goto("/workspace/assessments/222222222222222222222222/take");
  await page
    .getByRole("button", { name: "Start assessment", exact: true })
    .click();
  await page.getByRole("radio", { name: "Listen to the team" }).check();
  await page
    .getByRole("button", { name: "Submit assessment", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Submit assessment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Assessment result" })
  ).toBeVisible();
  await expect(page.getByText("Passed", { exact: true })).toBeVisible();
  expect(attempt.answers).toEqual([
    { questionId: "q1", selectedOptionId: "a" }
  ]);
});
