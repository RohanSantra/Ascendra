import {
  test,
  expect,
  envelope,
  organizationId
} from "../fixtures/auth.fixture.js";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({ json: envelope({ memberships: [] }) })
  );
  await page.route("**/api/v1/organizations?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: organizationId,
            name: "Learning organization",
            slug: "learning-organization",
            description: "Join our learning programs",
            createdAt: "2026-11-20T10:00:00.000Z"
          }
        ],
        { page: 1, limit: 12, total: 1, totalPages: 1 }
      )
    })
  );
  await page.route(
    "**/api/v1/users/me/professional-profile/documents",
    (route) =>
      route.fulfill({
        json: envelope({
          documents: [
            {
              id: "111111111111111111111111",
              type: "resume",
              title: "Resume",
              originalName: "resume.pdf",
              mimeType: "application/pdf",
              size: 1000
            }
          ]
        })
      })
  );
  await page.route("**/api/v1/users/me/professional-profile", (route) =>
    route.fulfill({
      json: envelope({
        revision: 0,
        headline: "",
        bio: "",
        qualifications: [],
        experience: [],
        skills: [],
        interests: []
      })
    })
  );
});

for (const width of [1440, 390]) {
  test(`join remains enabled and explains missing documents at ${width}px`, async ({
    page
  }, testInfo) => {
    let applications = 0;
    await page.route("**/api/v1/memberships/request", (route) => {
      applications += 1;
      return route.fulfill({ status: 501, json: { success: false } });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/workspace/organizations");
    await page.getByRole("button", { name: /Learning organization/ }).click();
    if (width === 390)
      await page.getByRole("button", { name: /Join as a trainer/ }).click();
    const join = page.getByRole("button", {
      name: "Submit membership request",
      exact: true
    });
    await expect(join).toBeEnabled();
    await join.click();
    const dialog = page.getByRole("dialog", {
      name: "Complete your profile before applying"
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Uploaded", { exact: true })).toBeVisible();
    await expect(
      dialog.getByText("Upload required", { exact: true })
    ).toBeVisible();
    await expect(
      dialog.getByText("Qualification certificate", { exact: true })
    ).toBeVisible();
    expect(applications).toBe(0);
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.width).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: testInfo.outputPath(`join-guidance-${width}.png`)
    });
    await dialog
      .getByRole("link", { name: "Complete professional profile" })
      .click();
    await expect(page).toHaveURL(/\/workspace\/professional-profile$/);
    await expect(
      page.getByRole("heading", { name: "Application documents", exact: true })
    ).toBeVisible();
    expect(applications).toBe(0);
  });
}

test("onboarding submit opens the same requirements popup", async ({
  page
}) => {
  let applications = 0;
  await page.route("**/api/v1/memberships/request", (route) => {
    applications += 1;
    return route.fulfill({ status: 501, json: { success: false } });
  });
  await page.goto("/workspace/apply?path=individual");
  await page.getByRole("button", { name: /Learning organization/ }).click();
  const submit = page.getByRole("button", {
    name: "Submit membership request"
  });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(
    page.getByRole("dialog", { name: "Complete your profile before applying" })
  ).toBeVisible();
  expect(applications).toBe(0);
});
