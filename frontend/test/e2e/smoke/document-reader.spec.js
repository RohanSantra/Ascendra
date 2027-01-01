/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope
} from "../fixtures/auth.fixture.js";
import { createReaderPdf } from "../fixtures/pdf.fixture.js";

const documentId = "222222222222222222222222";

test("authorized PDFs support reading, search, page controls and thumbnails", async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockWorkspace(page, { role: "trainee" });
  const pdfBytes = await createReaderPdf([
    "Course material first page",
    "Distinctive searchable phrase on the second page"
  ]);
  let accessRequests = 0;

  await page.route(
    `**/api/v1/users/me/professional-profile/documents/${documentId}`,
    (route) => {
      accessRequests += 1;
      return route.fulfill({
        json: envelope({
          id: documentId,
          title: "Reader acceptance guide",
          originalName: "acceptance-guide.pdf",
          mimeType: "application/pdf",
          size: pdfBytes.length,
          url: "https://media.example.test/acceptance-guide.pdf",
          expiresAt: new Date(Date.now() + 300_000).toISOString()
        })
      });
    }
  );
  await page.route("https://media.example.test/acceptance-guide.pdf", (route) =>
    route.fulfill({
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: pdfBytes
    })
  );

  await page.goto(`/workspace/documents/${documentId}`);
  await expect(
    page.getByRole("heading", { name: "Reader acceptance guide" })
  ).toBeVisible();
  await expect(page.getByLabel("Page number")).toBeEnabled();
  await expect(
    page.getByText("Course material first page", { exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Reset zoom" }).click();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("110%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  await page.getByLabel("Page number").fill("99");
  await page.getByLabel("Page number").press("Enter");
  await expect(page.getByLabel("Page number")).toHaveValue("1");
  await page.getByLabel("Page number").press("Control+f");
  await expect(
    page.getByRole("searchbox", { name: "Search within document" })
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search within document" })
    .press("Escape");
  await expect(
    page.getByRole("searchbox", { name: "Search within document" })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByLabel("Page number")).toHaveValue("2");
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(page.getByLabel("Page number")).toHaveValue("1");

  await page.getByRole("button", { name: "Search document" }).click();
  await page
    .getByRole("searchbox", { name: "Search within document" })
    .fill("searchable phrase");
  await expect(
    page.getByRole("status").filter({ hasText: "1 of 1" })
  ).toBeVisible();
  await expect(page.getByLabel("Page number")).toHaveValue("2");

  await page.getByRole("button", { name: "Show document sidebar" }).click();
  await expect(
    page.getByRole("button", { name: "Go to page 2" })
  ).toBeVisible();
  await page.getByLabel("Page scrolling mode").selectOption("page");
  await expect(page.getByLabel("Page scrolling mode")).toHaveValue("page");

  await page.getByRole("button", { name: "Enter full screen" }).click();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(true);
  await page.getByRole("button", { name: "Exit full screen" }).click();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(false);

  expect(accessRequests).toBe(1);
});

test("continuous PDFs scroll internally and synchronize page navigation", async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockWorkspace(page, { role: "trainee" });
  const pdfBytes = await createReaderPdf(
    Array.from({ length: 6 }, (_, index) => `Continuous page ${index + 1}`)
  );
  await page.route(
    `**/api/v1/users/me/professional-profile/documents/${documentId}`,
    (route) =>
      route.fulfill({
        json: envelope({
          id: documentId,
          title: "Continuous reader guide",
          originalName: "continuous.pdf",
          mimeType: "application/pdf",
          size: pdfBytes.length,
          url: "https://media.example.test/continuous.pdf",
          expiresAt: new Date(Date.now() + 300_000).toISOString()
        })
      })
  );
  await page.route("https://media.example.test/continuous.pdf", (route) =>
    route.fulfill({
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: pdfBytes
    })
  );

  await page.goto(`/workspace/documents/${documentId}`);
  await expect(page.getByLabel("Page number")).toHaveValue("1");
  const viewport = page.locator(".document-reader-scroll");
  await expect(viewport).toBeVisible();
  await expect
    .poll(() =>
      viewport.evaluate(
        (element) => element.scrollHeight > element.clientHeight
      )
    )
    .toBe(true);
  await page
    .locator('.pdfViewer .page[data-page-number="4"]')
    .scrollIntoViewIfNeeded();
  await expect(page.getByLabel("Page number")).toHaveValue("4");
  await expect
    .poll(() => viewport.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);

  await page.getByLabel("Page scrolling mode").selectOption("page");
  await page.locator(".document-reader-scroll").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Page number")).toHaveValue("5");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByLabel("Page number")).toHaveValue("4");
});

test("organization administrators read member PDFs through organization-scoped access", async ({
  page
}) => {
  const memberId = "333333333333333333333333";
  const pdfBytes = await createReaderPdf(["Organization-scoped member record"]);
  let organizationScope;
  await mockWorkspace(page, { role: "admin" });
  await page.route(
    `**/api/v1/memberships/members/${memberId}/documents/${documentId}/access`,
    (route) => {
      organizationScope = route.request().headers()["x-organization-id"];
      return route.fulfill({
        json: envelope({
          id: documentId,
          title: "Member qualification record",
          originalName: "qualification.pdf",
          mimeType: "application/pdf",
          url: "https://media.example.test/member-qualification.pdf"
        })
      });
    }
  );
  await page.route(
    "https://media.example.test/member-qualification.pdf",
    (route) =>
      route.fulfill({
        contentType: "application/pdf",
        headers: { "access-control-allow-origin": "*" },
        body: pdfBytes
      })
  );

  await page.goto(`/workspace/documents/${documentId}?memberId=${memberId}`);
  await expect(page.getByLabel("Page number")).toBeEnabled();
  await expect(
    page.getByText("Organization-scoped member record", { exact: true })
  ).toBeVisible();
  expect(organizationScope).toBe("bbbbbbbbbbbbbbbbbbbbbbbb");
});

test("platform administrators read application PDFs through application-scoped access", async ({
  page
}) => {
  const applicationId = "444444444444444444444444";
  const pdfBytes = await createReaderPdf(["Application review document"]);
  await mockWorkspace(page, { platformAdmin: true });
  await page.route(
    `**/api/v1/organizations/applications/${applicationId}/documents/${documentId}/access`,
    (route) =>
      route.fulfill({
        json: envelope({
          id: documentId,
          title: "Application registration record",
          originalName: "registration.pdf",
          mimeType: "application/pdf",
          url: "https://media.example.test/application-registration.pdf"
        })
      })
  );
  await page.route(
    "https://media.example.test/application-registration.pdf",
    (route) =>
      route.fulfill({
        contentType: "application/pdf",
        headers: { "access-control-allow-origin": "*" },
        body: pdfBytes
      })
  );

  await page.goto(
    `/workspace/documents/${documentId}?applicationId=${applicationId}`
  );
  await expect(page.getByLabel("Page number")).toBeEnabled();
  await expect(
    page.getByText("Application review document", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to document source" })
  ).toHaveAttribute(
    "href",
    `/workspace/organization-applications?applicationId=${applicationId}`
  );
});

test("image documents remain readable and zoomable on a narrow screen", async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockWorkspace(page, { role: "trainee" });
  await page.route(
    `**/api/v1/users/me/professional-profile/documents/${documentId}`,
    (route) =>
      route.fulfill({
        json: envelope({
          id: documentId,
          title: "Workshop whiteboard",
          originalName: "whiteboard.svg",
          mimeType: "image/svg+xml",
          size: 180,
          url: "https://media.example.test/whiteboard.svg"
        })
      })
  );
  await page.route("https://media.example.test/whiteboard.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      headers: { "access-control-allow-origin": "*" },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#eee"/><text x="12" y="40">Workshop whiteboard</text></svg>'
    })
  );

  await page.goto(`/workspace/documents/${documentId}`);
  await expect(
    page.getByRole("img", { name: "Workshop whiteboard" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("125%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Fit image" }).click();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(1);
});

test("unsupported formats keep authorized open behavior with an explicit fallback", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.route(
    `**/api/v1/users/me/professional-profile/documents/${documentId}`,
    (route) =>
      route.fulfill({
        json: envelope({
          id: documentId,
          title: "Workshop slides",
          originalName: "workshop-slides.pptx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          url: "https://media.example.test/workshop-slides.pptx"
        })
      })
  );

  await page.goto(`/workspace/documents/${documentId}`);
  await expect(
    page.getByRole("heading", { name: "In-app preview is unavailable" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open original" })
  ).toHaveAttribute("href", "https://media.example.test/workshop-slides.pptx");
});

test("invalid document contexts are rejected before requesting private access", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  let accessRequests = 0;
  await page.route(
    "**/api/v1/users/me/professional-profile/documents/**",
    (route) => {
      accessRequests += 1;
      return route.fulfill({
        status: 403,
        json: envelope({ message: "Forbidden" })
      });
    }
  );

  await page.goto(`/workspace/documents/${documentId}?memberId=invalid`);
  await expect(page.getByRole("alert")).toContainText("link is invalid");
  expect(accessRequests).toBe(0);
});

test("course documents without an organization selection do not request access", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({ json: envelope({ memberships: [] }) })
  );
  let accessRequests = 0;
  await page.route(
    `**/api/v1/courses/*/materials/${documentId}/access`,
    (route) => {
      accessRequests += 1;
      return route.fulfill({ status: 403, json: envelope(null) });
    }
  );

  await page.goto(
    `/workspace/documents/${documentId}?courseId=bbbbbbbbbbbbbbbbbbbbbbbb`
  );
  await expect(
    page.getByText(/select the organisation that owns this file/i)
  ).toBeVisible();
  expect(accessRequests).toBe(0);
});

