import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import { app, createTestAccount } from "../../helpers/accountFixture.js";
import { startTestDatabase, stopTestDatabase } from "../../helpers/database.js";

const DATASET = "test-demo-v1";
const SEED_PASSWORD = "TestSeedPassword-ForDemoOnly-123";
const PLATFORM_PASSWORD = "TestPlatformPassword-ForPreviewOnly-456";
process.env.DEMO_SEED_PASSWORD = SEED_PASSWORD;
process.env.INITIAL_ADMIN_PASSWORD = PLATFORM_PASSWORD;

let User;
let Organization;
let OrganizationMembership;
let PlatformSettings;
let Session;
let TrainerProfile;
let Course;
let Enrollment;
let hashPassword;
let verifyAccessToken;
let demoSeedObjectId;
let demoPlatformAccountId;
let invalidateDemoCache;
let organization;
let accounts;

function userId(key) {
    return demoSeedObjectId(DATASET, "users", key);
}

async function createSeedUser({
    key,
    firstName,
    lastName,
    email,
    role,
    passwordHash,
    status = "active",
    organizationId = organization._id
}) {
    return User.create({
        _id: userId(key),
        firstName,
        lastName,
        email,
        passwordHash,
        status,
        demoAccess: {
            enabled: true,
            role,
            organization: organizationId
        }
    });
}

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
    ({ default: TrainerProfile } =
        await import("../../../src/modules/trainerProfiles/trainerProfile.model.js"));
    ({ default: Course } =
        await import("../../../src/modules/courses/course.model.js"));
    ({ default: Enrollment } =
        await import("../../../src/modules/enrollments/enrollment.model.js"));
    ({ hashPassword } =
        await import("../../../src/modules/auth/auth.utils.js"));
    ({ verifyAccessToken } =
        await import("../../../src/modules/auth/auth.utils.js"));
    ({ demoSeedObjectId, demoPlatformAccountId } =
        await import("../../../src/modules/demo/demoIdentity.js"));
    ({ invalidateDemoCache } =
        await import("../../../src/modules/demo/demo.cache.js"));

    const passwordHash = await hashPassword(SEED_PASSWORD);
    const platformPasswordHash = await hashPassword(PLATFORM_PASSWORD);
    const operationalPasswordHash = await hashPassword(PLATFORM_PASSWORD);
    const otherPasswordHash = await hashPassword("DifferentSeedPassword-123");
    const owner = await User.create({
        firstName: "Seed",
        lastName: "Owner",
        email: "demo.owner@example.test"
    });
    await User.create({
        firstName: "Operational",
        lastName: "Administrator",
        email: "operational.admin@example.test",
        passwordHash: operationalPasswordHash,
        platformRole: "platform_admin",
        platformPermissions: [
            "manage_administrators",
            "manage_settings",
            "confidential_cases"
        ],
        status: "active"
    });
    organization = await Organization.create({
        _id: demoSeedObjectId(DATASET, "organizations", "org-001"),
        name: "Demo Learning Academy",
        slug: "demo-learning-academy-001",
        status: "active",
        createdBy: owner._id,
        demoAccess: { enabled: true, dataset: DATASET }
    });

    const admin = await createSeedUser({
        key: "org-001:admin",
        firstName: "Avery",
        lastName: "Admin",
        email: "avery.admin@demo.example.test",
        role: "organization_admin",
        passwordHash
    });
    const trainer = await createSeedUser({
        key: "org-001:trainer-001",
        firstName: "Taylor",
        lastName: "Trainer",
        email: "taylor.trainer@demo.example.test",
        role: "trainer",
        passwordHash
    });
    const trainee = await createSeedUser({
        key: "org-001:trainee-0001",
        firstName: "Ari",
        lastName: "Learner",
        email: "ari.demo@example.test",
        role: "trainee",
        passwordHash
    });
    const switchTarget = await createSeedUser({
        key: "org-001:trainee-0002",
        firstName: "Bea",
        lastName: "Learner",
        email: "bea.demo@example.test",
        role: "trainee",
        passwordHash
    });
    const mismatchedPassword = await createSeedUser({
        key: "org-001:trainee-0003",
        firstName: "Morgan",
        lastName: "Mismatch",
        email: "morgan.mismatch@demo.example.test",
        role: "trainee",
        passwordHash: otherPasswordHash
    });
    const inactive = await createSeedUser({
        key: "org-001:trainee-0004",
        firstName: "Inactive",
        lastName: "Learner",
        email: "inactive.learner@demo.example.test",
        role: "trainee",
        passwordHash,
        status: "deactivated"
    });
    const pendingMembership = await createSeedUser({
        key: "org-001:trainee-0005",
        firstName: "Pending",
        lastName: "Learner",
        email: "pending.learner@demo.example.test",
        role: "trainee",
        passwordHash
    });
    const unapprovedTrainer = await createSeedUser({
        key: "org-001:trainer-002",
        firstName: "Unapproved",
        lastName: "Trainer",
        email: "unapproved.trainer@demo.example.test",
        role: "trainer",
        passwordHash
    });
    accounts = {
        admin,
        trainer,
        trainee,
        switchTarget,
        mismatchedPassword,
        inactive
    };

    await OrganizationMembership.create([
        ...[
            admin,
            trainer,
            trainee,
            switchTarget,
            mismatchedPassword,
            inactive
        ].map((user) => ({
            org: organization._id,
            user: user._id,
            role: user._id.equals(admin._id)
                ? "admin"
                : user._id.equals(trainer._id) ||
                    user._id.equals(unapprovedTrainer._id)
                  ? "trainer"
                  : "trainee",
            status: "approved",
            joinedAt: new Date()
        })),
        {
            org: organization._id,
            user: pendingMembership._id,
            role: "trainee",
            status: "pending"
        },
        {
            org: organization._id,
            user: unapprovedTrainer._id,
            role: "trainer",
            status: "approved",
            joinedAt: new Date()
        }
    ]);
    await TrainerProfile.create({
        org: organization._id,
        user: trainer._id,
        approval: { status: "approved" }
    });

    const course = await Course.create({
        org: organization._id,
        title: "Seeded Learning Course",
        trainer: trainer._id,
        trainerProfile: new mongoose.Types.ObjectId(),
        trainerAssignment: new mongoose.Types.ObjectId(),
        requirement: new mongoose.Types.ObjectId(),
        startDate: new Date("2026-06-01"),
        endDate: new Date("2026-06-02"),
        status: "published",
        createdBy: admin._id
    });
    await Enrollment.create({
        org: organization._id,
        course: course._id,
        trainee: trainee._id
    });

    await User.create({
        firstName: "New",
        lastName: "Registered",
        email: "new.registered@example.test",
        passwordHash,
        demoAccess: { enabled: false }
    });
    await User.create({
        firstName: "Real",
        lastName: "User",
        email: "real.same-password@example.test",
        passwordHash,
        demoAccess: {
            enabled: true,
            role: "trainee",
            organization: organization._id
        }
    });

    const platformDemo = await User.create({
        _id: demoPlatformAccountId(),
        firstName: "Demo",
        lastName: "Platform",
        email: "platform-demo@demo.ascendra.invalid",
        passwordHash: platformPasswordHash,
        platformRole: "platform_admin",
        platformPermissions: [],
        demoAccess: {
            enabled: true,
            role: "platform_admin",
            organization: null
        }
    });
    accounts.platformDemo = platformDemo;

    await PlatformSettings.create({
        key: "platform",
        demoAccess: {
            enabled: true,
            roles: {
                trainee: true,
                trainer: true,
                organization_admin: true,
                platform_admin: true
            },
            entryPoints: { landing: true, login: true }
        }
    });
    invalidateDemoCache();
});

