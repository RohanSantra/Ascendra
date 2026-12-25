import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";

// Explicit, isolated configuration before importing application modules.
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/account_access_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
process.env.CLOUDINARY_CLOUD_NAME = "account-access-test-only";
process.env.CLOUDINARY_API_KEY = "test-key";
process.env.CLOUDINARY_API_SECRET = "test-secret-not-a-provider-credential";
const { default: mongoose } = await import("mongoose");
const { v2: cloudinary } = await import("cloudinary");
const { default: app } = await import("../../../src/app.js");
const { startTestDatabase, clearTestDatabase, stopTestDatabase } =
    await import("../../helpers/database.js");
const { generateAccessToken } = await import("../../../src/modules/auth/auth.utils.js");
const { scanIdentityOverlaps } = await import("../../../scripts/audit-identity-overlap.js");
const { lockIdentityAuthorization } =
    await import("../../../src/modules/auth/identityAuthorization.service.js");
const { acceptOrganizationInvitation } =
    await import("../../../src/modules/organizationInvitations/organizationInvitation.service.js");
const { initializePlatformAdministrator, getBootstrapConfig } =
    await import("../../../scripts/bootstrap.js");
const model = (name) => mongoose.model(name),
    oid = () => new mongoose.Types.ObjectId();
const cloudinaryResources = new Map();
let server, origin, restoreCloudinaryResource;
before(async () => {
    await startTestDatabase();
    await Promise.all(Object.values(mongoose.models).map((Model) => Model.init()));
    restoreCloudinaryResource = cloudinary.api.resource;
    cloudinary.api.resource = async (publicId) => {
        const resource = cloudinaryResources.get(publicId);
        if (!resource) throw { http_code: 404 };
        return resource;
    };
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", resolve);
    });
    origin = `http://127.0.0.1:${server.address().port}/api/v1`;
});
beforeEach(async () => {
    cloudinaryResources.clear();
    await clearTestDatabase();
});
after(async () => {
    if (restoreCloudinaryResource) {
        cloudinary.api.resource = restoreCloudinaryResource;
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    await stopTestDatabase();
});

async function token(user) {
    const session = oid();
    await model("Session").collection.insertOne({
        _id: session,
        user,
        refreshTokenHash: String(session),
        isActive: true,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 3600000)
    });
    return generateAccessToken({ userId: String(user), sessionId: String(session) });
}
async function api(actor, method, path, body, org) {
    const response = await fetch(origin + path, {
        method,
        headers: {
            Authorization: `Bearer ${actor}`,
            ...(org && { "X-Organization-Id": String(org) }),
            ...(body !== undefined && { "Content-Type": "application/json" })
        },
        ...(body !== undefined && { body: JSON.stringify(body) })
    });
    const data = await response.json();
    return { status: response.status, body: data };
}
function expectStatus(response, status) {
    assert.equal(response.status, status, JSON.stringify(response.body));
    return response.body.data;
}
async function organizationLogo(actor, userId) {
    const file = {
        originalName: "organization-logo.png",
        mimeType: "image/png",
        size: 16
    };
    const intent = expectStatus(
        await api(
            actor,
            "POST",
            "/organizations/applications/logo/upload/initiate",
            file
        ),
        200
    );
    cloudinaryResources.set(intent.publicId, {
        public_id: intent.publicId,
        resource_type: "image",
        type: "upload",
        asset_folder: `ascendra/users/${userId}/organization-logos`,
        bytes: file.size,
        format: "png",
        etag: "organization-logo-fixture",
        secure_url: `https://res.cloudinary.com/test/image/upload/${intent.publicId}.png`
    });
    return expectStatus(
        await api(
            actor,
            "POST",
            "/organizations/applications/logo/upload/confirm",
            {
                ...file,
                intentId: intent.intentId,
                publicId: intent.publicId,
                resourceType: intent.resourceType
            }
        ),
        200
    );
}
async function submitOrganization(actor, userId, application) {
    const logo = await organizationLogo(actor, userId);
    return api(actor, "POST", "/organizations/applications", {
        ...application,
        logo
    });
}
const promoteBody = {
    platformRole: "platform_admin",
    platformPermissions: [],
    reason: "Assigning a separate platform operations identity."
};
async function fixture() {
    const f = Object.fromEntries(
        [
            "org",
            "orgB",
            "admin",
            "trainer",
            "otherTrainer",
            "learner",
            "otherLearner",
            "subject",
            "governor",
            "handler",
            "profile",
            "requirement",
            "assignment",
            "course",
            "otherCourse",
            "material",
            "assessment",
            "attempt",
            "otherAttempt",
            "enrollment",
            "support",
            "certificate",
            "competency",
            "skill",
            "evidence",
            "notification"
        ].map((key) => [key, oid()])
    );
    await model("User").collection.insertMany(
        [
            "admin",
            "trainer",
            "otherTrainer",
            "learner",
            "otherLearner",
            "subject",
            "governor",
            "handler"
        ].map((key) => ({
            _id: f[key],
            firstName: "Phase",
            lastName: key,
            email: `${key}@example.test`,
            status: "active",
            platformRole: ["governor", "handler"].includes(key) ? "platform_admin" : "user",
            platformPermissions:
                key === "governor"
                    ? ["manage_administrators", "manage_settings", "confidential_cases"]
                    : key === "handler"
                      ? ["confidential_cases"]
                      : []
        }))
    );
    await model("Organization").collection.insertMany([
        { _id: f.org, name: "Tenant A", slug: "tenant-a", createdBy: f.admin, status: "active" },
        { _id: f.orgB, name: "Tenant B", slug: "tenant-b", createdBy: f.admin, status: "active" }
    ]);
    await model("OrganizationMembership").collection.insertMany(
        [
            [f.admin, "admin", f.org],
            [f.trainer, "trainer", f.org],
            [f.otherTrainer, "trainer", f.org],
            [f.learner, "trainee", f.org],
            [f.otherLearner, "trainee", f.org]
        ].map(([user, role, org]) => ({ user, role, org, status: "approved" }))
    );
    await model("TrainerProfile").collection.insertOne({
        _id: f.profile,
        org: f.org,
        user: f.trainer,
        professionalDetails: { headline: "Assigned trainer" },
        approval: { status: "approved" }
    });
    await model("TrainingRequirement").collection.insertOne({
        _id: f.requirement,
        org: f.org,
        title: "Tenant A requirement",
        status: "assigned"
    });
    await model("TrainerAssignment").collection.insertOne({
        _id: f.assignment,
        org: f.org,
        trainer: f.trainer,
        trainerProfile: f.profile,
        requirement: f.requirement,
        status: "assigned"
    });
    await model("Course").collection.insertMany([
        {
            _id: f.course,
            org: f.org,
            trainer: f.trainer,
            trainerAssignment: f.assignment,
            trainerProfile: f.profile,
            requirement: f.requirement,
            title: "Tenant A course",
            status: "published"
        },
        {
            _id: f.otherCourse,
            org: f.org,
            trainer: f.otherTrainer,
            trainerAssignment: oid(),
            title: "Another trainer course",
            status: "published"
        }
    ]);
    await model("CourseMaterial").collection.insertOne({
        _id: f.material,
        org: f.org,
        course: f.course,
        title: "Private tenant handout",
        materialType: "pdf",
        status: "active",
        file: { storageKey: "not-a-public-url" }
    });
    await model("Enrollment").collection.insertOne({
        _id: f.enrollment,
        org: f.org,
        course: f.course,
        trainee: f.learner,
        status: "enrolled"
    });
    await model("Assessment").collection.insertOne({
        _id: f.assessment,
        org: f.org,
        course: f.course,
        assessmentKey: oid(),
        version: 1,
        status: "published",
        title: "Private assessment",
        questions: [
            {
                questionId: "q1",
                questionText: "Choose an option",
                options: [
                    { optionId: "a", text: "A" },
                    { optionId: "b", text: "B" }
                ],
                correctOptionId: "a",
                explanation: "Private answer explanation",
                marks: 1
            }
        ]
    });
    await model("AssessmentAttempt").collection.insertMany([
        {
            _id: f.attempt,
            org: f.org,
            course: f.course,
            assessment: f.assessment,
            trainee: f.learner,
            status: "evaluated",
            percentage: 100,
            attemptNumber: 1
        },
        {
            _id: f.otherAttempt,
            org: f.org,
            course: f.course,
            assessment: f.assessment,
            trainee: f.otherLearner,
            status: "evaluated",
            percentage: 100,
            attemptNumber: 1
        }
    ]);
    await model("SupportCase").collection.insertOne({
        _id: f.support,
        reference: "ACCESS-CASE",
        scope: "organization",
        org: f.org,
        reporter: f.learner,
        reporterRole: "trainee",
        subject: "Private tenant report",
        description: "Private tenant case description",
        confidential: false,
        status: "submitted",
        revision: 1,
        authorizedHandlers: []
    });
    await model("Certificate").collection.insertOne({
        _id: f.certificate,
        org: f.org,
        course: f.course,
        trainee: f.learner,
        number: "ACCESS-CERT",
        verificationRef: "a".repeat(40),
        status: "issued"
    });
    await model("Competency").collection.insertOne({
        _id: f.competency,
        org: f.org,
        name: "Tenant A competency",
        status: "active"
    });
    await model("Skill").collection.insertOne({
        _id: f.skill,
        org: f.org,
        name: "Tenant A skill",
        status: "active"
    });
    await model("CompetencyEvidence").collection.insertOne({
        _id: f.evidence,
        org: f.org,
        user: f.trainer,
        trainerProfile: f.profile,
        title: "Tenant A evidence",
        verification: { status: "self_reported" }
    });
    await model("Notification").collection.insertOne({
        _id: f.notification,
        org: f.org,
        scope: "organization",
        recipient: f.admin,
        title: "Tenant A notice",
        status: "unread",
        expiresAt: null
    });
    f.tokens = Object.fromEntries(
        await Promise.all(
            [
                "admin",
                "trainer",
                "otherTrainer",
                "learner",
                "otherLearner",
                "subject",
                "governor",
                "handler"
            ].map(async (key) => [key, await token(f[key])])
        )
    );
    return f;
}
async function pending(f, status = "pending", role = "trainee") {
    const id = oid();
    await model("OrganizationMembership").collection.insertOne({
        _id: id,
        org: f.org,
        user: f.subject,
        role,
        status
    });
    return id;
}

