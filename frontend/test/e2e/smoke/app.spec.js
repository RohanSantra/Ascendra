import { expect, test } from "../fixtures/auth.fixture.js";

/**
 * End-to-end coverage for the Ascendra workspace application shell.
 *
 * These tests verify navigation, responsive behaviour, sidebar controls
 * and theme preference persistence.
 */

test.describe("Workspace application shell", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/workspace");
  });

  test("keyboard users can skip workspace navigation to the main content", async ({
    page
  }) => {
    const skipLink = page.getByRole("link", {
      name: "Skip to main content",
      exact: true
    });
    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("renders the desktop workspace navigation", async ({ page }) => {
    const sidebar = page.getByRole("complementary", {
      name: "Workspace sidebar"
    });

    await expect(sidebar).toBeVisible();

    await expect(sidebar.getByRole("link", { name: "Overview" })).toBeVisible();

    await expect(sidebar.getByRole("link", { name: "Courses" })).toBeVisible();

    await expect(
      sidebar.getByRole("link", { name: "Membership requests" })
    ).toBeVisible();
  });

  test("navigates between workspace pages", async ({ page }) => {
    await page.getByRole("link", { name: "Courses" }).click();

    await expect(page).toHaveURL(/\/workspace\/courses$/);

    await expect(
      page.getByRole("heading", { name: "Courses", exact: true })
    ).toBeVisible();
  });

  test("separates account links and keeps the sidebar within the viewport", async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 680 });
    const sidebar = page.getByRole("complementary", {
      name: "Workspace sidebar"
    });
    const account = sidebar.getByRole("region", {
      name: "My account",
      exact: true
    });
    await expect(
      sidebar
        .getByRole("region", {
          name: "My journey",
          exact: true
        })
        .getByRole("link", { name: "My journey", exact: true })
    ).toHaveCount(1);
    await expect(
      sidebar
        .getByRole("region", { name: "Course studio", exact: true })
        .getByRole("link", { name: "Courses", exact: true })
    ).toHaveCount(1);
    await expect(
      account.getByRole("link", { name: "Courses", exact: true })
    ).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("sidebar-desktop.png") });
    await account
      .getByRole("link", { name: "Account settings", exact: true })
      .scrollIntoViewIfNeeded();
    const bounds = await sidebar.boundingBox();
    expect(bounds.y).toBe(0);
    expect(bounds.height).toBe(680);
    await expect(sidebar.getByText("Ascendra", { exact: true })).toBeVisible();
    await account
      .getByRole("link", { name: "Account settings", exact: true })
      .click();
    await expect(page).toHaveURL(/\/workspace\/account-settings$/);
  });

  test("uses the same sections and destinations on mobile", async ({
    page
  }) => {
    const desktop = page.getByRole("navigation", {
      name: "Workspace navigation",
      exact: true
    });
    await expect(
      desktop.getByRole("link", { name: "Overview", exact: true })
    ).toBeVisible();
    const desktopLinks = await desktop
      .getByRole("link")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    await page.setViewportSize({ width: 390, height: 680 });
    await page
      .getByRole("button", { name: "Open workspace navigation" })
      .click();
    const mobile = page.getByRole("navigation", {
      name: "Mobile workspace navigation",
      exact: true
    });
    expect(
      await mobile
        .getByRole("link")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")))
    ).toEqual(desktopLinks);
    await mobile
      .getByRole("region", {
        name: "My journey",
        exact: true
      })
      .getByRole("link", { name: "My journey", exact: true })
      .click();
    await expect(page).toHaveURL(/\/workspace\/journey$/);
    await expect(
      page.getByRole("dialog", { name: "Workspace navigation" })
    ).toBeHidden();
  });

  test("updates breadcrumbs after navigation", async ({ page }) => {
    await page.getByRole("link", { name: "Courses" }).click();

    const breadcrumb = page.getByRole("navigation", {
      name: "Breadcrumb"
    });

    await expect(breadcrumb.getByText("Courses")).toBeVisible();
  });

  test("collapses and expands the desktop sidebar", async ({ page }) => {
    const sidebar = page.getByRole("complementary", {
      name: "Workspace sidebar"
    });

    const collapseButton = page.getByRole("button", {
      name: "Collapse sidebar"
    });

    await collapseButton.click();

    await expect(sidebar).toHaveCSS("width", "80px");

    await expect(
      sidebar.getByRole("link", { name: "Courses" })
    ).toHaveAttribute("title", "Courses");

    await page
      .getByRole("button", {
        name: "Expand sidebar"
      })
      .click();

    await expect(sidebar).toHaveCSS("width", "256px");
  });

  test("does not display the desktop sidebar on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await expect(
      page.getByRole("complementary", {
        name: "Workspace sidebar"
      })
    ).toBeHidden();

    await expect(
      page.getByRole("button", {
        name: "Open workspace navigation"
      })
    ).toBeVisible();
  });

  test("opens and closes the mobile navigation drawer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page
      .getByRole("button", {
        name: "Open workspace navigation"
      })
      .click();

    const dialog = page.getByRole("dialog", {
      name: "Workspace navigation"
    });

    await expect(dialog).toBeVisible();

    await dialog
      .getByRole("button", {
        name: "Close navigation"
      })
      .click();

    await expect(dialog).toBeHidden();
  });

  for (const width of [320, 390]) {
    test(`keeps global search reachable from the mobile drawer at ${width}px`, async ({
      page
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page
        .getByRole("button", { name: "Open workspace navigation" })
        .click();

      const navigation = page.getByRole("dialog", {
        name: "Workspace navigation"
      });
      await navigation
        .getByRole("button", { name: "Search workspace", exact: true })
        .click();

      await expect(navigation).toBeHidden();
      await expect(
        page.getByRole("dialog", { name: "Search your workspace" })
      ).toBeVisible();
    });
  }

  test("closes the mobile drawer when Escape is pressed", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page
      .getByRole("button", {
        name: "Open workspace navigation"
      })
      .click();

    const dialog = page.getByRole("dialog", {
      name: "Workspace navigation"
    });

    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(dialog).toBeHidden();
  });

  test("navigates and closes the drawer after selecting a page", async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page
      .getByRole("button", {
        name: "Open workspace navigation"
      })
      .click();

    const dialog = page.getByRole("dialog", {
      name: "Workspace navigation"
    });

    await dialog.getByRole("link", { name: "Courses" }).click();

    await expect(page).toHaveURL(/\/workspace\/courses$/);
    await expect(dialog).toBeHidden();
  });

  for (const width of [320, 390, 768, 1024, 1440]) {
    test(`nested pages keep a visible parent destination at ${width}px`, async ({
      page
    }, testInfo) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/workspace/members/111111111111111111111111");

      const header = page.getByRole("banner", { name: "Workspace header" });
      const currentPage = header.locator('[aria-current="page"]');
      await expect(currentPage).toHaveText("Member details");
      expect(
        await currentPage.evaluate(
          (element) => element.scrollWidth <= element.clientWidth
        )
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`nested-back-${width}.png`),
        animations: "disabled"
      });
      expect(
        await page.evaluate(
          "document.documentElement.scrollWidth - window.innerWidth"
        )
      ).toBeLessThanOrEqual(1);
      const compactBack = header.getByRole("button", {
        name: "Back to organization members",
        exact: true
      });
      if (width < 1536) {
        await expect(compactBack).toBeVisible();
        await compactBack.click();
      } else {
        const parentLink = header.getByRole("link", {
          name: "organization members",
          exact: true
        });
        await expect(parentLink).toBeVisible();
        await parentLink.click();
      }

      await expect(page).toHaveURL(/\/workspace\/members$/);
      expect(
        await page.evaluate(
          "document.documentElement.scrollWidth - window.innerWidth"
        )
      ).toBeLessThanOrEqual(1);
    });
  }

  test("account security has a stable back route on mobile", async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/workspace/change-password");

    const header = page.getByRole("banner", { name: "Workspace header" });
    const back = header.getByRole("button", {
      name: "Back to account settings",
      exact: true
    });

    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/workspace\/account-settings$/);
  });
});

test.describe("Theme preference", () => {
  test("changes the theme preference", async ({ page }) => {
    await page.goto("/workspace");

    await page.evaluate(() => {
      localStorage.removeItem("ascendra-theme");
    });

    await page.reload();

    const themeButton = page.getByRole("button", {
      name: /Theme preference:/
    });

    await expect(themeButton).toBeVisible();

    await themeButton.click();
    await page.getByRole("menuitemradio", { name: /^Light/ }).click();

    await expect(themeButton).toHaveAttribute(
      "aria-label",
      "Theme preference: light"
    );

    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    await themeButton.click();
    await page.getByRole("menuitemradio", { name: /^Dark/ }).click();

    await expect(themeButton).toHaveAttribute(
      "aria-label",
      "Theme preference: dark"
    );

    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  });

  test("persists an explicitly selected theme after reload", async ({
    page
  }) => {
    await page.goto("/workspace");

    await page.evaluate(() => {
      localStorage.setItem("ascendra-theme", "light");
    });

    await page.reload();

    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    await expect(
      page.getByRole("button", {
        name: "Theme preference: light"
      })
    ).toBeVisible();
  });
});
