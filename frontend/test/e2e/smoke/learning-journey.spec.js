/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  secondOrganizationId,
  userId
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111",
  materialId = "222222222222222222222222";
const course = {
  _id: courseId,
  id: courseId,
  title: "Advanced workplace training",
  description: "Structured learning",
  status: "draft",
  trainer: userId,
  startDate: "2026-11-01",
  endDate: "2026-12-01",
  curriculumEnabled: true,
  objectives: [],
  learningOutcomes: []
};
const content = () => ({
  revision: 1,
  publishedVersion: 0,
  sections: [
    {
      id: "section",
      title: "Foundations",
      modules: [
        {
          id: "module",
          title: "Module one",
          lessons: [
            {
              id: "lesson-one",
              title: "First lesson",
              description: "Study introduction",
              required: true,
              materials: [materialId]
            },
            {
              id: "lesson-two",
              title: "Second lesson",
              required: false,
              materials: [materialId]
            }
          ]
        }
      ]
    }
  ],
  requiredAssessments: []
});
const material = {
  id: materialId,
  _id: materialId,
  title: "Private study document",
  materialType: "pdf",
  status: "active",
  file: { mimeType: "application/pdf" }
};

async function builderApi(page) {
  await mockWorkspace(page, { role: "trainer" });
  const state = {
    curriculum: content(),
    failSave: false,
    progressRequests: 0,
    writes: 0
  };
  await page.route(`**/api/v1/courses/${courseId}**`, async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    if (request.headers()["x-organization-id"] === secondOrganizationId)
      return route.fulfill({
        status: 404,
        json: {
          success: false,
          message: "Course not found.",
          error: { code: "RESOURCE_NOT_FOUND" }
        }
      });
    let data;
    if (path.endsWith("/curriculum")) {
      if (request.method() === "PUT") {
        state.writes += 1;
        if (state.failSave) {
          state.curriculum.revision += 1;
          state.curriculum.sections[0].title = "Server updated subject";
          return route.fulfill({
            status: 409,
            json: {
              success: false,
              message: "Curriculum changed. Reload before saving.",
              error: { code: "CURRICULUM_CONFLICT" }
            }
          });
        }
        state.curriculum = {
          ...request.postDataJSON().content,
          revision: state.curriculum.revision + 1,
          publishedVersion: state.curriculum.publishedVersion
        };
      }
      data = state.curriculum;
    } else if (path.endsWith("/materials"))
      return route.fulfill({
        json: envelope([material], { page: 1, total: 1, totalPages: 1 })
      });
    else if (path.endsWith("/assessments")) data = [];
    else if (path.endsWith("/progress")) {
      state.progressRequests += 1;
      data = {};
    } else if (path.endsWith("/access"))
      data = {
        material: { id: materialId },
        access: {
          url: "https://media.example.test/learning-resource.pdf",
          expiresAt: new Date(Date.now() + 300000).toISOString()
        }
      };
    else if (path.includes("/materials/")) data = material;
    else data = course;
    return route.fulfill({ json: envelope(data) });
  });
  await page.route("https://media.example.test/**", (route) =>
    route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" })
  );
  return state;
}

