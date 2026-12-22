import { test, expect, mockWorkspace } from "../fixtures/auth.fixture.js";

test("administrator can reach the membership review queue", async ({
  page
}) => {
  await page.goto("/workspace");
  await page
    .getByRole("navigation", { name: "Workspace navigation", exact: true })
    .getByRole("link", { name: "Membership requests" })
    .click();
  await expect(page).toHaveURL(/\/workspace\/membership-requests$/);
  await expect(
    page.getByRole("heading", { name: "Membership requests", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your review queue is clear" })
  ).toBeVisible();
});

for (const role of ["trainer", "trainee"]) {
  test(`${role} has an actionable overview without admin controls`, async ({
    page
  }) => {
    await mockWorkspace(page, { role });
    await page.goto("/workspace");
    if (role === "trainer") {
      await expect(
        page.getByRole("region", { name: "Your workspace actions" })
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Open my trainer profile" })
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole("heading", {
          name: "Your learning, all in one place"
        })
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Discover courses/ })
      ).toBeVisible();
      await expect(
        page
          .getByRole("navigation", {
            name: "Workspace navigation",
            exact: true
          })
          .getByRole("link", { name: "My learning progress" })
      ).toBeVisible();
    }
    const sidebar = page.getByRole("navigation", {
      name: "Workspace navigation",
      exact: true
    });
    await expect(
      sidebar.getByRole("link", { name: "Membership requests" })
    ).toHaveCount(0);
  });
}
