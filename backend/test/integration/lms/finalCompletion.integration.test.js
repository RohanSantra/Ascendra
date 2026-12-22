import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/final_completion_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
process.env.SMTP_HOST = "smtp.example.invalid";
process.env.SMTP_USER = "test-only";
process.env.SMTP_PASSWORD = "test-only";
const { default: mongoose } = await import("mongoose");
const { default: app } = await import("../../../src/app.js");
const { startTestDatabase, clearTestDatabase, stopTestDatabase } =
    await import("../../helpers/database.js");
const { generateAccessToken } =
    await import("../../../src/modules/auth/auth.utils.js");
const model = (name) => mongoose.model(name),
    oid = () => new mongoose.Types.ObjectId();
let server, origin;
before(async () => {
    await startTestDatabase();
    await Promise.all(
        Object.values(mongoose.models).map((Model) => Model.init()),
    );
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", resolve);
    });
    origin = `http://127.0.0.1:${server.address().port}/api/v1`;
});
beforeEach(clearTestDatabase);
after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await stopTestDatabase();
});

async function token(userId) {
    const sessionId = oid();
    await model("Session").collection.insertOne({
        _id: sessionId,
        user: userId,
        refreshTokenHash: String(sessionId),
        isActive: true,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 3600000),
    });
    return generateAccessToken({
        userId: String(userId),
        sessionId: String(sessionId),
    });
}
async function api(actor, method, path, body, org) {
    const response = await fetch(origin + path, {
        method,
        headers: {
            Authorization: `Bearer ${actor}`,
            ...(org && { "X-Organization-Id": String(org) }),
            ...(body && { "Content-Type": "application/json" }),
        },
        ...(body && { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
}
function expectStatus(response, status) {
    assert.equal(response.status, status, JSON.stringify(response.body));
    return response.body.data;
}
async function fixture() {
    const f = Object.fromEntries(
        [
            "org",
            "otherOrg",
            "admin",
            "secondAdmin",
            "otherAdmin",
            "learner",
            "trainer",
            "platform",
            "membership",
            "adminMembership",
            "secondAdminMembership",
            "course",
        ].map((key) => [key, oid()]),
    );
    await model("User").collection.insertMany(
        [
            "admin",
            "secondAdmin",
            "otherAdmin",
            "learner",
            "trainer",
            "platform",
        ].map((key) => ({
            _id: f[key],
            firstName: "Final",
            lastName: key,
            email: `${key}@example.test`,
            status: "active",
            platformRole: key === "platform" ? "platform_admin" : "user",
            platformPermissions: [],
        })),
    );
    await model("Organization").collection.insertMany([
        {
            _id: f.org,
            name: "Final A",
            slug: "final-a",
            createdBy: f.admin,
            status: "active",
        },
        {
            _id: f.otherOrg,
            name: "Final B",
            slug: "final-b",
            createdBy: f.otherAdmin,
            status: "active",
        },
    ]);
    await model("OrganizationMembership").collection.insertMany(
        [
            {
                _id: f.adminMembership,
                org: f.org,
                user: f.admin,
                role: "admin",
            },
            {
                _id: f.secondAdminMembership,
                org: f.org,
                user: f.secondAdmin,
                role: "admin",
            },
            { org: f.otherOrg, user: f.otherAdmin, role: "admin" },
            { _id: f.membership, org: f.org, user: f.learner, role: "trainee" },
        ].map((row) => ({
            ...row,
            status: "approved",
            joinedAt: new Date(),
            approvedAt: new Date(),
            approvedBy: f.admin,
            createdAt: new Date(),
            endedAt: null,
        })),
    );
    await model("Course").collection.insertOne({
        _id: f.course,
        org: f.org,
        trainer: f.trainer,
        trainerAssignment: oid(),
        title: "Preserved learning",
        status: "published",
    });
    await model("Enrollment").collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.learner,
        status: "enrolled",
    });
    await model("ProfessionalDocument").collection.insertMany(
        ["resume", "certificate"].map((type) => ({
            user: f.learner,
            type,
            title: type,
            originalName: `${type}.pdf`,
            storageKey: `raw:${type}.pdf`,
            resourceType: "raw",
            mimeType: "application/pdf",
            size: 100,
            uploadedAt: new Date(),
        })),
    );
    f.tokens = Object.fromEntries(
        await Promise.all(
            [
                "admin",
                "secondAdmin",
                "otherAdmin",
                "learner",
                "trainer",
                "platform",
            ].map(async (key) => [key, await token(f[key])]),
        ),
    );
    return f;
}
const reason = { reason: "The agreed training engagement has concluded." };

test("authorized membership ending revokes the live token's tenant access and preserves records and audit reason", async () => {
    const f = await fixture();
    expectStatus(
        await api(f.tokens.learner, "GET", "/enrollments", undefined, f.org),
        200,
    );
    const ended = expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/end`,
            reason,
            f.org,
        ),
        200,
    ).membership;
    assert.equal(ended.status, "suspended");
    assert.ok(ended.endedAt);
    assert.equal(ended.endReason, reason.reason);
    expectStatus(
        await api(f.tokens.learner, "GET", "/enrollments", undefined, f.org),
        403,
    );
    assert.equal(
        await model("Enrollment").countDocuments({ trainee: f.learner }),
        1,
    );
    const audit = await model("AuditLog")
        .findOne({ action: "membership.ended", organizationId: f.org })
        .lean();
    assert.equal(String(audit.actorId), String(f.admin));
    assert.equal(audit.metadata.reason, reason.reason);
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/end`,
            reason,
            f.org,
        ),
        409,
    );
});

