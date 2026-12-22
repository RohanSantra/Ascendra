import {
  test,
  expect,
  envelope,
  organizationId,
  mockWorkspace
} from "../fixtures/auth.fixture.js";

const memberId = "111111111111111111111111",
  courseId = "222222222222222222222222",
  auditId = "333333333333333333333333",
  documentId = "444444444444444444444444";
const time = "2026-11-20T10:00:00.000Z";

async function memberApi(page, role = "trainee") {
  await page.route(`**/memberships/members/${memberId}?*`, (route) => {
    const params = new URL(route.request().url()).searchParams,
      section = params.get("section") || "courses";
    const items =
      section === "lessons"
        ? [
            {
              id: "lesson",
              material: { id: "material", title: "Architecture lesson" },
              course: { id: courseId, title: "Engineering foundations" },
              watchedSeconds: 600,
              status: "completed",
              completedAt: time,
              playbackVerified: true
            }
          ]
        : section === "assignments"
          ? [
              {
                id: "assignment",
                requirement: { title: "Teach architecture" },
                status: "completed",
                completedAt: time
              }
            ]
          : section === "activity"
            ? [
                {
                  id: auditId,
                  action: "course.updated",
                  description: "Updated the engineering curriculum",
                  status: "success",
                  occurredAt: time
                }
              ]
            : section === "courses"
              ? [
                  {
                    id: "enrollment",
                    course: { id: courseId, title: "Engineering foundations" },
                    status: "completed",
                    enrolledAt: time,
                    completedAt: time
                  }
                ]
              : [];
    return route.fulfill({
      json: envelope({
        member: {
          id: "membership",
          user: {
            id: memberId,
            name: "Aarav Sharma",
            email: "aarav@example.test",
            status: "active"
          },
          role,
          status: "approved",
          joinedAt: time,
          endedAt: null,
          lifecycle: [
            { label: "Approved", at: time, by: { name: "Sarah Vance" } }
          ]
        },
        professionalProfile: {
          headline: "Software engineer",
          bio: "Learning platform architecture",
          qualifications: [
            {
              title: "Computer science",
              institution: "Example University",
              year: 2024
            }
          ],
          experience: [],
          skills: ["JavaScript"]
        },
        summary: {
          enrollments: 1,
          completedEnrollments: 1,
          completedLessons: 3,
          assessmentAttempts: 2,
          certificates: 1,
          courses: 1,
          assignments: 1,
          activity: 5
        },
        history: {
          section,
          items,
          pagination: { page: 1, total: items.length, totalPages: 1, limit: 10 }
        }
      })
    });
  });
  await page.route(`**/memberships/members/${memberId}/documents`, (route) =>
    route.fulfill({
      json: envelope({
        documents: [
          {
            id: documentId,
            type: "resume",
            title: "Aarav resume",
            originalName: "resume.pdf",
            size: 100,
            uploadedAt: time
          }
        ]
      })
    })
  );
}

test("sidebar search reaches closed sections and the dedicated curriculum page", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/v1/courses?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: courseId,
            title: "Engineering foundations",
            description: "A connected course curriculum",
            status: "published"
          }
        ],
        { pagination: { page: 1, limit: 12, total: 1, totalPages: 1 } }
      )
    })
  );
  await page.goto("/workspace");
  const sidebar = page.getByRole("navigation", {
    name: "Workspace navigation",
    exact: true
  });
  await sidebar.getByRole("button", { name: "Course studio" }).click();
  await sidebar.getByLabel("Search workspace navigation").fill("curriculum");
  await sidebar.getByRole("link", { name: "Curriculum builder" }).click();
  await expect(page).toHaveURL(/\/workspace\/curriculum$/);
  await expect(
    page.getByRole("heading", { name: "Engineering foundations" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Build curriculum" })
  ).toHaveAttribute("href", `/workspace/courses/${courseId}/curriculum`);
  await sidebar.getByLabel("Search workspace navigation").fill("");
  await page.screenshot({
    path: testInfo.outputPath("curriculum-desktop.png"),
    fullPage: true
  });
});

