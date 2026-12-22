/* global document */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";
const courseId = "111111111111111111111111";
const otherId = "222222222222222222222222";
const course = { id: courseId, title: "Engineering practice" };
const pagination = { page: 1, total: 1, totalPages: 1, limit: 100 };

for (const role of ["trainer", "admin"])
  test(`${role} progress uses all scoped course pages and activity records only`, async ({
    page
  }, testInfo) => {
    await mockWorkspace(page, { role });
    const pages = [];
    const learnerRequests = [];
    await page.route("**/api/v1/**", async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.replace("/api/v1", "");
      if (path === "/courses") {
        // Trainer navigation badges request limit=1 to read the server total.
        // Keep that independent count separate from this paginated course list.
        if (url.searchParams.get("limit") === "1") return route.fallback();
        expect(route.request().headers()["x-organization-id"]).toBe(
          organizationId
        );
        const current = Number(url.searchParams.get("page"));
        pages.push(current);
        return route.fulfill({
          json: envelope(
            current === 1
              ? [{ id: otherId, title: "Other training" }]
              : [course],
            { ...pagination, page: current, totalPages: 2, total: 2 }
          )
        });
      }
      if (
        path.endsWith("/completion") ||
        path.endsWith("/learning-progress/summary")
      )
        learnerRequests.push(path);
      if (path === `/courses/${courseId}/learning-progress`)
        return route.fulfill({
          json: envelope(
            [
              {
                id: otherId,
                trainee: { id: userId, firstName: "Sarah", lastName: "Vance" },
                material: {
                  id: otherId,
                  title: "Engineering guide",
                  materialType: "pdf"
                },
                status: "completed",
                completedAt: "2026-11-25T10:00:00Z"
              }
            ],
            pagination
          )
        });
      return route.fallback();
    });
    await page.goto(`/workspace/learning-progress?courseId=${courseId}`);
    await expect(
      page.getByRole("combobox", { name: "Progress course" })
    ).toHaveValue(courseId);
    await expect(
      page.getByRole("heading", {
        name: "Learning activity records",
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "View course", exact: true })
    ).toHaveAttribute("href", `/workspace/courses/${courseId}`);
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: "Actions for Engineering guide",
        exact: true
      })
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Actions for Engineering guide",
        exact: true
      })
      .click();
    await page
      .getByRole("menuitem", { name: "View activity", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Learning activity details"
    });
    await expect(dialog).toBeVisible();
    if (role === "admin")
      await expect(
        dialog.getByRole("link", { name: "Sarah Vance" })
      ).toHaveAttribute("href", `/workspace/members/${userId}`);
    else {
      await expect(
        dialog.getByText("Sarah Vance", { exact: true })
      ).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Sarah Vance" })
      ).toHaveCount(0);
    }
    expect(pages).toEqual([1, 2]);
    expect(learnerRequests).toEqual([]);
    if (role === "trainer")
      await page.screenshot({
        path: testInfo.outputPath("trainer-progress-desktop.png"),
        fullPage: true,
        animations: "disabled"
      });
  });

test("unavailable learner course links cannot silently show another course", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  let completions = 0;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/enrollments")
      return route.fulfill({
        json: envelope(
          [{ id: otherId, course, status: "enrolled" }],
          pagination
        )
      });
    if (path.endsWith("/completion")) completions++;
    return route.fallback();
  });
  await page.goto(`/workspace/learning-progress?courseId=${otherId}`);
  await expect(
    page.getByText(
      "The requested course is not available in this organisation. Choose a course above."
    )
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Progress course" })
  ).toHaveValue("");
  await expect(page.getByRole("tabpanel")).toHaveCount(0);
  expect(completions).toBe(0);
});

test("learner workspace opens the overview with one learning navigation and legacy-course progress is explicit", async ({
  page
}, testInfo) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/learning-home")
      return route.fulfill({
        json: envelope({
          summary: { total: 0, active: 0, completed: 0, certificates: 0 },
          items: [],
          certificates: [],
          discoverable: [],
          pagination: { page: 1, total: 0, totalPages: 0 }
        })
      });
    if (path === "/enrollments")
      return route.fulfill({
        json: envelope(
          [{ id: otherId, course, status: "in_progress" }],
          pagination
        )
      });
    if (path === `/courses/${courseId}/completion`)
      return route.fulfill({
        json: envelope({
          curriculumVersion: null,
          totalLessons: 1,
          completedLessons: 1,
          completionPercentage: 100,
          eligible: false,
          lessons: [{ required: true, complete: true }],
          pendingAssessments: []
        })
      });
    return route.fallback();
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/workspace");
  await expect(page).toHaveURL("/workspace/learning-console");
  await expect(
    page.getByRole("heading", { name: "Your learning, all in one place" })
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Workspace navigation" });
  await expect(
    nav.getByRole("link", { name: "Learning overview", exact: true })
  ).toHaveCount(1);
  await expect(
    nav.getByRole("link", { name: "Calendar", exact: true })
  ).toHaveCount(1);
  await expect(
    nav.getByRole("link", { name: "Learning resources", exact: true })
  ).toHaveAttribute("href", "/workspace/course-materials");
  await expect(nav.getByRole("button", { name: "Course studio" })).toHaveCount(
    0
  );
  await page.goto(`/workspace/learning-progress?courseId=${courseId}`);
  await expect(page.getByText("Resource-based course progress")).toBeVisible();
  await expect(
    page.getByText(
      "This course does not yet have a published curriculum. Lesson progress is based on its active learning resources."
    )
  ).toBeVisible();
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.screenshot({
    path: testInfo.outputPath("learning-progress-desktop-dark.png"),
    fullPage: true,
    animations: "disabled"
  });
});
