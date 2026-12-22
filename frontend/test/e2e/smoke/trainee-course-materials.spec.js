/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111";
const documentId = "222222222222222222222222";
const videoId = "333333333333333333333333";
const course = { id: courseId, title: "Practical engineering" };
const materials = [
  {
    id: documentId,
    title: "Study guide",
    materialType: "pdf",
    status: "active",
    description: "Read the examples before your lesson.",
    file: {
      originalName: "study-guide.pdf",
      mimeType: "application/pdf",
      size: 2048
    }
  },
  {
    id: videoId,
    title: "Practical demonstration",
    materialType: "video",
    status: "active",
    description: "Watch the trainer demonstrate the workflow.",
    file: {
      originalName: "demonstration.mp4",
      mimeType: "video/mp4",
      size: 1000000
    }
  }
];

async function resourcesApi(page) {
  const state = { mode: "resources", courseRequests: 0, statuses: [] };
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    if (path === "/courses") {
      state.courseRequests++;
      return route.fulfill({ json: envelope([course]) });
    }
    if (path === "/enrollments")
      return route.fulfill({
        json: envelope(
          state.mode === "no-courses"
            ? []
            : [
                { id: documentId, course, status: "in_progress" },
                {
                  id: videoId,
                  course: {
                    id: "444444444444444444444444",
                    title: "Withdrawn course"
                  },
                  status: "withdrawn"
                }
              ]
        )
      });
    if (path === `/courses/${courseId}/materials`) {
      expect(route.request().headers()["x-organization-id"]).toBe(
        organizationId
      );
      state.statuses.push(url.searchParams.get("status"));
      const items = state.mode === "resources" ? materials : [];
      return route.fulfill({
        json: envelope(items, {
          pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 }
        })
      });
    }
    return route.fallback();
  });
  return state;
}

for (const width of [390, 1440]) {
  test(`trainee materials support learning and relevant empty states at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await mockWorkspace(page, { role: "trainee" });
    const api = await resourcesApi(page);
    await page.goto(`/workspace/course-materials?courseId=${courseId}`);
    await page
      .getByRole("button", { name: "Actions for Study guide", exact: true })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "View document", exact: true })
    ).toHaveAttribute(
      "href",
      `/workspace/documents/${documentId}?courseId=${courseId}`
    );
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", {
        name: "Actions for Practical demonstration",
        exact: true
      })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Watch video", exact: true })
    ).toHaveAttribute(
      "href",
      `/workspace/videos/${videoId}?courseId=${courseId}`
    );
    await page.keyboard.press("Escape");
    await expect(
      page.getByText(
        /Read course documents and watch videos shared by your trainer/
      )
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Your learning resources",
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Continue course", exact: true })
    ).toHaveAttribute("href", `/workspace/study/${courseId}`);
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: "My learning", exact: true })
    ).toHaveAttribute("href", "/workspace/my-learning");
    await expect(
      page.getByRole("combobox", { name: "Material status", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Upload resources", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Get access link", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByText(/Upload course documents and videos/)
    ).toHaveCount(0);
    await expect(
      page.getByText("application/pdf", { exact: false })
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("combobox", { name: "Course", exact: true })
        .getByRole("option", { name: "Withdrawn course" })
    ).toHaveCount(0);
    expect(api.courseRequests).toBe(0);
    expect(api.statuses).toEqual(["active"]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: testInfo.outputPath(`trainee-materials-${width}.png`),
      fullPage: true,
      animations: "disabled"
    });
    api.mode = "no-resources";
    await page.reload();
    await expect(
      page.getByText("No learning resources yet", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Continue course", exact: true })
    ).toBeVisible();
    api.mode = "no-courses";
    await page.reload();
    await expect(
      page.getByText("You have no enrolled courses in this organisation yet.", {
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Browse course catalogue", exact: true })
    ).toHaveAttribute("href", "/workspace/course-catalogue");
    await expect(page.getByText("0 resources", { exact: true })).toHaveCount(0);
  });
}

for (const role of ["trainer", "admin"]) {
  test(`${role} materials keep the management workflow`, async ({ page }) => {
    await mockWorkspace(page, { role });
    await resourcesApi(page);
    await page.goto(`/workspace/course-materials?courseId=${courseId}`);
    await expect(
      page.getByText(/Upload course documents and videos, manage their details/)
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Material status", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Upload resources", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Actions for Study guide", exact: true })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Edit material", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Get access", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Archive material", exact: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", {
        name: "Actions for Practical demonstration",
        exact: true
      })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "View video", exact: true })
    ).toBeVisible();
  });
}
