import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111";
const materialOne = "222222222222222222222222";
const materialTwo = "333333333333333333333333";
const course = {
  _id: courseId,
  id: courseId,
  title: "Structured capacity building",
  description: "Professional training",
  status: "published",
  trainer: userId,
  startDate: "2026-11-01",
  endDate: "2026-12-01",
  curriculumEnabled: true
};
const resources = {
  [materialOne]: {
    _id: materialOne,
    id: materialOne,
    title: "First study document",
    materialType: "pdf",
    status: "active",
    file: { mimeType: "application/pdf" }
  },
  [materialTwo]: {
    _id: materialTwo,
    id: materialTwo,
    title: "Second study document",
    materialType: "pdf",
    status: "active",
    file: { mimeType: "application/pdf" }
  }
};

async function learningApi(page) {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/api/v1/courses/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data;
    if (path === `/api/v1/courses/${courseId}`) data = course;
    else if (path.endsWith("/curriculum"))
      data = {
        version: 1,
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
                    id: "lesson-one",
                    title: "First lesson",
                    required: true,
                    materials: [materialOne]
                  },
                  {
                    id: "lesson-two",
                    title: "Second lesson",
                    required: true,
                    materials: [materialTwo]
                  }
                ]
              }
            ]
          }
        ],
        requiredAssessments: []
      };
    else if (path.endsWith("/completion"))
      data = {
        totalLessons: 2,
        completedLessons: 0,
        completionPercentage: 0,
        lessons: [],
        pendingAssessments: [],
        eligible: false,
        certificationEnabled: true
      };
    else {
      const materialId = path.match(/materials\/([a-f0-9]{24})/)?.[1];
      if (!materialId) return route.fallback();
      if (path.endsWith("/access"))
        data = {
          material: { id: materialId },
          access: {
            url: `https://media.example.test/${materialId}.pdf`,
            expiresAt: new Date(Date.now() + 300000).toISOString()
          }
        };
      else if (path.endsWith("/progress"))
        data = {
          _id: "444444444444444444444444",
          material: materialId,
          status:
            route.request().method() === "PATCH"
              ? route.request().postDataJSON().status
              : "not_started",
          playbackRevision: 0
        };
      else data = resources[materialId];
    }
    await route.fulfill({ json: envelope(data) });
  });
  await page.route("https://media.example.test/**", (route) =>
    route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" })
  );
}

test("learner study uses workspace navigation and resets protected viewer when lessons change", async ({
  page
}, testInfo) => {
  await learningApi(page);
  await page.goto(`/learn/courses/${courseId}`);
  await expect(
    page.getByRole("heading", { name: course.title, exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Workspace navigation" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Course catalogue", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Trainer matching", exact: true })
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open resource", exact: true })
    .click();
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    `https://media.example.test/${materialOne}.pdf`
  );
  await page.getByRole("button", { name: "Next lesson", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Second lesson", exact: true })
  ).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Open resource", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open resource", exact: true })
    .click();
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    `https://media.example.test/${materialTwo}.pdf`
  );
  await page.screenshot({
    path: testInfo.outputPath("learning-player-desktop.png"),
    fullPage: true
  });
});

test("course player fits mobile width and curriculum remains keyboard accessible", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await learningApi(page);
  await page.goto(`/learn/courses/${courseId}`);
  await expect(
    page.getByRole("heading", { name: course.title, exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Course contents", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Course contents", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Course curriculum" })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Second lesson", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Second lesson", exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("learning-player-mobile.png"),
    fullPage: true
  });
});

test("platform operations show real account and support surfaces without tenant navigation", async ({
  page
}) => {
  await mockWorkspace(page, { platformAdmin: true });
  await page.route("**/api/v1/platform-admin/users*", (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 20, total: 0, totalPages: 0 })
    })
  );
  await page.route("**/api/v1/account/notifications/unread-count", (route) =>
    route.fulfill({ json: envelope({ unreadCount: 3 }) })
  );
  await page.goto("/workspace/platform-users");
  await expect(
    page.getByRole("heading", { name: "Platform users", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Support inbox", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Courses", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Notifications, 3 unread", exact: true })
  ).toBeVisible();
});

test("support reporter sees the scoped thread and can attach a document", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  const caseId = "555555555555555555555555";
  await page.route("**/api/v1/support/cases**", async (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("scope")).toBe("organization");
    expect(route.request().headers()["x-organization-id"]).toBe(organizationId);
    if (url.pathname.endsWith(`/${caseId}`))
      return route.fulfill({
        json: envelope({
          item: {
            _id: caseId,
            reference: "ASC-TEST",
            subject: "Course document issue",
            description: "The study document does not open correctly.",
            status: "under_review",
            attachmentCount: 0,
            reporter: userId
          },
          canManage: false,
          messages: [],
          attachments: [],
          pagination: { page: 1, total: 0, totalPages: 0 }
        })
      });
    return route.fulfill({
      json: envelope([], { page: 1, total: 0, totalPages: 0 })
    });
  });
  await page.goto(`/workspace/support?scope=organization&caseId=${caseId}`);
  await expect(
    page.getByRole("heading", { name: "Course document issue", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Internal note (handlers only)", { exact: true })
  ).toHaveCount(0);
  await expect(page.getByLabel("Your response", { exact: true })).toBeVisible();
  await expect(page.getByText("Not specified", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Add an attachment PNG, JPEG, or PDF. Maximum 5 MB.",
      exact: true
    })
  ).toBeVisible();
});
