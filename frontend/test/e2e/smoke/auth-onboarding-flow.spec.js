/* global document */
import {
  test,
  expect,
  organizationId,
  envelope
} from "../fixtures/auth.fixture.js";
import {
  membership,
  mockAccountJourney,
  signIn
} from "../fixtures/accountJourney.js";

async function noOverflow(page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1
    )
  ).toBe(true);
}
async function register(page) {
  for (const [label, value] of Object.entries({
    "First name": "Sarah",
    "Last name": "Vance",
    "Email address": "sarah@example.test",
    Password: "test-password-long-enough",
    "Confirm password": "test-password-long-enough"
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
}

test("public entry offers two clear paths and account pages stay readable on mobile and desktop", async ({
  page
}, testInfo) => {
  await mockAccountJourney(page);
  await page.goto("/");
  const starts = page.getByRole("link", { name: "Get started", exact: true });
  await expect(starts.first()).toBeVisible({ timeout: 15_000 });
  await expect(starts.first()).toHaveAttribute("href", "/get-started");
  for (const link of await starts.all()) {
    expect(["/get-started", "#get-started"]).toContain(
      await link.getAttribute("href")
    );
  }
  await starts.first().click();
  await expect(page).toHaveURL(/\/get-started$/);
  await expect(
    page.getByRole("heading", { name: "I'm an individual" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "I represent an organisation" })
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("get-started-desktop.png"),
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("get-started-mobile.png"),
    fullPage: true
  });
  const individual = page.getByRole("region", { name: "I'm an individual" });
  await individual
    .getByRole("link", { name: "Create an account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/register\?path=individual$/);
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("register-mobile.png"),
    fullPage: true
  });
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in\?path=individual$/);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: testInfo.outputPath("sign-in-desktop.png"),
    fullPage: true
  });
});

test("individual registers, prepares documents, applies, tracks review and enters approved learning", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await mockAccountJourney(page);
  await page.goto("/register?path=individual");
  await register(page);
  await expect(page).toHaveURL(/\/workspace\/apply\?path=individual$/);
  await page.getByRole("button", { name: /Apex Global Technologies/ }).click();
  const request = page.getByRole("button", {
    name: "Submit membership request",
    exact: true
  });
  await expect(request).toBeEnabled();
  await request.click();
  const warning = page.getByRole("dialog", {
    name: "Complete your profile before applying"
  });
  await expect(warning).toBeVisible();
  expect(
    state.requests.filter((r) => r.path === "/memberships/request")
  ).toHaveLength(0);
  await warning
    .getByRole("link", { name: "Complete professional profile" })
    .click();
  await expect(page).toHaveURL(/\/workspace\/professional-profile$/);
  const pdf = {
    name: "qualification.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test file")
  };
  await page
    .getByLabel("Upload resume", { exact: true })
    .setInputFiles({ ...pdf, name: "resume.pdf" });
  await page
    .getByLabel("Upload qualification certificate", { exact: true })
    .setInputFiles(pdf);
  await expect.poll(() => state.documents.length).toBe(2);
  await page
    .getByRole("link", { name: "Back to application", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace\/apply\?path=individual$/);
  await expect(
    page.getByRole("button", { name: /Apex Global Technologies/ })
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Submit membership request", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page.getByRole("heading", { name: "Your personal account is active" })
  ).toBeVisible();
  expect(
    state.requests.filter((r) => r.path === "/auth/register")
  ).toHaveLength(1);
  expect(
    state.requests.filter((r) => r.path === "/memberships/request")[0].body
  ).toEqual({ orgId: organizationId, role: "trainee" });
  expect(
    state.requests.some(
      (r) =>
        r.path.startsWith("/organization-admin/") ||
        r.path === "/trainer-profiles/me"
    )
  ).toBe(false);
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("pending-dashboard-mobile.png"),
    fullPage: true
  });
  await page
    .getByRole("link", { name: "View my journey", exact: true })
    .click();
  await expect(
    page.getByRole("list", { name: /Journey for Apex/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open workspace", exact: true })
  ).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("journey-mobile.png"),
    fullPage: true
  });
  state.memberships = [membership({ status: "approved" })];
  await page.getByRole("button", { name: "Refresh status" }).click();
  await page
    .getByRole("button", { name: "Open workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace\/learning-console$/);
  await page.goto("/workspace/apply");
  await expect(
    page.getByRole("heading", {
      name: "Your organisation is already connected"
    })
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("link", { name: "Apply", exact: true })
  ).toHaveCount(0);
});

