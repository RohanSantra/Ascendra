import { test, expect } from "@playwright/test";

test("real login, learning home, study, resume, completion and certificate", async ({
  page
}) => {
  test.setTimeout(120_000);
  // Only provider bytes are substituted. Every application API uses the real
  // Express server, authentication, authorization and disposable MongoDB data.
  await page.route(
    "https://api.cloudinary.com/**/learning-test-cloud/**",
    (route) =>
      route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" })
  );
  await page.goto("/sign-in");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("learning.learner@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Learning-test-only-password!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  await page.goto("/learn");
  await expect(
    page.getByRole("heading", { name: "Your learning, all in one place" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Start learning", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Live lesson 1", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open resource", exact: true })
    .click();
  await expect(page.locator("iframe")).toBeVisible();
  await page
    .getByRole("button", { name: "I have studied this resource", exact: true })
    .click();
  await expect(
    page.getByRole("progressbar", { name: "Overall course completion" })
  ).toHaveAttribute("aria-valuenow", "50");
  await page.getByRole("button", { name: "Next lesson", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Live lesson 2", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open resource", exact: true })
    .click();
  await page
    .getByRole("button", { name: "I have studied this resource", exact: true })
    .click();
  await expect(
    page.getByRole("progressbar", { name: "Overall course completion" })
  ).toHaveAttribute("aria-valuenow", "100");
  await page.goto("/learn/courses/111111111111111111111111");
  await expect(
    page.getByRole("heading", { name: "Live lesson 2", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Complete course",
      exact: true
    })
    .click();
  await page
    .getByRole("link", { name: "View certificate", exact: true })
    .click();
  await expect(
    page.getByText("Real API study journey", { exact: true }).first()
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Learning overview", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace\/learning-console$/);
  await expect(
    page.getByRole("link", { name: "Review course", exact: true })
  ).toBeVisible();
});
