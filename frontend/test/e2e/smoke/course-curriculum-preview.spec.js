/* global document, window */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";

const courseId = "111111111111111111111111";
const summary =
  "Understand how a reliable learning workflow fits together.\n\n" +
  "Explore practical examples, compare approaches and reflect on the decisions you make. ".repeat(
    15
  ) +
  "\n\nFinal takeaway: design accessible learning systems.";
const course = {
  id: courseId,
  title: "Practical learning design",
  description:
    "Build a clear learning journey, from foundational concepts to real-world delivery.",
  category: "Professional development",
  trainerName: "Priya Sharma",
  startDate: "2026-12-01T09:00:00.000Z",
  endDate: "2026-12-20T09:00:00.000Z",
  curriculumVersion: 3,
  curriculumPublishedAt: "2026-11-25T09:00:00.000Z",
  resourceCount: 3,
  requiredAssessmentCount: 1,
  enrollmentStatus: null,
  enrollmentAvailability: { state: "open", remainingSeats: 5 },
  objectives: [
    "Plan an accessible learning programme.",
    "Connect theory with practical activities."
  ],
  learningOutcomes: [
    "Create a clear learning plan and review its effectiveness."
  ],
  sections: [
    {
      title: "Foundations",
      modules: [
        {
          title: "Core concepts",
          lessons: [
            {
              title: "Understand the learning journey",
              description: summary,
              required: true,
              resourceCount: 2
            },
            {
              title: "Explore more examples",
              description:
                "Extend your understanding through optional examples.",
              required: false,
              resourceCount: 1
            }
          ]
        },
        {
          title: "Practical application",
          lessons: [
            {
              title: "Apply the core concepts",
              description: "Use containers to organise a practical activity.",
              required: true,
              resourceCount: 0
            }
          ]
        }
      ]
    },
    {
      title: "Delivery and reflection",
      modules: [
        {
          title: "Deliver your programme",
          lessons: [
            {
              title: "Review the learning experience",
              description: "Reflect on delivery and plan improvements.",
              required: true,
              resourceCount: 1
            }
          ]
        }
      ]
    }
  ]
};

async function previewApi(page, { data = course, failOnce = false } = {}) {
  let failed = failOnce;
  const requests = { enrollment: null, private: [] };
  page.on("request", (request) => {
    if (
      /\/api\/v1\/courses\/.+\/(?:materials|curriculum|assessments)(?:\/|\?|$)/.test(
        request.url()
      )
    )
      requests.private.push(request.url());
  });
  await page.route(`**/api/v1/courses/${courseId}/preview`, (route) => {
    expect(route.request().headers()["x-organization-id"]).toBe(organizationId);
    if (failed) {
      failed = false;
      return route.fulfill({
        status: 404,
        json: {
          success: false,
          message: "Course preview is temporarily unavailable."
        }
      });
    }
    return route.fulfill({ json: envelope(data) });
  });
  await page.route(`**/api/v1/courses/${courseId}/enrollments`, (route) => {
    requests.enrollment = {
      body: route.request().postDataJSON(),
      org: route.request().headers()["x-organization-id"]
    };
    return route.fulfill({
      json: envelope({
        id: "222222222222222222222222",
        org: organizationId,
        course: courseId,
        trainee: userId,
        status: "enrolled"
      })
    });
  });
  return requests;
}

