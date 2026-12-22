/* global document */
import {
  test,
  expect,
  envelope,
  secondOrganizationId
} from "../fixtures/auth.fixture.js";
import {
  applicationId,
  courseId,
  navigationApi,
  openSearch,
  organizationId
} from "../fixtures/navigation.fixture.js";
const searchInput = (dialog) =>
  dialog.getByRole("combobox", { name: "Search pages and records" });
async function noOverflow(page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1
    )
  ).toBe(true);
}

test("Ctrl+K and Command+K open one focused palette, keyboard navigation opens pages and Escape restores focus", async ({
  page
}, testInfo) => {
  await navigationApi(page);
  await page.goto("/workspace");
  await expect(
    page.getByRole("heading", { name: "Organization overview", exact: true })
  ).toBeVisible();
  const header = page.getByRole("banner", { name: "Workspace header" });
  const trigger = header.getByRole("button", {
    name: "Search workspace",
    exact: true
  });
  await trigger.focus();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search your workspace" });
  await expect(dialog).toBeVisible();
  await expect(searchInput(dialog)).toBeFocused();
  await expect(
    dialog.getByRole("button", { name: "People", exact: true })
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Organisations", exact: true })
  ).toHaveCount(0);
  await searchInput(dialog).fill("cirriculam");
  await expect(dialog.getByRole("option").first()).toContainText(
    "Curriculum builder"
  );
  await page.screenshot({
    path: testInfo.outputPath("search-desktop.png"),
    fullPage: false
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Meta+k");
  await expect(dialog).toBeVisible();
  await searchInput(dialog).fill("calendar");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/workspace\/calendar$/);
});

test("admin searches real courses and members with explicit organisation scope and readable names", async ({
  page
}) => {
  const state = await navigationApi(page);
  await page.goto("/workspace");
  const dialog = await openSearch(page);
  await searchInput(dialog).fill("Practical");
  await expect(
    dialog.getByRole("option").filter({ hasText: "Practical engineering" })
  ).toBeVisible();
  await expect(
    dialog.getByRole("option").filter({ hasText: "Practical Learner" })
  ).toBeVisible();
  expect(
    state.requests
      .filter(
        (r) =>
          r.query.search === "Practical" &&
          ["/courses", "/memberships/members"].includes(r.path)
      )
      .every((r) => r.organizationId === organizationId)
  ).toBe(true);
  await expect(dialog).not.toContainText("222222222222222222222222");
  await dialog
    .getByRole("option")
    .filter({ hasText: "Practical engineering" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/workspace/courses/${courseId}$`));
});

for (const role of ["trainer", "trainee"])
  test(`${role} search excludes administrative pages, people and global endpoints`, async ({
    page
  }) => {
    const state = await navigationApi(page, { role });
    await page.goto(
      role === "trainee" ? "/workspace/learning-console" : "/workspace"
    );
    const dialog = await openSearch(page);
    await expect(
      dialog.getByRole("button", { name: "People", exact: true })
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Organisations", exact: true })
    ).toHaveCount(0);
    await searchInput(dialog).fill("Practical");
    await expect(
      dialog.getByRole("option").filter({ hasText: "Practical engineering" })
    ).toBeVisible();
    expect(
      state.requests.some(
        (r) =>
          r.path === "/memberships/members" ||
          r.path.startsWith("/organization-admin/") ||
          r.path.startsWith("/organizations/platform")
      )
    ).toBe(false);
    await dialog.getByRole("button", { name: "Pages", exact: true }).click();
    await searchInput(dialog).fill("trainer approvals");
    await expect(dialog.getByRole("option")).toHaveCount(0);
    if (role === "trainee") {
      await dialog
        .getByRole("button", { name: "Courses", exact: true })
        .click();
      await searchInput(dialog).fill("Practical");
      await dialog
        .getByRole("option")
        .filter({ hasText: "Practical engineering" })
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/workspace/course-catalogue/${courseId}$`)
      );
    }
  });

test("pending accounts can search personal documents without requesting tenant resources", async ({
  page
}) => {
  const state = await navigationApi(page, { personal: true });
  await page.goto("/workspace");
  const dialog = await openSearch(page);
  await expect(
    dialog.getByRole("button", { name: "Courses", exact: true })
  ).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "People", exact: true })
  ).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "My documents", exact: true })
    .click();
  await searchInput(dialog).fill("qualification");
  await expect(
    dialog
      .getByRole("option")
      .filter({ hasText: "Private qualification portfolio" })
  ).toBeVisible();
  expect(
    state.requests.some(
      (r) =>
        r.path === "/courses" ||
        r.path.startsWith("/organization-admin/") ||
        r.path === "/memberships/members"
    )
  ).toBe(false);
  expect(
    state.requests
      .filter((r) => r.path === "/users/me/professional-profile/documents")
      .every((r) => !r.organizationId)
  ).toBe(true);
  await dialog.getByRole("button", { name: "Close workspace search" }).click();
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage }))
  ).not.toContain("Private qualification portfolio");
});

