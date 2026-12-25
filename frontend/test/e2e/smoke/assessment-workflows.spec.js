/* global window, document */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";
const courseId = "111111111111111111111111",
  assessmentId = "222222222222222222222222",
  attemptId = "333333333333333333333333",
  questionnaireId = "444444444444444444444444",
  learnerId = "555555555555555555555555";
const question = (id = "q1") => ({
  questionId: id,
  questionText: id === "q1" ? "Choose a safe action" : "Choose the next action",
  options: [
    { optionId: "a", text: "Verify first" },
    { optionId: "b", text: "Skip verification" }
  ],
  correctOptionId: "a",
  explanation: "Trainer answer key",
  marks: 2
});
const assessment = () => ({
  id: assessmentId,
  _id: assessmentId,
  title: "Safety knowledge check",
  description: "Read each question carefully.",
  kind: "subject",
  subject: "Safety",
  status: "draft",
  version: 1,
  __v: 0,
  questions: [question()],
  totalMarks: 2,
  passingPercentage: 50,
  durationMinutes: 10,
  maxAttempts: 2
});
async function courseApi(page, role = "trainer") {
  await mockWorkspace(page, { role });
  const course = {
    id: courseId,
    _id: courseId,
    title: "Safety training",
    trainer: userId,
    status: "published"
  };
  await page.route("**/api/v1/courses?*", (route) =>
    route.fulfill({
      json: envelope([course], { page: 1, total: 1, totalPages: 1 })
    })
  );
  await page.route("**/api/v1/enrollments?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: "enrollment",
            course,
            status: "enrolled",
            trainee: { id: learnerId, firstName: "Asha", lastName: "Learner" }
          }
        ],
        { page: 1, total: 1, totalPages: 1 }
      )
    })
  );
  await page.route(`**/api/v1/courses/${courseId}/enrollments?*`, (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: "enrollment",
            course: courseId,
            status: "enrolled",
            trainee: { id: learnerId, firstName: "Asha", lastName: "Learner" }
          }
        ],
        { page: 1, total: 1, totalPages: 1 }
      )
    })
  );
}
async function editorApi(page) {
  await courseApi(page);
  const state = {
    item: assessment(),
    writes: [],
    conflict: false,
    bank: {
      _id: "666666666666666666666666",
      subject: "Safety",
      topic: "Practice",
      difficulty: "medium",
      question: question("bank-original"),
      revision: 0
    },
    bankWrites: [],
    bankConflict: false,
    archived: false
  };
  await page.route(`**/api/v1/courses/${courseId}/assessments?*`, (route) =>
    route.fulfill({
      json: envelope([state.item], { page: 1, total: 1, totalPages: 1 })
    })
  );
  await page.route(`**/api/v1/assessments/${assessmentId}`, (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      state.writes.push(body);
      if (state.conflict) {
        state.conflict = false;
        state.item = { ...state.item, title: "Server changed draft", __v: 1 };
        return route.fulfill({
          status: 409,
          json: {
            success: false,
            message: "This draft changed. Reload before saving your edits.",
            error: { code: "ASSESSMENT_DRAFT_CONFLICT" }
          }
        });
      }
      state.item = { ...state.item, ...body, __v: state.item.__v + 1 };
    }
    return route.fulfill({ json: envelope(state.item) });
  });
  await page.route(`**/api/v1/courses/${courseId}/question-bank**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/archive")) {
      state.archived = true;
      return route.fulfill({ json: envelope(state.bank) });
    }
    if (path.endsWith(state.bank._id)) {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        state.bankWrites.push(body);
        if (state.bankConflict) {
          state.bankConflict = false;
          state.bank = {
            ...state.bank,
            revision: 1,
            question: question("bank-original")
          };
          return route.fulfill({
            status: 409,
            json: {
              success: false,
              message: "This question changed. Reload before editing.",
              error: { code: "QUESTION_BANK_CONFLICT" }
            }
          });
        }
        state.bank = {
          ...state.bank,
          ...body,
          revision: body.expectedRevision + 1
        };
      }
      return route.fulfill({ json: envelope(state.bank) });
    }
    return route.fulfill({
      json: envelope(state.archived ? [] : [state.bank], {
        page: 1,
        total: state.archived ? 0 : 1,
        totalPages: 1
      })
    });
  });
  return state;
}
test("quiz preview retains local edits; conflict reload uses the current draft revision", async ({
  page
}) => {
  const state = await editorApi(page);
  state.conflict = true;
  await page.goto(`/workspace/assessments?courseId=${courseId}`);
  await page
    .getByRole("button", { name: "Actions for Safety knowledge check" })
    .click();
  await page.getByRole("menuitem", { name: "Edit assessment" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Edit draft assessment",
    exact: true
  });
  await dialog
    .getByLabel("Title", { exact: true })
    .fill("My local draft title");
  await dialog
    .getByRole("button", { name: "Preview assessment", exact: true })
    .click();
  await expect(
    dialog.getByRole("heading", { name: "My local draft title" })
  ).toBeVisible();
  expect(state.writes).toHaveLength(0);
  await dialog
    .getByRole("button", { name: "Return to assessment editor" })
    .click();
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "My local draft title"
  );
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("Reload before saving");
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "My local draft title"
  );
  await dialog.getByRole("button", { name: "Reload assessment draft" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Reload draft", exact: true })
    .click();
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
    "Server changed draft"
  );
  await dialog
    .getByLabel("Title", { exact: true })
    .fill("Resolved assessment draft");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect(state.writes.map((body) => body.expectedRevision)).toEqual([0, 1]);
});
test("bank editing recovers a conflict and copies the saved question independently", async ({
  page
}) => {
  const state = await editorApi(page);
  state.bankConflict = true;
  await page.goto(`/workspace/assessments?courseId=${courseId}`);
  await page
    .getByRole("button", { name: "Actions for Safety knowledge check" })
    .click();
  await page.getByRole("menuitem", { name: "Edit assessment" }).click();
  const assessmentDialog = page.getByRole("dialog", {
    name: "Edit draft assessment",
    exact: true
  });
  const bankDialog = page.getByRole("dialog", {
    name: "Reusable question bank",
    exact: true
  });
  const dialog = page.getByRole("dialog", {
    name: "Edit bank question",
    exact: true
  });
  await assessmentDialog
    .getByText("Reusable question bank", { exact: true })
    .click();
  await bankDialog.getByRole("button", { name: "Edit bank question" }).click();
  await dialog.getByLabel("Bank question text").fill("Local bank wording");
  await dialog.getByRole("button", { name: "Save bank question" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Reload before editing"
  );
  await expect(dialog.getByLabel("Bank question text")).toHaveValue(
    "Local bank wording"
  );
  await dialog.getByRole("button", { name: "Reload bank question" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Reload question", exact: true })
    .click();
  await expect(dialog.getByLabel("Bank question text")).toHaveValue(
    "Choose the next action"
  );
  await dialog.getByLabel("Bank question text").fill("Final reusable wording");
  await dialog.getByRole("button", { name: "Save bank question" }).click();
  await expect(dialog.getByLabel("Bank question text")).toBeHidden();
  await bankDialog
    .getByRole("button", { name: "Add a copy to assessment" })
    .click();
  await bankDialog.getByRole("button", { name: "Close panel" }).click();
  await expect(
    assessmentDialog.getByLabel("Question text", { exact: true }).nth(1)
  ).toHaveValue("Final reusable wording");
  await assessmentDialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(assessmentDialog).toBeHidden();
  expect(state.bankWrites.map((body) => body.expectedRevision)).toEqual([0, 1]);
  expect(state.writes[0].questions[1].questionId).not.toBe(
    state.bank.question.questionId
  );
});

test("new assessment questions require an explicit correct-answer selection", async ({
  page
}) => {
  await courseApi(page);
  let created;
  await page.route(`**/api/v1/courses/${courseId}/assessments?*`, (route) =>
    route.fulfill({
      json: envelope(created ? [created] : [], {
        page: 1,
        total: created ? 1 : 0,
        totalPages: 1
      })
    })
  );
  await page.route(`**/api/v1/courses/${courseId}/assessments`, (route) => {
    if (route.request().method() === "POST") {
      created = {
        ...route.request().postDataJSON(),
        id: assessmentId,
        _id: assessmentId,
        status: "draft",
        version: 1,
        __v: 0,
        totalMarks: 1
      };
      return route.fulfill({ status: 201, json: envelope(created) });
    }
    return route.fulfill({ json: envelope([]) });
  });
  await page.route(`**/api/v1/courses/${courseId}/question-bank**`, (route) =>
    route.fulfill({
      json: envelope([], { page: 1, total: 0, totalPages: 1 })
    })
  );
  await page.goto(`/workspace/assessments?courseId=${courseId}`);
  await page
    .getByRole("button", { name: "Create assessment", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Create assessment",
    exact: true
  });
  await dialog.getByLabel("Title", { exact: true }).fill("Explicit answer key");
  await dialog
    .getByLabel("Question text", { exact: true })
    .fill("Choose the correct response.");
  await dialog
    .getByLabel("Question 1, option 1", { exact: true })
    .fill("First response");
  await dialog
    .getByLabel("Question 1, option 2", { exact: true })
    .fill("Second response");
  await expect(
    dialog.getByRole("radio", { name: "Mark option 1 as correct" })
  ).not.toBeChecked();
  await expect(
    dialog.getByText("Select the radio button beside the correct answer.")
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Create draft", exact: true })
    .click();
  expect(created).toBeUndefined();
  await expect(
    dialog.getByText("Select the radio button beside the correct answer.")
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Add option", exact: true }).click();
  await dialog
    .getByLabel("Question 1, option 3", { exact: true })
    .fill("Third response");
  await dialog.getByRole("radio", { name: "Mark option 2 as correct" }).check();
  await dialog.getByRole("button", { name: "Remove option 2" }).click();
  await expect(
    dialog.getByRole("radio", { name: "Mark option 1 as correct" })
  ).not.toBeChecked();
  await expect(
    dialog.getByText("Select the radio button beside the correct answer.")
  ).toBeVisible();
  await dialog.getByRole("radio", { name: "Mark option 1 as correct" }).check();
  await dialog
    .getByRole("button", { name: "Create draft", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect(created.questions[0].correctOptionId).toBe(
    created.questions[0].options[0].optionId
  );
});

async function attemptApi(page) {
  await courseApi(page, "trainee");
  const snapshot = {
    title: "Safety knowledge check",
    description: "Read each question carefully.",
    questions: [question(), question("q2")].map((item) => {
      const safe = { ...item };
      delete safe.correctOptionId;
      delete safe.explanation;
      return safe;
    }),
    totalMarks: 4,
    passingPercentage: 50,
    durationMinutes: 10
  };
  const state = {
    attempt: {
      id: attemptId,
      _id: attemptId,
      assessment: assessmentId,
      attemptNumber: 1,
      assessmentVersion: 1,
      answerRevision: 0,
      assessmentSnapshot: snapshot,
      answers: [],
      status: "in_progress",
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      totalMarks: 4,
      score: null,
      percentage: null
    },
    failSave: false,
    failSubmitResponse: false,
    saves: 0,
    starts: 0
  };
  await page.route(`**/api/v1/assessments/${assessmentId}`, (route) =>
    route.fulfill({ json: envelope({ ...assessment(), status: "published" }) })
  );
  await page.route(
    `**/api/v1/assessments/${assessmentId}/attempts`,
    (route) => {
      state.starts += 1;
      return route.fulfill({ status: 201, json: envelope(state.attempt) });
    }
  );
  await page.route(`**/api/v1/assessment-attempts/${attemptId}**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/answers")) {
      expect(route.request().headers()["x-organization-id"]).toBe(
        organizationId
      );
      state.saves += 1;
      if (state.failSave)
        return route.fulfill({
          status: 503,
          json: {
            success: false,
            message: "Your connection was interrupted.",
            error: { code: "TEMPORARILY_UNAVAILABLE" }
          }
        });
      const body = route.request().postDataJSON();
      expect(body.expectedRevision).toBe(state.attempt.answerRevision);
      state.attempt = {
        ...state.attempt,
        answers: body.answers,
        answerRevision: body.expectedRevision + 1
      };
    }
    if (path.endsWith("/submit")) {
      state.attempt = {
        ...state.attempt,
        status: "evaluated",
        score: 4,
        percentage: 100,
        review: {
          available: true,
          questions: [
            {
              questionId: "q1",
              correctOptionText: "Verify first",
              selectedOptionId: "a",
              isCorrect: true,
              marksAwarded: 2,
              maxMarks: 2,
              explanation: "Verify before acting."
            },
            {
              questionId: "q2",
              correctOptionText: "Verify first",
              selectedOptionId: "a",
              isCorrect: true,
              marksAwarded: 2,
              maxMarks: 2,
              explanation: "Check the facts first."
            }
          ]
        }
      };
      if (state.failSubmitResponse) {
        state.failSubmitResponse = false;
        return route.fulfill({
          status: 503,
          json: {
            success: false,
            message: "Submission response was interrupted."
          }
        });
      }
    }
    return route.fulfill({ json: envelope(state.attempt) });
  });
  return state;
}
test("answers autosave, flush before navigation, resume and submit from the original attempt", async ({
  page
}) => {
  const state = await attemptApi(page);
  await page.goto(`/learn/assessments/${assessmentId}/take`);
  await expect(page.getByText("10 minutes", { exact: true })).toBeVisible();
  const backToAssessments = page.getByRole("link", {
    name: "Back to assessments"
  });
  await backToAssessments.click();
  await expect(page).toHaveURL(/workspace\/assessments$/);
  await page.goto(`/learn/assessments/${assessmentId}/take`);
  await page
    .getByRole("button", { name: "Start assessment", exact: true })
    .click();
  await page.getByRole("radio", { name: "Verify first" }).check();
  await expect.poll(() => state.attempt.answerRevision).toBe(1);
  const leave = page.getByRole("alertdialog", {
    name: "Leave this assessment?"
  });
  await backToAssessments.click();
  await expect(leave).toBeVisible();
  await leave.getByRole("button", { name: "Stay here" }).click();
  await expect(leave).toBeHidden();
  await expect(page).toHaveURL(/\/take$/);
  await page.getByRole("button", { name: "Next question" }).click();
  await page.getByRole("radio", { name: "Verify first" }).check();
  await backToAssessments.click();
  await leave
    .getByRole("button", { name: /^(Save and leave|Leave assessment)$/ })
    .click();
  await expect(page).toHaveURL(/workspace\/assessments$/);
  expect(state.attempt.answers.every((a) => a.selectedOptionId === "a")).toBe(
    true
  );
  await page.goto(`/learn/assessments/${assessmentId}/take`);
  await page
    .getByRole("button", { name: "Start assessment", exact: true })
    .click();
  await expect(page.getByRole("radio", { name: "Verify first" })).toBeChecked();
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByRole("radio", { name: "Verify first" })).toBeChecked();
  await page
    .getByRole("button", { name: "Submit assessment", exact: true })
    .click();
  await page
    .getByRole("alertdialog", { name: "Submit assessment?" })
    .getByRole("button", { name: "Submit assessment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Assessment result" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Answer review" })
  ).toBeVisible();
  await expect(page.getByText("Verify before acting.")).toBeVisible();
  await expect(
    page.getByText("Correct answer", { exact: true }).first()
  ).toBeVisible();
  expect(state.starts).toBe(2);
  expect(state.attempt.assessmentVersion).toBe(1);
});
test("a stored submission recovers after its response is lost", async ({
  page
}) => {
  const state = await attemptApi(page);
  state.failSubmitResponse = true;
  await page.goto(`/learn/assessments/${assessmentId}/take`);
  await page
    .getByRole("button", { name: "Start assessment", exact: true })
    .click();
  await page.getByRole("radio", { name: "Verify first" }).check();
  await page
    .getByRole("button", { name: "Submit assessment", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Submit assessment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Assessment result", exact: true })
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(state.attempt.status).toBe("evaluated");
  expect(state.starts).toBe(1);
});

test("a failed autosave keeps selections and navigation waits for a successful retry", async ({
  page
}) => {
  const state = await attemptApi(page);
  state.failSave = true;
  await page.goto(`/learn/assessments/${assessmentId}/take`);
  await page
    .getByRole("button", { name: "Start assessment", exact: true })
    .click();
  await page.getByRole("radio", { name: "Verify first" }).check();
  await expect(page.getByRole("alert")).toContainText(
    "connection was interrupted"
  );
  await expect(page.getByRole("radio", { name: "Verify first" })).toBeChecked();
  await page.getByRole("link", { name: "Back to assessments" }).click();
  await page
    .getByRole("alertdialog", { name: "Leave this assessment?" })
    .getByRole("button", { name: "Save and leave" })
    .click();
  const failedSave = page.getByRole("alertdialog", {
    name: "Couldn’t save assessment answers"
  });
  await expect(failedSave).toBeVisible();
  await expect(page).toHaveURL(/\/take$/);
  state.failSave = false;
  await failedSave.getByRole("button", { name: "Retry and leave" }).click();
  await expect(page).toHaveURL(/workspace\/assessments$/);
  expect(state.attempt.answers[0].selectedOptionId).toBe("a");
});
const questionnaire = () => ({
  id: questionnaireId,
  title: "Learning needs",
  description: "Help your trainer plan the session.",
  revision: 0,
  status: "published",
  questions: [
    {
      id: "needs",
      prompt: "What would help you learn?",
      type: "text",
      required: true,
      options: []
    },
    {
      id: "confidence",
      prompt: "Rate your confidence",
      type: "rating",
      required: true,
      options: []
    }
  ],
  opensAt: null,
  closesAt: null,
  assignedTrainees: [learnerId],
  assignedCount: 1,
  submittedCount: 0
});
async function questionnaireApi(page, role) {
  await courseApi(page, role);
  const state = {
    item: questionnaire(),
    response: null,
    writes: [],
    failRead: false,
    created: false
  };
  await page.route(
    `**/api/v1/courses/${courseId}/questionnaires**`,
    (route) => {
      const path = new URL(route.request().url()).pathname,
        method = route.request().method();
      if (path.endsWith("/responses"))
        return route.fulfill({
          json: envelope([], {
            page: 1,
            total: 0,
            totalPages: 1,
            summary: { assigned: 1, submitted: 0, pending: 1 }
          })
        });
      if (path.includes("/my-response")) {
        if (method === "GET" && state.failRead)
          return route.fulfill({
            status: 503,
            json: {
              success: false,
              message: "Response reload temporarily failed."
            }
          });
        if (method !== "GET") {
          const body = route.request().postDataJSON();
          state.writes.push(body);
          state.response = {
            _id: "response",
            revision: body.expectedRevision + 1,
            answers: body.answers,
            status: path.endsWith("/submit") ? "submitted" : "draft",
            submittedAt: path.endsWith("/submit")
              ? new Date().toISOString()
              : null
          };
        }
        return route.fulfill({ json: envelope(state.response) });
      }
      if (path.endsWith("/publish")) {
        state.item = {
          ...state.item,
          status: "published",
          revision: state.item.revision + 1
        };
        return route.fulfill({ json: envelope(state.item) });
      }
      if (path.endsWith(questionnaireId) && method === "PUT") {
        const body = route.request().postDataJSON();
        state.item = {
          ...state.item,
          ...body,
          revision: body.expectedRevision + 1,
          assignedCount: body.assignedTrainees.length
        };
        return route.fulfill({ json: envelope(state.item) });
      }
      if (path.endsWith(questionnaireId))
        return route.fulfill({ json: envelope(state.item) });
      if (method === "POST") {
        const body = route.request().postDataJSON();
        state.created = true;
        state.item = {
          ...state.item,
          ...body,
          id: questionnaireId,
          revision: 0,
          status: "draft",
          assignedCount: body.assignedTrainees.length
        };
        return route.fulfill({ status: 201, json: envelope(state.item) });
      }
      return route.fulfill({
        json: envelope(
          role === "trainer" && !state.created ? [] : [state.item],
          { page: 1, total: 1, totalPages: 1 }
        )
      });
    }
  );
  return state;
}
for (const width of [360, 768, 1440]) {
  test(`assessment navigation and answers fit at ${width}px`, async ({
    page
  }, testInfo) => {
    await attemptApi(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/learn/assessments/${assessmentId}/take`);
    await page
      .getByRole("button", { name: "Start assessment", exact: true })
      .click();
    await expect(
      page.getByRole("navigation", { name: "Assessment question navigation" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Next question" }).click();
    await expect(
      page.getByRole("heading", { name: "2. Choose the next action" })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`assessment-attempt-${width}.png`),
      fullPage: true
    });
  });
}
test("questionnaire responses fit a small mobile screen", async ({
  page
}, testInfo) => {
  await questionnaireApi(page, "trainee");
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto(
    `/workspace/assessments?view=questionnaires&courseId=${courseId}&questionnaireId=${questionnaireId}`
  );
  await expect(
    page.getByRole("textbox", { name: /What would help you learn/ })
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("questionnaire-response-360.png"),
    fullPage: true
  });
});

test("trainer creates an ungraded questionnaire, assigns a learner and publishes", async ({
  page
}) => {
  const state = await questionnaireApi(page, "trainer");
  await page.goto(
    `/workspace/assessments?view=questionnaires&courseId=${courseId}`
  );
  await page
    .getByRole("button", { name: "Create questionnaire", exact: true })
    .click();
  await page
    .getByLabel("Questionnaire title", { exact: true })
    .fill("Learning needs");
  await page
    .getByLabel("Questionnaire question 1", { exact: true })
    .fill("What would help you learn?");
  await page.getByRole("checkbox", { name: "Asha Learner" }).check();
  await page
    .getByRole("button", { name: "Create questionnaire draft" })
    .click();
  await expect(
    page.getByRole("button", { name: "Publish questionnaire", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Publish questionnaire", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm publication" }).click();
  await expect(
    page.getByRole("button", { name: "Publish questionnaire", exact: true })
  ).toBeHidden();
  expect(state.item.assignedTrainees).toEqual([learnerId]);
  expect(state.item.questions[0].correctOptionId).toBeUndefined();
  await expect(
    page.getByRole("heading", { name: "Submitted response report" })
  ).toBeVisible();
});
test("trainer can remove a withdrawn learner from an existing questionnaire draft", async ({
  page
}) => {
  const state = await questionnaireApi(page, "trainer");
  state.created = true;
  state.item.status = "draft";
  await page.route("**/api/v1/enrollments?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: "enrollment",
            course: courseId,
            status: "withdrawn",
            trainee: { id: learnerId, firstName: "Asha", lastName: "Learner" }
          }
        ],
        { page: 1, total: 1, totalPages: 1 }
      )
    })
  );
  await page.goto(
    `/workspace/assessments?view=questionnaires&courseId=${courseId}&questionnaireId=${questionnaireId}`
  );
  await page
    .getByRole("button", { name: "Edit questionnaire draft", exact: true })
    .click();
  const checkbox = page.getByRole("checkbox", {
    name: /Asha Learner.*withdrawn/
  });
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await expect(checkbox).toBeDisabled();
  await page
    .getByRole("button", { name: "Save questionnaire draft", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Edit questionnaire draft", exact: true })
  ).toBeVisible();
  expect(state.item.assignedTrainees).toEqual([]);
});

test("learner questionnaire draft survives reload, retains edits on failure and submits separately from quizzes", async ({
  page
}) => {
  const state = await questionnaireApi(page, "trainee");
  await page.goto(
    `/workspace/assessments?view=questionnaires&courseId=${courseId}&questionnaireId=${questionnaireId}`
  );
  const written = page.getByRole("textbox", {
    name: /What would help you learn/
  });
  await written.fill("More exercises");
  await page
    .getByRole("button", { name: "Save questionnaire answers" })
    .click();
  await expect(
    page.getByText("Your questionnaire draft has been saved.", { exact: true })
  ).toBeVisible();
  await page.reload();
  await expect(written).toHaveValue("More exercises");
  await written.fill("My unsaved response");
  state.failRead = true;
  await page
    .getByRole("button", { name: "Reload saved questionnaire response" })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Reload answers", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "reload temporarily failed"
  );
  await expect(written).toHaveValue("My unsaved response");
  state.failRead = false;
  await page
    .getByRole("combobox", { name: /Rate your confidence/ })
    .selectOption("4");
  await page
    .getByRole("button", { name: "Submit questionnaire response", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm response submission" })
    .click();
  await expect(written).toBeDisabled();
  await expect(
    page.getByText("Your questionnaire response has been submitted.", {
      exact: true
    })
  ).toBeVisible();
  expect(state.response.status).toBe("submitted");
  expect(state.response.answers[1].value).toBe(4);
  expect(state.writes.map((body) => body.expectedRevision)).toEqual([0, 1]);
});
