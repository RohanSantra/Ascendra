import {
  test,
  expect,
  envelope,
  mockWorkspace
} from "../fixtures/auth.fixture.js";

test.describe("Workspace route access", () => {
  test("redirects organization trainers from notification operations", async ({
    page
  }) => {
    await mockWorkspace(page, { role: "trainer" });

    await page.goto("/workspace/notification-operations");

    await expect(page).toHaveURL(/\/workspace$/);
    await expect(page.getByText("Administrator access required")).toHaveCount(
      0
    );
  });

  test("redirects accounts without organization membership from organization profiles", async ({
    page
  }) => {
    await page.route("**/memberships/me", async (route) => {
      await route.fulfill({
        json: envelope({ memberships: [] })
      });
    });

    await page.goto("/workspace/organization-profile");

    await expect(page).toHaveURL(/\/workspace$/);
    await expect(
      page.getByRole("heading", { name: "Organization profile" })
    ).toHaveCount(0);
  });
});
