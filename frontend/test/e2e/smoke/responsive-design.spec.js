/* global document, window */
import { test, expect, envelope } from "../fixtures/auth.fixture.js";

for (const width of [320, 768, 1024, 1440]) {
  test(`member directory remains usable in both layouts at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.emulateMedia({
      colorScheme: width === 320 || width === 1024 ? "dark" : "light"
    });
    const member = {
      id: "111111111111111111111111",
      role: "trainer",
      status: "approved",
      createdAt: "2026-01-10T00:00:00.000Z",
      joinedAt: "2026-01-11T00:00:00.000Z",
      user: {
        id: "222222222222222222222222",
        firstName: "Alexandra",
        lastName: "Fernandez",
        email: "alexandra.fernandez+professional.development@example.test",
        phone: null
      }
    };
    await page.route("**/api/v1/memberships/members?*", (route) =>
      route.fulfill({
        json: envelope([member], {
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
        })
      })
    );
    await page.goto("/workspace/members");
    const checkWidth = async () => {
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        )
      ).toBeLessThanOrEqual(1);
    };
    await page.getByText("Find a member and review their history").click();
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await expect(
      page.getByRole("combobox", { name: "Filter members by status" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Grid view" }).click();
    await expect(
      page.getByRole("heading", { name: "Alexandra Fernandez" })
    ).toBeVisible();
    await checkWidth();
    await page.getByRole("button", { name: "List view" }).click();
    const table = page.getByRole("table", { name: "Organization members" });
    await expect(table.getByText(member.user.email)).toBeVisible();
    await table.getByRole("link", { name: "View full history" }).focus();
    await expect(
      table.getByRole("link", { name: "View full history" })
    ).toBeInViewport();
    await checkWidth();
  });
}
