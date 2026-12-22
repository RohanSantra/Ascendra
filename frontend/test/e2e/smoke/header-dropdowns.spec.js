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

test("theme dropdown supports explicit choices, dismissal and persistence", async ({
  page
}) => {
  await page.goto("/workspace");
  const trigger = page.getByRole("button", { name: /Theme preference:/ });
  await trigger.click();
  await expect(
    page.getByRole("menuitemradio", { name: /^System/ })
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole("menuitemradio", { name: /^Dark/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Theme preference: dark" })
  ).toBeVisible();
});

test("sidebar sections can be collapsed without losing destinations", async ({
  page
}) => {
  await page.goto("/workspace");
  const sidebar = page.getByRole("complementary", {
    name: "Workspace sidebar"
  });
  const section = sidebar.getByRole("button", {
    name: "Course studio",
    exact: true
  });
  await section.click();
  await expect(section).toHaveAttribute("aria-expanded", "false");
  await expect(
    sidebar.getByRole("link", { name: "Courses", exact: true })
  ).toHaveCount(0);
  await section.click();
  await expect(
    sidebar.getByRole("link", { name: "Courses", exact: true })
  ).toBeVisible();
});

test("account dropdown and session confirmation support keyboard dismissal", async ({
  page
}) => {
  await page.goto("/workspace");
  const account = page.getByRole("button", {
    name: "Open account menu",
    exact: true
  });
  await account.click();
  await expect(
    page.getByRole("menuitem", { name: "Account settings", exact: true })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.click();
  await page
    .getByRole("menuitem", { name: "Sign out all sessions", exact: true })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: "Sign out all sessions?"
  });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Back", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("notification dropdown loads on demand and updates read state", async ({
  page
}) => {
  const notifications = [1, 2].map((index) => ({
    id: String(index).repeat(24),
    org: organizationId,
    recipient: userId,
    actor: null,
    type: "general",
    title: `Training update ${index}`,
    message: "Your organization has shared a learning update.",
    channels: ["in_app"],
    status: "unread",
    readAt: null,
    expiresAt: null,
    metadata: null,
    createdAt: "2026-11-14T10:00:00.000Z",
    updatedAt: "2026-11-14T10:00:00.000Z"
  }));
  let listRequests = 0;
  await page.route("**/api/v1/notifications**", async (route) => {
    const url = new URL(route.request().url());
    expect(route.request().headers()["x-organization-id"]).toBe(organizationId);
    if (url.pathname.endsWith("/unread-count"))
      return route.fulfill({
        json: envelope({
          unreadCount: notifications.filter((item) => item.status === "unread")
            .length
        })
      });
    if (url.pathname.endsWith("/read-all")) {
      notifications.forEach((item) => {
        item.status = "read";
        item.readAt = "2026-11-14T10:01:00.000Z";
      });
      return route.fulfill({
        json: envelope({ matchedCount: 1, modifiedCount: 1 })
      });
    }
    if (url.pathname.endsWith("/read")) {
      const item = notifications.find((record) =>
        url.pathname.includes(record.id)
      );
      item.status = "read";
      item.readAt = "2026-11-14T10:01:00.000Z";
      return route.fulfill({ json: envelope(item) });
    }
    listRequests++;
    return route.fulfill({
      json: envelope(
        url.searchParams.get("status") === "unread"
          ? notifications.filter((item) => item.status === "unread")
          : notifications,
        { page: 1, total: 2, totalPages: 1, limit: 5 }
      )
    });
  });
  await page.goto("/workspace");
  const bell = page.getByRole("button", { name: "Notifications, 2 unread" });
  await expect(bell).toBeVisible();
  expect(listRequests).toBe(0);
  await bell.click();
  const panel = page.getByRole("dialog", {
    name: "Notifications",
    exact: true
  });
  await expect(
    panel.getByRole("heading", { name: "Training update 1" })
  ).toBeVisible();
  await panel
    .getByRole("button", { name: "Mark Training update 1 as read" })
    .click();
  await expect(
    page.getByRole("button", { name: "Notifications, 1 unread" })
  ).toBeVisible();
  await panel
    .getByRole("button", { name: "Mark all read", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Notifications, 0 unread" })
  ).toBeVisible();
  await panel.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(
    panel.getByText("You're all caught up", { exact: true })
  ).toBeVisible();
  await panel.getByRole("link", { name: "View all notifications" }).click();
  await expect(page).toHaveURL(/\/workspace\/notifications$/);
});

test("switching organizations closes the old notification panel and scopes subsequent requests", async ({
  page
}) => {
  const requested = [];
  await page.route("**/api/v1/notifications?*", async (route) => {
    requested.push(route.request().headers()["x-organization-id"]);
    await route.fulfill({ json: envelope([], { total: 0 }) });
  });
  await page.goto("/workspace");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Notifications", exact: true })
  ).toBeVisible();
  await expect.poll(() => requested).toContain(organizationId);
  await page
    .getByRole("combobox", { name: "Current organization" })
    .selectOption(secondOrganizationId);
  await expect(
    page.getByRole("dialog", { name: "Notifications", exact: true })
  ).toHaveCount(0);
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Notifications", exact: true })
      .getByText("Northstar Learning", { exact: true })
  ).toBeVisible();
  await expect.poll(() => requested).toContain(secondOrganizationId);
});

