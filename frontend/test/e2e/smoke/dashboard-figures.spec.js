/* global document, window */
import { test, expect, envelope } from "../fixtures/auth.fixture.js";

for (const width of [1440, 390]) {
  test(`analytics figures render and respond to controls at ${width}px`, async ({
    page
  }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" });
    await page.route("**/organization-admin/reports/activity?*", (route) =>
      route.fulfill({
        json: envelope({
          generatedAt: "2026-11-15T10:00:00.000Z",
          period: { months: 12 },
          activity: Object.fromEntries(
            [
              "memberships",
              "trainerProfiles",
              "competencyEvidence",
              "trainingRequirements",
              "matchingRuns",
              "trainerAssignments",
              "courses",
              "enrollments",
              "assessmentAttempts",
              "learningProgress"
            ].map((key, i) => [
              key,
              [
                { period: "2026-09", count: i + 2 },
                { period: "2026-10", count: i + 5 },
                { period: "2026-11", count: i + 3 }
              ]
            ])
          )
        })
      })
    );
    await page.goto("/workspace");
    await expect(
      page.getByRole("heading", {
        name: "Monthly activity trend",
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Monthly memberships activity trend" })
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Metric", exact: true })
      .selectOption("courses");
    await expect(
      page.getByRole("img", { name: "Monthly courses activity trend" })
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Reporting period", exact: true })
      .selectOption("6");
    await expect(
      page.getByRole("img", { name: "Monthly courses activity trend" })
    ).toBeVisible();
    const overflow = await page.evaluate(() => {
      const viewportWidth = window.innerWidth;
      const rootWidth = document.documentElement.scrollWidth;
      const offenders = [...document.body.querySelectorAll("*")]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          const style = window.getComputedStyle(element);
          return {
            tag: element.tagName,
            text: element.textContent?.trim().slice(0, 60),
            className: String(element.className ?? "").slice(0, 100),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
            overflowX: style.overflowX
          };
        })
        .filter(
          (element) => element.right > viewportWidth + 1 && element.width > 0
        )
        .slice(0, 12);
      return { viewportWidth, rootWidth, offenders };
    });
    expect(
      overflow.rootWidth,
      JSON.stringify(overflow, null, 2)
    ).toBeLessThanOrEqual(overflow.viewportWidth);
    expect(errors).toEqual([]);
  });
}