for (const status of ["pending", "approved", "suspended"])
    test(`promotion rejects ${status} tenant responsibilities without changing identity or history`, async () => {
        const f = await fixture(),
            membershipId = await pending(f, status);
        const response = await api(
            f.tokens.governor,
            "PATCH",
            `/platform-admin/users/${f.subject}`,
            promoteBody
        );
        expectStatus(response, 409);
        assert.equal(response.body.error.code, "TENANT_IDENTITY_CONFLICT");
        assert.equal((await model("User").findById(f.subject).lean()).platformRole, "user");
        assert.equal(
            (await model("OrganizationMembership").findById(membershipId).lean()).status,
            status
        );
    });
test("rejected history permits a separate platform identity, which cannot request tenant entry afterward", async () => {
    const f = await fixture(),
        id = await pending(f, "rejected");
    expectStatus(
        await api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.subject}`, promoteBody),
        200
    );
    assert.equal((await model("OrganizationMembership").findById(id).lean()).status, "rejected");
    const bearer = await token(f.subject);
    const request = await api(bearer, "POST", "/memberships/request", {
        orgId: String(f.org),
        role: "trainee"
    });
    expectStatus(request, 403);
    assert.equal(request.body.error.code, "PLATFORM_TENANT_ACCESS_DENIED");
    const application = await api(bearer, "POST", "/organizations/applications", {
        name: "Blocked application",
        slug: "blocked-application"
    });
    expectStatus(application, 403);
});
test("ended membership history does not block platform identity promotion", async () => {
    const f = await fixture();
    const membershipId = await pending(f, "suspended");
    const endedAt = new Date();
    await model("OrganizationMembership").updateOne(
        { _id: membershipId },
        { $set: { endedAt } }
    );

    expectStatus(
        await api(
            f.tokens.governor,
            "PATCH",
            `/platform-admin/users/${f.subject}`,
            promoteBody
        ),
        200
    );
    assert.equal(
        (await model("OrganizationMembership").findById(membershipId).lean())
            .endedAt.getTime(),
        endedAt.getTime()
    );
});
test("membership approval rejects a legacy pending platform identity and rolls back the grant", async () => {
    const f = await fixture(),
        membershipId = await pending(f);
    await model("User").collection.updateOne(
        { _id: f.subject },
        { $set: { platformRole: "platform_admin" } }
    );
    const response = await api(
        f.tokens.admin,
        "PATCH",
        `/memberships/${membershipId}/approve`,
        undefined,
        f.org
    );
    expectStatus(response, 409);
    assert.equal(response.body.error.code, "TENANT_IDENTITY_CONFLICT");
    assert.equal(
        (await model("OrganizationMembership").findById(membershipId).lean()).status,
        "pending"
    );
});
test("an ended approved membership in another organization does not block approval", async () => {
    const f = await fixture();
    const membershipId = await pending(f);
    await model("OrganizationMembership").collection.insertOne({
        org: f.orgB,
        user: f.subject,
        role: "trainee",
        status: "approved",
        endedAt: new Date()
    });

    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${membershipId}/approve`,
            undefined,
            f.org
        ),
        200
    );
    assert.equal(
        (await model("OrganizationMembership").findById(membershipId).lean())
            .status,
        "approved"
    );
});
test("an approved membership with endedAt can be resubmitted for rejoining", async () => {
    const f = await fixture();
    const membershipId = await pending(f, "approved");
    await model("OrganizationMembership").updateOne(
        { _id: membershipId },
        { $set: { endedAt: new Date() } }
    );
    await model("ProfessionalDocument").collection.insertMany([
        {
            user: f.subject,
            type: "resume",
            title: "Resume",
            originalName: "resume.pdf",
            storageProvider: "cloudinary",
            storageKey: "raw:resume-rejoin-fixture",
            resourceType: "raw",
            mimeType: "application/pdf",
            size: 1,
            uploadedAt: new Date()
        },
        {
            user: f.subject,
            type: "certificate",
            title: "Identity",
            originalName: "identity.pdf",
            storageProvider: "cloudinary",
            storageKey: "raw:identity-rejoin-fixture",
            resourceType: "raw",
            mimeType: "application/pdf",
            size: 1,
            uploadedAt: new Date()
        }
    ]);

    expectStatus(
        await api(f.tokens.subject, "POST", "/memberships/request", {
            orgId: String(f.org),
            role: "trainee"
        }),
        201
    );
    const membership = await model("OrganizationMembership")
        .findById(membershipId)
        .lean();
    assert.equal(membership.status, "pending");
    assert.equal(membership.endedAt, null);
});
test("applicant review and decisions reject direct access and cross-organization administrators", async () => {
    const f = await fixture();
    const membershipId = await pending(f);
    const otherAdmin = oid();

    await model("User").collection.insertOne({
        _id: otherAdmin,
        firstName: "Other",
        lastName: "Admin",
        email: "other-admin@example.test",
        status: "active",
        platformRole: "user",
        platformPermissions: []
    });
    await model("OrganizationMembership").collection.insertOne({
        org: f.orgB,
        user: otherAdmin,
        role: "admin",
        status: "approved"
    });

    const otherAdminToken = await token(otherAdmin);

    expectStatus(
        await api(
            f.tokens.subject,
            "GET",
            `/memberships/${membershipId}/review`,
            undefined,
            f.org
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.subject,
            "PATCH",
            `/memberships/${membershipId}/approve`,
            {},
            f.org
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.subject,
            "PATCH",
            `/memberships/${membershipId}/reject`,
            { reason: "Not authorized" },
            f.org
        ),
        403
    );

    expectStatus(
        await api(
            otherAdminToken,
            "GET",
            `/memberships/${membershipId}/review`,
            undefined,
            f.orgB
        ),
        404
    );
    expectStatus(
        await api(
            otherAdminToken,
            "GET",
            `/memberships/members/${f.subject}/documents`,
            undefined,
            f.orgB
        ),
        404
    );
    expectStatus(
        await api(
            otherAdminToken,
            "PATCH",
            `/memberships/${membershipId}/approve`,
            {},
            f.orgB
        ),
        404
    );
    expectStatus(
        await api(
            otherAdminToken,
            "PATCH",
            `/memberships/${membershipId}/reject`,
            { reason: "Not in this organization" },
            f.orgB
        ),
        404
    );

    assert.equal(
        (await model("OrganizationMembership").findById(membershipId).lean())
            .status,
        "pending"
    );
});
test("membership approval refuses a second active organization membership", async () => {
    const f = await fixture();
    const membershipId = await pending(f);

    await model("OrganizationMembership").collection.insertOne({
        org: f.orgB,
        user: f.subject,
        role: "trainee",
        status: "approved",
        joinedAt: new Date()
    });

    const response = await api(
        f.tokens.admin,
        "PATCH",
        `/memberships/${membershipId}/approve`,
        {},
        f.org
    );

    expectStatus(response, 409);
    assert.equal(response.body.error.code, "ACTIVE_MEMBERSHIP_EXISTS");
    assert.equal(
        (await model("OrganizationMembership").findById(membershipId).lean())
            .status,
        "pending"
    );
});
test("organization approval rejects a promoted applicant; pending application and membership survive", async () => {
    const f = await fixture(),
        org = oid(),
        membership = oid();
    await model("Organization").collection.insertOne({
        _id: org,
        name: "Pending org",
        slug: "pending-org",
        createdBy: f.subject,
        status: "pending"
    });
    await model("OrganizationMembership").collection.insertOne({
        _id: membership,
        org,
        user: f.subject,
        role: "admin",
        status: "pending"
    });
    expectStatus(
        await api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.subject}`, promoteBody),
        409
    );
    await model("User").collection.updateOne(
        { _id: f.subject },
        { $set: { platformRole: "platform_admin" } }
    );
    const response = await api(
        f.tokens.governor,
        "PATCH",
        `/organizations/applications/${org}/approve`
    );
    expectStatus(response, 409);
    assert.equal(response.body.error.code, "TENANT_IDENTITY_CONFLICT");
    assert.equal((await model("Organization").findById(org).lean()).status, "pending");
    assert.equal(
        (await model("OrganizationMembership").findById(membership).lean()).status,
        "pending"
    );
});
test("a legitimate membership approval prevents later promotion", async () => {
    const f = await fixture(),
        membershipId = await pending(f);
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${membershipId}/approve`,
            undefined,
            f.org
        ),
        200
    );
    expectStatus(
        await api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.subject}`, promoteBody),
        409
    );
    assert.equal((await model("User").findById(f.subject).lean()).platformRole, "user");
});
for (const operation of ["membership", "application", "invitation"])
    test(`concurrent ${operation} entry and promotion cannot commit a platform/tenant overlap`, async () => {
        const f = await fixture();
        let entry;
        if (["membership", "invitation"].includes(operation)) {
            await model("ProfessionalDocument").collection.insertMany([
                {
                    user: f.subject,
                    type: "resume",
                    title: "Resume",
                    originalName: "resume.pdf",
                    storageProvider: "cloudinary",
                    storageKey: "raw:resume-fixture",
                    resourceType: "raw",
                    mimeType: "application/pdf",
                    size: 1,
                    uploadedAt: new Date()
                },
                {
                    user: f.subject,
                    type: "certificate",
                    title: "Identity",
                    originalName: "identity.pdf",
                    storageProvider: "cloudinary",
                    storageKey: "raw:identity-fixture",
                    resourceType: "raw",
                    mimeType: "application/pdf",
                    size: 1,
                    uploadedAt: new Date()
                }
            ]);
            entry = () =>
                api(f.tokens.subject, "POST", "/memberships/request", {
                    orgId: String(f.org),
                    role: "trainee"
                });
        }
        if (operation === "application") {
            const logo = await organizationLogo(f.tokens.subject, f.subject);
            entry = () =>
                api(f.tokens.subject, "POST", "/organizations/applications", {
                    name: "Concurrent application",
                    slug: "concurrent-application",
                    logo
                });
        }
        if (operation === "invitation") {
            const rawToken = "b".repeat(64);
            await model("OrganizationInvitation").collection.insertOne({
                org: f.org,
                email: "subject@example.test",
                role: "trainee",
                status: "pending",
                invitedBy: f.admin,
                tokenHash: createHash("sha256").update(rawToken).digest("hex"),
                expiresAt: new Date(Date.now() + 60000)
            });
            entry = () =>
                api(f.tokens.subject, "POST", "/organization-invitations/accept", {
                    token: rawToken
                });
        }
        const results = await Promise.all([
            entry(),
            api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.subject}`, promoteBody)
        ]);
        assert.ok(
            results.every((result) => [200, 201, 401, 403, 409].includes(result.status)),
            JSON.stringify(results)
        );
        assert.ok(
            results.some((result) => [200, 201].includes(result.status)),
            JSON.stringify(results)
        );
        const user = await model("User").findById(f.subject).lean();
        const incompatible = await model("OrganizationMembership").countDocuments({
            user: f.subject,
            status: { $in: ["pending", "approved", "suspended"] }
        });
        const applications = await model("Organization").countDocuments({
            createdBy: f.subject,
            status: "pending"
        });
        assert.ok(
            user.platformRole !== "platform_admin" || (incompatible === 0 && applications === 0),
            JSON.stringify({ role: user.platformRole, incompatible, applications })
        );
    });

