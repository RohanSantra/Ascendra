/* global document, window */
import {
  test,
  expect,
  envelope,
  pagination
} from "../fixtures/auth.fixture.js";

const assignmentId = "111111111111111111111111";

for (const width of [360, 390, 768, 1440]) {
  test(`course creation is usable without horizontal overflow at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 });

    const courses = [];
    let createdPayload;
    await page.route("**/api/v1/courses?*", (route) =>
      route.fulfill({
        json: envelope(courses, {
          pagination: { ...pagination, total: courses.length, totalPages: 1 }
        })
      })
    );
    await page.route("**/api/v1/trainer-assignments?*", (route) =>
      route.fulfill({
        json: envelope(
          {
            assignments: [
              {
                id: assignmentId,
                status: "assigned",
                requirement: { title: "Workplace safety" },
                trainer: { firstName: "Riley", lastName: "Morgan" }
              }
            ]
          },
          {
            pagination: { ...pagination, total: 1, totalPages: 1 }
          }
        )
      })
    );
    await page.route("**/api/v1/courses", async (route) => {
      createdPayload = route.request().postDataJSON();
      const course = {
        ...createdPayload,
        id: "222222222222222222222222",
        status: "draft"
      };
      courses.push(course);
      await route.fulfill({ json: envelope({ course }) });
    });

    await page.goto("/workspace/courses");
    await page.getByRole("button", { name: "Create course" }).click();

    const panel = page.getByRole("dialog", { name: "Create course" });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByText("Can't find it? Enter the assignment ID")
    ).toBeVisible();
    await expect(panel.locator("#course-assignment-id")).not.toBeVisible();
    expect(
      await panel.evaluate(
        (element) => element.scrollWidth <= element.clientWidth
      )
    ).toBe(true);

    await panel
      .getByRole("combobox", { name: "Available assignments" })
      .selectOption(assignmentId);
    await panel.getByText("Can't find it? Enter the assignment ID").click();
    await expect(panel.locator("#course-assignment-id")).toHaveValue(
      assignmentId
    );
    await panel.getByText("Can't find it? Enter the assignment ID").click();
    await panel
      .getByRole("textbox", { name: "Course title" })
      .fill("Workplace Safety Essentials");
    await panel
      .getByRole("textbox", { name: "Description" })
      .fill("Practical safety training for all team members.");
    await panel.getByLabel("Start date").fill("2027-01-10");
    await panel.getByLabel("End date").fill("2027-01-12");

    const panelBody = panel.locator(".responsive-panel-body");
    await panelBody.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const submit = panel.getByRole("button", { name: "Create draft course" });
    await expect(submit).toBeVisible();
    if (width <= 390) await expect(submit).toBeInViewport();

    await submit.click();
    await expect(panel).toBeHidden();
    await expect(page.getByText("Course created successfully.")).toBeVisible();
    const responsiveTable = page.locator('[data-slot="responsive-data-table"]');
    const tableViewport = responsiveTable.locator(
      '[data-slot="data-table-viewport"]'
    );
    await expect(tableViewport).toBeVisible();
    await expect(tableViewport.locator("table")).toBeVisible();
    const hasHorizontalOverflow = await tableViewport.evaluate(
      (element) => element.scrollWidth > element.clientWidth
    );
    const compactTable = await responsiveTable.evaluate(
      (element) => element.clientWidth <= 1199
    );
    const overflowCue = responsiveTable.locator(".data-table-overflow-cue");
    if (hasHorizontalOverflow) {
      await expect(overflowCue).toBeVisible();
      expect(
        await overflowCue.evaluate((element) =>
          Boolean(element.closest('[data-slot="data-table-viewport"]'))
        )
      ).toBe(false);
    } else {
      await expect(overflowCue).toHaveCount(0);
    }
    if (!compactTable) {
      await expect(tableViewport.getByRole("columnheader").first()).toHaveCSS(
        "position",
        "sticky"
      );
    } else {
      await expect(tableViewport.locator("thead")).toHaveCSS(
        "position",
        "sticky"
      );
      await expect(
        tableViewport.getByRole("columnheader").first()
      ).toBeVisible();
      await expect(
        tableViewport.locator('td[data-label="Status"]').first()
      ).toBeVisible();
    }
    const menuAction = tableViewport.getByRole("button", {
      name: /Actions for Workplace Safety Essentials/
    });
    await expect(menuAction).toHaveCount(1);
    await menuAction.click();
    const actionMenu = page.getByRole("menu");
    await expect(
      actionMenu.getByRole("menuitem", { name: "View course details" })
    ).toBeVisible();
    await expect(
      actionMenu.getByRole("menuitem", { name: "Edit course" })
    ).toBeVisible();
    expect(createdPayload).toMatchObject({
      trainerAssignmentId: assignmentId,
      title: "Workplace Safety Essentials",
      startDate: "2027-01-10",
      endDate: "2027-01-12"
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  });
}
