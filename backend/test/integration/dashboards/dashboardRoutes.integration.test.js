import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-dashboard-routes";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-dashboard-routes";
process.env.RECAPTCHA_SECRET_KEY = "";
process.env.SMTP_HOST = "smtp.example.com";
process.env.SMTP_PORT = "587";
process.env.SMTP_SECURE = "false";
process.env.SMTP_USER = "test-user";
process.env.SMTP_PASSWORD = "test-password";
process.env.EMAIL_FROM = "Ascendra <no-reply@example.com>";

const [
  { default: app },
  database,
  { default: Organization },
  { default: OrganizationMembership },
  { default: User },
  { hashPassword },
  authService
] =
  await Promise.all([
    import("../../../src/app.js"),
    import("../../helpers/database.js"),
    import("../../../src/modules/organizations/organization.model.js"),
    import("../../../src/modules/organizationMemberships/organizationMembership.model.js"),
    import("../../../src/modules/auth/user.model.js"),
    import("../../../src/modules/auth/auth.utils.js"),
    import("../../../src/modules/auth/auth.service.js")
  ]);

const reportPaths = [
  "/reports/activity",
  "/reports/assessment-performance",
  "/reports/announcements",
  "/reports/feedback",
  "/reports/course-performance",
  "/reports/matching",
  "/reports/evidence",
  "/reports/requirements",
  "/reports/trainer-performance",
  "/reports/learning-progress",
  "/reports/memberships"
];

let server;
let baseUrl;

before(async () => {
  await database.startTestDatabase();
  server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }

  await database.stopTestDatabase();
});

beforeEach(async () => {
  await database.clearTestDatabase();
});

async function createUserAndLogin(email) {
  const user = await User.create({
    firstName: "Dashboard",
    lastName: "Tester",
    email,
    passwordHash: await hashPassword("SecurePassphrase123"),
    emailVerifiedAt: new Date()
  });

  const login = await authService.login({
    email,
    password: "SecurePassphrase123"
  });

  return {
    userId: user.id,
    token: login.accessToken
  };
}

async function createOrganization(name, createdBy) {
  return Organization.create({
    name,
    slug: name.toLowerCase().replaceAll(" ", "-"),
    status: "active",
    createdBy
  });
}

function organizationHeaders(token, organizationId) {
  return {
    Authorization: `Bearer ${token}`,
    "X-Organization-Id": String(organizationId)
  };
}

test("organization overview, all eleven reports and learning analytics return authenticated admin responses", async () => {
  const admin = await createUserAndLogin("dashboard.admin@example.test");
  const organization = await createOrganization("Route Test Org", admin.userId);
  await OrganizationMembership.create({
    org: organization._id,
    user: admin.userId,
    role: "admin",
    status: "approved"
  });

  const paths = ["/dashboard", ...reportPaths];

  for (const path of paths) {
    const response = await fetch(
      `${baseUrl}/organization-admin${path}`,
      { headers: organizationHeaders(admin.token, organization._id) }
    );
    const body = await response.json();

    assert.equal(response.status, 200, `${path} should succeed`);
    assert.equal(body.success, true, `${path} should use the API response envelope`);
    assert.ok(body.data, `${path} should return its report data`);
    if (path !== "/dashboard") {
      assert.ok(body.data.generatedAt, `${path} should include report metadata`);
    }
  }
  await assertLearningAnalyticsValidation(admin, organization);
});

async function assertLearningAnalyticsValidation(admin, organization) {
  const headers = organizationHeaders(admin.token, organization._id);
  const query = new URLSearchParams({
    from: "2026-08-25T14:08:55.696Z", to: "2026-11-23T14:08:55.696Z", limit: "1"
  });
  for (const params of [query, new URLSearchParams()]) {
    const response = await fetch(`${baseUrl}/learning-analytics?${params}`, { headers });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.ok(body.data.summary);
    assert.ok(Array.isArray(body.data.learners));
    assert.ok(body.data.pagination);
  }
  for (const changes of [
    { limit: "0" }, { limit: "101" }, { courseId: "invalid" },
    { from: "not-a-date" }, { from: "2026-11-24T00:00:00Z" },
    { from: "2025-01-01T00:00:00Z" }, { unexpected: "value" }
  ]) {
    const invalid = new URLSearchParams({ ...Object.fromEntries(query), ...changes });
    const response = await fetch(`${baseUrl}/learning-analytics?${invalid}`, { headers });
    assert.equal(response.status, 422, `${invalid} should fail validation`);
  }
}

test("organization dashboard routes require authentication and an approved admin membership", async () => {
  const admin = await createUserAndLogin("dashboard.security.admin@example.test");
  const trainer = await createUserAndLogin("dashboard.security.trainer@example.test");
  const organization = await createOrganization("Security Route Org", admin.userId);
  await OrganizationMembership.create([
    {
      org: organization._id,
      user: admin.userId,
      role: "admin",
      status: "approved"
    },
    {
      org: organization._id,
      user: trainer.userId,
      role: "trainer",
      status: "approved"
    }
  ]);

  for (const path of ["/dashboard", ...reportPaths]) {
    const unauthenticated = await fetch(
      `${baseUrl}/organization-admin${path}`,
      { headers: { "X-Organization-Id": String(organization._id) } }
    );
    assert.equal(unauthenticated.status, 401, `${path} should require authentication`);

    const forbidden = await fetch(
      `${baseUrl}/organization-admin${path}`,
      { headers: organizationHeaders(trainer.token, organization._id) }
    );
    assert.equal(forbidden.status, 403, `${path} should require admin membership`);
  }

  const invalidPeriod = await fetch(
    `${baseUrl}/organization-admin/reports/activity?periodMonths=25`,
    { headers: organizationHeaders(admin.token, organization._id) }
  );
  assert.equal(invalidPeriod.status, 422);
});

test("overview derives organization scope from membership context, not a query parameter", async () => {
  const admin = await createUserAndLogin("dashboard.scope.admin@example.test");
  const otherMember = await createUserAndLogin("dashboard.scope.member@example.test");
  const organization = await createOrganization("Scoped Route Org", admin.userId);
  const otherOrganization = await createOrganization("Other Route Org", admin.userId);

  await OrganizationMembership.create([
    {
      org: organization._id,
      user: admin.userId,
      role: "admin",
      status: "approved"
    },
    {
      org: otherOrganization._id,
      user: otherMember.userId,
      role: "trainee",
      status: "approved"
    }
  ]);

  const response = await fetch(
    `${baseUrl}/organization-admin/dashboard?orgId=${otherOrganization._id}`,
    { headers: organizationHeaders(admin.token, organization._id) }
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.memberships.total, 1);
});