for (const operation of ["membership", "application"])
    test(`concurrent pending ${operation} approval and promotion retain one tenant identity`, async () => {
        const f = await fixture();
        let approval;
        if (operation === "membership") {
            const membership = await pending(f);
            approval = () =>
                api(
                    f.tokens.admin,
                    "PATCH",
                    `/memberships/${membership}/approve`,
                    undefined,
                    f.org
                );
        } else {
            const application = expectStatus(
                await submitOrganization(f.tokens.subject, f.subject, {
                    name: "Pending applicant",
                    slug: "pending-applicant"
                }),
                201
            );
            approval = () =>
                api(
                    f.tokens.governor,
                    "PATCH",
                    `/organizations/applications/${application.organization.id}/approve`
                );
        }
        const [approved, promoted] = await Promise.all([
            approval(),
            api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.subject}`, promoteBody)
        ]);
        expectStatus(approved, 200);
        expectStatus(promoted, 409);
        assert.equal(promoted.body.error.code, "TENANT_IDENTITY_CONFLICT");
        assert.equal((await model("User").findById(f.subject).lean()).platformRole, "user");
        assert.equal(
            await model("OrganizationMembership").countDocuments({
                user: f.subject,
                status: "approved"
            }),
            1
        );
    });

test("successful organization approval blocks a later platform promotion", async () => {
    const f = await fixture();
    const application = expectStatus(
        await submitOrganization(f.tokens.subject, f.subject, {
            name: "Approved applicant",
            slug: "approved-applicant"
        }),
        201
    );
    expectStatus(
        await api(
            f.tokens.governor,
            "PATCH",
            `/organizations/applications/${application.organization.id}/approve`
        ),
        200
    );
    const response = await api(
        f.tokens.governor,
        "PATCH",
        `/platform-admin/users/${f.subject}`,
        promoteBody
    );
    expectStatus(response, 409);
    assert.equal(response.body.error.code, "TENANT_IDENTITY_CONFLICT");
});

test("organization applications preserve review history and only permit immutable-logo resubmission after rejection", async () => {
    const f = await fixture();
    const application = expectStatus(
        await submitOrganization(f.tokens.subject, f.subject, {
            name: "Organization before review",
            slug: "organization-before-review",
            description: "Original application"
        }),
        201
    );
    const applicationId = application.organization.id;
    const originalLogoUrl = application.organization.logo.url;

    let ownApplication = expectStatus(
        await api(
            f.tokens.subject,
            "GET",
            `/organizations/applications/${applicationId}`
        ),
        200
    );
    assert.deepEqual(
        ownApplication.organization.reviewHistory.map((item) => item.action),
        ["submitted"]
    );
    expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/organizations/applications/${applicationId}`
        ),
        404
    );

    expectStatus(
        await api(
            f.tokens.governor,
            "PATCH",
            `/organizations/applications/${applicationId}/reject`,
            { reason: "Please clarify the organization registration." }
        ),
        200
    );
    ownApplication = expectStatus(
        await api(
            f.tokens.subject,
            "GET",
            `/organizations/applications/${applicationId}`
        ),
        200
    );
    assert.equal(ownApplication.organization.status, "rejected");
    assert.deepEqual(
        ownApplication.organization.reviewHistory.map((item) => item.action),
        ["submitted", "rejected"]
    );
    assert.equal(
        ownApplication.organization.reviewHistory[1].reason,
        "Please clarify the organization registration."
    );

    const resubmission = {
        name: "Corrected Organization",
        slug: "corrected-organization",
        description: "Corrected application"
    };
    expectStatus(
        await api(
            f.tokens.subject,
            "PATCH",
            `/organizations/applications/${applicationId}/resubmit`,
            { ...resubmission, logo: application.organization.logo }
        ),
        422
    );
    assert.equal(
        (await model("Organization").findById(applicationId).lean()).status,
        "rejected"
    );

    const resubmitted = expectStatus(
        await api(
            f.tokens.subject,
            "PATCH",
            `/organizations/applications/${applicationId}/resubmit`,
            resubmission
        ),
        200
    );
    assert.equal(resubmitted.organization.status, "pending");
    assert.equal(resubmitted.organization.name, resubmission.name);
    assert.equal(resubmitted.organization.logo.url, originalLogoUrl);
    assert.equal(resubmitted.membership.status, "pending");

    const pendingApplications = expectStatus(
        await api(
            f.tokens.governor,
            "GET",
            `/organizations/applications/pending?applicationId=${applicationId}`
        ),
        200
    );
    assert.deepEqual(
        pendingApplications[0].reviewHistory.map((item) => item.action),
        ["submitted", "rejected", "resubmitted"]
    );

    ownApplication = expectStatus(
        await api(
            f.tokens.subject,
            "GET",
            `/organizations/applications/${applicationId}`
        ),
        200
    );
    assert.deepEqual(
        ownApplication.organization.reviewHistory.map((item) => item.action),
        ["submitted", "rejected", "resubmitted"]
    );
    assert.equal(ownApplication.organization.logo.url, originalLogoUrl);

    expectStatus(
        await api(
            f.tokens.governor,
            "PATCH",
            `/organizations/applications/${applicationId}/approve`
        ),
        200
    );
    ownApplication = expectStatus(
        await api(
            f.tokens.subject,
            "GET",
            `/organizations/applications/${applicationId}`
        ),
        200
    );
    assert.deepEqual(
        ownApplication.organization.reviewHistory.map((item) => item.action),
        ["submitted", "rejected", "resubmitted", "approved"]
    );
    expectStatus(
        await api(
            f.tokens.subject,
            "PATCH",
            `/organizations/applications/${applicationId}/resubmit`,
            resubmission
        ),
        404
    );
});

