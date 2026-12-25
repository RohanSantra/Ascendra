import { expect, test } from "../fixtures/auth.fixture.js";
import { mockAccountJourney } from "../fixtures/accountJourney.js";

for (const width of [1440, 390]) {
  test(`individual registration keeps the chosen path through automatic sign-in at ${width}px`, async ({
    page
  }) => {
    const state = await mockAccountJourney(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page
      .getByRole("link", { name: "Get started", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/get-started$/);
    await page
      .getByRole("region", { name: "I'm an individual", exact: true })
      .getByRole("link", { name: "Create an account", exact: true })
      .click();
    for (const [label, value] of Object.entries({
      "First name": "Sarah",
      "Last name": "Vance",
      "Email address": "sarah@example.test",
      Password: "secure-password-long"
    }))
      await page.getByLabel(label, { exact: true }).fill(value);
    await page
      .getByRole("button", {
        name: "Verify email and create account",
        exact: true
      })
      .click();
    await page
      .getByLabel("Email verification code", { exact: true })
      .fill("123456");
    await page
      .getByRole("button", { name: "Verify and create account", exact: true })
      .click();
    await expect(page).toHaveURL(/workspace\/apply\?path=individual$/);
    await expect(
      page.getByRole("heading", { name: "Find your organisation", exact: true })
    ).toBeVisible();
    expect(
      state.requests.filter((request) => request.path === "/auth/register")
    ).toHaveLength(1);
    expect(
      state.requests.filter(
        (request) => request.path === "/auth/register/verify"
      )
    ).toHaveLength(1);
  });
}

test("an organisation choice survives switching between register and sign-in", async ({
  page
}) => {
  await mockAccountJourney(page);
  await page.goto("/get-started?path=organization");
  await page
    .getByRole("region", { name: "I represent an organisation", exact: true })
    .getByRole("link", { name: "Sign in", exact: true })
    .click();
  await expect(page).toHaveURL(/sign-in\?path=organization$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back", exact: true })
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Create an account", exact: true })
    .click();
  await expect(page).toHaveURL(/register\?path=organization$/);
  await expect(
    page.getByRole("heading", { name: "Create your account", exact: true })
  ).toBeVisible();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/sign-in\?path=organization$/);
});
