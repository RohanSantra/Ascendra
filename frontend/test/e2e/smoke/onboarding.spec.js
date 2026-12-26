import { expect, test } from "../fixtures/auth.fixture.js";
import { mockAccountJourney } from "../fixtures/accountJourney.js";

test("get-started makes the join and organisation application steps clear", async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAccountJourney(page);
  await page.goto("/get-started?path=organization");

  const learnerPath = page.getByRole("region", {
    name: "I'm an individual",
    exact: true
  });
  const organisationPath = page.getByRole("region", {
    name: "I represent an organisation",
    exact: true
  });

  await expect(
    page.getByRole("heading", { name: "One account. Two ways forward." })
  ).toBeVisible();
  await expect(
    page.getByText(
      "Use one personal account across every organisation you join."
    )
  ).toBeVisible();
  await expect(learnerPath.getByText("Your selected path")).toBeHidden();
  await expect(organisationPath.getByText("Your selected path")).toBeVisible();
  await expect(
    learnerPath.getByText(
      "Upload a resume and at least one qualification certificate before requesting membership."
    )
  ).toBeVisible();
  await expect(
    learnerPath.getByText("Wait for approval", { exact: true })
  ).toBeVisible();
  await expect(
    organisationPath.getByText(
      "Provide the organisation name, a unique URL identifier and a logo. Description, contact details and supporting documents are optional."
    )
  ).toBeVisible();
  await expect(
    organisationPath.getByText(
      "The organisation and your initial administrator membership remain pending until the platform team approves them."
    )
  ).toBeVisible();
  await expect(
    organisationPath.getByRole("link", {
      name: "Create an account",
      exact: true
    })
  ).toHaveAttribute("href", "/register?path=organization");

  const header = page.getByRole("banner");
  const desktopNavigation = header.getByRole("navigation", {
    name: "Main navigation"
  });
  await expect(desktopNavigation).toBeVisible();
  await expect(
    header.getByRole("link", { name: "Choose a path", exact: true })
  ).toHaveAttribute("href", "/get-started?path=organization#choose-path");
  await expect(
    desktopNavigation.getByRole("link", {
      name: "Join an organisation",
      exact: true
    })
  ).toHaveAttribute("href", "#journey");
  await expect(
    desktopNavigation.getByRole("link", {
      name: "Create a workspace",
      exact: true
    })
  ).toHaveAttribute("href", "#organizations");
  await expect(
    desktopNavigation.getByRole("link", {
      name: "Approval process",
      exact: true
    })
  ).toHaveAttribute("href", "#approval");
  await header
    .getByRole("link", { name: "Choose a path", exact: true })
    .click();
  await expect(page).toHaveURL(/\/get-started\?path=organization#choose-path$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const navbarSurface = header.locator(":scope > div");
  const navbarBounds = await navbarSurface.boundingBox();
  expect(navbarBounds).not.toBeNull();
  expect(navbarBounds.x).toBe(0);
  expect(navbarBounds.width).toBe(390);
  await header.getByRole("button", { name: "Open navigation" }).click();
  const mobileNavigation = header.getByRole("navigation", {
    name: "Mobile navigation"
  });
  await expect(
    mobileNavigation.getByRole("link", {
      name: "Join an organisation",
      exact: true
    })
  ).toHaveAttribute("href", "#journey");
  await expect(
    mobileNavigation.getByRole("link", { name: "Sign in", exact: true })
  ).toHaveAttribute("href", "/sign-in?path=organization");
  await expect(
    mobileNavigation.getByRole("link", {
      name: "Choose a path",
      exact: true
    })
  ).toHaveAttribute("href", "/get-started?path=organization#choose-path");
});

for (const width of [1440, 390]) {
  test(`individual registration keeps the chosen path through automatic sign-in at ${width}px`, async ({
    page
  }) => {
    const state = await mockAccountJourney(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    if (width < 768) {
      const navbarSurface = page.getByRole("banner").locator(":scope > div");
      await expect(navbarSurface).toBeVisible();
      const navbarBounds = await navbarSurface.boundingBox();
      expect(navbarBounds).not.toBeNull();
      expect(navbarBounds.x).toBe(0);
      expect(navbarBounds.width).toBe(width);
    }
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
      .getByLabel("Confirm password", { exact: true })
      .fill("secure-password-long");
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