test("invitation service rechecks a promoted identity and rolls back its token claim", async () => {
    const f = await fixture(),
        rawToken = "c".repeat(64),
        invitation = oid();
    await model("OrganizationInvitation").collection.insertOne({
        _id: invitation,
        org: f.org,
        email: "subject@example.test",
        role: "trainee",
        status: "pending",
        invitedBy: f.admin,
        tokenHash: createHash("sha256").update(rawToken).digest("hex"),
        expiresAt: new Date(Date.now() + 60000)
    });
    expectStatus(
        await api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.subject}`, promoteBody),
        200
    );
    await assert.rejects(
        acceptOrganizationInvitation({ token: rawToken, userId: String(f.subject) }),
        (error) => error.statusCode === 409 && error.code === "TENANT_IDENTITY_CONFLICT"
    );
    assert.equal(
        (await model("OrganizationInvitation").findById(invitation).lean()).status,
        "pending"
    );
    assert.equal(await model("OrganizationMembership").countDocuments({ user: f.subject }), 0);
});

test("identity serialization requires a live transaction and does not expose a revision or update profile timestamps", async () => {
    const f = await fixture(),
        timestamp = new Date("2020-01-01T00:00:00Z");
    await model("User").collection.updateOne(
        { _id: f.subject },
        { $set: { updatedAt: timestamp } }
    );
    const session = await mongoose.startSession();
    try {
        await assert.rejects(lockIdentityAuthorization(f.subject, session), /transaction/);
        await session.withTransaction(async () => {
            const identity = await lockIdentityAuthorization(f.subject, session);
            assert.deepEqual(Object.keys(identity).sort(), ["_id", "platformRole", "status"]);
        });
    } finally {
        await session.endSession();
    }
    const stored = await model("User").findById(f.subject).select("+authorizationRevision").lean();
    assert.equal(stored.authorizationRevision, 1);
    assert.equal(stored.updatedAt.toISOString(), timestamp.toISOString());
    assert.equal((await model("User").findById(f.subject).lean()).authorizationRevision, undefined);
    const directory = expectStatus(
        await api(f.tokens.governor, "GET", "/platform-admin/users"),
        200
    );
    assert.ok(directory.length > 0);
    assert.ok(directory.every((user) => user.authorizationRevision === undefined));
});

test("uppercase self identifiers cannot bypass platform self-demotion protection", async () => {
    const f = await fixture();
    const response = await api(
        f.tokens.governor,
        "PATCH",
        `/platform-admin/users/${String(f.governor).toUpperCase()}`,
        { platformRole: "user", reason: "Self demotion using a differently cased identifier." }
    );
    expectStatus(response, 409);
    assert.equal(response.body.error.code, "SELF_LOCKOUT_DENIED");
    assert.equal((await model("User").findById(f.governor).lean()).platformRole, "platform_admin");
});
test("inactive targets cannot receive a new membership grant", async () => {
    const f = await fixture(),
        membershipId = await pending(f);
    await model("User").collection.updateOne({ _id: f.subject }, { $set: { status: "suspended" } });
    const response = await api(
        f.tokens.admin,
        "PATCH",
        `/memberships/${membershipId}/approve`,
        undefined,
        f.org
    );
    expectStatus(response, 409);
    assert.equal(response.body.error.code, "TENANT_IDENTITY_INACTIVE");
    assert.equal(
        (await model("OrganizationMembership").findById(membershipId).lean()).status,
        "pending"
    );
});
test("real populated assignment preserves trainer ownership and denies foreign-trainer authorship", async () => {
    const f = await fixture(),
        assignment = oid(),
        requirement = oid();
    await model("TrainingRequirement").collection.insertOne({
        _id: requirement,
        org: f.org,
        title: "New requirement",
        status: "assigned"
    });
    await model("TrainerAssignment").collection.insertOne({
        _id: assignment,
        org: f.org,
        trainer: f.trainer,
        trainerProfile: f.profile,
        requirement,
        status: "assigned"
    });
    const body = {
        trainerAssignmentId: String(assignment),
        title: "Legitimate owner course",
        description: "Training from the actual populated assignment",
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 86400000).toISOString()
    };
    const other = await api(f.tokens.otherTrainer, "POST", "/courses", body, f.org);
    expectStatus(other, 403);
    assert.equal(other.body.error.code, "RESOURCE_ACCESS_DENIED");
    await model("OrganizationMembership").collection.insertOne({
        org: f.orgB,
        user: f.trainer,
        role: "trainer",
        status: "rejected",
        rejectionReason: "Cross-organization historical record"
    });
    expectStatus(await api(f.tokens.trainer, "POST", "/courses", body, f.orgB), 403);
    const created = expectStatus(await api(f.tokens.trainer, "POST", "/courses", body, f.org), 201);
    const stored = await model("Course").findById(created._id).lean();
    assert.equal(String(stored.trainer), String(f.trainer));
    assert.equal(String(stored.trainerProfile), String(f.profile));
    assert.equal(String(stored.requirement), String(requirement));
    expectStatus(await api(f.tokens.trainer, "POST", "/courses", body, f.org), 409);
    assert.equal(await model("Course").countDocuments({ trainerAssignment: assignment }), 1);
    const me = expectStatus(await api(f.tokens.trainer, "GET", "/auth/me"), 200);
    assert.equal(me.user.authorizationRevision, undefined);
});
test("unauthorized organization B context cannot fetch organization A resources through identifiers", async () => {
    const f = await fixture();
    const paths = [
        `/courses/${f.course}`,
        `/courses/${f.course}/curriculum`,
        `/courses/${f.course}/materials`,
        `/courses/${f.course}/materials/${f.material}/access`,
        `/courses/${f.course}/assessments`,
        `/assessments/${f.assessment}`,
        `/assessment-attempts/${f.attempt}`,
        `/enrollments/${f.enrollment}`,
        `/courses/${f.course}/learning-progress`,
        `/courses/${f.course}/question-bank`,
        `/support/cases/${f.support}?scope=organization`,
        `/trainer-assignments/${f.assignment}`,
        `/training-requirements/${f.requirement}`,
        `/competencies/${f.competency}`,
        `/skills/${f.skill}`,
        `/evidence/verification/${f.evidence}`,
        `/notifications/${f.notification}`
    ];
    for (const path of paths) {
        const response = await api(f.tokens.admin, "GET", path, undefined, f.orgB);
        expectStatus(response, 403);
        assert.ok(!JSON.stringify(response.body).includes("Private tenant"), path);
        assert.equal(response.body.data, undefined);
    }
    expectStatus(
        await api(f.tokens.admin, "GET", `/certificates?courseId=${f.course}`, undefined, f.orgB),
        403
    );
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/certificates/${f.certificate}/revoke`,
            { reason: "Cross tenant revocation must fail." },
            f.orgB
        ),
        403
    );
    assert.equal((await model("Certificate").findById(f.certificate).lean()).status, "issued");
});