test("a direct member link loads independently and connects progress, documents and audit history", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await memberApi(page);
  await page.goto(`/workspace/members/${memberId}`);
  await expect(
    page.getByRole("heading", { name: "Aarav Sharma", exact: true }).first()
  ).toBeVisible();
  await expect(
    page.getByText("Computer science", { exact: true })
  ).toBeVisible();
  await expect(page.getByText(/Example University/)).toBeVisible();
  await expect(page.getByText(/2024/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View document", exact: true })
  ).toHaveAttribute(
    "href",
    `/workspace/documents/${documentId}?memberId=${memberId}`
  );
  await page
    .getByRole("button", { name: "Lesson progress", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Architecture lesson" })
  ).toBeVisible();
  await expect(
    page.getByText(/10 minutes watched.*Playback verified/)
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Audit activity", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "course / updated" })
  ).toHaveAttribute("href", `/workspace/audit-logs/${auditId}`);
  await page.screenshot({
    path: testInfo.outputPath("member-desktop.png"),
    fullPage: true
  });
});

test("trainer member history shows teaching assignments and keeps identifiers in a mobile drawer", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await memberApi(page, "trainer");
  await page.goto(`/workspace/members/${memberId}`);
  await page
    .getByRole("button", { name: "Training assignments", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Teach architecture" })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Technical identifiers", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Technical identifiers",
    exact: true
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(memberId)).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: testInfo.outputPath("member-mobile-drawer.png"),
    fullPage: false
  });
});

test("audit details show the actor, course, changes and linked member record", async ({
  page
}, testInfo) => {
  await page.route(`**/api/v1/audit-logs/${auditId}`, (route) =>
    route.fulfill({
      json: envelope({
        id: auditId,
        scope: "organization",
        organizationId,
        actor: {
          id: memberId,
          type: "user",
          name: "Aarav Sharma",
          email: "aarav@example.test",
          role: "trainer"
        },
        action: "course.updated",
        category: "courses",
        description: "Updated Engineering foundations",
        resource: {
          id: courseId,
          type: "course",
          name: "Engineering foundations"
        },
        status: "success",
        severity: "info",
        occurredAt: time,
        metadata: { courseTitle: "Engineering foundations" },
        changes: [
          {
            field: "title",
            before: "Engineering",
            after: "Engineering foundations"
          }
        ],
        context: {
          actorHref: `/workspace/members/${memberId}`,
          resourceHref: `/workspace/courses/${courseId}`,
          course: {
            id: courseId,
            title: "Engineering foundations",
            href: `/workspace/courses/${courseId}`
          },
          member: null,
          labelsSource: "Historical and current context"
        }
      })
    })
  );
  await page.goto(`/workspace/audit-logs/${auditId}`);
  await expect(
    page.getByRole("heading", { name: "Audit event details", exact: true })
  ).toBeVisible();
  await expect(page.getByText("Aarav Sharma", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View member history" })
  ).toHaveAttribute("href", `/workspace/members/${memberId}`);
  await expect(
    page.getByRole("link", { name: "Course: Engineering foundations" })
  ).toHaveAttribute("href", `/workspace/courses/${courseId}`);
  await expect(page.getByText("Engineering", { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("audit-desktop.png"),
    fullPage: true
  });
});

test("the application journey remains inside the authenticated dashboard", async ({
  page
}) => {
  await page.goto(
    `/workspace/journey?path=individual&organizationId=${organizationId}`
  );
  await expect(
    page.getByRole("banner", { name: "Workspace header" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "My journey", exact: true, level: 1 })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/workspace\/journey/);
});

test("a failed confirmation retries the saved provider result without another file transfer", async ({
  page
}) => {
  let transfers = 0,
    confirmations = 0,
    documents = [];
  await page.route("**/users/me/professional-profile", (route) =>
    route.fulfill({
      json: envelope({
        revision: 0,
        headline: "",
        bio: "",
        qualifications: [],
        experience: [],
        skills: [],
        interests: []
      })
    })
  );
  await page.route("**/users/me/professional-profile/documents", (route) =>
    route.fulfill({ json: envelope({ documents }) })
  );
  await page.route(
    "**/users/me/professional-profile/documents/upload/initiate",
    (route) =>
      route.fulfill({
        json: envelope({
          cloudName: "test-only",
          apiKey: "test",
          signature: "test",
          timestamp: 1000,
          publicId: "authorized.pdf",
          resourceType: "raw",
          assetFolder: "test-only",
          deliveryType: "authenticated",
          maxFileSize: 20000000
        })
      })
  );
  await page.route("https://api.cloudinary.com/**", (route) => {
    transfers += 1;
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: { public_id: "authorized.pdf", resource_type: "raw" }
    });
  });
  await page.route(
    "**/users/me/professional-profile/documents/upload/confirm",
    (route) => {
      confirmations += 1;
      if (confirmations === 1)
        return route.fulfill({
          status: 503,
          json: { success: false, message: "Confirmation interrupted" }
        });
      documents = [
        {
          id: documentId,
          type: "resume",
          title: "resume.pdf",
          originalName: "resume.pdf",
          mimeType: "application/pdf",
          size: 10,
          uploadedAt: time
        }
      ];
      return route.fulfill({ json: envelope(documents[0]) });
    }
  );
  await page.goto("/workspace/professional-profile");
  await page.getByLabel("Upload resume", { exact: true }).setInputFiles({
    name: "resume.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7\n")
  });
  await expect(page.getByRole("alert")).toContainText(
    "Confirmation interrupted"
  );
  await page.getByRole("button", { name: "Retry upload", exact: true }).click();
  await page.getByRole("button", { name: "List view", exact: true }).click();
  const documentRow = page.getByRole("row").filter({ hasText: "resume.pdf" });
  await documentRow
    .getByRole("button", {
      name: "Actions for Professional documents row 1",
      exact: true
    })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "View", exact: true })
  ).toHaveAttribute("href", `/workspace/documents/${documentId}`);
  expect(transfers).toBe(1);
  expect(confirmations).toBe(2);
});

