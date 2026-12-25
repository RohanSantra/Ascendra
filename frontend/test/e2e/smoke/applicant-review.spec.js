import {
  envelope,
  expect,
  organizationId,
  test
} from "../fixtures/auth.fixture.js";

const membershipId = "dddddddddddddddddddddddd";
const applicantId = "eeeeeeeeeeeeeeeeeeeeeeee";
const submittedAt = "2026-10-03T08:00:00.000Z";

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 }
]) {
  test(`organization admin reviews and requests applicant corrections at ${viewport.width}px`, async ({
    page
  }) => {
    await page.setViewportSize(viewport);
    let feedback = null;
    const review = () => ({
      membership: {
        id: membershipId,
        role: "trainer",
        status: "pending",
        submittedAt
      },
      applicant: {
        id: applicantId,
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada@example.test",
        phone: "+1 555 0100",
        profileImage: null
      },
      professionalProfile: {
        headline: "Senior educator",
        bio: "Applicant profile summary.",
        qualifications: [
          { title: "MSc", institution: "University", year: 2020 }
        ],
        experience: [],
        skills: ["Teaching"],
        interests: []
      },
      trainerProfile: {
        professionalDetails: {
          headline: "Trainer",
          bio: "Trainer profile.",
          specialization: "Mathematics",
          currentDesignation: "Lead trainer"
        },
        experience: { industryYears: 8, teachingYears: 5 },
        competencies: [{ name: "Facilitation", level: "advanced" }],
        skills: [{ name: "Mentoring", verified: true }]
      },
      documents: [],
      history: feedback
        ? [
            {
              id: "ffffffffffffffffffffffff",
              action: "correction_requested",
              occurredAt: submittedAt,
              actor: { name: "Sarah Vance", role: "admin" },
              feedback
            }
          ]
        : []
    });

    await page.route(
      `**/api/v1/memberships/${membershipId}/review`,
      async (route) => {
        expect(route.request().headers()["x-organization-id"]).toBe(
          organizationId
        );
        await route.fulfill({ json: envelope(review()) });
      }
    );
    await page.route(
      `**/api/v1/memberships/${membershipId}/request-correction`,
      async (route) => {
        expect(route.request().headers()["x-organization-id"]).toBe(
          organizationId
        );
        const payload = route.request().postDataJSON();
        expect(payload.feedback).toBe(
          "Please add a current teaching certificate."
        );
        feedback = payload.feedback;
        await route.fulfill({
          json: envelope({
            review: {
              id: "ffffffffffffffffffffffff",
              action: "correction_requested",
              feedback,
              occurredAt: submittedAt
            }
          })
        });
      }
    );

    await page.goto(`/workspace/membership-requests/${membershipId}`);

    await expect(
      page.getByRole("heading", { name: "Ada Lovelace" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Trainer qualifications" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Competencies", level: 2 })
    ).toBeVisible();
    await expect(page.getByText("Facilitation")).toBeVisible();

    await page
      .getByRole("button", { name: "Request corrections", exact: true })
      .click();
    const panel = page.getByRole("dialog", { name: "Request corrections" });
    await panel
      .getByLabel("Corrections needed")
      .fill("Please add a current teaching certificate.");
    await panel
      .getByRole("button", { name: "Send correction request" })
      .click();

    await expect(
      page.getByText("Please add a current teaching certificate.")
    ).toBeVisible();
    await expect(page.getByText("Pending review")).toBeVisible();
  });
}