test("unauthorized organization B cannot mutate organization A resources using foreign identifiers", async () => {
    const f = await fixture();
    const requests = [
        ["PATCH", `/courses/${f.course}`, { title: "Cross tenant edit" }],
        [
            "PATCH",
            `/memberships/${(await model("OrganizationMembership").findOne({ org: f.org, user: f.learner }).lean())._id}/suspend`
        ],
        ["PATCH", `/enrollments/${f.enrollment}/status`, { status: "withdrawn" }],
        ["PATCH", `/courses/${f.course}/materials/${f.material}/archive`],
        ["PATCH", `/assessments/${f.assessment}`, { title: "Cross tenant assessment edit" }]
    ];
    for (const [method, path, body] of requests) {
        const response = await api(f.tokens.admin, method, path, body, f.orgB);
        expectStatus(response, 403);
        assert.equal(response.body.data, undefined);
    }
    assert.equal((await model("Course").findById(f.course).lean()).title, "Tenant A course");
    assert.equal((await model("Enrollment").findById(f.enrollment).lean()).status, "enrolled");
    assert.equal(
        (await model("Assessment").findById(f.assessment).lean()).title,
        "Private assessment"
    );
    assert.equal((await model("CourseMaterial").findById(f.material).lean()).status, "active");
    assert.equal(
        (await model("OrganizationMembership").findOne({ org: f.org, user: f.learner }).lean())
            .status,
        "approved"
    );
});
test("platform identities stay outside tenant APIs despite an old approved admin membership", async () => {
    const f = await fixture();
    await model("OrganizationMembership").collection.insertOne({
        org: f.org,
        user: f.governor,
        status: "approved",
        role: "admin"
    });
    for (const path of [
        "/courses",
        "/enrollments",
        "/assessment-attempts",
        "/learning-analytics",
        "/settings/organization",
        "/audit-logs",
        "/support/cases?scope=organization"
    ]) {
        const response = await api(f.tokens.governor, "GET", path, undefined, f.org);
        expectStatus(response, 403);
        assert.equal(response.body.error.code, "PLATFORM_TENANT_ACCESS_DENIED");
    }
    for (const path of [
        "/platform-admin/users",
        "/settings/platform",
        "/audit-logs/platform",
        "/notification-operations?scope=platform"
    ])
        expectStatus(await api(f.tokens.admin, "GET", path, undefined, f.org), 403);
});

