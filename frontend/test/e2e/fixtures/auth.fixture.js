import { test as base, expect } from "@playwright/test";

export const organizationId = "bbbbbbbbbbbbbbbbbbbbbbbb";
export const secondOrganizationId = "cccccccccccccccccccccccc";
export const userId = "aaaaaaaaaaaaaaaaaaaaaaaa";
export const pagination = { page: 1, limit: 20, total: 0, totalPages: 0 };
export const organization = {
  id: organizationId,
  name: "Apex Global Technologies",
  slug: "apex-global",
  description: "Enterprise learning",
  status: "active"
};
export const user = {
  id: userId,
  firstName: "Sarah",
  lastName: "Vance",
  email: "sarah@example.test",
  phone: null,
  profileImage: null,
  status: "active",
  platformRole: "user"
};

export function envelope(data, meta = null) {
  return { success: true, statusCode: 200, message: "Success", data, meta };
}

export function dashboardData() {
  return {
    generatedAt: "2026-11-14T10:00:00.000Z",
    overview: {
      totalMemberships: 6,
      totalTrainers: 3,
      totalTrainees: 2,
      approvedTrainers: 2,
      pendingTrainerApprovals: 1,
      activeCourses: 3,
      completedCourses: 1,
      activeEnrollments: 8,
      completedEnrollments: 4
    },
    memberships: {
      total: 6,
      byRoleAndStatus: {
        admin: { approved: 1, pending: 0 },
        trainer: { approved: 2, pending: 1 },
        trainee: { approved: 2, pending: 0 }
      }
    },
    trainers: { total: 3 },
    competencies: { total: 5 },
    skills: { total: 8 },
    competencyEvidence: { total: 2 },
    trainingRequirements: { total: 3, byStatus: { ready: 2, assigned: 1 } },
    matching: { totalRuns: 4, byOutcome: { strong_found: 3, partial_only: 1 } },
    trainerAssignments: { total: 1 },
    courses: { total: 4, byStatus: { published: 2, ongoing: 1, completed: 1 } },
    courseMaterials: { total: 5 },
    enrollments: { total: 12, completionRate: 33.3 },
    assessments: { totalVersions: 2 },
    assessmentAttempts: { total: 4 },
    learningProgress: {
      total: 6,
      byStatus: { not_started: 1, in_progress: 3, completed: 2 }
    },
    feedback: { total: 3 },
    announcements: { total: 2 },
    notifications: { total: 1 }
  };
}

/** Responses mirror the backend DTOs; production never uses these fixtures. */
export async function mockWorkspace(
  page,
  { role = "admin", platformAdmin = false } = {}
) {
  await page.route(/\/api\/v\d+\//, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      /^.*\/api\/v\d+/,
      ""
    );
    let data = [];
    let meta = { pagination };
    if (path === "/auth/refresh")
      data = {
        user: {
          ...user,
          platformRole: platformAdmin ? "platform_admin" : "user"
        },
        accessToken: "test-only-access-token"
      };
    else if (path === "/memberships/me")
      data = {
        memberships: [
          organization,
          {
            ...organization,
            id: secondOrganizationId,
            name: "Northstar Learning",
            slug: "northstar"
          }
        ].map((org, index) => ({
          endedAt: null,
          endedBy: null,
          endReason: null,
          id: index ? "eeeeeeeeeeeeeeeeeeeeeeee" : "dddddddddddddddddddddddd",
          role,
          status: "approved",
          joinedAt: "2026-11-01T00:00:00.000Z",
          requestedAt: "2026-11-01T00:00:00.000Z",
          rejectionReason: null,
          organization: org
        }))
      };
    else if (path === "/learning-home")
      data = {
        summary: { total: 0, active: 0, completed: 0, certificates: 0 },
        items: [],
        certificates: [],
        discoverable: [],
        pagination: { page: 1, limit: 6, total: 0, totalPages: 0 }
      };
    else if (path === "/trainer-assignments") data = { assignments: [] };
    else if (
      path === "/notifications/unread-count" ||
      path === "/account/notifications/unread-count"
    )
      data = { unreadCount: 2 };
    else if (path === "/organization-admin/dashboard") data = dashboardData();
    else if (path.startsWith("/organization-admin/reports/"))
      data = {
        generatedAt: "2026-11-14T10:00:00.000Z",
        period: { months: 12 },
        activity: {
          memberships: [
            { period: "2026-09", count: 2 },
            { period: "2026-10", count: 4 }
          ],
          enrollments: [
            { period: "2026-09", count: 3 },
            { period: "2026-10", count: 8 }
          ]
        }
      };
    else if (path === "/matching/history") data = { matchRuns: [] };
    else if (path === "/users/me/professional-profile/profile-image")
      data = null;
    else if (path === "/users/me/professional-profile/documents")
      data = {
        documents: ["resume", "certificate"].map((type, index) => ({
          id: String(index + 1).repeat(24),
          type,
          title: type,
          originalName: `${type}.pdf`,
          mimeType: "application/pdf",
          size: 100,
          uploadedAt: "2026-11-01T00:00:00.000Z"
        }))
      };
    else if (path === "/users/me") data = { user };
    else if (path === "/auth/logout" || path === "/auth/logout-all")
      data = null;
    else if (route.request().method() !== "GET") {
      await route.fulfill({
        status: 501,
        json: {
          success: false,
          message: "Add a specific test fixture for this mutation."
        }
      });
      return;
    }
    await route.fulfill({ json: envelope(data, meta) });
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    if (process.env.ASCENDRA_RELEASE_TEST_DIST) {
      await page.addInitScript(() => {
        globalThis.grecaptcha = {
          ready: (callback) => callback(),
          render: (_container, options) => {
            queueMicrotask(() =>
              options.callback("playwright-captcha-response")
            );
            return 0;
          },
          reset() {}
        };
      });
    }
    await mockWorkspace(page);
    // Playwright fixture callback.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    await use(page);
  }
});

export { expect };
