/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope
} from "../fixtures/auth.fixture.js";
const courseId = "111111111111111111111111";
const resourceId = "222222222222222222222222";
const suggestedId = "333333333333333333333333";
const courseTitle = "Practical engineering and professional development";
async function learningApi(page, { empty = false } = {}) {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/learning-home")
      return route.fulfill({
        json: envelope({
          summary: {
            total: 1,
            active: 1,
            completed: 0,
            certificates: empty ? 0 : 1
          },
          items: [
            {
              id: resourceId,
              course: { id: courseId, title: courseTitle },
              status: "in_progress",
              progressAvailable: true,
              completionPercentage: 50,
              completedLessons: 1,
              totalLessons: 2,
              lastStudiedAt: "2026-11-25T10:00:00Z",
              resumePath: `/workspace/study/${courseId}`
            }
          ],
          certificates: empty
            ? []
            : [
                {
                  id: resourceId,
                  courseTitle:
                    "Advanced professional engineering principles and practical delivery",
                  number:
                    "ASC-CERT-2026-VERY-LONG-VERIFICATION-REFERENCE-123456789012345678901234567890"
                }
              ],
          discoverable: empty
            ? []
            : [
                {
                  id: suggestedId,
                  title:
                    "Enterprise engineering practice and professional learning programmes"
                }
              ],
          pagination: { page: 1, total: 1, totalPages: 1 }
        })
      });
    if (path === "/calendar/events")
      return route.fulfill({ json: envelope([]) });
    if (path === `/courses/${courseId}`)
      return route.fulfill({
        json: envelope({
          id: courseId,
          title: courseTitle,
          status: "published",
          curriculumEnabled: true
        })
      });
    if (path === `/courses/${courseId}/curriculum`)
      return route.fulfill({
        json: envelope({
          version: 1,
          requiredAssessments: [],
          sections: [
            {
              id: "section",
              title: "Foundations",
              modules: [
                {
                  id: "module",
                  title: "Getting started",
                  lessons: [
                    {
                      id: "first",
                      title: "First lesson",
                      required: true,
                      materials: [resourceId]
                    },
                    {
                      id: "second",
                      title: "Second lesson",
                      required: true,
                      materials: [resourceId]
                    }
                  ]
                }
              ]
            }
          ]
        })
      });
    if (path === `/courses/${courseId}/completion`)
      return route.fulfill({
        json: envelope({
          curriculumVersion: 1,
          completionPercentage: 50,
          totalLessons: 2,
          completedLessons: 1,
          lessons: [{ id: "first", required: true, complete: true }],
          pendingAssessments: [],
          eligible: false
        })
      });
    if (path === `/courses/${courseId}/materials/${resourceId}`)
      return route.fulfill({
        json: envelope({
          id: resourceId,
          title: "Study guide",
          materialType: "pdf",
          status: "active",
          file: { mimeType: "application/pdf" }
        })
      });
    if (path === `/courses/${courseId}/materials/${resourceId}/progress`)
      return route.fulfill({
        json: envelope({ id: resourceId, status: "not_started" })
      });
    return route.fallback();
  });
}
const fit = async (page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
for (const width of [390, 1024, 1440])
  test(`learning highlights have clean panel spacing at ${width}px`, async ({
    page
  }, testInfo) => {
    await learningApi(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/workspace/learning-console");
    const highlights = page.getByRole("complementary", {
      name: "Learning highlights"
    });
    await expect(highlights).toBeVisible();
    await expect(
      highlights.getByRole("heading", {
        name: "Your schedule",
        exact: true
      })
    ).toHaveCount(1);
    await expect(
      highlights.getByRole("heading", {
        name: "Recent certificates",
        exact: true
      })
    ).toBeVisible();
    await expect(
      highlights.getByRole("link", {
        name: "View all certificates",
        exact: true
      })
    ).toHaveAttribute("href", "/workspace/certificates");
    await expect(
      highlights.getByRole("link", { name: "View calendar", exact: true })
    ).toHaveAttribute("href", "/workspace/calendar");
    await expect(
      highlights.getByRole("link", {
        name: "Enterprise engineering practice and professional learning programmes"
      })
    ).toHaveAttribute("href", `/workspace/course-catalogue/${suggestedId}`);
    for (const heading of await highlights.getByRole("heading").all()) {
      const bounds = await heading.boundingBox();
      const panel = await heading
        .locator("xpath=ancestor::section[1]")
        .boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(panel.x);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(
        panel.x + panel.width
      );
    }
    if (width === 1440) {
      const side = await highlights.boundingBox();
      const courses = await page
        .getByRole("heading", { name: "Your courses", exact: true })
        .boundingBox();
      expect(side.x).toBeGreaterThan(courses.x + courses.width);
      await page.evaluate(() => document.documentElement.classList.add("dark"));
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await fit(page);
    await page.screenshot({
      path: testInfo.outputPath(`learning-highlights-${width}.png`),
      fullPage: true,
      animations: "disabled"
    });
  });

test("empty highlights keep useful navigation without empty rows", async ({
  page
}) => {
  await learningApi(page, { empty: true });
  await page.goto("/workspace/learning-console");
  const panel = page.getByRole("complementary", {
    name: "Learning highlights"
  });
  await expect(
    panel.getByText("Your first certificate starts here")
  ).toBeVisible();
  await expect(
    panel.getByText("You are up to date", { exact: true })
  ).toBeVisible();
  await expect(
    panel.getByRole("link", { name: "Browse course catalogue", exact: true })
  ).toHaveAttribute("href", "/workspace/course-catalogue");
});

test("course study keeps a compact workspace sidebar and dedicated lesson navigation", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await learningApi(page);
  await page.goto(`/workspace/study/${courseId}`);
  await expect(
    page.getByRole("heading", { name: courseTitle, exact: true })
  ).toBeVisible();
  const sidebar = page.getByRole("complementary", {
    name: "Workspace sidebar"
  });
  expect((await sidebar.boundingBox()).width).toBe(80);
  await expect(
    page.getByRole("complementary", { name: "Course lessons" })
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Course curriculum" })
  ).toBeVisible();
  await expect(
    sidebar.getByRole("link", { name: "My learning", exact: true })
  ).toHaveAttribute("href", "/workspace/my-learning");
  await page
    .getByRole("button", { name: "Expand sidebar", exact: true })
    .click();
  await expect(sidebar).toHaveCSS("width", "256px");
  await page
    .getByRole("button", { name: "Collapse sidebar", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Second lesson", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Second lesson", exact: true })
  ).toBeVisible();
  await fit(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("course-study-desktop.png"),
    fullPage: true,
    animations: "disabled"
  });
  await sidebar
    .getByRole("link", { name: "Learning overview", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your learning, all in one place" })
  ).toBeVisible();
  await expect(sidebar).toHaveCSS("width", "256px");
});

for (const width of [390, 820])
  test(`course study has separate lesson and workspace drawers at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await learningApi(page);
    await page.goto(`/workspace/study/${courseId}`);
    await expect(
      page.getByRole("heading", { name: courseTitle, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Course curriculum" })
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Course contents", exact: true })
      .click();
    const contents = page.getByRole("dialog", {
      name: "Course contents",
      exact: true
    });
    await expect(contents).toBeVisible();
    await expect(
      contents.getByRole("navigation", { name: "Course curriculum" })
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`course-contents-${width}.png`),
      fullPage: false,
      animations: "disabled"
    });
    await contents
      .getByRole("button", { name: "Second lesson", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    await expect(contents).not.toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Second lesson", exact: true })
    ).toBeVisible();
    await expect(page).toHaveURL(/lesson=second/);
    await page
      .getByRole("button", { name: "Open workspace navigation", exact: true })
      .click();
    await expect(
      page.getByRole("link", { name: "Learning overview", exact: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await fit(page);
  });