after(stopTestDatabase);

test("public explorer exposes only deterministic, password-eligible accounts", async () => {
    const config = await request(app).get("/api/v1/demo/config").expect(200);
    assert.equal(config.body.data.enabled, true);
    assert.equal(
        config.body.data.organizations[0].id,
        String(organization._id)
    );

    const response = await request(app)
        .get("/api/v1/demo/accounts")
        .expect(200);
    const accountsByEmail = new Map(
        response.body.data.items.map((account) => [account.email, account])
    );
    assert.deepEqual([...accountsByEmail.keys()].sort(), [
        "ari.demo@example.test",
        "avery.admin@demo.example.test",
        "bea.demo@example.test",
        "platform-demo@demo.ascendra.invalid",
        "taylor.trainer@demo.example.test"
    ]);
    assert.equal(accountsByEmail.has("operational.admin@example.test"), false);
    for (const account of response.body.data.items) {
        assert.equal("passwordHash" in account, false);
        assert.equal("demoAccess" in account, false);
        assert.equal("seedMetadata" in account, false);
    }

    let aggregationCount = 0;
    const aggregate = Course.aggregate;
    Course.aggregate = function (...args) {
        aggregationCount += 1;
        return aggregate.apply(this, args);
    };
    let recommendations;
    try {
        recommendations = await request(app)
            .get("/api/v1/demo/recommended")
            .expect(200);
        const firstAggregationCount = aggregationCount;
        await request(app).get("/api/v1/demo/recommended").expect(200);
        assert.equal(aggregationCount, firstAggregationCount);
    } finally {
        Course.aggregate = aggregate;
    }
    assert.deepEqual(
        recommendations.body.data.items.map((account) => account.role).sort(),
        ["organization_admin", "platform_admin", "trainee", "trainer"]
    );
    const eligibleIds = new Set(response.body.data.items.map(({ id }) => id));
    assert.ok(
        recommendations.body.data.items.every(({ id }) => eligibleIds.has(id))
    );

    const mismatch = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(accounts.mismatchedPassword._id) })
        .expect(403);
    assert.equal(mismatch.body.error.code, "DEMO_ACCOUNT_UNAVAILABLE");
});

