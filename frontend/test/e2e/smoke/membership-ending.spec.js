import {
  test,
  expect,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 }
]) {
  test(`membership ending preserves the reason on failure and refreshes history (${viewport.width}px)`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize(viewport);
    const memberId = "111111111111111111111111",
      membershipId = "222222222222222222222222";
    const time = "2026-11-21T10:00:00.000Z";
    let ended = false,
      calls = 0;
    const member = () => ({
      id: membershipId,
      user: {
        id: memberId,
        name: "Returning learner",
        email: "learner@example.test",
        status: "active"
      },
      role: "trainee",
      status: ended ? "suspended" : "approved",
      joinedAt: time,
      endedAt: ended ? time : null,
      lifecycle: [{ label: "Approved", at: time }]
    });
    await page.route(`**/memberships/members/${memberId}/documents`, (route) =>
      route.fulfill({ json: envelope({ documents: [] }) })
    );
    await page.route(`**/memberships/members/${memberId}?*`, (route) => {
      const section = new URL(route.request().url()).searchParams.get(
        "section"
      );
      const items =
        section === "membership" && ended
          ? [
              {
                id: "event",
                action: "ended",
                actor: { id: userId, name: "Sarah Vance", role: "admin" },
                occurredAt: time,
                before: { role: "trainee", status: "approved", joinedAt: time },
                after: {
                  role: "trainee",
                  status: "suspended",
                  endReason: "The training engagement has concluded."
                }
              }
            ]
          : [];
      return route.fulfill({
        json: envelope({
          member: member(),
          professionalProfile: null,
          trainerProfile: null,
          summary: {
            courses: 0,
            assignments: 0,
            enrollments: 1,
            completedEnrollments: 1,
            completedLessons: 2,
            assessmentAttempts: 1,
            activity: 1
          },
          history: {
            section,
            items,
            pagination: {
              page: 1,
              limit: 10,
              total: items.length,
              totalPages: 1
            }
          }
        })
      });
    });
    await page.route(`**/memberships/${membershipId}/end`, async (route) => {
      calls++;
      expect(route.request().headers()["x-organization-id"]).toBe(
        organizationId
      );
      if (calls === 1)
        return route.fulfill({
          status: 503,
          json: { success: false, message: "Decision temporarily unavailable" }
        });
      ended = true;
      return route.fulfill({
        json: envelope({
          membership: {
            id: membershipId,
            orgId: organizationId,
            userId: memberId,
            role: "trainee",
            status: "suspended",
            joinedAt: time,
            approvedBy: userId,
            approvedAt: time,
            rejectedBy: null,
            rejectedAt: null,
            rejectionReason: null,
            suspendedBy: userId,
            suspendedAt: time,
            endedBy: userId,
            endedAt: time,
            endReason: "The training engagement has concluded.",
            createdAt: time,
            updatedAt: time
          }
        })
      });
    });
    await page.goto(`/workspace/members/${memberId}`);
    await page
      .getByRole("button", { name: "End membership", exact: true })
      .click();
    const panel = page.getByRole("dialog", {
      name: "End organization membership",
      exact: true
    });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Review ending membership" })
    ).toBeDisabled();
    await panel
      .getByLabel("Reason for ending membership")
      .fill("The training engagement has concluded.");
    await panel
      .getByRole("button", { name: "Review ending membership" })
      .click();
    await page
      .getByRole("button", { name: "Confirm end membership", exact: true })
      .click();
    await expect(panel.getByRole("alert")).toHaveText(
      "Decision temporarily unavailable"
    );
    await expect(panel.getByLabel("Reason for ending membership")).toHaveValue(
      "The training engagement has concluded."
    );
    await panel
      .getByRole("button", { name: "Review ending membership" })
      .click();
    await page
      .getByRole("button", { name: "Confirm end membership", exact: true })
      .click();
    await expect(
      page.getByText(
        "Private profile documents are unavailable after this membership ends."
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "End membership", exact: true })
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Membership periods", exact: true })
      .click();
    await expect(
      page.getByText("Recorded by Sarah Vance · Admin")
    ).toBeVisible();
    expect(calls).toBe(2);
    await page.screenshot({
      path: testInfo.outputPath(`membership-ended-${viewport.width}.png`),
      fullPage: true
    });
  });
}