test("curriculum navigation protects dirty edits, cancel retains them, and save releases the guard", async ({
  page
}) => {
  await builderApi(page);
  await page.goto(`/workspace/courses/${courseId}/curriculum`);
  const title = page.getByLabel("Subject 1 title");
  await title.fill("Unsaved subject edit");
  await page.getByRole("link", { name: "Course details", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Stay here", exact: true }).click();
  await expect(title).toHaveValue("Unsaved subject edit");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByText("Curriculum revision 2", { exact: true })
  ).toBeVisible();
  await page.getByRole("link", { name: "Course details", exact: true }).click();
  await expect(page).toHaveURL(`/workspace/courses/${courseId}`);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("stale save preserves edits and reloading the server draft requires deliberate discard", async ({
  page
}) => {
  const state = await builderApi(page);
  state.failSave = true;
  await page.goto(`/workspace/courses/${courseId}/curriculum`);
  await page.getByLabel("Subject 1 title").fill("Local subject edit");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Your local curriculum edits" })
  ).toBeVisible();
  await expect(page.getByLabel("Subject 1 title")).toHaveValue(
    "Local subject edit"
  );
  await page.getByRole("button", { name: "Reload server draft" }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByLabel("Subject 1 title")).toHaveValue(
    "Local subject edit"
  );
  await page.getByRole("button", { name: "Reload server draft" }).click();
  await page
    .getByRole("button", { name: "Discard curriculum edits and reload" })
    .click();
  await expect(page.getByLabel("Subject 1 title")).toHaveValue(
    "Server updated subject"
  );
});

test("draft preview uses the edited hierarchy and authorized resources without publishing or learner progress", async ({
  page
}) => {
  const state = await builderApi(page);
  await page.goto(`/workspace/courses/${courseId}/curriculum`);
  await page.getByLabel("Subject 1 title").fill("Preview unsaved subject");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("region", { name: "Draft learner preview" });
  await expect(preview).toContainText("Preview unsaved subject");
  await page
    .getByRole("button", { name: "Preview resource", exact: true })
    .click();
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    "https://media.example.test/learning-resource.pdf"
  );
  expect(state.progressRequests).toBe(0);
  expect(state.writes).toBe(0);
  await page.getByRole("button", { name: "Return to editor" }).click();
  await expect(page.getByLabel("Subject 1 title")).toHaveValue(
    "Preview unsaved subject"
  );
});

test("removal confirmation and organization switching retain drafts when canceled", async ({
  page
}) => {
  await builderApi(page);
  await page.goto(`/workspace/courses/${courseId}/curriculum`);
  await page
    .getByRole("button", { name: "Remove lesson 1", exact: true })
    .click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit First lesson", exact: true })
  ).toBeVisible();
  await page.getByLabel("Subject 1 title").fill("Switch-protected draft");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByLabel("Current organization", { exact: true })
    .selectOption(secondOrganizationId);
  await expect(
    page.getByLabel("Current organization", { exact: true })
  ).toHaveValue(organizationId);
  await expect(page.getByLabel("Subject 1 title")).toHaveValue(
    "Switch-protected draft"
  );
});

function homeData(org = organizationId) {
  return {
    summary: { total: 1, active: 1, completed: 0, certificates: 1 },
    items: [
      {
        id: "enrollment",
        course: {
          id: courseId,
          title:
            org === organizationId
              ? "Organization A learning"
              : "Organization B learning"
        },
        status: "in_progress",
        progressAvailable: true,
        lastStudiedAt: "2026-11-16T10:00:00Z",
        completionPercentage: 50,
        completedLessons: 1,
        totalLessons: 2,
        resumePath: `/workspace/study/${courseId}?lesson=lesson-two&resource=${materialId}`
      }
    ],
    discoverable: [],
    certificates: [
      {
        _id: "certificate",
        number: "ASC-TEST",
        courseTitle: "Completed learning"
      }
    ],
    pagination: { page: 1, total: 1, totalPages: 1 }
  };
}