test("organisation application returns to dashboard and retains its dedicated documents and review journey", async ({
  page
}, testInfo) => {
  const state = await mockAccountJourney(page);
  const logoIntentId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const logoPublicId = "550e8400-e29b-41d4-a716-446655440000";
  await page.route(
    "**/api/v1/organizations/applications/logo/upload/initiate",
    (route) =>
      route.fulfill({
        json: envelope({
          intentId: logoIntentId,
          cloudName: "test-only",
          apiKey: "test",
          signature: "test",
          timestamp: 1000,
          publicId: logoPublicId,
          resourceType: "image",
          assetFolder: "test-only",
          deliveryType: "upload",
          maxFileSize: 5_000_000
        })
      })
  );
  await page.route(
    "**/api/v1/organizations/applications/logo/upload/confirm",
    (route) =>
      route.fulfill({
        json: envelope({
          intentId: logoIntentId,
          publicId: logoPublicId,
          resourceType: "image",
          originalName: "logo.png",
          mimeType: "image/png",
          size: 16
        })
      })
  );
  await page.route("https://api.cloudinary.com/**", (route) =>
    route.fulfill({
      json: { public_id: logoPublicId, resource_type: "image" },
      headers: { "access-control-allow-origin": "*" }
    })
  );
  await page.route(
    `**/api/v1/organizations/applications/${organizationId}`,
    (route) =>
      route.fulfill({
        json: envelope({
          organization: {
            id: organizationId,
            name: "Bright Future Academy",
            slug: "bright-future",
            logo: {
              url: `https://res.cloudinary.com/test-only/image/upload/${logoPublicId}`,
              originalName: "logo.png",
              mimeType: "image/png",
              size: 16,
              uploadedAt: "2026-11-26T10:00:00.000Z"
            },
            status: "pending",
            statusChangedAt: null,
            statusChangeReason: null,
            createdAt: "2026-11-26T10:00:00.000Z",
            reviewHistory: [
              {
                id: "cccccccccccccccccccccccc",
                action: "submitted",
                reason: null,
                occurredAt: "2026-11-26T10:00:00.000Z",
                actor: null
              }
            ]
          },
          membership: {
            id: "dddddddddddddddddddddddd",
            role: "admin",
            status: "pending",
            rejectionReason: null,
            requestedAt: "2026-11-26T10:00:00.000Z"
          }
        })
      })
  );
  await page.goto("/sign-in?path=organization");
  await signIn(page);
  await expect(page).toHaveURL(/\/workspace\/apply\?path=organization$/);
  await page
    .getByLabel("Organization name", { exact: false })
    .fill("Bright Future Academy");
  await page
    .getByLabel("Workspace address", { exact: false })
    .fill("bright-future");
  await expect(
    page.getByRole("region", { name: "Organization supporting documents" })
  ).toBeVisible();
  await page.getByLabel(/^Organization logo/).setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from("test logo")
  });
  await expect(page.getByText("Logo uploaded and ready")).toBeVisible();
  await page
    .getByRole("button", {
      name: "Submit organization application",
      exact: true
    })
    .click();
  await expect(page).toHaveURL(/\/workspace$/);
  await page
    .getByRole("link", { name: "View my journey", exact: true })
    .click();
  await expect(
    page.getByText("Organisation review", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: /Journey for Bright/ })
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("organisation-journey-desktop.png"),
    fullPage: true
  });
  await page.getByRole("link", { name: /View application/ }).click();
  await expect(page).toHaveURL(
    new RegExp(
      `/workspace/apply\\?path=organization&applicationId=${organizationId}`
    )
  );
  await expect(
    page.getByRole("heading", {
      name: "Supporting documents",
      exact: true,
      level: 2
    })
  ).toBeVisible();
  const submissions = state.requests.filter(
    (request) =>
      request.path === "/organizations/applications" &&
      request.method === "POST"
  );
  expect(submissions).toHaveLength(1);
  expect(submissions[0].body.logo).toMatchObject({
    intentId: logoIntentId,
    publicId: logoPublicId,
    resourceType: "image",
    originalName: "logo.png",
    mimeType: "image/png",
    size: 16
  });
});

test("a returning pending account lands on its dashboard and can explicitly choose another pending application", async ({
  page
}) => {
  await mockAccountJourney(page, { memberships: [membership()] });
  await page.goto("/sign-in?path=organization");
  await signIn(page);
  await expect(page).toHaveURL(/\/workspace\?start=organization$/);
  await expect(
    page.getByRole("heading", { name: "Your personal account is active" })
  ).toBeVisible();
  await page.goto("/workspace/apply");
  await page.getByRole("link", { name: "Choose another application" }).click();
  await expect(
    page.getByRole("heading", {
      name: "Choose how you want to participate"
    })
  ).toBeVisible();
  await page
    .getByRole("heading", { name: "Create an organisation" })
    .locator("..")
    .getByRole("link", { name: "Start application" })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Submit organization application",
      exact: true
    })
  ).toBeVisible();
});