test("platform preview requires INITIAL_ADMIN_PASSWORD and never exposes the operational administrator", async () => {
    const originalPassword = process.env.INITIAL_ADMIN_PASSWORD;
    try {
        process.env.INITIAL_ADMIN_PASSWORD = "MismatchedPlatformPassword-456";
        invalidateDemoCache();
        const response = await request(app)
            .get("/api/v1/demo/accounts?role=platform_admin")
            .expect(200);
        assert.deepEqual(response.body.data.items, []);
        await request(app)
            .post("/api/v1/demo/login")
            .send({ accountId: String(accounts.platformDemo._id) })
            .expect(403)
            .expect(({ body }) =>
                assert.equal(body.error.code, "DEMO_ACCOUNT_UNAVAILABLE")
            );
    } finally {
        process.env.INITIAL_ADMIN_PASSWORD = originalPassword;
        invalidateDemoCache();
    }
});

test("platform preview remains discoverable without a seeded organization", async () => {
    const originalFind = Organization.find;
    const originalSeedPassword = process.env.DEMO_SEED_PASSWORD;
    delete process.env.DEMO_SEED_PASSWORD;
    Organization.find = () => ({
        select() {
            return this;
        },
        lean: async () => []
    });
    invalidateDemoCache();
    try {
        const response = await request(app)
            .get("/api/v1/demo/accounts?role=platform_admin")
            .expect(200);
        assert.deepEqual(
            response.body.data.items.map((account) => account.email),
            ["platform-demo@demo.ascendra.invalid"]
        );
    } finally {
        Organization.find = originalFind;
        process.env.DEMO_SEED_PASSWORD = originalSeedPassword;
        invalidateDemoCache();
    }
});

test("seeded administrators can write organization data without inviting ordinary users", async () => {
    const login = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(accounts.admin._id) })
        .expect(200);
    const token = login.body.data.accessToken;
    const created = await request(app)
        .post("/api/v1/announcements")
        .auth(token, { type: "bearer" })
        .set("X-Organization-Id", String(organization._id))
        .send({
            title: "Demo announcement",
            message: "This change belongs to the seeded organization.",
            audience: "everyone"
        })
        .expect(201);
    assert.equal(
        String(created.body.data.org ?? created.body.data.orgId),
        String(organization._id)
    );
    const announcementId = created.body.data.id ?? created.body.data._id;
    assert.ok(announcementId);

    const updated = await request(app)
        .patch(`/api/v1/announcements/${announcementId}`)
        .auth(token, { type: "bearer" })
        .set("X-Organization-Id", String(organization._id))
        .send({ title: "Updated demo announcement" })
        .expect(200);
    assert.equal(updated.body.data.title, "Updated demo announcement");

    await request(app)
        .post("/api/v1/organization-invitations")
        .auth(token, { type: "bearer" })
        .set("X-Organization-Id", String(organization._id))
        .send({
            email: "real.same-password@example.test",
            role: "trainee"
        })
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_SEED_MEMBERSHIP_REQUIRED")
        );
});

