import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import request from "supertest";
import { app, createTestAccount } from "../../helpers/accountFixture.js";
import { startTestDatabase, stopTestDatabase } from "../../helpers/database.js";

let User;
let Organization;
let OrganizationMembership;
let PlatformSettings;
let Session;
let organization;
let demoUsers;

before(async () => {
    await startTestDatabase();
    ({ default: User } =
        await import("../../../src/modules/auth/user.model.js"));
    ({ default: Organization } =
        await import("../../../src/modules/organizations/organization.model.js"));
    ({ default: OrganizationMembership } =
        await import("../../../src/modules/organizationMemberships/organizationMembership.model.js"));
    ({ default: PlatformSettings } =
        await import("../../../src/modules/settings/platformSettings.model.js"));
    ({ default: Session } =
        await import("../../../src/modules/sessions/session.model.js"));

    const owner = await User.create({
        firstName: "Demo",
        lastName: "Owner",
        email: "demo.owner@example.test"
    });
    organization = await Organization.create({
        name: "Demo Learning Academy",
        slug: "demo-learning-academy",
        status: "active",
        createdBy: owner._id,
        demoAccess: { enabled: true, dataset: "test-demo-v1" }
    });
    demoUsers = await User.create([
        {
            firstName: "Ari",
            lastName: "Learner",
            email: "ari.demo@example.test",
            demoAccess: {
                enabled: true,
                role: "trainee",
                organization: organization._id
            }
        },
        {
            firstName: "Bea",
            lastName: "Learner",
            email: "bea.demo@example.test",
            demoAccess: {
                enabled: true,
                role: "trainee",
                organization: organization._id
            }
        }
    ]);
    await OrganizationMembership.create(
        demoUsers.map((user) => ({
            org: organization._id,
            user: user._id,
            role: "trainee",
            status: "approved",
            joinedAt: new Date()
        }))
    );
    await PlatformSettings.create({
        key: "platform",
        demoAccess: {
            enabled: true,
            roles: { trainee: true },
            entryPoints: { landing: true, login: true }
        }
    });
});

after(stopTestDatabase);

test("public config and demo listing expose only designated, sanitized accounts", async () => {
    const config = await request(app).get("/api/v1/demo/config").expect(200);
    assert.equal(config.body.data.enabled, true);
    assert.equal(config.body.data.roles.trainee, true);
    assert.equal(config.body.data.roles.platform_admin, false);
    assert.equal(config.body.data.entryPoints.landing, true);
    assert.equal(config.body.data.organizations[0].name, organization.name);

    const firstPage = await request(app)
        .get("/api/v1/demo/accounts")
        .query({ role: "trainee", limit: 1, page: 1 })
        .expect(200);
    assert.equal(firstPage.body.data.total, 2);
    assert.equal(firstPage.body.data.items.length, 1);
    assert.equal(firstPage.body.data.items[0].name, "Ari Learner");
    assert.equal("passwordHash" in firstPage.body.data.items[0], false);
    assert.equal("demoAccess" in firstPage.body.data.items[0], false);

    const search = await request(app)
        .get("/api/v1/demo/accounts")
        .query({ search: organization.name })
        .expect(200);
    assert.equal(search.body.data.total, 2);

    const recommendations = await request(app)
        .get("/api/v1/demo/recommended")
        .expect(200);
    assert.equal(recommendations.body.data.items.length, 1);
    assert.equal(recommendations.body.data.items[0].role, "trainee");
    assert.equal(recommendations.body.data.items[0].recommended, true);
});

test("one-click login uses a normal refresh session and rejects mutations and scope changes", async () => {
    const response = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(demoUsers[0]._id) })
        .expect(200);
    assert.equal(response.body.data.user.isDemoSession, true);
    assert.equal(response.body.data.user.demoRole, "trainee");
    const session = await Session.findOne({ user: demoUsers[0]._id }).lean();
    assert.equal(session.isDemoSession, true);
    assert.equal(String(session.demoOrganization), String(organization._id));

    await request(app)
        .get("/api/v1/auth/sessions")
        .auth(response.body.data.accessToken, { type: "bearer" })
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_RESTRICTED_ACTION")
        );

    await request(app)
        .post("/api/v1/auth/logout-all")
        .auth(response.body.data.accessToken, { type: "bearer" })
        .expect(403)
        .expect(({ body }) => assert.equal(body.error.code, "DEMO_READ_ONLY"));

    await request(app)
        .get("/api/v1/auth/me")
        .auth(response.body.data.accessToken, { type: "bearer" })
        .set("X-Organization-Id", "507f1f77bcf86cd799439011")
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_ACCOUNT_UNAVAILABLE")
        );

    const cookie = response.headers["set-cookie"][0].split(";")[0];
    const refreshed = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookie)
        .expect(200);
    assert.equal(refreshed.body.data.user.isDemoSession, true);
});

test("disabled role access blocks both existing access tokens and refresh", async () => {
    const login = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(demoUsers[1]._id) })
        .expect(200);
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    await PlatformSettings.updateOne(
        { key: "platform" },
        { $set: { "demoAccess.roles.trainee": false } }
    );
    await request(app)
        .get("/api/v1/auth/me")
        .auth(login.body.data.accessToken, { type: "bearer" })
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_ACCESS_DISABLED")
        );
    await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookie)
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_ACCESS_DISABLED")
        );
});

test("platform administrator demo requires the dedicated permission-free account", async () => {
    await PlatformSettings.updateOne(
        { key: "platform" },
        { $set: { "demoAccess.roles.platform_admin": true } }
    );
    const unsafePlatformAccount = await User.create({
        firstName: "Operational",
        lastName: "Administrator",
        email: "unsafe.platform.demo@example.test",
        passwordHash: "existing-credential-hash",
        platformRole: "platform_admin",
        demoAccess: { enabled: true, role: "platform_admin" }
    });
    await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(unsafePlatformAccount._id) })
        .expect(403);
    const platformDemo = await User.create({
        firstName: "Safe",
        lastName: "Platform Demo",
        email: "safe.platform.demo@example.test",
        platformRole: "platform_admin",
        platformPermissions: [],
        demoAccess: { enabled: true, role: "platform_admin" }
    });
    const login = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(platformDemo._id) })
        .expect(200);
    assert.equal(login.body.data.user.platformPermissions.length, 0);
    await request(app)
        .get("/api/v1/auth/me")
        .auth(login.body.data.accessToken, { type: "bearer" })
        .expect(200);
    await request(app)
        .get("/api/v1/auth/sessions")
        .auth(login.body.data.accessToken, { type: "bearer" })
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_PLATFORM_ACCESS_RESTRICTED")
        );
});

test("master disable hides discovery and rejects all new demo sessions", async () => {
    await PlatformSettings.updateOne(
        { key: "platform" },
        { $set: { "demoAccess.enabled": false } }
    );
    const accounts = await request(app)
        .get("/api/v1/demo/accounts")
        .expect(200);
    assert.equal(accounts.body.data.enabled, false);
    assert.equal(accounts.body.data.total, 0);
    await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(demoUsers[0]._id) })
        .expect(403)
        .expect(({ body }) => assert.equal(body.error.code, "DEMO_DISABLED"));
});

test("normal authenticated sessions remain available", async () => {
    const normal = await createTestAccount(
        "normal.demo.regression@example.test"
    );
    const response = await request(app)
        .get("/api/v1/auth/me")
        .auth(normal.accessToken, { type: "bearer" })
        .expect(200);
    assert.equal(response.body.data.user.isDemoSession, false);
});
