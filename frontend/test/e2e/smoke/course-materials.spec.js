/* global document, window */
import {
  test,
  expect,
  envelope,
  pagination
} from "../fixtures/auth.fixture.js";

const courseId = "222222222222222222222222";
const longName = `${"Course-document-with-a-long-name".repeat(6)}.docx`;
const material = {
  id: "333333333333333333333333",
  title: "LongMaterialTitle".repeat(12),
  description: "ResourceDescription".repeat(20),
  status: "active",
  materialType: "document",
  file: {
    originalName: longName,
    size: 1024,
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  }
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/courses?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          { id: courseId, title: "Leadership", status: "published" },
          {
            id: "444444444444444444444444",
            title: "Communication",
            status: "published"
          }
        ],
        { pagination: { ...pagination, total: 2, totalPages: 1 } }
      )
    })
  );
  await page.route("**/api/v1/courses/*/materials?*", (route) =>
    route.fulfill({
      json: envelope([material], {
        pagination: { ...pagination, total: 1, totalPages: 1 }
      })
    })
  );
});

for (const width of [390, 768, 1280]) {
  test(`document queue and material details fit at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/workspace/course-materials?courseId=${courseId}`);
    await expect(
      page.getByRole("combobox", { name: "Course", exact: true })
    ).toHaveValue(courseId);
    await page
      .getByRole("button", { name: "Upload materials", exact: true })
      .click();
    await page.locator('input[type="file"]').setInputFiles({
      name: longName,
      mimeType: material.file.mimeType,
      buffer: Buffer.from("document")
    });
    await expect(
      page.getByRole("heading", { name: "Upload queue (1)" })
    ).toBeVisible();
    await expect(
      page.getByLabel("Material title", { exact: true })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("document-queue.png"),
      fullPage: true
    });
    await page
      .getByRole("dialog", { name: "Upload materials", exact: true })
      .getByRole("button", { name: "Close panel" })
      .click();
    const materialRow = page.getByRole("row", { name: /LongMaterialTitle/ });
    await materialRow.getByRole("button", { name: /Actions for/ }).click();
    await page
      .getByRole("menuitem", { name: "Edit material", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Edit material details" })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });
}

async function addDocument(page, name = "Course notes.docx") {
  await page
    .getByRole("button", { name: "Upload materials", exact: true })
    .click();
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: material.file.mimeType,
    buffer: Buffer.from("document")
  });
}

test("registration retry reuses uploaded bytes and stays bound to the original course", async ({
  page
}) => {
  let transfers = 0,
    registrations = 0,
    authorizations = 0;
  await page.route("**/materials/upload/initiate", (route) => {
    authorizations += 1;
    const file = route.request().postDataJSON();
    return route.fulfill({
      json: envelope({
        upload: {
          cloudName: "test",
          apiKey: "test-key",
          timestamp: Math.floor(Date.now() / 1000),
          signature: "test-signature",
          assetFolder: "materials",
          publicId: "materials/retry.docx",
          resourceType: "raw",
          deliveryType: "authenticated",
          maxFileSize: 500 * 1024 * 1024,
          expiresAt: new Date(Date.now() + 900000).toISOString()
        },
        file: { ...file, materialType: "document" }
      })
    });
  });
  await page.route("https://api.cloudinary.com/**", (route) => {
    transfers += 1;
    return route.fulfill({
      json: { public_id: "materials/retry.docx", resource_type: "raw" }
    });
  });
  await page.route("**/materials/upload/confirm", (route) => {
    registrations += 1;
    if (registrations === 1)
      return route.fulfill({
        status: 502,
        json: {
          success: false,
          message: "Provider validation temporarily failed.",
          error: { code: "EXTERNAL_SERVICE_ERROR" }
        }
      });
    expect(route.request().postDataJSON().publicId).toBe(
      "materials/retry.docx"
    );
    return route.fulfill({ status: 201, json: envelope(material) });
  });
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  const selector = page.getByRole("combobox", { name: "Course", exact: true });
  await expect(selector).toHaveValue(courseId);
  await addDocument(page);
  await page.getByRole("button", { name: "Upload queued files" }).click();
  const retry = page.getByRole("button", {
    name: "Retry registration",
    exact: true
  });
  await expect(retry).toBeEnabled();
  await selector.selectOption("444444444444444444444444");
  await expect(retry).toBeDisabled();
  await selector.selectOption(courseId);
  await retry.click();
  await expect(
    page.getByText("Uploaded and confirmed", { exact: true })
  ).toBeVisible();
  expect({ transfers, authorizations, registrations }).toEqual({
    transfers: 1,
    authorizations: 1,
    registrations: 2
  });
});

