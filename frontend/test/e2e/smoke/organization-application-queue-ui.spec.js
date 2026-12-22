import {
  test,
  expect,
  mockWorkspace,
  envelope
} from "../fixtures/auth.fixture.js";

/* global document, window */
const applicationId = "ffffffffffffffffffffffff";
const application = {
  id: applicationId,
  name: "Northstar Learning Institute",
  slug: "northstar-learning",
  status: "pending",
  description: "A regional learning provider supporting workforce development.",
  contactEmail: "hello@northstar.example",
  createdAt: "2026-11-20T09:30:00.000Z",
  createdBy: {
    firstName: "Morgan",
    lastName: "Chen",
    email: "morgan@example.test"
  }
};

for (const width of [390, 1440]) {
  test(`organization application review stays clear at ${width}px`, async ({
    page
  }) => {
    await mockWorkspace(page, { platformAdmin: true });
    await page.setViewportSize({ width, height: 900 });
    await page.route(
      "**/api/v1/organizations/applications/pending?*",
      (route) =>
        route.fulfill({
          json: envelope([application], {
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1
          })
        })
    );
    await page.route(
      `**/api/v1/organizations/applications/${applicationId}/documents`,
      (route) =>
        route.fulfill({
          json: envelope([
            {
              id: "eeeeeeeeeeeeeeeeeeeeeeee",
              title: "Registration certificate",
              originalName: "registration-certificate.pdf"
            }
          ])
        })
    );

    await page.goto(
      `/workspace/organization-applications?applicationId=${applicationId}`
    );

    const pageTitle = page.getByRole("heading", {
      name: "Organization applications",
      exact: true,
      level: 1
    });
    await expect(pageTitle).toBeVisible();
    await expect(pageTitle).toHaveCount(1);
    await expect(
      page.getByText("Selected application", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "View document", exact: true })
    ).toHaveAttribute(
      "href",
      `/workspace/documents/eeeeeeeeeeeeeeeeeeeeeeee?applicationId=${applicationId}`
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: "View all applications" }).click();
    await expect(page).toHaveURL("/workspace/organization-applications");
    await expect(
      page.getByText("Selected application", { exact: true })
    ).toHaveCount(0);
  });
}
