import { test, expect } from "@playwright/test";
async function login(page, role) {
  await page.goto("/sign-in");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(`membership.${role}@example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Membership-test-only-password!");
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/auth/login") && r.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const token = (await (await response).json()).data.accessToken;
  await expect(page).not.toHaveURL(/sign-in/);
  return token;
}
test("real membership ending, immediate token revocation, reapplication and approval", async ({
  page,
  browser,
  baseURL
}, testInfo) => {
  test.setTimeout(120000);
  const learnerContext = await browser.newContext({ baseURL }),
    learner = await learnerContext.newPage();
  const learnerToken = await login(learner, "learner");
  await login(page, "admin");
  await page.goto(`/workspace/members/${process.env.MEMBERSHIP_LEARNER_ID}`);
  await page
    .getByRole("button", { name: "End membership", exact: true })
    .click();
  await page
    .getByLabel("Reason for ending membership")
    .fill("The agreed learning engagement has concluded.");
  await page
    .getByRole("button", { name: "Review ending membership", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm end membership", exact: true })
    .click();
  await expect(
    page.getByText(
      "Private profile documents are unavailable after this membership ends."
    )
  ).toBeVisible();
  const blocked = await learner.request.get(
    "http://127.0.0.1:5017/api/v1/enrollments",
    {
      headers: {
        Authorization: `Bearer ${learnerToken}`,
        "X-Organization-Id": process.env.MEMBERSHIP_ORG_ID
      }
    }
  );
  expect(blocked.status()).toBe(403);
  await learner.goto("/workspace/organizations");
  await learner
    .getByRole("button", { name: /Membership lifecycle test/ })
    .click();
  await learner
    .getByRole("button", { name: "Submit membership request", exact: true })
    .click();
  await learner.goto("/workspace/journey");
  await expect(
    learner.getByRole("region", { name: "Membership lifecycle test" })
  ).toBeVisible();
  await expect(
    learner
      .getByRole("region", { name: "Membership lifecycle test" })
      .getByText("In review", { exact: true })
  ).toBeVisible();
  await page.goto("/workspace/membership-requests");
  await page
    .getByRole("button", { name: "Actions for Live Learner", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Approve", exact: true }).click();
  await expect(
    page.getByRole("rowheader", { name: /Live Learner/ })
  ).toHaveCount(0);
  await page.goto(`/workspace/members/${process.env.MEMBERSHIP_LEARNER_ID}`);
  await page
    .getByRole("button", { name: "Membership periods", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Rejoined", exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("membership-real-api-history.png"),
    fullPage: true
  });
  await learnerContext.close();
});
