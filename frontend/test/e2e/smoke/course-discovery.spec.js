/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111";
const course = {
  id: courseId,
  _id: courseId,
  title: "Engineering practice",
  description: "Learn the verified workflow",
  status: "published",
  category: "Engineering",
  trainer: userId,
  startDate: "2026-11-01",
  endDate: "2026-12-01",
  objectives: [],
  learningOutcomes: []
};
async function homeApi(page) {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/api/v1/learning-home?*", (route) =>
    route.fulfill({
      json: envelope({
        summary: { total: 0, active: 0, completed: 0, certificates: 0 },
        items: [],
        discoverable: [],
        certificates: [],
        pagination: { page: 1, total: 0, totalPages: 1 }
      })
    })
  );
}
for (const width of [360, 768, 1440]) {
  test(`learning dashboard shares the workspace shell and fits at ${width}px`, async ({
    page
  }, testInfo) => {
    await homeApi(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/learn");
    await expect(
      page.getByRole("heading", { name: "Your learning, all in one place" })
    ).toBeVisible();
    await expect(
      page.getByRole("banner", { name: "Workspace header" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Open account menu" })
    ).toBeVisible();
    await expect(
      page.getByText("No courses in this view", { exact: true })
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`learning-dashboard-${width}-light.png`),
      fullPage: true
    });
    await page.getByRole("button", { name: /Theme preference/ }).click();
    await page.getByRole("menuitemradio", { name: /Dark/ }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    if (width >= 1024) {
      const sidebar = page.getByRole("complementary", {
        name: "Workspace sidebar"
      });
      await expect(sidebar).toHaveCSS("width", "256px");
      await page.getByRole("button", { name: "Collapse sidebar" }).click();
      await expect(sidebar).toHaveCSS("width", "80px");
      await page.getByRole("button", { name: "Expand sidebar" }).click();
      await expect(sidebar).toHaveCSS("width", "256px");
    } else {
      await page
        .getByRole("button", { name: "Open workspace navigation" })
        .click();
      const drawer = page.getByRole("dialog");
      await expect(
        drawer.getByRole("navigation", { name: "Workspace navigation" })
      ).toBeVisible();
      await drawer
        .getByRole("link", { name: "My learning", exact: true })
        .click();
      await expect(drawer).not.toBeVisible();
      await page.goto("/learn");
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`learning-dashboard-${width}.png`),
      fullPage: true
    });
  });
}
test("discovery sends supported filters and switches a joined course to study", async ({
  page
}) => {
  await homeApi(page);
  let joined = false;
  const queries = [];
  await page.route("**/api/v1/courses?*", (route) => {
    queries.push(new URL(route.request().url()).searchParams);
    return route.fulfill({
      json: envelope(
        [
          {
            ...course,
            enrollmentStatus: joined ? "enrolled" : null,
            enrollmentAvailability: { state: "open", remainingSeats: 2 }
          }
        ],
        { page: 1, total: 1, totalPages: 1 }
      )
    });
  });
  await page.route(`**/api/v1/courses/${courseId}/enrollments`, (route) => {
    expect(route.request().headers()["x-organization-id"]).toBe(organizationId);
    joined = true;
    return route.fulfill({
      status: 201,
      json: envelope({
        _id: "enrollment",
        course: courseId,
        status: "enrolled"
      })
    });
  });
  await page.goto("/learn/discover");
  await page.getByLabel("Search courses by title").fill("Engineering");
  await page.getByLabel("Filter courses by category").fill("Engineering");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Sort courses").selectOption("title:asc");
  await expect
    .poll(() =>
      queries.some(
        (q) =>
          q.get("search") === "Engineering" &&
          q.get("category") === "Engineering" &&
          q.get("sortBy") === "title" &&
          q.get("sortOrder") === "asc"
      )
    )
    .toBe(true);
  await page.getByRole("button", { name: "Enroll in course" }).click();
  await expect(
    page.getByRole("link", { name: "Open course study" })
  ).toHaveAttribute("href", `/workspace/study/${courseId}`);
  await expect(
    page.getByRole("button", { name: "Enroll in course" })
  ).toHaveCount(0);
});
test("closed and full discovery entries cannot enroll; failed joins show current availability", async ({
  page
}) => {
  await homeApi(page);
  let full = false,
    writes = 0;
  await page.route("**/api/v1/courses?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            ...course,
            enrollmentAvailability: {
              state: full ? "full" : "open",
              remainingSeats: full ? 0 : 1
            }
          },
          {
            ...course,
            id: "222222222222222222222222",
            title: "Closed training",
            enrollmentAvailability: { state: "closed", remainingSeats: null }
          }
        ],
        { page: 1, total: 2, totalPages: 1 }
      )
    })
  );
  await page.route(`**/api/v1/courses/${courseId}/enrollments`, (route) => {
    writes += 1;
    full = true;
    return route.fulfill({
      status: 409,
      json: {
        success: false,
        message: "This course has no remaining seats.",
        error: { code: "COURSE_FULL" }
      }
    });
  });
  await page.goto("/learn/discover");
  await expect(
    page.getByRole("button", { name: "Enrollment closed" })
  ).toBeDisabled();
  await page.getByRole("button", { name: "Enroll in course" }).click();
  await expect(
    page.getByRole("button", { name: "Course full" })
  ).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("no remaining seats");
  expect(writes).toBe(1);
});
test("enrollment policy preserves edits after conflicts and saves the current revision after reload", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainer" });
  let policy = {
      capacity: null,
      enrollmentOpen: true,
      occupiedSeats: 2,
      revision: 0,
      state: "open"
    },
    conflict = true;
  const writes = [];
  await page.route(`**/api/v1/courses/${courseId}`, (route) =>
    route.fulfill({ json: envelope(course) })
  );
  await page.route(
    `**/api/v1/courses/${courseId}/enrollment-policy`,
    (route) => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        writes.push(body);
        if (conflict) {
          conflict = false;
          policy = { ...policy, revision: 1, capacity: 20 };
          return route.fulfill({
            status: 409,
            json: {
              success: false,
              message: "Enrollment policy changed. Reload before saving.",
              error: { code: "ENROLLMENT_POLICY_CONFLICT" }
            }
          });
        }
        policy = {
          ...policy,
          capacity: body.capacity,
          enrollmentOpen: body.enrollmentOpen,
          revision: body.expectedRevision + 1
        };
      }
      return route.fulfill({ json: envelope(policy) });
    }
  );
  await page.goto(`/workspace/courses/${courseId}`);
  await page.getByLabel("Course capacity").fill("10");
  await page
    .getByLabel("Reason for changing enrollment policy")
    .fill("Limit this training to ten available seats.");
  await page.getByRole("button", { name: "Save enrollment policy" }).click();
  await expect(page.getByRole("alert")).toContainText("Reload before saving");
  await expect(page.getByLabel("Course capacity")).toHaveValue("10");
  await page.getByRole("button", { name: "Reload policy" }).click();
  await page.getByRole("button", { name: "Discard and reload" }).click();
  await expect(page.getByLabel("Course capacity")).toHaveValue("20");
  await page.getByLabel("Course capacity").fill("12");
  await page
    .getByLabel("Reason for changing enrollment policy")
    .fill("Allow twelve learners for the new session.");
  await page.getByRole("button", { name: "Save enrollment policy" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Enrollment policy saved" })
  ).toBeVisible();
  expect(writes.map((body) => body.expectedRevision)).toEqual([0, 1]);
  expect(writes[1].capacity).toBe(12);
});
