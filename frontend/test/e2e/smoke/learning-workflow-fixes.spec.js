/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";
import { createReaderPdf } from "../fixtures/pdf.fixture.js";
const courseId = "111111111111111111111111",
  materialId = "222222222222222222222222",
  attemptId = "333333333333333333333333";
const date = "2026-11-24T00:00:00Z";
const course = {
  id: courseId,
  _id: courseId,
  title: "Learning design",
  description: "Professional training",
  status: "published",
  trainer: userId,
  startDate: "2026-11-01",
  endDate: "2026-12-01"
};
const material = {
  id: materialId,
  title: "Study guide",
  status: "active",
  materialType: "pdf",
  file: { originalName: "guide.pdf", mimeType: "application/pdf", size: 100 }
};
const pagination = { page: 1, limit: 20, total: 1, totalPages: 1 };
const fit = async (page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);

for (const width of [390, 1440]) {
  test(`curriculum edits stay accessible and save at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await mockWorkspace(page, { role: "trainer" });
    let draft = {
      revision: 1,
      publishedVersion: 1,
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
                  id: "lesson",
                  title: "First lesson",
                  description: "Practice this skill",
                  required: true,
                  materials: [materialId]
                }
              ]
            }
          ]
        }
      ]
    };
    let writes = 0;
    await page.route(`**/api/v1/courses/${courseId}`, (route) =>
      route.fulfill({ json: envelope(course) })
    );
    await page.route(`**/api/v1/courses/${courseId}/curriculum`, (route) => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        draft = { ...draft, ...body.content, revision: draft.revision + 1 };
        writes++;
      }
      return route.fulfill({ json: envelope(draft) });
    });
    await page.route("**/api/v1/courses/*/materials?*", (route) =>
      route.fulfill({ json: envelope([material], pagination) })
    );
    await page.route("**/api/v1/assessments?*", (route) =>
      route.fulfill({
        json: envelope([], { ...pagination, total: 0, totalPages: 0 })
      })
    );
    await page.goto(`/workspace/courses/${courseId}/curriculum`);
    await page
      .getByRole("button", { name: "Edit First lesson", exact: true })
      .click();
    if (width < 1280) await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel(/^Lesson title/).fill("Improved lesson");
    if (width < 1280) {
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Save draft", exact: true })
        .click();
      await expect(
        page
          .getByRole("dialog")
          .getByRole("button", { name: "Done editing", exact: true })
      ).toBeEnabled();
      await page.screenshot({
        path: testInfo.outputPath("lesson-editor-drawer.png")
      });
      await page
        .getByRole("button", { name: "Done editing", exact: true })
        .click();
    } else {
      await page
        .getByRole("button", { name: "Save draft", exact: true })
        .click();
    }
    await expect.poll(() => writes).toBe(1);
    expect(draft.sections[0].modules[0].lessons[0].title).toBe(
      "Improved lesson"
    );
    await fit(page);
    await page.screenshot({
      path: testInfo.outputPath("curriculum-editor.png"),
      fullPage: true
    });
  });
}

test("course material opens the existing private document viewer with scoped access", async ({
  page
}) => {
  const pdfBytes = await createReaderPdf([
    "Study guide private reader content"
  ]);
  await mockWorkspace(page);
  await page.route("**/api/v1/courses?*", (route) =>
    route.fulfill({ json: envelope([course], pagination) })
  );
  await page.route("**/api/v1/courses/*/materials?*", (route) =>
    route.fulfill({ json: envelope([material], pagination) })
  );
  let scope;
  await page.route(
    `**/api/v1/courses/${courseId}/materials/${materialId}/access`,
    (route) => {
      scope = route.request().headers()["x-organization-id"];
      return route.fulfill({
        json: envelope({
          material: {
            id: materialId,
            title: material.title,
            mimeType: "application/pdf",
            size: 100
          },
          access: {
            url: "https://media.example.test/guide.pdf",
            expiresAt: new Date(Date.now() + 300000).toISOString()
          }
        })
      });
    }
  );
  await page.route("https://media.example.test/guide.pdf", (route) =>
    route.fulfill({
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: pdfBytes
    })
  );
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  const materialRow = page.getByRole("row").filter({ hasText: material.title });
  await materialRow
    .getByRole("button", { name: `Actions for ${material.title}` })
    .click();
  await page
    .getByRole("menuitem", { name: "View document", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/documents/${materialId}\\?courseId=${courseId}`)
  );
  await expect(
    page.getByRole("heading", { name: "Study guide", exact: true })
  ).toBeVisible();
  await expect(page.getByLabel("Page number")).toBeEnabled();
  await expect(page.locator(".pdfViewer .textLayer")).toContainText(
    "Study guide private reader content"
  );
  expect(scope).toBe(organizationId);
});