test("ending requires the current organization administrator and a reason; administrators cannot end themselves", async () => {
    const f = await fixture(),
        path = `/memberships/${f.membership}/end`;
    expectStatus(
        await api(f.tokens.learner, "PATCH", path, reason, f.org),
        403,
    );
    expectStatus(
        await api(f.tokens.platform, "PATCH", path, reason, f.org),
        403,
    );
    expectStatus(
        await api(f.tokens.otherAdmin, "PATCH", path, reason, f.otherOrg),
        404,
    );
    expectStatus(
        await api(f.tokens.admin, "PATCH", path, { reason: " " }, f.org),
        422,
    );
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.adminMembership}/end`,
            reason,
            f.org,
        ),
        409,
    );
    assert.equal(
        (await model("OrganizationMembership").findById(f.membership).lean())
            .status,
        "approved",
    );
});

test("concurrent administrators cannot revoke each other and leave the organization without an active administrator", async () => {
    const f = await fixture();
    const results = await Promise.all([
        api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.secondAdminMembership}/end`,
            reason,
            f.org,
        ),
        api(
            f.tokens.secondAdmin,
            "PATCH",
            `/memberships/${f.adminMembership}/end`,
            reason,
            f.org,
        ),
    ]);
    assert.equal(
        results.filter((result) => result.status === 200).length,
        1,
        JSON.stringify(results),
    );
    assert.equal(
        await model("OrganizationMembership").countDocuments({
            org: f.org,
            role: "admin",
            status: "approved",
        }),
        1,
    );
});

test("rejoining preserves immutable periods and one current row with tenant-scoped history", async () => {
    const f = await fixture();
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/end`,
            reason,
            f.org,
        ),
        200,
    );
    expectStatus(
        await api(f.tokens.learner, "POST", "/memberships/request", {
            orgId: String(f.org),
            role: "trainee",
        }),
        201,
    );
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/approve`,
            {},
            f.org,
        ),
        200,
    );
    assert.equal(
        await model("OrganizationMembership").countDocuments({
            org: f.org,
            user: f.learner,
        }),
        1,
    );
    const history = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/memberships/members/${f.learner}?section=membership`,
            undefined,
            f.org,
        ),
        200,
    ).history;
    assert.deepEqual(
        history.items.map((item) => item.action),
        ["approved", "rejoined", "ended"],
    );
    assert.equal(history.items[1].before.endReason, reason.reason);
    assert.equal(history.items[2].actor.id, String(f.admin));
    expectStatus(
        await api(
            f.tokens.otherAdmin,
            "GET",
            `/memberships/members/${f.learner}?section=membership`,
            undefined,
            f.otherOrg,
        ),
        404,
    );
    await assert.rejects(
        model("MembershipHistory").updateOne(
            { _id: history.items[0].id },
            { $set: { action: "ended" } },
        ),
        /append-only/,
    );
    const immutableEvent = await model("MembershipHistory").findById(
        history.items[0].id,
    );
    await assert.rejects(immutableEvent.deleteOne(), /append-only/);
    await assert.rejects(
        model("MembershipHistory").deleteMany({ membership: f.membership }),
        /append-only/,
    );
    await model("User").collection.updateOne(
        { _id: f.admin },
        { $set: { firstName: "Renamed" } },
    );
    const preserved = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/memberships/members/${f.learner}?section=membership`,
            undefined,
            f.org,
        ),
        200,
    ).history;
    assert.equal(preserved.items[2].actor.name, "Final admin");
});