test("platform administrators cannot create support cases through either scope", async () => {
    const f = await fixture();
    const body = {
        subject: "Platform support request",
        description: "A sufficiently detailed support request for testing.",
        category: "technical"
    };

    const platformResponse = await api(
        f.tokens.governor,
        "POST",
        "/support/cases?scope=platform",
        body
    );
    expectStatus(platformResponse, 403);
    assert.equal(
        platformResponse.body.error.code,
        "PLATFORM_SUPPORT_SUBMISSION_FORBIDDEN"
    );

    expectStatus(
        await api(
            f.tokens.governor,
            "POST",
            "/support/cases?scope=organization",
            body,
            f.org
        ),
        403
    );
    assert.equal(
        await model("SupportCase").countDocuments({
            reporter: f.governor
        }),
        0
    );
});

test("trainer ownership and learner answer/attempt self-scope are enforced by the API", async () => {
    const f = await fixture();
    const wrongCourse = await api(
        f.tokens.trainer,
        "GET",
        `/courses/${f.otherCourse}`,
        undefined,
        f.org
    );
    expectStatus(wrongCourse, 403);
    assert.equal(wrongCourse.body.error.code, "RESOURCE_ACCESS_DENIED");
    const definition = expectStatus(
        await api(f.tokens.learner, "GET", `/assessments/${f.assessment}`, undefined, f.org),
        200
    );
    assert.equal(definition.questions[0].correctOptionId, undefined);
    assert.equal(definition.questions[0].explanation, undefined);
    expectStatus(
        await api(
            f.tokens.learner,
            "GET",
            `/assessment-attempts/${f.otherAttempt}`,
            undefined,
            f.org
        ),
        404
    );
    expectStatus(
        await api(f.tokens.learner, "POST", `/courses/${f.course}/question-bank`, {}, f.org),
        403
    );
    expectStatus(
        await api(
            f.tokens.learner,
            "PATCH",
            `/courses/${f.course}`,
            { title: "Unauthorized edit" },
            f.org
        ),
        403
    );
});
test("membership revocation takes effect with the same token and does not revoke another organization", async () => {
    const f = await fixture(),
        membership = await model("OrganizationMembership")
            .findOne({ org: f.org, user: f.learner })
            .lean();
    expectStatus(await api(f.tokens.learner, "GET", `/courses/${f.course}`, undefined, f.org), 200);
    expectStatus(
        await api(
            f.tokens.admin,
            "PATCH",
            `/memberships/${membership._id}/suspend`,
            undefined,
            f.org
        ),
        200
    );
    const response = await api(f.tokens.learner, "GET", `/courses/${f.course}`, undefined, f.org);
    expectStatus(response, 403);
    assert.equal(response.body.error.code, "ORGANIZATION_MEMBERSHIP_SUSPENDED");
    expectStatus(await api(f.tokens.learner, "GET", "/enrollments", undefined, f.orgB), 403);
});
test("confidential grant revocation blocks both case content and attachments with an existing token", async () => {
    const f = await fixture(),
        id = oid(),
        attachment = oid();
    await model("SupportCase").collection.insertOne({
        _id: id,
        reference: "ACCESS-PRIVATE",
        scope: "platform",
        org: null,
        reporter: f.subject,
        reporterRole: "user",
        subject: "Restricted subject",
        description: "Restricted contents",
        category: "privacy",
        confidential: true,
        authorizedHandlers: [f.handler],
        status: "submitted",
        revision: 1
    });
    await model("CaseAttachment").collection.insertOne({
        _id: attachment,
        case: id,
        name: "private.pdf",
        mimeType: "application/pdf",
        size: 8,
        data: Buffer.from("%PDF-1.7")
    });
    const detail = expectStatus(
        await api(f.tokens.handler, "GET", `/support/cases/${id}?scope=platform`),
        200
    );
    expectStatus(await api(f.tokens.governor, "GET", `/support/cases/${id}?scope=platform`), 404);
    expectStatus(
        await api(f.tokens.governor, "PUT", `/support/cases/${id}/handlers?scope=platform`, {
            expectedRevision: detail.item.revision,
            handlerIds: [String(f.governor)],
            reason: "Transferring restricted investigation responsibility."
        }),
        200
    );
    expectStatus(await api(f.tokens.handler, "GET", `/support/cases/${id}?scope=platform`), 404);
    expectStatus(
        await api(
            f.tokens.handler,
            "GET",
            `/support/cases/${id}/attachments/${attachment}?scope=platform`
        ),
        404
    );
});