test("organization applications accept documents before submit and retry confirmation without re-uploading", async ({
  page
}) => {
  await mockWorkspace(page);
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({ json: envelope({ memberships: [] }) })
  );
  let applications = 0,
    uploads = 0,
    confirmations = 0,
    documents = [];
  const logoIntentId = "444444444444444444444444";
  const logoPublicId = "550e8400-e29b-41d4-a716-446655440000";
  await page.route("**/api/v1/organizations/applications", (route) => {
    applications++;
    return route.fulfill({
      json: envelope({
        organization: {
          id: courseId,
          name: "Test Organization",
          slug: "test-organization",
          logo: {
            url: "https://res.cloudinary.com/test-only/image/upload/logo.png",
            originalName: "logo.png",
            mimeType: "image/png",
            size: 16,
            uploadedAt: date
          },
          status: "pending",
          createdAt: date
        },
        membership: { id: attemptId, role: "admin", status: "pending" }
      })
    });
  });
  await page.route(
    "**/api/v1/organizations/applications/logo/upload/initiate",
    (route) =>
      route.fulfill({
        json: envelope({
          intentId: logoIntentId,
          cloudName: "test-only",
          apiKey: "test",
          signature: "test",
          timestamp: 1000,
          publicId: logoPublicId,
          resourceType: "image",
          assetFolder: "test-only",
          deliveryType: "upload",
          maxFileSize: 5_000_000
        })
      })
  );
  await page.route(
    "**/api/v1/organizations/applications/logo/upload/confirm",
    (route) =>
      route.fulfill({
        json: envelope({
          intentId: logoIntentId,
          publicId: logoPublicId,
          resourceType: "image",
          originalName: "logo.png",
          mimeType: "image/png",
          size: 16
        })
      })
  );
  const base = `**/api/v1/organizations/applications/${courseId}/documents`;
  await page.route(base, (route) =>
    route.fulfill({ json: envelope(documents) })
  );
  await page.route(`${base}/${materialId}`, (route) => {
    if (route.request().method() === "DELETE") {
      documents = [];
      return route.fulfill({
        json: envelope({ id: materialId, cleanupPending: false })
      });
    }
    return route.continue();
  });
  await page.route(`${base}/upload/initiate`, (route) =>
    route.fulfill({
      json: envelope({
        cloudName: "test-only",
        apiKey: "test",
        signature: "test",
        timestamp: 1000,
        publicId: "organization.pdf",
        resourceType: "raw",
        assetFolder: "test-only",
        deliveryType: "authenticated",
        maxFileSize: 20000000
      })
    })
  );
  await page.route("https://api.cloudinary.com/**", (route) => {
    uploads++;
    if (route.request().url().includes("/image/upload")) {
      return route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        json: {
          public_id: logoPublicId,
          resource_type: "image"
        }
      });
    }
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: { public_id: "organization.pdf", resource_type: "raw" }
    });
  });
  await page.route(`${base}/upload/confirm`, (route) => {
    confirmations++;
    if (confirmations === 1)
      return route.fulfill({
        status: 503,
        json: { success: false, message: "Confirmation interrupted" }
      });
    documents = [{ id: materialId, title: "registration.pdf" }];
    return route.fulfill({ json: envelope(documents[0]) });
  });
  await page.goto("/workspace/organization-application");
  await page.getByLabel(/^Organization name/).fill("Test Organization");
  await page.getByLabel(/^Workspace address/).fill("test-organization");
  await page.getByLabel(/^Organization logo/).setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from("test logo")
  });
  await expect(
    page.getByText("Logo uploaded and ready", { exact: true })
  ).toBeVisible();
  await page.getByLabel("Select organization documents").setInputFiles({
    name: "discarded.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 discarded")
  });
  await page.getByRole("button", { name: "Remove discarded.pdf" }).click();
  await expect(page.getByText("discarded.pdf", { exact: true })).toHaveCount(0);
  await page.getByLabel("Select organization documents").setInputFiles({
    name: "registration.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test")
  });
  expect(applications).toBe(0);
  expect(uploads).toBe(1);
  await page
    .getByRole("button", { name: "Submit organization application" })
    .click();
  await page.getByRole("button", { name: "Retry upload", exact: true }).click();
  await expect(page.getByText("Uploaded", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("registration.pdf", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View document", exact: true })
  ).toHaveAttribute(
    "href",
    `/workspace/documents/${materialId}?applicationId=${courseId}`
  );
  expect(applications).toBe(1);
  expect(uploads).toBe(2);
  expect(confirmations).toBe(2);
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({
      json: envelope({
        memberships: [
          {
            id: attemptId,
            role: "admin",
            status: "pending",
            joinedAt: null,
            requestedAt: date,
            rejectionReason: null,
            endedAt: null,
            endedBy: null,
            endReason: null,
            organization: {
              id: courseId,
              name: "Test Organization",
              slug: "test-organization",
              description: null,
              logo: null,
              status: "pending"
            }
          }
        ]
      })
    })
  );
  await page.route(
    `**/api/v1/organizations/applications/${courseId}`,
    (route) =>
      route.fulfill({
        json: envelope({
          organization: {
            id: courseId,
            name: "Test Organization",
            slug: "test-organization",
            logo: {
              url: "https://res.cloudinary.com/test-only/image/upload/logo.png",
              originalName: "logo.png",
              mimeType: "image/png",
              size: 16,
              uploadedAt: date
            },
            status: "pending",
            createdAt: date,
            reviewHistory: []
          },
          membership: {
            id: attemptId,
            role: "admin",
            status: "pending",
            rejectionReason: null,
            requestedAt: date
          }
        })
      })
  );
  await page.goto("/workspace/memberships");
  await page
    .getByRole("link", { name: "View application and documents" })
    .click();
  await expect(page).toHaveURL(new RegExp(`applicationId=${courseId}`));
  await expect(
    page.getByRole("link", { name: "View document", exact: true })
  ).toBeVisible();
  expect(applications).toBe(1);
  await page.goto(
    `/workspace/organization-application?applicationId=${courseId}`
  );
  await expect(
    page.getByRole("link", { name: "View document", exact: true }).first()
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  const removeDialog = page.getByRole("alertdialog", {
    name: "Remove this application document?"
  });
  await removeDialog
    .getByRole("button", { name: "Remove document", exact: true })
    .click();
  await expect(page.getByText("registration.pdf", { exact: true })).toHaveCount(
    0
  );
});

