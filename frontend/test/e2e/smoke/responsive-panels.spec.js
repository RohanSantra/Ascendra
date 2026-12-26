import {
  test,
  expect,
  mockWorkspace,
  envelope,
  pagination
} from "../fixtures/auth.fixture.js";

for (const width of [390, 768, 1440]) {
  test(`catalog actions use an accessible ${width < 640 ? "bottom sheet" : "desktop dialog"} at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    let writes = 0;
    await page.route("**/api/v1/competencies**", (route) => {
      if (route.request().method() === "POST") {
        writes += 1;
        return route.fulfill({
          status: 503,
          json: {
            success: false,
            message: "Catalog temporarily unavailable. Retry your saved draft.",
            error: { code: "TEMPORARILY_UNAVAILABLE" }
          }
        });
      }
      return route.fulfill({
        json: envelope([], {
          pagination: {
            ...pagination,
            hasNextPage: false,
            hasPreviousPage: false
          }
        })
      });
    });
    await page.goto("/workspace/competencies");
    const trigger = page.getByRole("button", {
      name: "Create competency",
      exact: true
    });
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "Create Competency",
      exact: true
    });
    await expect(dialog).toBeVisible();
    await dialog
      .getByLabel("Name", { exact: true })
      .fill("Evidence-based instruction");
    await dialog.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished)
      )
    );
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(901);
    if (width < 640)
      expect(Math.abs(bounds.y + bounds.height - 900)).toBeLessThan(2);
    else
      expect(Math.abs(bounds.x + bounds.width / 2 - width / 2)).toBeLessThan(2);
    const screenshot = testInfo.outputPath(`catalog-${width}.png`);
    await page.screenshot({ path: screenshot, fullPage: true });
    await testInfo.attach("responsive-panel", {
      path: screenshot,
      contentType: "image/png"
    });
    await dialog
      .getByRole("button", { name: "Create competency", exact: true })
      .click();
    await expect.poll(() => writes).toBe(1);
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue(
      "Evidence-based instruction"
    );
    await expect(dialog.getByRole("alert")).toContainText(
      "Catalog temporarily unavailable. Retry your saved draft."
    );
    await page.keyboard.press("Escape");
    const confirmation = page.getByRole("alertdialog", {
      name: "Close without saving?"
    });
    await expect(confirmation).toBeVisible();
    await confirmation
      .getByRole("button", { name: "Back", exact: true })
      .click();
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue(
      "Evidence-based instruction"
    );
    await dialog.getByRole("button", { name: "Close panel" }).click();
    await confirmation
      .getByRole("button", { name: "Close without saving", exact: true })
      .click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(page.locator("body")).not.toHaveAttribute(
      "data-scroll-locked"
    );
  });
}

test("read-only panels close from the backdrop and respect reduced motion", async ({
  page
}) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.route("**/api/v1/competencies**", (route) =>
    route.fulfill({
      json: envelope([], {
        pagination: {
          ...pagination,
          hasNextPage: false,
          hasPreviousPage: false
        }
      })
    })
  );
  await page.goto("/workspace/competencies");
  await page
    .getByRole("button", { name: "Create competency", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Create Competency",
    exact: true
  });
  expect(
    await dialog.evaluate(
      (element) =>
        element.ownerDocument.defaultView.getComputedStyle(element)
          .animationName
    )
  ).toBe("none");
  await page
    .locator(".responsive-panel-overlay")
    .click({ position: { x: 4, y: 4 } });
  await expect(dialog).toBeHidden();
});

test("trainer evidence opens in a sheet, preserves hidden-page context and guards edited fields", async ({
  page
}, testInfo) => {
  await mockWorkspace(page, { role: "trainer" });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const endpoint of ["evidence", "competencies", "skills"]) {
    await page.route(`**/api/v1/${endpoint}**`, (route) =>
      route.fulfill({
        json: envelope([], {
          pagination: {
            ...pagination,
            hasNextPage: false,
            hasPreviousPage: false
          }
        })
      })
    );
  }
  await page.goto("/workspace/competency-evidence");
  await page.getByRole("button", { name: "Add evidence", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Prepare competency evidence"
  });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel("Evidence title", { exact: true })
    .fill("Trainer credential draft");
  await dialog.getByRole("button", { name: "Close panel" }).click();
  const confirmation = page.getByRole("alertdialog", {
    name: "Close without saving?"
  });
  await confirmation.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    dialog.getByLabel("Evidence title", { exact: true })
  ).toHaveValue("Trainer credential draft");
  await page.screenshot({
    path: testInfo.outputPath("evidence-sheet.png"),
    fullPage: true
  });
});