test("the platform delivery page supports monitoring without operations permission", async ({
  page
}) => {
  await mockWorkspace(page, { platformAdmin: true });
  await page.route("**/notification-operations?*", (route) =>
    route.fulfill({
      json: envelope(
        { items: [], stats: { failed: 2 }, fanoutPending: 0 },
        { page: 1, limit: 20, total: 0, totalPages: 0 }
      )
    })
  );
  await page.route("**/notification-operations/fanout?*", (route) =>
    route.fulfill({
      json: envelope([], { page: 1, limit: 10, total: 0, totalPages: 0 })
    })
  );
  await page.goto("/workspace/notification-operations");
  await expect(
    page.getByRole("heading", { name: "Notification delivery", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No matching deliveries", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review retry", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText("Explicit platform operations permission required.")
  ).toHaveCount(0);
});

test("members can view private documents inside the workspace and refresh expiring access", async ({
  page
}) => {
  let accessRequests = 0;
  await page.route(
    `**/users/me/professional-profile/documents/${documentId}`,
    (route) => {
      accessRequests += 1;
      return route.fulfill({
        json: envelope({
          id: documentId,
          title: "Qualification certificate",
          originalName: "certificate.docx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          size: 2048,
          url: "https://example.invalid/private-test-document",
          expiresAt: new Date(Date.now() + 300000).toISOString()
        })
      });
    }
  );
  await page.goto(`/workspace/documents/${documentId}`);
  await expect(
    page.getByRole("heading", { name: "Qualification certificate" })
  ).toBeVisible();
  await expect(
    page.getByRole("banner", { name: "Workspace header" })
  ).toBeVisible();
  const beforeRefresh = accessRequests;
  await page
    .getByRole("button", { name: "Refresh access", exact: true })
    .click();
  await expect.poll(() => accessRequests).toBeGreaterThan(beforeRefresh);
});

test("platform reviewers can open organization documents inside their dashboard", async ({
  page
}) => {
  await mockWorkspace(page, { platformAdmin: true });
  const applicationId = "555555555555555555555555";
  await page.route(
    `**/organizations/applications/${applicationId}/documents/${documentId}/access`,
    (route) =>
      route.fulfill({
        json: envelope({
          id: documentId,
          title: "Organization registration",
          originalName: "registration.docx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          size: 1000,
          url: "https://example.invalid/private-application-file",
          expiresAt: new Date(Date.now() + 300000).toISOString()
        })
      })
  );
  await page.goto(
    `/workspace/documents/${documentId}?applicationId=${applicationId}`
  );
  await expect(
    page.getByRole("heading", { name: "Organization registration" })
  ).toBeVisible();
  await expect(
    page.getByRole("banner", { name: "Workspace header" })
  ).toBeVisible();
  const applicationBackButton = page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("button", {
      name: "Back to organization applications",
      exact: true
    });
  await expect(applicationBackButton).toHaveAttribute(
    "title",
    "Back to organization applications"
  );
  await applicationBackButton.click();
  await expect(page).toHaveURL(
    new RegExp(
      `/workspace/organization-applications\\?applicationId=${applicationId}`
    )
  );
});
