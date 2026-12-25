import { test, expect, envelope, userId } from "../fixtures/auth.fixture.js";

const ids = Array.from({ length: 7 }, (_, index) =>
  String(index + 1).repeat(24)
);
const records = [
  ["Learning Org", "trainee", "approved", "active"],
  ["Membership Pending", "trainer", "pending", "active"],
  ["Rejected Org", "trainee", "rejected", "active"],
  ["Suspended Org", "trainee", "suspended", "active"],
  ["New Organization", "admin", "pending", "pending"],
  ["Trainer Alpha", "trainer", "approved", "active"],
  ["Trainer Beta", "trainer", "approved", "active"]
].map(([name, role, status, orgStatus], index) => ({
  endedAt: null,
  endedBy: null,
  endReason: null,
  id: String(index + 1).repeat(23) + "a",
  role,
  status,
  joinedAt: status === "approved" ? "2026-11-01T00:00:00.000Z" : null,
  requestedAt: "2026-11-01T00:00:00.000Z",
  rejectionReason: status === "rejected" ? "Membership criteria not met" : null,
  organization: {
    id: ids[index],
    name,
    slug: `org-${index}`,
    description: null,
    status: orgStatus
  }
}));

function profile(orgId, status) {
  return {
    id: "aaaaaaaaaaaaaaaaaaaaaaab",
    orgId,
    userId,
    professionalDetails: {},
    approval: {
      status,
      reviewedAt: null,
      rejectionReason: null,
      suspendedAt: null,
      suspensionReason: null
    },
    competencySummary: [],
    skills: [],
    evidenceStats: {
      total: 0,
      verified: 0,
      verifiedRatio: 0,
      latestEvidenceAt: null
    },
    experience: { industryYears: 0, teachingYears: 0 },
    availability: {
      status: "available",
      activeTrainings: 0,
      maxConcurrentTrainings: 3
    },
    completion: { percentage: 0, profileCompletedAt: null },
    competencyRecomputedAt: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z"
  };
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({ json: envelope({ memberships: records }) })
  );
  await page.route("**/api/v1/trainer-profiles/me**", (route) => {
    const orgId = route.request().headers()["x-organization-id"];
    return route.fulfill({
      json: envelope({
        trainerProfile: profile(
          orgId,
          orgId === ids[5] ? "approved" : "pending"
        )
      })
    });
  });
});

test("all memberships and trainer statuses remain visible independently", async ({
  page
}) => {
  await page.goto("/workspace/memberships");
  for (const entry of records)
    await expect(
      page.getByRole("region", { name: entry.organization.name, exact: true })
    ).toBeVisible();
  const alpha = page.getByRole("region", {
    name: "Trainer Alpha",
    exact: true
  });
  const beta = page.getByRole("region", { name: "Trainer Beta", exact: true });
  await expect(
    alpha
      .getByRole("list", { name: "Journey for Trainer Alpha" })
      .getByRole("heading", { name: "Trainer verification", exact: true })
      .locator("..")
  ).toContainText("Approved");
  await expect(
    beta
      .getByRole("list", { name: "Journey for Trainer Beta" })
      .getByRole("heading", { name: "Trainer verification", exact: true })
      .locator("..")
  ).toContainText("Pending");
  await expect(
    page.getByRole("region", { name: "New Organization", exact: true })
  ).toContainText("Your organisation application is with the platform team.");
  await expect(
    page
      .getByRole("region", { name: "Membership Pending", exact: true })
      .getByRole("button", { name: "Open workspace" })
  ).toHaveCount(0);
  await alpha.getByRole("button", { name: "Open workspace" }).click();
  await expect(
    page.getByRole("combobox", { name: "Current organization" })
  ).toHaveValue(ids[5]);
  await page
    .getByRole("navigation", { name: "Workspace navigation", exact: true })
    .getByRole("link", { name: "My journey", exact: true })
    .click();
  await expect(beta).toContainText("Pending");
  await expect(
    page.getByRole("region", { name: "Rejected Org", exact: true })
  ).toContainText("Membership criteria not met");
});

test("onboarding focuses on an explicit pending journey despite other approved memberships", async ({
  page
}) => {
  await page.goto(`/workspace/journey?organizationId=${ids[1]}`);
  await expect(
    page.getByRole("heading", { name: "My journey", exact: true, level: 1 })
  ).toBeVisible();
  const membership = page.getByRole("region", {
    name: "Membership Pending",
    exact: true
  });
  await expect(membership).toBeVisible();
  await expect(membership).toContainText("Membership review");
  await expect(
    page.getByRole("region", { name: "Learning Org", exact: true })
  ).toHaveCount(0);
  await page.goto(`/workspace/journey?organizationId=${ids[4]}`);
  const application = page.getByRole("region", {
    name: "New Organization",
    exact: true
  });
  await expect(application).toBeVisible();
  await expect(application).toContainText("Organisation review");
  await expect(application).toContainText("with the platform team");
});

test("a fresh journey is not selected from existing memberships", async ({
  page
}) => {
  await page.addInitScript(() =>
    localStorage.removeItem("ascendra:onboarding:user:aaaaaaaaaaaaaaaaaaaaaaaa")
  );
  await page.goto("/workspace/journey");
  await expect(page.getByRole("heading", { name: "My journey" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Learning Org", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Membership Pending", exact: true })
  ).toBeVisible();
});

test("a restored local step never substitutes an unrelated backend membership", async ({
  page
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "ascendra:onboarding:user:aaaaaaaaaaaaaaaaaaaaaaaa",
      JSON.stringify({
        version: 1,
        path: "individual",
        step: 2,
        draft: {},
        updatedAt: new Date().toISOString()
      })
    )
  );
  await page.goto("/workspace/journey");
  await expect(page.getByRole("heading", { name: "My journey" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Learning Org", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Membership Pending", exact: true })
  ).toBeVisible();
});

test("discarding a local journey leaves submitted backend applications visible", async ({
  page
}) => {
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        path: "organization",
        step: 1,
        draft: { name: "Unsubmitted organization" },
        updatedAt: new Date().toISOString()
      })
    );
  }, `ascendra:onboarding:user:${userId}`);
  await page.route("**/api/v1/memberships/me", (route) =>
    route.fulfill({
      json: envelope({ memberships: [records[4]] })
    })
  );
  await page.goto(`/workspace/journey?organizationId=${ids[4]}`);
  await expect(
    page.getByRole("heading", { name: "Unfinished application" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Discard application draft" }).click();
  await expect(
    page.getByRole("heading", { name: "Unfinished application" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "New Organization", exact: true })
  ).toContainText("with the platform team");
});
