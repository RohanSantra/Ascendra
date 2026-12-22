/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organization
} from "../fixtures/auth.fixture.js";

test.beforeEach(async ({ page }) => {
  await mockWorkspace(page, { platformAdmin: true });
  await page.route("**/platform-admin/dashboard?*", (route) =>
    route.fulfill({
      json: envelope({
        generatedAt: new Date().toISOString(),
        period: { months: 12 },
        overview: {
          totalOrganizations: 7,
          totalUsers: 14,
          totalMemberships: 17,
          totalPlatformAdmins: 2
        },
        organizations: { lifecycle: { active: 5, pending: 2 } },
        users: {
          status: { active: 14 },
          platformRoles: { user: 12, platform_admin: 2 }
        },
        memberships: {
          total: 17,
          roles: { admin: { approved: 7 }, trainer: { approved: 10 } }
        },
        registrationTrends: { users: [], organizations: [] }
      })
    })
  );
  await page.route("**/organizations/applications/pending?*", (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 5, total: 0, totalPages: 0 })
    })
  );
  await page.route("**/audit-logs/platform?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: "123",
            scope: "platform",
            action: "platform.test",
            description: "Platform administration event",
            status: "success",
            severity: "info",
            category: "platform",
            occurredAt: new Date().toISOString(),
            actor: { name: "Operator" },
            resource: { type: "organization", name: "Example" }
          }
        ],
        { page: 1, limit: 20, total: 1, totalPages: 1 }
      )
    })
  );
});

for (const width of [390, 1440]) {
  test(`platform scope excludes tenant navigation and queries at ${width}px`, async ({
    page
  }) => {
    const tenantRequests = [];
    page.on("request", (request) => {
      if (
        /\/api\/v1\/(courses|organization-admin|notifications|trainer-profiles|enrollments)/.test(
          request.url()
        )
      )
        tenantRequests.push(request.url());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/workspace/course-materials");
    await expect(page).toHaveURL(/\/workspace\/platform-dashboard$/);
    await expect(
      page.getByRole("heading", { name: "Platform dashboard", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Current organization" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Notifications/ })
    ).toBeVisible();
    if (width < 1024)
      await page
        .getByRole("button", { name: "Open workspace navigation" })
        .click();
    await expect(
      page.getByRole("link", { name: "Organization directory", exact: true })
    ).toBeVisible();
    for (const name of [
      "Courses",
      "My memberships",
      "Apply for organization",
      "Assessments",
      "Trainer approvals"
    ]) {
      await expect(page.getByRole("link", { name, exact: true })).toHaveCount(
        0
      );
    }
    await page.getByRole("link", { name: "Audit logs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Platform audit logs" })
    ).toBeVisible();
    await expect(
      page.getByText("Platform administration event", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Grid view" }).click();
    await expect(
      page.getByRole("region", { name: "Platform audit events cards" })
    ).toBeVisible();
    await expect(
      page.getByText("Platform administration event", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "List view" }).click();
    await expect(
      page.getByRole("region", { name: "Platform audit events table" })
    ).toBeVisible();
    expect(tenantRequests).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  });
}

test("platform identities cannot switch into organization workspaces", async ({
  page
}) => {
  await page.goto("/workspace");
  await expect(page).toHaveURL(/platform-dashboard$/);
  await page.getByRole("button", { name: "Open account menu" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Switch to organization workspace" })
  ).toHaveCount(0);
  await page.goto("/workspace/courses");
  await expect(page).toHaveURL(/platform-dashboard$/);
  await expect(
    page.getByRole("combobox", { name: "Current organization" })
  ).toHaveCount(0);
});

test("platform access works without an organization membership", async ({
  page
}) => {
  await page.route("**/memberships/me", (route) =>
    route.fulfill({ json: envelope({ memberships: [] }) })
  );
  await page.goto("/workspace");
  await expect(
    page.getByRole("heading", { name: "Platform dashboard", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Open account menu" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Switch to organization workspace" })
  ).toHaveCount(0);
});

test("organization administrators cannot open the platform console", async ({
  page
}) => {
  await mockWorkspace(page, { platformAdmin: false });
  let platformRequests = 0;
  page.on("request", (request) => {
    if (/\/(platform-admin|audit-logs\/platform)\//.test(request.url()))
      platformRequests++;
  });
  await page.goto("/workspace/platform-audit-logs");
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page.getByRole("heading", { name: "Platform audit logs" })
  ).toHaveCount(0);
  expect(platformRequests).toBe(0);
});

test("directory suspension requires a reason and explicit confirmation", async ({
  page
}) => {
  let payload;
  await page.route("**/api/v1/organizations/platform?*", (route) =>
    route.fulfill({
      json: envelope(
        [{ ...organization, createdAt: new Date().toISOString() }],
        { page: 1, limit: 20, total: 1, totalPages: 1 }
      )
    })
  );
  await page.route(`**/organizations/${organization.id}/suspend`, (route) => {
    payload = route.request().postDataJSON();
    return route.fulfill({
      json: envelope({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        status: "suspended",
        statusChangedAt: new Date().toISOString(),
        statusChangeReason: payload.reason
      })
    });
  });
  await page.goto("/workspace/platform-organizations");
  await page
    .getByRole("button", {
      name: "Actions for Platform organization directory row 1",
      exact: true
    })
    .click();
  await page
    .getByRole("menuitem", { name: "Manage organization", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Review status change" })
  ).toBeDisabled();
  await page
    .getByLabel("Reason for this action", { exact: true })
    .fill("Confirmed policy breach");
  await page.getByRole("button", { name: "Review status change" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "Suspend organization?"
  });
  await expect(dialog).toBeVisible();
  expect(payload).toBeUndefined();
  await dialog.getByRole("button", { name: "Confirm status change" }).click();
  await expect
    .poll(() => payload)
    .toEqual({ reason: "Confirmed policy breach" });
  await expect(dialog).toBeHidden();
});