test("uploads a document and confirms the edited metadata", async ({
  page
}) => {
  let confirmed;
  await page.route("**/materials/upload/initiate", (route) => {
    const file = route.request().postDataJSON();
    return route.fulfill({
      json: envelope({
        upload: {
          cloudName: "test",
          apiKey: "test-key",
          timestamp: Math.floor(Date.now() / 1000),
          signature: "test-signature",
          assetFolder: "materials",
          publicId: "materials/notes.docx",
          resourceType: "raw",
          deliveryType: "authenticated",
          maxFileSize: 500 * 1024 * 1024,
          expiresAt: new Date(Date.now() + 900000).toISOString()
        },
        file: { ...file, materialType: "document" }
      })
    });
  });
  await page.route("https://api.cloudinary.com/**", (route) =>
    route.fulfill({
      json: { public_id: "materials/notes.docx", resource_type: "raw" }
    })
  );
  await page.route("**/materials/upload/confirm", (route) => {
    confirmed = route.request().postDataJSON();
    return route.fulfill({
      json: envelope({ ...material, title: confirmed.title })
    });
  });
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  await expect(
    page.getByRole("combobox", { name: "Course", exact: true })
  ).toHaveValue(courseId);
  await addDocument(page);
  await page
    .getByLabel("Material title", { exact: true })
    .fill("Team handbook");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Read before class");
  await page.getByLabel("Display order", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Upload queued files" }).click();
  await expect(
    page.getByText("Uploaded and confirmed", { exact: true })
  ).toBeVisible();
  expect(confirmed).toMatchObject({
    title: "Team handbook",
    description: "Read before class",
    displayOrder: 3,
    originalName: "Course notes.docx"
  });
  await page.getByRole("button", { name: "Clear finished" }).click();
  await expect(
    page.getByRole("heading", { name: "Upload queue (1)" })
  ).toBeHidden();
});

test("queued files keep their course and do not lock the selector", async ({
  page
}) => {
  const otherCourseId = "444444444444444444444444";
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  const courseSelect = page.getByRole("combobox", {
    name: "Course",
    exact: true
  });
  await expect(courseSelect).toHaveValue(courseId);
  await addDocument(page);
  await courseSelect.selectOption(otherCourseId);
  await expect(
    page.getByRole("button", { name: "Upload queued files" })
  ).toBeDisabled();
  await expect(
    page.getByText(/Some queued files belong to a different/)
  ).toBeVisible();
  await courseSelect.selectOption(courseId);
  await expect(
    page.getByRole("button", { name: "Upload queued files" })
  ).toBeEnabled();
});

test("a failed upload can be retried without locking the course selector", async ({
  page
}) => {
  await page.route("**/materials/upload/initiate", (route) =>
    route.fulfill({
      status: 400,
      json: { message: "Unable to authorize upload" }
    })
  );
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  const courseSelect = page.getByRole("combobox", {
    name: "Course",
    exact: true
  });
  await expect(courseSelect).toHaveValue(courseId);
  await addDocument(page);
  await page.getByRole("button", { name: "Upload queued files" }).click();
  await expect(
    page.getByRole("button", { name: "Retry", exact: true })
  ).toBeVisible();
  await expect(courseSelect).toBeEnabled();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Upload queued files" })
  ).toBeEnabled();
});

test("material pagination requests later pages and resets after course changes", async ({
  page
}) => {
  await page.route("**/api/v1/courses/*/materials?*", (route) => {
    const currentPage = Number(
      new URL(route.request().url()).searchParams.get("page")
    );
    return route.fulfill({
      json: envelope(
        [{ ...material, title: `Resource on page ${currentPage}` }],
        {
          pagination: { page: currentPage, total: 21, totalPages: 2, limit: 20 }
        }
      )
    });
  });
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  await expect(
    page.getByText("Resource on page 1", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByText("Resource on page 2", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Course", exact: true })
    .selectOption("444444444444444444444444");
  await expect(
    page.getByText("Resource on page 1", { exact: true })
  ).toBeVisible();
});

test("switching organizations stops the upload batch before waiting files start", async ({
  page
}) => {
  let initiated = 0;
  let cloudUploads = 0;
  let release;
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/materials/upload/initiate", async (route) => {
    initiated++;
    const file = route.request().postDataJSON();
    await barrier;
    await route.fulfill({
      json: envelope({
        upload: {
          cloudName: "test",
          apiKey: "test-key",
          timestamp: Math.floor(Date.now() / 1000),
          signature: "test-signature",
          assetFolder: "materials",
          publicId: `materials/${file.originalName}`,
          resourceType: "raw",
          deliveryType: "authenticated",
          maxFileSize: 500 * 1024 * 1024,
          expiresAt: new Date(Date.now() + 900000).toISOString()
        },
        file: { ...file, materialType: "document" }
      })
    });
  });
  await page.route("https://api.cloudinary.com/**", (route) => {
    cloudUploads++;
    return route.abort();
  });
  await page.goto(`/workspace/course-materials?courseId=${courseId}`);
  await expect(
    page.getByRole("combobox", { name: "Course", exact: true })
  ).toHaveValue(courseId);
  await page
    .getByRole("button", { name: "Upload materials", exact: true })
    .click();
  await page.locator('input[type="file"]').setInputFiles(
    ["One.docx", "Two.docx", "Three.docx"].map((name) => ({
      name,
      mimeType: material.file.mimeType,
      buffer: Buffer.from("document")
    }))
  );
  await page.getByRole("button", { name: "Upload queued files" }).click();
  await expect.poll(() => initiated).toBe(2);
  await page
    .getByRole("dialog", { name: "Upload materials", exact: true })
    .getByRole("button", { name: "Close panel" })
    .click();
  await page
    .getByRole("combobox", { name: "Current organization" })
    .selectOption("cccccccccccccccccccccccc");
  await expect(
    page.getByRole("heading", { name: "Upload queue (3)" })
  ).toBeHidden();
  // Resolve the in-flight authorizations after the old page has unmounted.
  const responses = Promise.all([
    page.waitForResponse((response) =>
      response.url().endsWith("/materials/upload/initiate")
    ),
    page.waitForResponse((response) =>
      response.url().endsWith("/materials/upload/initiate")
    )
  ]);
  release();
  await responses;
  await expect(
    page.getByRole("heading", { name: "Course materials", exact: true })
  ).toBeVisible();
  expect(initiated).toBe(2);
  expect(cloudUploads).toBe(0);
});