test("evaluated attempt details display server-authorized answer feedback", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  const attempt = {
    id: attemptId,
    attemptNumber: 1,
    assessmentVersion: 1,
    status: "evaluated",
    totalMarks: 2,
    score: 0,
    percentage: 0,
    assessment: { id: courseId, title: "Practice quiz" },
    answers: [{ questionId: "q1", selectedOptionId: "b" }],
    assessmentSnapshot: {
      title: "Practice quiz",
      totalMarks: 2,
      passingPercentage: 50,
      durationMinutes: 10,
      questions: [
        {
          questionId: "q1",
          questionText: "Pick the first option",
          options: [
            { optionId: "a", text: "First answer" },
            { optionId: "b", text: "Second answer" }
          ],
          marks: 2
        }
      ]
    },
    review: {
      available: true,
      questions: [
        {
          questionId: "q1",
          correctOptionId: "a",
          correctOptionText: "First answer",
          selectedOptionId: "b",
          isCorrect: false,
          marksAwarded: 0,
          maxMarks: 2,
          explanation: "The first choice matches the question."
        }
      ]
    }
  };
  await page.route("**/api/v1/assessment-attempts?*", (route) =>
    route.fulfill({ json: envelope([attempt], pagination) })
  );
  await page.route(`**/api/v1/assessment-attempts/${attemptId}`, (route) =>
    route.fulfill({ json: envelope(attempt) })
  );
  await page.goto("/workspace/assessment-attempts");
  await page.getByRole("button", { name: "List view", exact: true }).click();
  const attemptRow = page.getByRole("row").filter({ hasText: "Practice quiz" });
  await attemptRow.getByRole("button", { name: /Actions for/ }).click();
  await page
    .getByRole("menuitem", { name: "View details", exact: true })
    .click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("First answer", { exact: true })).toBeVisible();
  await expect(panel.getByText("Second answer", { exact: true })).toBeVisible();
  await expect(panel.getByText("Incorrect", { exact: true })).toBeVisible();
  await expect(
    panel.getByText("The first choice matches the question.")
  ).toBeVisible();
});