test("PDF retry and refreshed private access recover from an expired URL", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  const pdfBytes = await createReaderPdf(["Refreshed private PDF content"]);
  let accessRequests = 0;
  let pdfRequests = 0;
  await page.route(
    `**/api/v1/users/me/professional-profile/documents/${documentId}`,
    (route) => {
      accessRequests += 1;
      return route.fulfill({
        json: envelope({
          id: documentId,
          title: "Expired private document",
          originalName: "expired.pdf",
          mimeType: "application/pdf",
          url:
            accessRequests === 1
              ? "https://media.example.test/expired.pdf"
              : "https://media.example.test/refreshed.pdf"
        })
      });
    }
  );
  await page.route("https://media.example.test/expired.pdf", (route) => {
    pdfRequests += 1;
    return route.fulfill({
      status: 403,
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: "Access expired"
    });
  });
  await page.route("https://media.example.test/refreshed.pdf", (route) => {
    pdfRequests += 1;
    return route.fulfill({
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: pdfBytes
    });
  });

  await page.goto(`/workspace/documents/${documentId}`);
  await expect(page.getByRole("alert")).toContainText(
    "Unable to open this PDF"
  );
  await page.getByRole("button", { name: "Try loading again" }).click();
  await expect.poll(() => pdfRequests).toBe(2);
  await expect(page.getByRole("alert")).toContainText(
    "Unable to open this PDF"
  );
  await page.getByRole("button", { name: "Refresh access" }).first().click();
  await expect(page.getByLabel("Page number")).toBeEnabled();
  await expect(
    page.getByText("Refreshed private PDF content", { exact: true })
  ).toBeVisible();
  expect(accessRequests).toBe(2);
  expect(pdfRequests).toBe(3);
});

test("server-denied private document access stays blocked in the reader", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.route(
    `**/api/v1/users/me/professional-profile/documents/${documentId}`,
    (route) =>
      route.fulfill({
        status: 403,
        json: { success: false, statusCode: 403, message: "Access denied." }
      })
  );

  await page.goto(`/workspace/documents/${documentId}`);
  await expect(page.getByRole("alert")).toContainText("Access denied.");
  await expect(page.getByLabel("Page number")).toHaveCount(0);
});