test("notifications show a recoverable error", async ({ page }) => {
  let failed = true;
  await page.route("**/api/v1/notifications?*", (route) =>
    failed
      ? route.fulfill({
          status: 503,
          json: { message: "Notifications temporarily unavailable" }
        })
      : route.fulfill({ json: envelope([], { total: 0 }) })
  );
  await page.goto("/workspace");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const panel = page.getByRole("dialog", {
    name: "Notifications",
    exact: true
  });
  await expect(panel.getByRole("alert")).toContainText(
    "Notifications temporarily unavailable"
  );
  failed = false;
  await panel.getByRole("button", { name: "Try again" }).click();
  await expect(
    panel.getByText("No notifications yet", { exact: true })
  ).toBeVisible();
});

for (const [role, platformAdmin] of [
  ["admin", false],
  ["trainer", false],
  ["trainee", false],
  ["trainee", true]
]) {
  test(`navigation uses membership roles for ${role}, platform admin ${platformAdmin}`, async ({
    page
  }) => {
    await mockWorkspace(page, { role, platformAdmin });
    await page.goto("/workspace");
    const sidebar = page.getByRole("navigation", {
      name: "Workspace navigation",
      exact: true
    });
    if (platformAdmin)
      await expect(
        page.getByRole("combobox", { name: "Current organization" })
      ).toHaveCount(0);
    else
      await expect(
        page.getByRole("combobox", { name: "Current organization" })
      ).toHaveValue(organizationId);
    await expect(
      sidebar.getByRole("region", { name: "Workspace", exact: true })
    ).toHaveCount(
      ["admin", "trainer"].includes(role) && !platformAdmin ? 1 : 0
    );
    await expect(
      sidebar.getByRole("link", { name: "Overview", exact: true })
    ).toHaveCount(
      ["admin", "trainer"].includes(role) && !platformAdmin ? 1 : 0
    );
    const landingPath = platformAdmin
      ? "/workspace/platform-dashboard"
      : role === "trainee"
        ? "/workspace/learning-console"
        : "/workspace";
    await expect(page).toHaveURL(new RegExp(`${landingPath}$`));
    await expect(
      sidebar.getByRole("link", { name: "Trainer matching", exact: true })
    ).toHaveCount(role === "admin" && !platformAdmin ? 1 : 0);
    await expect(
      sidebar.getByRole("link", { name: "My trainer profile", exact: true })
    ).toHaveCount(role === "trainer" && !platformAdmin ? 1 : 0);
    await expect(
      sidebar.getByRole("link", { name: "My learning", exact: true })
    ).toHaveCount(role === "trainee" && !platformAdmin ? 1 : 0);
    await expect(
      sidebar.getByRole("link", { name: "Platform dashboard", exact: true })
    ).toHaveCount(platformAdmin ? 1 : 0);
    await expect(
      page.getByRole("button", { name: /^Notifications/ })
    ).toBeVisible();
  });
}

test("an account without approved membership has no organization notifications or admin navigation", async ({
  page
}) => {
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({ json: envelope({ memberships: [] }) })
  );
  let notificationRequests = 0;
  await page.route("**/api/v1/notifications**", async (route) => {
    notificationRequests++;
    await route.fulfill({ json: envelope([]) });
  });
  await page.goto("/workspace");
  await expect(
    page.getByRole("combobox", { name: "Current organization" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Account workspace", exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page
      .getByRole("navigation", { name: "Workspace navigation", exact: true })
      .getByRole("region", { name: "Workspace", exact: true })
  ).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "My dashboard", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Notifications/ })
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Workspace navigation", exact: true })
      .getByRole("link", { name: "Trainer matching", exact: true })
  ).toHaveCount(0);
  expect(notificationRequests).toBe(0);
});

test("header and dropdowns fit a narrow mobile viewport", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/workspace");
  await expect(
    page.getByRole("combobox", { name: "Current organization" })
  ).toBeVisible();
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const panel = page.getByRole("dialog", {
    name: "Notifications",
    exact: true
  });
  await expect(panel).toBeVisible();
  const bounds = await panel.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("header-mobile.png") });
});
