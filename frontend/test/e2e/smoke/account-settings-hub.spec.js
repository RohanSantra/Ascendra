/* global document */
import {
  test,
  expect,
  mockWorkspace,
  envelope
} from "../fixtures/auth.fixture.js";

for (const { width, platform } of [
  { width: 390, platform: false },
  { width: 1440, platform: false },
  { width: 390, platform: true }
]) {
  test(`account settings hub at ${width}px for ${platform ? "platform" : "personal"} accounts`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await mockWorkspace(page, { platformAdmin: platform });
    let preferences = {
      inApp: true,
      email: true,
      learning: true,
      support: true,
      announcements: true
    };
    let saves = 0;
    await page.route(
      "**/api/v1/account/notification-preferences",
      async (route) => {
        if (route.request().method() === "PUT") {
          preferences = route.request().postDataJSON();
          saves += 1;
        }
        await route.fulfill({ json: envelope(preferences) });
      }
    );
    await page.goto("/workspace/account-settings");
    const navigation = page.getByRole("navigation", {
      name: "Account settings sections"
    });
    await expect(
      page.getByRole("heading", { name: "Account details" })
    ).toBeVisible();
    await expect(
      navigation.getByRole("link", { name: /Profile & documents/ })
    ).toHaveCount(platform ? 0 : 1);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("account-overview.png"),
      fullPage: true
    });
    await page
      .getByRole("button", { name: "Open account menu", exact: true })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Professional profile", exact: true })
    ).toHaveCount(platform ? 0 : 1);
    await page
      .getByRole("menuitem", { name: "Appearance", exact: true })
      .click();
    await expect(page).toHaveURL(/section=appearance/);
    await page.getByRole("button", { name: /^Dark/ }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.getByRole("button", { name: /^Dark/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await navigation.getByRole("link", { name: /^Notifications/ }).click();
    const email = page.getByRole("checkbox", { name: /^Email notifications/ });
    await expect(email).toBeChecked();
    await email.uncheck();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect.poll(() => saves).toBe(1);
    expect(preferences.email).toBe(false);
    await expect(
      page.getByRole("button", { name: "Save preferences" })
    ).toBeDisabled();
    await navigation.getByRole("link", { name: /^Security & access/ }).click();
    await page.getByRole("button", { name: "Sign out everywhere" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.goBack();
    await expect(page).toHaveURL(/section=notifications/);
    await page
      .getByRole("button", { name: "Change profile picture", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("JPG, PNG or WebP, up to 5 MB.")).toBeVisible();
    await page.getByRole("button", { name: "Close panel" }).click();
    await navigation.getByRole("link", { name: /^Appearance/ }).click();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("account-appearance.png"),
      fullPage: true
    });
  });
}