test("legacy study resumes an authorized resource outside the current list page", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  const otherId = "333333333333333333333333";
  const opened = [];
  await page.route(`**/api/v1/courses/${courseId}**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    let data;
    if (path.endsWith("/curriculum")) data = null;
    else if (path.endsWith("/completion"))
      data = {
        lessons: [
          { id: materialId, complete: true },
          { id: otherId, complete: false }
        ],
        totalLessons: 2,
        completedLessons: 1,
        completionPercentage: 50,
        pendingAssessments: [],
        certificationEnabled: false,
        resume: { lessonId: otherId, materialId: otherId }
      };
    else if (path.endsWith("/materials"))
      return route.fulfill({
        json: envelope([material], { page: 1, total: 31, totalPages: 2 })
      });
    else if (path.endsWith("/progress")) {
      opened.push(path);
      data = { _id: "444444444444444444444444", status: "in_progress" };
    } else if (path.includes("/materials/"))
      data = {
        ...material,
        id: otherId,
        _id: otherId,
        title: "Saved off-page resource"
      };
    else data = { ...course, status: "published", curriculumEnabled: false };
    return route.fulfill({ json: envelope(data) });
  });
  await page.goto(`/learn/courses/${courseId}`);
  await expect(
    page
      .getByRole("heading", { name: "Saved off-page resource", exact: true })
      .first()
  ).toBeVisible();
  expect(opened.length).toBe(1);
  expect(opened[0]).toContain(otherId);
});

test("a delayed learning-page module shows a loading state and then the actual console", async ({
  page
}) => {
  await homeApi(page);
  let release, started;
  const loading = new Promise((resolve) => {
    started = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    /\/LearningConsolePage(?:\.jsx|-[^/]+\.js)(?:\?.*)?$/,
    async (route) => {
      started();
      await gate;
      await route.continue();
    }
  );
  await page.goto("/learn", { waitUntil: "domcontentloaded" });
  await loading;
  try {
    await expect(page.getByRole("status", { name: /Loading/ })).toBeVisible();
  } finally {
    release();
  }
  await expect(
    page.getByRole("heading", { name: "Your learning, all in one place" })
  ).toBeVisible();
});

test("a failed learning-page module offers reload recovery without an internal stack", async ({
  page
}) => {
  await homeApi(page);
  let fail = true;
  await page.route(
    /\/LearningConsolePage(?:\.jsx|-[^/]+\.js)(?:\?.*)?$/,
    (route) => (fail ? route.abort() : route.continue())
  );
  await page.goto("/learn");
  await expect(
    page.getByRole("heading", { name: "This page could not be loaded" })
  ).toBeVisible();
  await expect(page.getByText("Unexpected Application Error!")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Reload page", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your learning, all in one place" })
  ).toBeVisible();
});

test("a learner can preview published titles, enroll, and follow the study action", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  let enrolled = false;
  await page.route(`**/api/v1/courses/${courseId}/preview`, (route) =>
    route.fulfill({
      json: envelope({
        id: courseId,
        title: course.title,
        description: course.description,
        objectives: ["Understand foundations"],
        learningOutcomes: [],
        enrollmentStatus: enrolled ? "enrolled" : null,
        sections: [
          {
            title: "Published subject",
            modules: [
              {
                title: "Published module",
                lessons: [{ title: "Published lesson", required: true }]
              }
            ]
          }
        ]
      })
    })
  );
  await page.route(`**/api/v1/courses/${courseId}/enrollments`, (route) => {
    enrolled = true;
    return route.fulfill({
      status: 201,
      json: envelope({
        _id: "555555555555555555555555",
        course: courseId,
        status: "enrolled"
      })
    });
  });
  await page.goto(`/learn/discover/${courseId}`);
  await expect(
    page.getByText("Published lesson", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Enroll in course", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Open course study", exact: true })
  ).toHaveAttribute("href", `/workspace/study/${courseId}`);
});
async function homeApi(page) {
  await mockWorkspace(page, { role: "trainee" });
  const calls = [];
  await page.route("**/api/v1/learning-home?**", (route) => {
    const org = route.request().headers()["x-organization-id"];
    calls.push(org);
    return route.fulfill({ json: envelope(homeData(org)) });
  });
  return calls;
}
for (const width of [390, 1024, 1440])
  test(`learning home shows bounded progress and recent training at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 950 });
    const calls = await homeApi(page);
    await page.goto("/learn");
    await expect(
      page.getByRole("heading", { name: "Your learning, all in one place" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Resume learning", exact: true }).first()
    ).toHaveAttribute(
      "href",
      `/workspace/study/${courseId}?lesson=lesson-two&resource=${materialId}`
    );
    await expect(page.getByRole("progressbar").first()).toHaveAttribute(
      "aria-valuenow",
      "50"
    );
    expect(calls).toEqual([organizationId]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    if (width === 1440)
      await page.screenshot({
        path: testInfo.outputPath("learning-home-1440.png"),
        fullPage: true
      });
  });
test("learning home switches organization without leaving old cards visible", async ({
  page
}) => {
  await homeApi(page);
  await page.goto("/learn");
  await expect(
    page.getByRole("heading", { name: "Organization A learning" }).first()
  ).toBeVisible();
  await page
    .getByLabel("Current organization", { exact: true })
    .selectOption(secondOrganizationId);
  await expect(
    page.getByRole("heading", { name: "Organization B learning" }).first()
  ).toBeVisible();
  await expect(
    page.getByText("Organization A learning", { exact: true })
  ).toHaveCount(0);
});
test("learning home recovers from a failed request and retains the legacy course redirect", async ({
  page
}) => {
  await homeApi(page);
  let failures = true;
  await page.route("**/api/v1/learning-home?**", (route) =>
    failures
      ? route.fulfill({
          status: 503,
          json: {
            success: false,
            message: "Learning is temporarily unavailable.",
            error: { code: "SERVICE_UNAVAILABLE" }
          }
        })
      : route.fulfill({ json: envelope(homeData()) })
  );
  await page.goto("/learn");
  await expect(page.getByRole("alert")).toContainText(
    "temporarily unavailable"
  );
  failures = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Resume learning", exact: true }).first()
  ).toBeVisible();
  await page.goto(`/workspace/learning-console?courseId=${courseId}`);
  await expect(page).toHaveURL(`/workspace/study/${courseId}`);
});
