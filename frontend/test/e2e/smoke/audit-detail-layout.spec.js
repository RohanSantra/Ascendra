/* global document */
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId
} from "../fixtures/auth.fixture.js";

const auditId = "dddddddddddddddddddddddd";
for (const { width, platform } of [
  { width: 390, platform: false },
  { width: 1440, platform: false },
  { width: 390, platform: true }
]) {
  test(`audit event layout at ${width}px in ${platform ? "platform" : "organization"} scope`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await mockWorkspace(page, { platformAdmin: platform });
    await page.route(
      `**/api/v1/audit-logs/${platform ? "platform/" : ""}${auditId}`,
      (route) =>
        route.fulfill({
          json: envelope({
            id: auditId,
            organizationId: platform ? null : organizationId,
            scope: platform ? "platform" : "organization",
            actor: {
              type: "user",
              name: "Ada Trainer",
              email: "ada@example.test",
              role: "admin"
            },
            action: "course.updated",
            description: "Updated the course learning requirements",
            category: "courses",
            status: "success",
            severity: "info",
            occurredAt: "2026-11-24T08:00:00Z",
            resource: { type: "course", name: "Engineering foundations" },
            changes: [
              { field: "required", before: false, after: true },
              {
                field: "title",
                before: "Engineering",
                after: "Engineering foundations"
              }
            ],
            metadata: {
              courseTitle: "Engineering foundations",
              description: "Long audit information ".repeat(20),
              storageKey: "a".repeat(240)
            },
            requestId: "request-" + "a".repeat(160),
            context: {
              actorHref: null,
              resourceHref: null,
              course: null,
              member: null,
              labelsSource: "Historical event context"
            }
          })
        })
    );
    await page.goto(
      `/workspace/${platform ? "platform-audit-logs" : "audit-logs"}/${auditId}`
    );
    await expect(
      page.getByRole("heading", { name: "Audit event details" })
    ).toBeVisible();
    await expect(page.getByText("Ada Trainer", { exact: true })).toHaveCount(1);
    await expect(
      page.getByText("Before", { exact: true }).first()
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("audit-details.png"),
      fullPage: true
    });
    await page.getByRole("button", { name: "View technical details" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Request ID", { exact: true })).toBeVisible();
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("audit-technical-panel.png")
    });
    await page.getByRole("button", { name: "Close panel" }).click();
    await expect(dialog).toBeHidden();
  });
}