test("revoking a platform permission invalidates old sessions and denies an existing confidential case grant", async () => {
    const f = await fixture(),
        id = oid();
    await model("SupportCase").collection.insertOne({
        _id: id,
        reference: "ACCESS-REVOKED",
        scope: "platform",
        org: null,
        reporter: f.subject,
        reporterRole: "user",
        subject: "Permission restricted",
        description: "Private contents",
        category: "privacy",
        confidential: true,
        authorizedHandlers: [f.handler],
        status: "submitted",
        revision: 1
    });
    expectStatus(await api(f.tokens.handler, "GET", `/support/cases/${id}?scope=platform`), 200);
    expectStatus(
        await api(f.tokens.governor, "PATCH", `/platform-admin/users/${f.handler}`, {
            platformPermissions: [],
            reason: "Removing permission for restricted case handling."
        }),
        200
    );
    expectStatus(await api(f.tokens.handler, "GET", `/support/cases/${id}?scope=platform`), 401);
    expectStatus(
        await api(await token(f.handler), "GET", `/support/cases/${id}?scope=platform`),
        404
    );
    assert.deepEqual(
        (await model("SupportCase").findById(id).lean()).authorizedHandlers.map(String),
        [String(f.handler)]
    );
});
test("overlap report is read-only, bounded and excludes identity contact details", async () => {
    const f = await fixture();
    await model("User").collection.updateOne(
        { _id: f.subject },
        { $set: { platformRole: "platform_admin" } }
    );
    await pending(f);
    const before = await model("User").findById(f.subject).select("+authorizationRevision").lean();
    const report = await scanIdentityOverlaps(mongoose.connection.db, { limit: 1 });
    assert.equal(report.length, 1);
    assert.equal(String(report[0]._id), String(f.subject));
    assert.equal(report[0].email, undefined);
    assert.equal(report[0].memberships[0].status, "pending");
    await model("OrganizationMembership").collection.insertMany([
        { org: f.orgB, user: f.subject, role: "trainee", status: "approved" },
        { org: f.org, user: f.governor, role: "admin", status: "suspended" },
        { org: f.org, user: f.handler, role: "trainee", status: "rejected" }
    ]);
    await model("Organization").collection.insertOne({
        name: "Legacy application",
        slug: "legacy-application",
        createdBy: f.handler,
        status: "pending"
    });
    const firstPage = await scanIdentityOverlaps(mongoose.connection.db, { limit: 2 });
    const secondPage = await scanIdentityOverlaps(mongoose.connection.db, {
        limit: 2,
        after: String(firstPage.at(-1)._id)
    });
    const all = [...firstPage, ...secondPage];
    assert.equal(all.length, 3);
    assert.equal(new Set(all.map((item) => String(item._id))).size, 3);
    const applicant = all.find((item) => String(item._id) === String(f.handler));
    assert.equal(applicant.memberships.length, 0);
    assert.equal(applicant.pendingApplications.length, 1);
    assert.equal(JSON.stringify(all).includes("@example.test"), false);
    assert.deepEqual(
        await model("User").findById(f.subject).select("+authorizationRevision").lean(),
        before
    );
    await assert.rejects(scanIdentityOverlaps(mongoose.connection.db, { limit: 0 }));
    await assert.rejects(scanIdentityOverlaps(mongoose.connection.db, { after: "invalid" }));
    await assert.rejects(lockIdentityAuthorization(f.subject, null), /transaction/);
});