test("approved trainers retain base workspace access while their separate eligibility review is pending", async ({
  page
}) => {
  await mockAccountJourney(page, {
    authenticated: true,
    memberships: [membership({ role: "trainer", status: "approved" })]
  });
  await page.goto("/workspace/journey");
  await expect(
    page.getByText("Trainer verification", { exact: true }).first()
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open workspace", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Your membership is approved.", { exact: false })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page.getByRole("link", { name: "Home", exact: true })
  ).toBeVisible();
});

test("inactive organisations keep an account workspace, hide Apply, and never grant protected training access", async ({
  page
}) => {
  const state = await mockAccountJourney(page, {
    authenticated: true,
    memberships: [membership({ status: "approved", orgStatus: "suspended" })]
  });
  await page.goto("/workspace/courses");
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page.getByRole("heading", { name: "Your personal account is active" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Apply", exact: true })
  ).toHaveCount(0);
  expect(state.requests.filter((r) => r.path === "/courses")).toHaveLength(0);
  await page.goto("/workspace/journey?organizationId=ffffffffffffffffffffffff");
  await expect(
    page.getByRole("heading", { name: "Journey not found" })
  ).toBeVisible();
  await expect(
    page.getByText(
      "This organization journey is not available to your account."
    )
  ).toBeVisible();
  await expect(page.getByRole("list", { name: /Journey for/ })).toHaveCount(0);
});

test("temporary verification failure keeps the signup challenge recoverable", async ({
  page
}) => {
  const state = await mockAccountJourney(page, { loginFailures: 1 });
  await page.goto("/register?path=organization");
  for (const [label, value] of Object.entries({
    "First name": "Sarah",
    "Last name": "Vance",
    "Email address": "sarah@example.test",
    Password: "test-password-long-enough",
    "Confirm password": "test-password-long-enough"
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
  await expect(page.getByRole("alert")).toContainText(
    "Account verification is temporarily unavailable"
  );
  await expect(page.getByLabel("Email verification code")).toBeVisible();
  await page
    .getByRole("button", { name: "Verify and create account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace\/apply\?path=organization$/);
  expect(
    state.requests.filter((r) => r.path === "/auth/register")
  ).toHaveLength(1);
  expect(
    state.requests.filter((r) => r.path === "/auth/register/verify")
  ).toHaveLength(2);
});

test("recovery pages preserve the intended path, use generic email confirmation and handle invalid reset links", async ({
  page
}, testInfo) => {
  const state = await mockAccountJourney(page);
  await page.goto("/sign-in?path=individual");
  await page.getByLabel("Email address").fill("sarah@example.test");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByLabel("Email address")).toHaveValue(
    "sarah@example.test"
  );
  await page.getByRole("button", { name: "Send reset instructions" }).click();
  await expect(page.getByRole("status")).toContainText("If an account matches");
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(/sign-in\?path=individual$/);
  await page.goto("/reset-password?token=invalid");
  await expect(
    page.getByRole("heading", { name: "This reset link is invalid" })
  ).toBeVisible();
  expect(
    state.requests.filter((r) => r.path === "/auth/reset-password")
  ).toHaveLength(0);
  await page.goto(`/reset-password?token=${"a".repeat(64)}&path=individual`);
  await page
    .getByLabel("New password", { exact: true })
    .fill("another-password");
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill("another-password");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/sign-in\?path=individual$/);
  await expect(page.getByRole("status")).toContainText("Password updated");
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("recovery-mobile.png"),
    fullPage: true
  });
});

test("legacy account links retain context while redirecting into the single journey and application flow", async ({
  page
}) => {
  await mockAccountJourney(page, { authenticated: true });
  await page.goto(
    `/workspace/organizations?organizationId=${organizationId}#apply`
  );
  await expect(page).toHaveURL(
    new RegExp(
      `/workspace/apply\\?organizationId=${organizationId}&path=individual#apply$`
    )
  );
  await expect(
    page.getByRole("button", { name: /Apex Global Technologies/ })
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/workspace/memberships?source=legacy#history");
  await expect(page).toHaveURL(/workspace\/journey\?source=legacy#history$/);
});
