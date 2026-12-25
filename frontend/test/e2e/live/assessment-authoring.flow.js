import { test, expect } from "@playwright/test";
const courseId = "111111111111111111111111";
async function login(page, role) {
  await page.goto("/sign-in");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(`assessment.${role}@example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Assessment-test-only-password!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  await expect(
    page.getByText("Restoring your session", { exact: true })
  ).toBeHidden({ timeout: 30000 });
}
test("real trainer authors and publishes; learner saves/resumes a quiz and submits a private questionnaire", async ({
  page,
  browser,
  baseURL
}, testInfo) => {
  test.setTimeout(120000);
  // No application APIs, provider responses or database writes are intercepted.
  await login(page, "trainer");
  await page.goto(`/workspace/assessments?courseId=${courseId}`);
  await page
    .getByRole("button", { name: "Create assessment", exact: true })
    .first()
    .click();
  const editor = page.getByRole("dialog", {
    name: "Create assessment",
    exact: true
  });
  await editor
    .getByLabel("Title", { exact: true })
    .fill("Live assessment quiz");
  await editor
    .getByLabel("Question text", { exact: true })
    .fill("Which action protects data?");
  await editor
    .getByLabel("Question 1, option 1", { exact: true })
    .fill("Verify access before sharing");
  await editor
    .getByLabel("Question 1, option 2", { exact: true })
    .fill("Share without checking");
  await editor.getByText("Reusable question bank", { exact: true }).click();
  const bank = page.getByRole("dialog", {
    name: "Reusable question bank",
    exact: true
  });
  await bank
    .getByRole("button", { name: "Save draft question 1 to bank" })
    .click();
  await expect(
    bank.getByRole("button", { name: "Add a copy to assessment" })
  ).toBeVisible();
  await bank.getByRole("button", { name: "Close panel" }).click();
  await editor
    .getByRole("button", { name: "Preview assessment", exact: true })
    .click();
  await expect(
    editor.getByRole("heading", { name: "Live assessment quiz", exact: true })
  ).toBeVisible();
  await editor
    .getByRole("button", { name: "Return to assessment editor" })
    .click();
  await editor
    .getByRole("button", { name: "Create draft", exact: true })
    .click();
  await expect(editor).toBeHidden();
  const assessmentActions = page.getByRole("button", {
    name: "Actions for Live assessment quiz",
    exact: true
  });
  await assessmentActions.click();
  await page.getByRole("menuitem", { name: "Publish assessment" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Publish assessment", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Actions for Live assessment quiz",
      exact: true
    })
  ).toBeVisible();
  await assessmentActions.click();
  await expect(
    page.getByRole("menuitem", { name: "Create new version", exact: true })
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await page
    .getByRole("button", { name: "Trainer questionnaires", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create questionnaire", exact: true })
    .click();
  await page
    .getByLabel("Questionnaire title", { exact: true })
    .fill("Live learning needs");
  await page
    .getByLabel("Questionnaire question 1", { exact: true })
    .fill("What would help your learning?");
  await page
    .getByRole("checkbox", { name: "Live Learner", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Add questionnaire question", exact: true })
    .click();
  await page
    .getByLabel("Questionnaire question 2", { exact: true })
    .fill("Rate your confidence");
  await page
    .getByRole("combobox", { name: "Question 2 response type", exact: true })
    .selectOption("rating");
  await page
    .getByRole("button", { name: "Create questionnaire draft", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Publish questionnaire", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm publication", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Publish questionnaire", exact: true })
  ).toBeHidden();

  const learnerContext = await browser.newContext({ baseURL });
  const learner = await learnerContext.newPage();
  try {
    await login(learner, "learner");
    await learner.goto(`/workspace/assessments?courseId=${courseId}`);
    await expect(
      learner.getByRole("heading", { name: "Assessments", exact: true })
    ).toBeVisible();
    await learner
      .getByRole("button", {
        name: "Actions for Live assessment quiz",
        exact: true
      })
      .click();
    await learner
      .getByRole("menuitem", { name: "Open assessment", exact: true })
      .click();
    const attemptPath = learner.url();
    await learner
      .getByRole("button", { name: "Start assessment", exact: true })
      .click();
    const saved = learner.waitForResponse(
      (response) =>
        response.url().endsWith("/answers") &&
        response.request().method() === "PATCH" &&
        response.status() === 200
    );
    await learner
      .getByRole("radio", { name: "Verify access before sharing", exact: true })
      .check();
    await saved;
    await expect(learner.getByText(/All answers saved/)).toBeVisible();
    await learner.goto(attemptPath);
    await learner
      .getByRole("button", { name: "Start assessment", exact: true })
      .click();
    await expect(
      learner.getByRole("radio", {
        name: "Verify access before sharing",
        exact: true
      })
    ).toBeChecked();
    await learner
      .getByRole("button", { name: "Submit assessment", exact: true })
      .click();
    await learner
      .getByRole("alertdialog")
      .getByRole("button", { name: "Submit assessment", exact: true })
      .click();
    await expect(
      learner.getByRole("heading", { name: "Assessment result", exact: true })
    ).toBeVisible();
    await expect(learner.getByText("Passed", { exact: true })).toBeVisible();

    const questionnairePath = `/workspace/assessments?courseId=${courseId}&view=questionnaires`;
    await learner.goto(questionnairePath);
    await learner
      .getByRole("button", { name: "Open questionnaire", exact: true })
      .click();
    const written = learner.getByRole("textbox", {
      name: /What would help your learning/
    });
    await written.fill("More guided practice");
    await learner
      .getByRole("combobox", { name: /Rate your confidence/ })
      .selectOption("4");
    await learner
      .getByRole("button", { name: "Save questionnaire answers", exact: true })
      .click();
    await expect(
      learner.getByText("Your questionnaire draft has been saved.", {
        exact: true
      })
    ).toBeVisible();
    await learner.goto(questionnairePath);
    await learner
      .getByRole("button", { name: "Open questionnaire", exact: true })
      .click();
    await expect(written).toHaveValue("More guided practice");
    await learner
      .getByRole("button", {
        name: "Submit questionnaire response",
        exact: true
      })
      .click();
    await learner
      .getByRole("button", { name: "Confirm response submission", exact: true })
      .click();
    await expect(written).toBeDisabled();
    await expect(
      learner.getByText("Your questionnaire response has been submitted.", {
        exact: true
      })
    ).toBeVisible();
    await learner.screenshot({
      path: testInfo.outputPath("learner-submitted-assessment.png"),
      fullPage: true
    });

    await page.goto(
      `/workspace/assessments?courseId=${courseId}&view=questionnaires`
    );
    await page
      .getByRole("button", { name: "Open questionnaire", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Submitted response report",
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByText("More guided practice", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(/1 submitted · 0 pending · 1 assigned/)
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("trainer-response-report.png"),
      fullPage: true
    });
  } finally {
    await learnerContext.close();
  }
});