const bootstrapAdmin = {
    firstName: "Initial",
    lastName: "Administrator",
    email: "initial@example.test",
    password: randomBytes(24).toString("hex")
};
test("bootstrap creates only a platform identity and a repeat preserves credentials and permissions", async () => {
    const result = await initializePlatformAdministrator(bootstrapAdmin);
    assert.equal(result.alreadyConfigured, false);
    assert.equal(result.administrator.passwordHash, undefined);
    const stored = await model("User")
        .findById(result.administrator._id)
        .select("+passwordHash")
        .lean();
    assert.deepEqual(stored.platformPermissions, [
        "manage_administrators",
        "manage_settings",
        "confidential_cases"
    ]);
    assert.equal(await model("OrganizationMembership").countDocuments(), 0);
    assert.equal(await model("Organization").countDocuments(), 0);
    const repeat = await initializePlatformAdministrator({
        ...bootstrapAdmin,
        password: randomBytes(24).toString("hex")
    });
    assert.equal(repeat.alreadyConfigured, true);
    assert.deepEqual(
        await model("User").findById(stored._id).select("+passwordHash").lean(),
        stored
    );
});

test("bootstrap reports legacy mixed identities without changing records", async () => {
    const f = await fixture();
    await model("OrganizationMembership").collection.insertOne({
        org: f.org,
        user: f.governor,
        role: "admin",
        status: "approved"
    });
    const before = await model("User").findById(f.governor).lean();
    await assert.rejects(
        initializePlatformAdministrator({ ...bootstrapAdmin, email: before.email }),
        /overlap report/
    );
    assert.deepEqual(await model("User").findById(f.governor).lean(), before);
    assert.equal(
        await model("OrganizationMembership").countDocuments({
            user: f.governor,
            status: "approved"
        }),
        1
    );
});

test("bootstrap refuses a tenant account or another initial administrator and validates credentials", async () => {
    const f = await fixture();
    await assert.rejects(
        initializePlatformAdministrator({ ...bootstrapAdmin, email: "subject@example.test" }),
        /conflicting/
    );
    await assert.rejects(initializePlatformAdministrator(bootstrapAdmin), /already exists/);
    assert.equal(await model("User").countDocuments({ _id: f.subject, platformRole: "user" }), 1);
    assert.throws(() => getBootstrapConfig({ ...bootstrapAdmin, email: "invalid" }), /email/);
    assert.throws(
        () => getBootstrapConfig({ ...bootstrapAdmin, password: "short" }),
        /15 characters/
    );
});

test("concurrent bootstrap attempts create a single initial platform identity", async () => {
    const results = await Promise.allSettled([
        initializePlatformAdministrator(bootstrapAdmin),
        initializePlatformAdministrator({ ...bootstrapAdmin, email: "second-initial@example.test" })
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const failure = results.find((result) => result.status === "rejected");
    assert.match(failure.reason.message, /already exists/);
    assert.equal(await model("User").countDocuments({ platformRole: "platform_admin" }), 1);
    assert.equal(await model("OrganizationMembership").countDocuments(), 0);
});
