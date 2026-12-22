import {
  dashboardData,
  envelope,
  mockWorkspace,
  organization,
  organizationId,
  userId
} from "./auth.fixture.js";
export const courseId = "111111111111111111111111",
  memberId = "222222222222222222222222",
  documentId = "333333333333333333333333",
  applicationId = "444444444444444444444444";
const date = "2026-11-26T08:00:00.000Z";
export async function navigationApi(
  page,
  { role = "admin", platformAdmin = false, personal = false } = {}
) {
  await mockWorkspace(page, { role, platformAdmin });
  const state = {
    requests: [],
    summary: dashboardData(),
    failCourses: false,
    courseTitle: "Practical engineering",
    courseTotal: 14,
    documents: [
      {
        id: documentId,
        title: "Private qualification portfolio",
        originalName: "qualification.pdf",
        type: "certificate",
        mimeType: "application/pdf",
        size: 100,
        uploadedAt: date
      }
    ]
  };
  state.summary.memberships.byRoleAndStatus = {
    admin: { approved: 1, pending: 0 },
    trainer: { approved: 3, pending: 2 },
    trainee: { approved: 5, pending: 4 }
  };
  state.summary.competencyEvidence.byVerificationStatus = {
    self_reported: 7,
    verified: 1,
    rejected: 0
  };
  const pending = {
    id: applicationId,
    name: "Northbridge Academy",
    slug: "northbridge-academy",
    description: "Professional training",
    status: "pending",
    createdAt: date,
    createdBy: {
      id: userId,
      firstName: "Sarah",
      lastName: "Vance",
      email: "sarah@example.test"
    }
  };
  await page.route(/\/api\/v\d+\//, async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v\d+/, "");
    state.requests.push({
      path,
      query: Object.fromEntries(url.searchParams),
      organizationId: request.headers()["x-organization-id"],
      method: request.method()
    });
    const ok = (data, total = 0) =>
      route.fulfill({
        json: envelope(data, {
          page: 1,
          limit: Number(url.searchParams.get("limit") ?? 20),
          total,
          totalPages: total ? 1 : 0
        })
      });
    if (personal && path === "/memberships/me")
      return route.fulfill({ json: envelope({ memberships: [] }) });
    if (path === "/organization-admin/dashboard")
      return route.fulfill({ json: envelope(state.summary) });
    if (path === "/platform-admin/dashboard")
      return route.fulfill({
        json: envelope({
          generatedAt: date,
          period: { months: 12 },
          overview: {
            totalOrganizations: 20,
            totalUsers: 1200,
            totalMemberships: 100,
            totalPlatformAdmins: 2
          },
          organizations: { lifecycle: { pending: 3, active: 17 } },
          users: {
            status: { active: 1200 },
            platformRoles: { user: 1198, platform_admin: 2 }
          },
          memberships: { total: 100, roles: {} },
          registrationTrends: { organizations: [], users: [] }
        })
      });
    if (path === "/courses") {
      if (state.failCourses && url.searchParams.has("search"))
        return route.fulfill({
          status: 503,
          json: { success: false, message: "Course search unavailable" }
        });
      const matching =
        !url.searchParams.get("search") ||
        state.courseTitle
          .toLowerCase()
          .includes(url.searchParams.get("search").toLowerCase());
      return ok(
        matching
          ? [
              {
                id: courseId,
                title: state.courseTitle,
                status: "published",
                description: "Hands-on learning",
                category: "Technology",
                trainer: { id: userId, firstName: "Sarah", lastName: "Vance" },
                startDate: null,
                endDate: null,
                createdAt: date,
                updatedAt: date
              }
            ]
          : [],
        url.searchParams.get("limit") === "1"
          ? state.courseTotal
          : matching
            ? 1
            : 0
      );
    }
    if (path === "/memberships/members" && url.searchParams.has("search")) {
      const matching = "practical learner".includes(
        url.searchParams.get("search").toLowerCase()
      );
      return route.fulfill({
        json: envelope(
          matching
            ? [
                {
                  id: memberId,
                  role: "trainee",
                  status: "approved",
                  joinedAt: date,
                  createdAt: date,
                  user: {
                    id: "555555555555555555555555",
                    firstName: "Practical",
                    lastName: "Learner",
                    email: "learner@example.test",
                    status: "active"
                  }
                }
              ]
            : [],
          {
            pagination: {
              page: 1,
              limit: 6,
              total: matching ? 1 : 0,
              totalPages: matching ? 1 : 0
            }
          }
        )
      });
    }
    if (path === "/users/me/professional-profile/documents")
      return route.fulfill({ json: envelope({ documents: state.documents }) });
    if (
      path === "/organization-invitations" &&
      url.searchParams.get("limit") === "1"
    )
      return ok([], 4);
    if (path === "/evidence" && url.searchParams.get("limit") === "1")
      return ok([], 5);
    if (path === "/enrollments" && url.searchParams.get("limit") === "1")
      return ok([], 8);
    if (path === "/certificates" && url.searchParams.get("limit") === "1")
      return ok([], 3);
    if (path === "/organizations/platform")
      return ok([{ ...organization, createdAt: date }, pending], 2);
    if (path === "/organizations/applications/pending") return ok([pending], 1);
    return route.fallback();
  });
  return state;
}
export async function openSearch(page) {
  const headerSearch = page
    .getByRole("banner", { name: "Workspace header" })
    .getByRole("button", { name: "Search workspace", exact: true });
  if (await headerSearch.isVisible()) {
    await headerSearch.click();
  } else {
    await page
      .getByRole("button", { name: "Open workspace navigation", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Workspace navigation", exact: true })
      .getByRole("button", { name: "Search workspace", exact: true })
      .click();
  }
  const dialog = page.getByRole("dialog", {
    name: "Search your workspace",
    exact: true
  });
  await dialog.waitFor({ state: "visible" });
  return dialog;
}
export { organizationId };