test("trainer and trainee permissions remain role-scoped and tenant-bound", async () => {
    for (const account of [accounts.trainer, accounts.trainee]) {
        const login = await request(app)
            .post("/api/v1/demo/login")
            .send({ accountId: String(account._id) })
            .expect(200);
        const token = login.body.data.accessToken;
        await request(app)
            .get("/api/v1/announcements")
            .auth(token, { type: "bearer" })
            .set("X-Organization-Id", String(organization._id))
            .expect(200);
        await request(app)
            .post("/api/v1/announcements")
            .auth(token, { type: "bearer" })
            .set("X-Organization-Id", String(organization._id))
            .send({
                title: "Unauthorized announcement",
                message: "This must be denied."
            })
            .expect(403);
        await request(app)
            .get("/api/v1/auth/me")
            .auth(token, { type: "bearer" })
            .set("X-Organization-Id", "507f1f77bcf86cd799439011")
            .expect(403)
            .expect(({ body }) =>
                assert.equal(body.error.code, "DEMO_ACCOUNT_UNAVAILABLE")
            );
    }
});

test("demo account switching replaces the prior refresh session and survives refresh", async () => {
    const firstLogin = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(accounts.trainee._id) })
        .expect(200);
    const oldCookie = firstLogin.headers["set-cookie"][0].split(";")[0];
    const previousSession = await Session.findById(
        verifyAccessToken(firstLogin.body.data.accessToken).sessionId
    ).lean();

    const switchLogin = await request(app)
        .post("/api/v1/demo/login")
        .set("Cookie", oldCookie)
        .send({ accountId: String(accounts.switchTarget._id) })
        .expect(200);
    assert.equal(
        switchLogin.body.data.user.id,
        String(accounts.switchTarget._id)
    );
    const replaced = await Session.findById(previousSession._id).lean();
    assert.equal(replaced.isActive, false);
    assert.equal(replaced.revokedReason, "logout");
    await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", oldCookie)
        .expect(401);

    const newCookie = switchLogin.headers["set-cookie"][0].split(";")[0];
    const refreshed = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", newCookie)
        .expect(200);
    assert.equal(refreshed.body.data.user.isDemoSession, true);
    assert.equal(
        refreshed.body.data.user.id,
        String(accounts.switchTarget._id)
    );
});

test("platform preview cannot mutate platform or organization resources", async () => {
    const login = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(accounts.platformDemo._id) })
        .expect(200);
    assert.deepEqual(login.body.data.user.platformPermissions, []);
    await request(app)
        .post("/api/v1/auth/logout-all")
        .auth(login.body.data.accessToken, { type: "bearer" })
        .expect(403)
        .expect(({ body }) =>
            assert.equal(body.error.code, "DEMO_PLATFORM_ACCESS_RESTRICTED")
        );
    await request(app)
        .get("/api/v1/auth/me")
        .auth(login.body.data.accessToken, { type: "bearer" })
        .expect(200);
});

test("disabled roles revoke demo access while normal authentication remains unchanged", async () => {
    const login = await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(accounts.trainee._id) })
        .expect(200);
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    await PlatformSettings.updateOne(
        { key: "platform" },
        { $set: { "demoAccess.roles.trainee": false } }
    );
    invalidateDemoCache();

    const disabledConfiguration = await request(app)
        .get("/api/v1/demo/config")
        .expect(200);
    assert.equal(disabledConfiguration.body.data.roles.trainee, false);
    const disabledRecommendations = await request(app)
        .get("/api/v1/demo/recommended")
        .expect(200);
    assert.ok(
        disabledRecommendations.body.data.items.every(
            (account) => account.role !== "trainee"
        )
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

    const normal = await createTestAccount(
        "normal.demo.regression@example.test"
    );
    const response = await request(app)
        .get("/api/v1/auth/me")
        .auth(normal.accessToken, { type: "bearer" })
        .expect(200);
    assert.equal(response.body.data.user.isDemoSession, false);

    await PlatformSettings.updateOne(
        { key: "platform" },
        { $set: { "demoAccess.enabled": false } }
    );
    invalidateDemoCache();
    const hidden = await request(app).get("/api/v1/demo/accounts").expect(200);
    assert.equal(hidden.body.data.total, 0);
    await request(app)
        .post("/api/v1/demo/login")
        .send({ accountId: String(accounts.switchTarget._id) })
        .expect(403)
        .expect(({ body }) => assert.equal(body.error.code, "DEMO_DISABLED"));
});
