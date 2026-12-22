/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111";
const course = {
  id: courseId,
  title: "Workplace safety foundations",
  description: "A practical introduction to safe work habits.",
  status: "draft",
  category: "Workplace safety",
  trainer: "aaaaaaaaaaaaaaaaaaaaaaaa",
  startDate: "2026-12-01T00:00:00.000Z",
  endDate: "2026-12-20T00:00:00.000Z",
  objectives: ["Recognize common workplace hazards."],
  learningOutcomes: ["Explain how to reduce common risks."]
};
const curriculum = {
  revision: 1,
  publishedVersion: 1,
  sections: [
    {
      id: "section-foundations",
      title: "Foundations",
      modules: [
        {
          id: "module-introduction",
          title: "Getting started",
          lessons: [
            {
              id: "lesson-safety-basics",
              title: "Safety basics",
              description: "Learn the first steps for a safer workplace.",
              required: true,
              materials: []
            }
          ]
        }
      ]
    }
  ],
  requiredAssessments: []
};

for (const width of [390, 768, 1440]) {
  test(`curriculum editing stays usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockWorkspace(page, { role: "admin" });

    let savedContent;
    await page.route(`**/api/v1/courses/${courseId}`, (route) =>
      route.fulfill({ json: envelope({ course }) })
    );
    await page.route(
      `**/api/v1/courses/${courseId}/curriculum`,
      async (route) => {
        if (route.request().method() === "PUT") {
          savedContent = route.request().postDataJSON();
          return route.fulfill({
            json: envelope({ ...curriculum, revision: 2 })
          });
        }

        return route.fulfill({ json: envelope(curriculum) });
      }
    );

    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(`/workspace/courses/${courseId}/curriculum`);

    await expect(
      page.getByRole("heading", {
        name: course.title,
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Curriculum summary" })
    ).toBeVisible();
    await expect(
      page.getByText("Safety basics", { exact: true })
    ).toBeVisible();

    if (width < 1280) {
      const quickActions = page.getByLabel(
        "Curriculum save and publish controls"
      );
      await expect(quickActions).toBeVisible();
      await expect(
        quickActions.getByRole("button", { name: "Publish" })
      ).toBeEnabled();
    }

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);

    await page
      .getByRole("button", { name: "Edit Safety basics", exact: true })
      .click();
    const editor = width < 1280 ? page.getByRole("dialog") : page;
    await expect(
      editor.getByRole("textbox", { name: "Lesson title" })
    ).toHaveValue("Safety basics");
    await editor
      .getByRole("textbox", { name: "Lesson title" })
      .fill("Workplace safety essentials");

    await editor
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await expect(page.getByText("Curriculum draft saved.")).toBeVisible();
    expect(savedContent).toMatchObject({
      expectedRevision: 1,
      content: {
        sections: [
          {
            modules: [
              {
                lessons: [{ title: "Workplace safety essentials" }]
              }
            ]
          }
        ]
      }
    });

    if (width < 1280) {
      await editor.getByRole("button", { name: "Done editing" }).click();
      await expect(editor).toBeHidden();
    }

    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const preview = page.getByRole("dialog", {
      name: "Curriculum preview"
    });
    await expect(preview).toBeVisible();
    await expect(
      preview.getByRole("heading", {
        name: "Preview this course as a learner"
      })
    ).toBeVisible();
    await expect(
      preview.getByRole("heading", { name: "Workplace safety essentials" })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    expect(pageErrors).toEqual([]);
  });
}