test("platform search shows global organisations and exact application destinations, with tenant searches omitted", async ({
  page
}) => {
  const state = await navigationApi(page, { platformAdmin: true });
  await page.goto("/workspace");
  const sidebar = page.getByRole("complementary", {
    name: "Workspace sidebar"
  });
  await expect(
    sidebar
      .getByRole("link", { name: "Organization applications", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("3");
  await expect(
    sidebar
      .getByRole("link", { name: "Platform users", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveAttribute("data-navigation-count", "1200");
  await expect(
    sidebar
      .getByRole("link", { name: "Platform users", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("99+");
  const dialog = await openSearch(page);
  await expect(
    dialog.getByRole("button", { name: "Organisations", exact: true })
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Courses", exact: true })
  ).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "My documents", exact: true })
  ).toHaveCount(0);
  await searchInput(dialog).fill("Northbridge");
  await dialog
    .getByRole("button", { name: "Applications", exact: true })
    .click();
  await dialog
    .getByRole("option")
    .filter({ hasText: "Northbridge Academy" })
    .click();
  await expect(page).toHaveURL(
    new RegExp(
      `/workspace/organization-applications\\?applicationId=${applicationId}$`
    )
  );
  expect(
    state.requests
      .filter((r) =>
        [
          "/organizations/platform",
          "/organizations/applications/pending"
        ].includes(r.path)
      )
      .every((r) => !r.organizationId)
  ).toBe(true);
  expect(
    state.requests.some(
      (r) => r.path === "/courses" || r.path === "/memberships/members"
    )
  ).toBe(false);
});

test("pinned and recent page shortcuts persist only within their account and organisation scope", async ({
  page
}) => {
  await navigationApi(page);
  await page.goto("/workspace");
  let dialog = await openSearch(page);
  await searchInput(dialog).fill("curriculum");
  await dialog
    .getByRole("button", { name: "Pin shortcut", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Close workspace search" }).click();
  dialog = await openSearch(page);
  await expect(
    dialog.getByRole("group", { name: "Pinned shortcuts" }).getByRole("option")
  ).toContainText("Curriculum builder");
  await dialog
    .getByRole("group", { name: "Pinned shortcuts" })
    .getByRole("option")
    .click();
  await expect(page).toHaveURL(/workspace\/curriculum$/);
  dialog = await openSearch(page);
  await dialog.getByRole("button", { name: "Close workspace search" }).click();
  await page
    .getByRole("combobox", { name: "Current organization" })
    .selectOption(secondOrganizationId);
  dialog = await openSearch(page);
  await expect(
    dialog.getByRole("group", { name: "Pinned shortcuts" })
  ).toHaveCount(0);
});

test("partial search failures leave navigation usable and a retry restores the affected resource category", async ({
  page
}) => {
  const state = await navigationApi(page);
  state.failCourses = true;
  await page.goto("/workspace");
  const dialog = await openSearch(page);
  await searchInput(dialog).fill("Practical");
  await expect(
    dialog.getByRole("button", { name: "Retry courses", exact: true })
  ).toBeVisible();
  await expect(
    dialog.getByRole("option").filter({ hasText: "Practical Learner" })
  ).toBeVisible();
  state.failCourses = false;
  await dialog
    .getByRole("button", { name: "Retry courses", exact: true })
    .click();
  await expect(
    dialog.getByRole("option").filter({ hasText: "Practical engineering" })
  ).toBeVisible();
  await searchInput(dialog).fill("unfindablezzzz");
  await expect(
    dialog.getByRole("heading", { name: "No matches yet" })
  ).toBeVisible();
});

test("superseded search results never replace the current query", async ({
  page
}) => {
  await navigationApi(page);
  let releaseOld;
  const oldResponse = new Promise((resolve) => {
    releaseOld = resolve;
  });
  await page.route("**/api/v1/courses?**", async (route) => {
    const term = new URL(route.request().url()).searchParams.get("search");
    if (term !== "older" && term !== "newer") return route.fallback();
    if (term === "older") await oldResponse;
    try {
      await route.fulfill({
        json: envelope(
          [
            {
              id: courseId,
              title:
                term === "older"
                  ? "Older private result"
                  : "Newer current result",
              status: "published"
            }
          ],
          { page: 1, limit: 6, total: 1, totalPages: 1 }
        )
      });
    } catch {
      /* An aborted request may no longer accept a response. */
    }
  });
  await page.goto("/workspace");
  const dialog = await openSearch(page);
  await dialog.getByRole("button", { name: "Courses", exact: true }).click();
  const started = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("search") === "older"
  );
  await searchInput(dialog).fill("older");
  await started;
  await searchInput(dialog).fill("newer");
  await expect(
    dialog.getByRole("option").filter({ hasText: "Newer current result" })
  ).toBeVisible();
  releaseOld();
  await expect(
    dialog.getByRole("option").filter({ hasText: "Older private result" })
  ).toHaveCount(0);
});

test("sidebar totals and attention queues use server counts and remain readable when collapsed", async ({
  page
}, testInfo) => {
  await navigationApi(page);
  await page.goto("/workspace");
  const sidebar = page.getByRole("complementary", {
    name: "Workspace sidebar"
  });
  await expect(
    sidebar
      .getByRole("link", { name: "Membership requests", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("6");
  await expect(
    sidebar
      .getByRole("link", { name: "Organization members", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("9");
  await expect(
    sidebar
      .getByRole("link", { name: "Evidence verification", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("7");
  await page.screenshot({
    path: testInfo.outputPath("sidebar-desktop.png"),
    fullPage: false
  });
  await page
    .getByRole("button", { name: "Collapse sidebar", exact: true })
    .click();
  await expect(sidebar).toHaveCSS("width", "80px");
  await expect(
    sidebar
      .getByRole("link", { name: "Membership requests", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("6");
  await noOverflow(page);
});

test("learner badges reflect their own collections rather than organisation administration totals", async ({
  page
}) => {
  await navigationApi(page, { role: "trainee" });
  await page.goto("/workspace");
  const sidebar = page.getByRole("complementary", {
    name: "Workspace sidebar"
  });
  await expect(
    sidebar
      .getByRole("link", { name: "Enrollment records", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("8");
  await expect(
    sidebar
      .getByRole("link", { name: "Certificates", exact: true })
      .locator("[data-navigation-count]")
  ).toHaveText("3");
  await expect(
    sidebar.getByRole("link", { name: "Membership requests", exact: true })
  ).toHaveCount(0);
});

test("search, category filters and sidebar fit a narrow dark-mode viewport", async ({
  page
}, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await navigationApi(page, { role: "trainee" });
  await page.goto("/workspace/learning-console");
  await noOverflow(page);
  const dialog = await openSearch(page);
  await searchInput(dialog).fill("Practical");
  await expect(
    dialog.getByRole("option").filter({ hasText: "Practical engineering" })
  ).toBeVisible();
  const bounds = await dialog.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
  expect(bounds.height).toBeLessThanOrEqual(800);
  await page.screenshot({
    path: testInfo.outputPath("search-mobile-dark.png"),
    fullPage: false
  });
  await dialog.getByRole("button", { name: "Close workspace search" }).click();
  await page.getByRole("button", { name: "Open workspace navigation" }).click();
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("sidebar-mobile-dark.png"),
    fullPage: false
  });
});

test("guest 404 reflects Ascendra and offers public recovery without privileged destinations", async ({
  page
}, testInfo) => {
  await page.route("**/api/v1/auth/refresh", (route) =>
    route.fulfill({
      status: 401,
      json: { success: false, message: "No session" }
    })
  );
  await page.goto("/this-page-skipped-class");
  await expect(
    page.getByRole("heading", { name: "This page skipped class.", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Take me home", exact: true })
  ).toHaveAttribute("href", "/");
  await expect(
    page.getByRole("link", { name: "Get started", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "My journey", exact: true })
  ).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("404-public-desktop.png"),
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("404-public-mobile.png"),
    fullPage: true
  });
});

test("workspace 404 keeps role navigation and opens exactly one global command palette", async ({
  page
}, testInfo) => {
  await navigationApi(page, { role: "trainee" });
  await page.goto("/workspace/this-course-took-a-detour");
  await expect(
    page.getByRole("complementary", { name: "Workspace sidebar" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "This page skipped class.", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to dashboard", exact: true })
  ).toHaveAttribute("href", "/workspace");
  await expect(
    page
      .getByRole("region", { name: "Helpful destinations" })
      .getByRole("link", { name: "Learning overview", exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Helpful destinations" })
      .getByRole("link", { name: "Application reviews", exact: true })
  ).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("404-workspace-desktop.png"),
    fullPage: false
  });
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("dialog", { name: "Search your workspace" })
  ).toHaveCount(1);
  const dialog = page.getByRole("dialog", { name: "Search your workspace" });
  await searchInput(dialog).fill("calendar");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/workspace\/calendar$/);
});