test("history persistence failures roll back membership, audit and notification writes", async (t) => {
    const f = await fixture();
    const before = await model("AuditLog").countDocuments({}),
        notifications = await model("NotificationDelivery").countDocuments({});
    t.mock.method(model("MembershipHistory"), "create", async () => {
        throw new Error("Injected history failure");
    });
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/end`,
            reason,
            f.org,
        ),
        500,
    );
    assert.equal(
        (await model("OrganizationMembership").findById(f.membership).lean())
            .status,
        "approved",
    );
    assert.equal(await model("AuditLog").countDocuments({}), before);
    assert.equal(
        await model("NotificationDelivery").countDocuments({}),
        notifications,
    );
});

test("a returning trainer requires a fresh eligibility review without losing evidence summaries or capacity", async () => {
    const f = await fixture();
    await model("OrganizationMembership").collection.updateOne(
        { _id: f.membership },
        { $set: { role: "trainer" } },
    );
    await model("TrainerProfile").create({
        org: f.org,
        user: f.learner,
        approval: { status: "approved" },
        evidenceStats: { total: 2, verified: 1 },
        availability: { activeTrainings: 1 },
    });
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/end`,
            reason,
            f.org,
        ),
        200,
    );
    expectStatus(
        await api(f.tokens.learner, "POST", "/memberships/request", {
            orgId: String(f.org),
            role: "trainer",
        }),
        201,
    );
    const profile = await model("TrainerProfile")
        .findOne({ org: f.org, user: f.learner })
        .lean();
    assert.equal(profile.approval.status, "pending");
    assert.equal(profile.evidenceStats.verified, 1);
    assert.equal(profile.availability.activeTrainings, 1);
});

test("a valid invitation can reopen a formally ended membership and keeps the old period", async () => {
    const f = await fixture(),
        raw = randomBytes(32).toString("hex");
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${f.membership}/end`,
            reason,
            f.org,
        ),
        200,
    );
    await model("OrganizationInvitation").collection.insertOne({
        org: f.org,
        email: "learner@example.test",
        role: "trainee",
        tokenHash: createHash("sha256").update(raw).digest("hex"),
        invitedBy: f.admin,
        status: "pending",
        expiresAt: new Date(Date.now() + 3600000),
    });
    expectStatus(
        await api(
            f.tokens.learner,
            "POST",
            "/organization-invitations/accept",
            { token: raw },
        ),
        200,
    );
    const member = await model("OrganizationMembership")
        .findById(f.membership)
        .lean();
    assert.equal(member.status, "approved");
    assert.equal(member.endedAt, null);
    assert.equal(
        await model("MembershipHistory").countDocuments({
            membership: f.membership,
            action: "rejoined",
        }),
        1,
    );
});

test("legacy tenant membership audit entries remain stored but cannot be read through platform APIs", async () => {
    const f = await fixture();
    const { recordAuditEvent, listPlatformAuditLogs, getPlatformAuditLog } =
        await import("../../../src/modules/auditLogs/auditLog.service.js");
    const event = await recordAuditEvent({
        scope: "platform",
        action: "membership.approved",
        category: "membership",
        description: "Legacy tenant event",
        resource: { type: "membership", id: String(f.membership) },
        status: "success",
        severity: "info",
    });
    assert.equal(
        (await listPlatformAuditLogs({ action: "membership.approved" })).events
            .length,
        0,
    );
    await assert.rejects(
        getPlatformAuditLog({ id: event.id }),
        (error) => error.code === "AUDIT_LOG_NOT_FOUND",
    );
    assert.equal(await model("AuditLog").countDocuments({ _id: event.id }), 1);
});

test("database readiness diagnostics inspect topology and indexes without changing records", async () => {
    await fixture();
    const { auditDatabaseReadiness } =
        await import("../../../scripts/audit-database-readiness.js");
    const report = await auditDatabaseReadiness(mongoose.connection.db);
    assert.equal(report.readOnly, true);
    assert.equal(report.transactionsSupported, true);
    assert.equal(report.duplicates.organizationUser, 0);
    assert.deepEqual(report.indexes.organizationmemberships.missing, []);
});
