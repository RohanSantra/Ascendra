import { test, expect } from "@playwright/test";
async function login(page, role) {
  await page.goto("/sign-in");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(`matching.${role}@example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Matching-test-only-password!");
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/auth/login") && r.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const data = (await (await response).json()).data;
  await expect(page).not.toHaveURL(/sign-in/);
  return data.accessToken;
}

test("real trainer links evidence; admin verifies, approves eligibility, matches and assigns through the UI", async ({
  page,
  browser,
  baseURL
}, testInfo) => {
  test.setTimeout(120000);
  // No application APIs or provider responses are intercepted. Only base identities are seeded.
  const adminContext = await browser.newContext({ baseURL });
  const admin = await adminContext.newPage();
  const token = await login(admin, "admin");
  async function create(path, body) {
    const response = await admin.request.post(
      `http://127.0.0.1:5016/api/v1${path}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Organization-Id": process.env.TRAINER_MATCHING_ORG_ID
        },
        data: body
      }
    );
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json()).data;
  }
  // Catalog/config/requirement setup uses the real administrator APIs.
  const competency = await create("/competencies", {
    name: "Software Development"
  });
  const skill = await create("/skills", {
    name: "JavaScript",
    competencies: [competency.id]
  });
  await create("/matching-config", {
    weights: {
      competency: 1,
      skills: 0,
      qualification: 0,
      experience: 0,
      teaching: 0,
      certification: 0
    }
  });
  const requirement = (
    await create("/training-requirements", {
      title: "Live Software Trainer",
      status: "ready",
      competencies: [
        { competency: competency.id, minLevel: 1, mustHave: true }
      ],
      requiredSkills: [{ skill: skill.id, mustHave: true }]
    })
  ).requirement;
  await login(page, "trainer");
  await page.goto("/workspace/competency-evidence");
  await page.getByRole("button", { name: "Add evidence", exact: true }).click();
  await page
    .getByLabel("Evidence title", { exact: true })
    .fill("Live Computer Science Degree");
  await page.getByLabel(/Qualification name/).fill("BSc Computer Science");
  await page.getByLabel(/Institution/).fill("Test University");
  await page
    .getByRole("checkbox", { name: "Software Development", exact: true })
    .check();
  await page.getByRole("checkbox", { name: "JavaScript", exact: true }).check();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page
      .getByLabel("Evidence title", { exact: true })
      .evaluate(
        (element) =>
          element.getBoundingClientRect().right <=
          element.closest("form").getBoundingClientRect().right + 1
      )
  ).toBe(true);
  await page
    .locator("body")
    .evaluate((element) => element.ownerDocument.defaultView.scrollTo(0, 0));
  expect(
    await page
      .locator("html")
      .evaluate((element) => element.scrollWidth <= element.clientWidth)
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("mobile-evidence-form.png"),
    fullPage: true
  });
  await page
    .getByRole("button", { name: "Submit evidence", exact: true })
    .click();
  await expect(
    page.getByRole("rowheader", { name: /Live Computer Science Degree/ })
  ).toBeVisible();
  await expect(
    page.getByText("Awaiting verification", { exact: true }).last()
  ).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({
    path: testInfo.outputPath("trainer-submitted.png"),
    fullPage: true
  });

  await admin.goto("/workspace/evidence-verification");
  await admin
    .getByRole("button", { name: /View details|Review details|Show details/ })
    .first()
    .click();
  await expect(
    admin.getByText("Software Development", { exact: true })
  ).toBeVisible();
  await expect(admin.getByText("JavaScript", { exact: true })).toBeVisible();
  await admin.screenshot({
    path: testInfo.outputPath("admin-review.png"),
    fullPage: true
  });
  await admin
    .getByRole("button", { name: /Verify evidence|Approve evidence/ })
    .first()
    .click();
  await expect(
    admin.getByRole("heading", {
      name: "Live Computer Science Degree",
      exact: true
    })
  ).toBeHidden();
  await admin.goto("/workspace/trainer-approvals");
  await expect(
    admin.getByText("Restoring your session", { exact: true })
  ).toBeHidden({ timeout: 30000 });
  await expect(
    admin.getByRole("heading", { name: "Trainer approvals", exact: true })
  ).toBeVisible();
  await admin
    .getByRole("button", { name: "Actions for Live Trainer", exact: true })
    .click();
  await admin
    .getByRole("menuitem", { name: "Approve trainer", exact: true })
    .click();
  await expect(
    admin.getByRole("rowheader", { name: /Live Trainer/ })
  ).toBeHidden();

  await page.goto("/workspace/trainer-profiles");
  await expect(
    page.getByText("Software Development", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("1 verified of 1 evidence records", { exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("trainer-summary.png"),
    fullPage: true
  });
  await admin.goto("/workspace/matching");
  await admin
    .getByLabel("Training requirement", { exact: true })
    .selectOption(requirement.id);
  await admin
    .getByRole("button", { name: "Execute matching", exact: true })
    .click();
  await expect(
    admin.getByRole("button", { name: "Assign trainer", exact: true })
  ).toBeVisible();
  await admin
    .getByRole("button", { name: "Assign trainer", exact: true })
    .click();
  await admin.getByLabel("Start date", { exact: true }).fill("2027-01-01");
  await admin.getByLabel("End date", { exact: true }).fill("2027-01-03");
  await admin
    .getByRole("button", { name: /Confirm assignment|Create assignment/ })
    .click();
  await expect(
    admin.getByText("Assignment created", { exact: true })
  ).toBeVisible();
  await admin.screenshot({
    path: testInfo.outputPath("matched-assigned.png"),
    fullPage: true
  });
  await testInfo.attach("linked-evidence-workflow", {
    path: testInfo.outputPath("matched-assigned.png"),
    contentType: "image/png"
  });
  await page.goto("/workspace/my-assignments");
  await expect(
    page.getByRole("heading", { name: "Live Software Trainer", exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("trainer-assignment.png"),
    fullPage: true
  });
  await adminContext.close();
});