for (const width of [390, 1440]) {
  test(`published curriculum is detailed, searchable and readable at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 960 });
    await page.emulateMedia({ colorScheme: width > 640 ? "dark" : "light" });
    await mockWorkspace(page, { role: "trainee" });
    const requests = await previewApi(page);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/workspace/course-catalogue/${courseId}`);
    await expect(
      page.getByRole("heading", { name: course.title, exact: true })
    ).toBeVisible();
    for (const [label, value] of [
      ["Sections", "2"],
      ["Modules", "3"],
      ["Lessons", "4"],
      ["Learning resources", "3"]
    ]) {
      await expect(
        page
          .getByText(label, { exact: true })
          .locator("..")
          .getByRole("definition")
      ).toHaveText(value);
    }
    await expect(page.getByText("Version 3", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^View lesson / })
    ).toHaveCount(4);
    await expect(
      page.getByText("3 required / 1 optional", { exact: true })
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`curriculum-${width}.png`),
      fullPage: true,
      animations: "disabled"
    });
    await page
      .getByRole("searchbox", { name: "Search curriculum" })
      .fill("containers");
    await expect(
      page.getByRole("button", { name: /^View lesson / })
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", {
        name: "View lesson 1.2.1: Apply the core concepts",
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByText("1 of 4 lessons shown", { exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Lesson requirement", exact: true })
      .selectOption("optional");
    await expect(
      page.getByRole("button", { name: /^View lesson / })
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", {
        name: "View lesson 1.1.2: Explore more examples",
        exact: true
      })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    const firstLesson = page.getByRole("button", {
      name: "View lesson 1.1.1: Understand the learning journey",
      exact: true
    });
    await firstLesson.click();
    const detail = page.getByRole("dialog", {
      name: "Lesson details",
      exact: true
    });
    await expect(detail).toBeVisible();
    await expect(
      detail.getByText(/Final takeaway: design accessible learning systems/)
    ).toContainText(summary);
    await expect(
      detail.getByText("2 resources", { exact: true })
    ).toBeVisible();
    await expect(
      detail.getByText("Required lesson", { exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "Previous lesson", exact: true })
    ).toBeDisabled();
    await page.screenshot({
      path: testInfo.outputPath(`lesson-${width}.png`),
      animations: "disabled"
    });
    await detail
      .getByRole("button", { name: "Next lesson", exact: true })
      .click();
    await expect(
      detail.getByRole("heading", {
        name: "Explore more examples",
        exact: true
      })
    ).toBeVisible();
    await expect(
      detail.getByText("Optional lesson", { exact: true })
    ).toBeVisible();
    await detail
      .getByRole("button", { name: "Next lesson", exact: true })
      .click();
    await expect(
      detail.getByRole("heading", {
        name: "Apply the core concepts",
        exact: true
      })
    ).toBeVisible();
    await expect(
      detail.getByText("0 resources", { exact: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail).toHaveCount(0);
    await expect(firstLesson).toBeFocused();
    await page
      .getByRole("searchbox", { name: "Search curriculum" })
      .fill("does not exist");
    await expect(
      page.getByRole("heading", {
        name: "No lessons match your filters",
        exact: true
      })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    expect(requests.private).toEqual([]);
    await page
      .getByRole("button", { name: "Enroll in course", exact: true })
      .click();
    await expect(
      page.getByRole("link", { name: "Open course study", exact: true })
    ).toHaveAttribute("href", `/workspace/study/${courseId}`);
    expect(requests.enrollment).toEqual({ body: {}, org: organizationId });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("preview retries unavailable data and explains an empty curriculum and full course", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await previewApi(page, {
    failOnce: true,
    data: {
      ...course,
      sections: [],
      curriculumVersion: null,
      resourceCount: null,
      enrollmentAvailability: { state: "full", remainingSeats: 0 }
    }
  });
  await page.goto(`/workspace/course-catalogue/${courseId}`);
  await expect(page.getByRole("alert")).toContainText(
    "This information may have been moved or removed."
  );
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "The detailed curriculum is not available yet",
      exact: true
    })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Course full", exact: true })
  ).toBeDisabled();
  await expect(
    page.getByRole("searchbox", { name: "Search curriculum" })
  ).toHaveCount(0);
});

test("enrolled previews identify the assigned version and remain compatible with title-only lessons", async ({
  page
}) => {
  await mockWorkspace(page, { role: "trainee" });
  await previewApi(page, {
    data: {
      ...course,
      enrollmentStatus: "enrolled",
      enrollmentCurriculumVersion: 1,
      sections: [
        {
          title: "Legacy outline",
          modules: [
            {
              title: "First module",
              lessons: [{ title: "Published lesson", required: true }]
            }
          ]
        }
      ]
    }
  });
  await page.goto(`/learn/discover/${courseId}`);
  await expect(
    page.getByText(
      "Your enrolment follows version 1. This preview shows the currently published version 3.",
      { exact: true }
    )
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("button", { name: "Back to course catalogue", exact: true })
  ).toHaveAttribute("title", "Back to course catalogue");
  await page
    .getByRole("button", {
      name: "View lesson 1.1.1: Published lesson",
      exact: true
    })
    .click();
  const detail = page.getByRole("dialog", {
    name: "Lesson details",
    exact: true
  });
  await expect(
    detail.getByText("A summary has not been added for this lesson yet.", {
      exact: true
    })
  ).toBeVisible();
  await expect(detail.getByText("0 resources", { exact: true })).toHaveCount(0);
  await expect(
    detail.getByRole("link", { name: "Open course study", exact: true })
  ).toHaveAttribute("href", `/workspace/study/${courseId}`);
});
