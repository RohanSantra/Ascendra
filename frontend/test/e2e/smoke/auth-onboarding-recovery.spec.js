/* global document */
import {
  test,
  expect,
  envelope,
  organizationId
} from "../fixtures/auth.fixture.js";
import {
  mockAccountJourney,
  membership,
  signIn
} from "../fixtures/accountJourney.js";

test("an approved administrator signing in from Get started enters the organisation dashboard", async ({
  page
}) => {
  await mockAccountJourney(page, {
    memberships: [membership({ role: "admin", status: "approved" })]
  });
  await page.goto("/get-started?path=organization");
  await page
    .getByRole("region", { name: "I represent an organisation", exact: true })
    .getByRole("link", { name: "Sign in", exact: true })
    .click();
  await signIn(page);
  await expect(page).toHaveURL(/workspace\?start=organization$/);
  await expect(
    page.getByRole("heading", { name: "Organization overview", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Submit organization application",
      exact: true
    })
  ).toHaveCount(0);
});

test("a failed membership status check provides a retry and cannot expose organisation pages", async ({
  page
}) => {
  const state = await mockAccountJourney(page, {
    authenticated: true,
    membershipFailures: 100
  });
  await page.goto("/workspace");
  await expect(page.getByRole("alert")).toContainText(
    "This information is temporarily unavailable"
  );
  expect(
    state.requests.some((request) =>
      request.path.startsWith("/organization-admin/")
    )
  ).toBe(false);
  state.membershipFailures = 0;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your personal account is active" })
  ).toBeVisible();
  await page
    .getByRole("link", { name: "My journey", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your journey hasn't started yet" })
  ).toBeVisible();
});

test("rejected decisions remain visible without granting access and allow a new application", async ({
  page
}, testInfo) => {
  await mockAccountJourney(page, {
    authenticated: true,
    memberships: [
      membership({
        status: "rejected",
        rejectionReason:
          "Please upload the qualification certificate requested by the review team."
      })
    ]
  });
  await page.goto("/workspace/journey");
  await expect(
    page.getByText("Request not approved", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText(
      "Please upload the qualification certificate requested by the review team."
    )
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open workspace", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Apply", exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("journey-rejected-desktop.png"),
    fullPage: true
  });
  await page.goto("/get-started?path=organization");
  await expect(page).toHaveURL(/workspace\?start=organization$/);
  await expect(
    page.getByRole("heading", { name: "Your personal account is active" })
  ).toBeVisible();
});

test("an invitation survives authentication and professional document preparation", async ({
  page
}) => {
  await mockAccountJourney(page);
  const token = "a".repeat(64);
  await page.goto(`/accept-invitation?token=${token}`);
  await expect(page).toHaveURL(/sign-in$/);
  await signIn(page);
  await expect(page).toHaveURL(
    new RegExp(`/accept-invitation\\?token=${token}$`)
  );
  await expect(
    page.getByRole("heading", { name: "Accept your invitation" })
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Upload required documents", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Back to application", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/accept-invitation\\?token=${token}$`)
  );
});

test("public account forms and journey remain readable in dark mode at phone and tablet widths", async ({
  page
}, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await mockAccountJourney(page);
  for (const [width, path, name] of [
    [390, "/sign-in?path=organization", "sign-in-dark-mobile"],
    [820, "/register?path=individual", "register-dark-tablet"],
    [390, "/get-started", "get-started-dark-mobile"]
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth + 1
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`${name}.png`),
      fullPage: true
    });
  }
});

test("an existing organisation application can be reopened only from the account's own record", async ({
  page
}) => {
  const state = await mockAccountJourney(page, {
    authenticated: true,
    memberships: [membership({ role: "admin", orgStatus: "pending" })]
  });
  await page.route(
    `**/api/v1/organizations/applications/${organizationId}`,
    (route) =>
      route.fulfill({
        json: envelope({
          organization: {
            id: organizationId,
            name: "Apex Global Technologies",
            slug: "apex-global",
            description: "Enterprise learning",
            logo: null,
            status: "pending",
            createdAt: "2026-11-26T10:00:00.000Z",
            reviewHistory: []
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
  await page.route(
    "**/api/v1/organizations/applications/ffffffffffffffffffffffff",
    (route) =>
      route.fulfill({
        status: 404,
        json: {
          success: false,
          statusCode: 404,
          message: "This pending application is not available to your account.",
          data: null
        }
      })
  );
  await page.goto(
    `/workspace/organization-application?applicationId=${organizationId}`
  );
  await expect(
    page.getByRole("heading", {
      name: "Supporting documents",
      level: 2
    })
  ).toBeVisible();
  await page.goto(
    "/workspace/apply?path=organization&applicationId=ffffffffffffffffffffffff"
  );
  await expect(
    page.getByText("This pending application is not available to your account.")
  ).toBeVisible();
  expect(
    state.requests.some((request) =>
      request.path.includes("/ffffffffffffffffffffffff/documents")
    )
  ).toBe(false);
});
