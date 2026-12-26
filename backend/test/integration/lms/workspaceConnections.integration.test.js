import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||=
    "mongodb://127.0.0.1:1/workspace_connections_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
process.env.CLOUDINARY_CLOUD_NAME = "workspace-test-only";
process.env.CLOUDINARY_API_KEY = "test-key";
process.env.CLOUDINARY_API_SECRET = "test-secret-not-a-provider-credential";
const { default: mongoose } = await import("mongoose");
const { v2: cloudinary } = await import("cloudinary");
const { default: app } = await import("../../../src/app.js");
const { startTestDatabase, clearTestDatabase, stopTestDatabase } =
    await import("../../helpers/database.js");
const { generateAccessToken } =
    await import("../../../src/modules/auth/auth.utils.js");
const model = (name) => mongoose.model(name),
    oid = () => new mongoose.Types.ObjectId();
const resources = new Map();
const destroyedResources = [];
let origin, server, restoreResource, restoreDestroy;
before(async () => {
    await startTestDatabase();
    await Promise.all(
        Object.values(mongoose.models).map((Model) => Model.init())
    );
    restoreResource = cloudinary.api.resource;
    restoreDestroy = cloudinary.uploader.destroy;
    cloudinary.api.resource = async (id) => {
        if (!resources.has(id)) throw { http_code: 404 };
        return resources.get(id);
    };
    cloudinary.uploader.destroy = async (publicId) => {
        destroyedResources.push(publicId);
        return { result: "ok" };
    };
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", resolve);
    });
    origin = `http://127.0.0.1:${server.address().port}/api/v1`;
});
beforeEach(async () => {
    resources.clear();
    destroyedResources.length = 0;
    await clearTestDatabase();
});
after(async () => {
    cloudinary.api.resource = restoreResource;
    cloudinary.uploader.destroy = restoreDestroy;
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
        expiresAt: new Date(Date.now() + 3600000)
    });
    return generateAccessToken({
        userId: String(userId),
        sessionId: String(sessionId)
    });
}
async function api(actor, method, path, body, org) {
    const response = await fetch(origin + path, {
        method,
        headers: {
            Authorization: `Bearer ${actor}`,
            ...(org && { "X-Organization-Id": String(org) }),
            ...(body && { "Content-Type": "application/json" })
        },
        ...(body && { body: JSON.stringify(body) })
    });
    return {
        status: response.status,
        headers: response.headers,
        body: await response.json()
    };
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
            "pendingOrg",
            "admin",
            "otherAdmin",
            "trainee",
            "trainer",
            "applicant",
            "platform",
            "course",
            "material",
            "assessment"
        ].map((key) => [key, oid()])
    );
    await model("User").collection.insertMany(
        [
            "admin",
            "otherAdmin",
            "trainee",
            "trainer",
            "applicant",
            "platform"
        ].map((key) => ({
            _id: f[key],
            firstName: "Workspace",
            lastName: key,
            email: `${key}+member@example.test`,
            status: "active",
            platformRole: key === "platform" ? "platform_admin" : "user",
            platformPermissions: []
        }))
    );
    await model("Organization").collection.insertMany([
        {
            _id: f.org,
            name: "Organization A",
            slug: "organization-a",
            status: "active",
            createdBy: f.admin
        },
        {
            _id: f.otherOrg,
            name: "Organization B",
            slug: "organization-b",
            status: "active",
            createdBy: f.otherAdmin
        },
        {
            _id: f.pendingOrg,
            name: "Pending organization",
            slug: "pending-organization",
            status: "pending",
            createdBy: f.applicant
        }
    ]);
    await model("OrganizationMembership").collection.insertMany(
        [
            [f.org, f.admin, "admin"],
            [f.otherOrg, f.otherAdmin, "admin"],
            [f.org, f.trainee, "trainee"],
            [f.org, f.trainer, "trainer"]
        ].map(([org, user, role]) => ({
            org,
            user,
            role,
            status: "approved",
            endedAt: null,
            createdAt: new Date(),
            joinedAt: new Date()
        }))
    );
    f.tokens = Object.fromEntries(
        await Promise.all(
            [
                "admin",
                "otherAdmin",
                "trainee",
                "trainer",
                "applicant",
                "platform"
            ].map(async (key) => [key, await token(f[key])])
        )
    );
    return f;
}

test("review authors can edit completed-course feedback without changing ownership or moderation", async () => {
    const f = await fixture();
    const enrollmentId = oid(),
        feedbackId = oid();
    await model("OrganizationMembership").collection.insertOne({
        org: f.org,
        user: f.applicant,
        role: "trainee",
        status: "approved",
        endedAt: null
    });
    await model("Course").collection.insertOne({
        _id: f.course,
        org: f.org,
        title: "Feedback course",
        status: "completed",
        trainer: f.trainer
    });
    await model("Enrollment").collection.insertOne({
        _id: enrollmentId,
        org: f.org,
        course: f.course,
        trainee: f.trainee,
        status: "completed"
    });
    await model("Feedback").collection.insertOne({
        _id: feedbackId,
        org: f.org,
        course: f.course,
        enrollment: enrollmentId,
        trainee: f.trainee,
        trainer: f.trainer,
        category: "course",
        rating: 3,
        comment: "Original review",
        status: "hidden",
        statusUpdatedBy: f.admin,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    const path = `/feedback/${feedbackId}`;
    const updated = expectStatus(
        await api(
            f.tokens.trainee,
            "PATCH",
            path,
            { rating: 5, comment: "Updated after reflection" },
            f.org
        ),
        200
    );
    assert.equal(updated.rating, 5);
    assert.equal(updated.comment, "Updated after reflection");
    assert.equal(updated.status, "hidden");
    assert.equal(String(updated.statusUpdatedBy), String(f.admin));
    assert.equal(String(updated.trainee), String(f.trainee));
    assert.equal(String(updated.course), String(f.course));
    const ownRecords = expectStatus(
        await api(f.tokens.trainee, "GET", "/feedback", null, f.org),
        200
    );
    assert.equal(ownRecords.length, 1);
    assert.equal(ownRecords[0].status, "hidden");
    const trainerRecords = expectStatus(
        await api(f.tokens.trainer, "GET", "/feedback", null, f.org),
        200
    );
    assert.equal(trainerRecords.length, 0);
    expectStatus(
        await api(f.tokens.applicant, "PATCH", path, { rating: 1 }, f.org),
        403
    );
    expectStatus(
        await api(f.tokens.admin, "PATCH", path, { rating: 1 }, f.org),
        403
    );
    expectStatus(
        await api(f.tokens.trainer, "PATCH", path, { rating: 1 }, f.org),
        403
    );
    expectStatus(
        await api(
            f.tokens.otherAdmin,
            "PATCH",
            path,
            { rating: 1 },
            f.otherOrg
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.trainee,
            "PATCH",
            path,
            { rating: 4, status: "submitted" },
            f.org
        ),
        422
    );
    expectStatus(
        await api(f.tokens.trainee, "PATCH", path, { rating: 6 }, f.org),
        422
    );
    expectStatus(
        await api(
            f.tokens.trainee,
            "PATCH",
            path,
            { rating: 4, trainee: String(f.applicant) },
            f.org
        ),
        422
    );
    await model("Enrollment").collection.updateOne(
        { _id: enrollmentId },
        { $set: { status: "in_progress" } }
    );
    expectStatus(
        await api(f.tokens.trainee, "PATCH", path, { rating: 4 }, f.org),
        403
    );
    assert.equal(
        (await model("Feedback").findById(feedbackId).lean()).rating,
        5
    );
});
async function upload(actor, base, type = "resume", overrides = {}) {
    const image = base.endsWith("profile-image"),
        organization = base.includes("/organizations/");
    const metadata = {
        ...(!image
            ? {
                  title: "Interview document",
                  ...(!organization ? { type } : {})
              }
            : {}),
        originalName: image ? "portrait.jpeg" : "document.pdf",
        mimeType: image ? "image/jpeg" : "application/pdf",
        size: 1024,
        ...overrides
    };
    const intent = expectStatus(
        await api(actor, "POST", `${base}/upload/initiate`, metadata),
        200
    );
    resources.set(intent.publicId, {
        public_id: intent.publicId,
        resource_type: intent.resourceType,
        type: "authenticated",
        asset_folder: intent.assetFolder,
        bytes: metadata.size,
        asset_id: String(oid()),
        ...(metadata.mimeType.startsWith("image/")
            ? {
                  format:
                      metadata.mimeType === "image/jpeg"
                          ? "jpg"
                          : metadata.mimeType.split("/")[1]
              }
            : {})
    });
    const confirmation = {
        ...metadata,
        publicId: intent.publicId,
        ...(!image ? { resourceType: intent.resourceType } : {})
    };
    return {
        intent,
        confirmation,
        response: await api(
            actor,
            "POST",
            `${base}/upload/confirm`,
            confirmation
        )
    };
}
const professional = "/users/me/professional-profile/documents";

test("professional profile HTTP updates validate the body envelope, reject stale revisions and hide ownership fields", async () => {
    const f = await fixture();
    const base = "/users/me/professional-profile";
    const input = {
        expectedRevision: 0,
        headline: "Learning specialist",
        bio: "Building professional skills.",
        qualifications: [],
        experience: [],
        skills: ["Teaching"],
        interests: []
    };
    assert.equal(
        expectStatus(await api(f.tokens.applicant, "GET", base), 200).revision,
        0
    );
    const created = expectStatus(
        await api(f.tokens.applicant, "PUT", base, input),
        200
    );
    assert.equal(created.revision, 1);
    assert.equal(created.headline, input.headline);
    assert.equal(created.user, undefined);
    assert.equal(created._id, undefined);
    expectStatus(await api(f.tokens.applicant, "PUT", base, input), 409);
    const updated = expectStatus(
        await api(f.tokens.applicant, "PUT", base, {
            ...input,
            expectedRevision: 1,
            headline: "Updated headline"
        }),
        200
    );
    assert.equal(updated.revision, 2);
    expectStatus(
        await api(f.tokens.applicant, "PUT", base, {
            ...input,
            expectedRevision: 2,
            user: String(f.trainee)
        }),
        422
    );
    assert.equal(
        await model("ProfessionalProfile").countDocuments({ user: f.trainee }),
        0
    );
});

test("explicit document intent IDs must match the server-issued asset, and image certificates keep their provider type", async () => {
    const f = await fixture();
    const result = await upload(
        f.tokens.applicant,
        professional,
        "certificate",
        {
            originalName: "qualification.png",
            mimeType: "image/png"
        }
    );
    // The provider detects format for image assets; raw resources can omit it.
    expectStatus(result.response, 201);
    const confirmation = {
        ...result.confirmation,
        intentId: result.intent.intentId
    };
    const document = expectStatus(
        await api(
            f.tokens.applicant,
            "POST",
            `${professional}/upload/confirm`,
            confirmation
        ),
        201
    );
    assert.equal(
        (await model("ProfessionalDocument").findById(document.id).lean())
            .resourceType,
        "image"
    );
    expectStatus(
        await api(
            f.tokens.applicant,
            "POST",
            `${professional}/upload/confirm`,
            { ...confirmation, intentId: String(oid()) }
        ),
        409
    );
    expectStatus(
        await api(
            f.tokens.trainee,
            "POST",
            `${professional}/upload/confirm`,
            confirmation
        ),
        409
    );
    assert.equal(
        await model("ProfessionalDocument").countDocuments({
            user: f.applicant
        }),
        1
    );
});

test("trainer and trainee applications require resume plus qualification certificate and retain submitted document references", async () => {
    const f = await fixture(),
        applicant = f.tokens.applicant;
    const request = () =>
        api(applicant, "POST", "/memberships/request", {
            orgId: String(f.org),
            role: "trainee"
        });
    expectStatus(await request(), 400);
    const resume = expectStatus(
        (await upload(applicant, professional, "resume")).response,
        201
    );
    expectStatus(await request(), 400);
    expectStatus(
        (await upload(applicant, professional, "certificate")).response,
        201
    );
    expectStatus(await request(), 201);
    const membership = await model("OrganizationMembership")
        .findOne({ org: f.org, user: f.applicant })
        .lean();
    assert.equal(membership.applicationDocuments.length, 2);
    expectStatus(
        await api(applicant, "DELETE", `${professional}/${resume.id}`),
        409
    );
    expectStatus(
        (await upload(applicant, professional, "other")).response,
        201
    );
    const documents = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/memberships/members/${f.applicant}/documents`,
            undefined,
            f.org
        ),
        200
    );
    assert.equal(
        documents.documents.length,
        2,
        "Pending applications share their submitted documents, not subsequent uploads."
    );
});

test("document confirmation is idempotent, checks ownership and metadata, and grants only scoped five-minute access", async () => {
    const f = await fixture(),
        result = await upload(f.tokens.trainee, professional);
    const document = expectStatus(result.response, 201);
    assert.equal(
        expectStatus(
            await api(
                f.tokens.trainee,
                "POST",
                `${professional}/upload/confirm`,
                result.confirmation
            ),
            201
        ).id,
        document.id
    );
    assert.equal(
        await model("ProfessionalDocument").countDocuments({ user: f.trainee }),
        1
    );
    expectStatus(
        await api(
            f.tokens.applicant,
            "POST",
            `${professional}/upload/confirm`,
            result.confirmation
        ),
        409
    );
    expectStatus(
        await api(f.tokens.trainee, "POST", `${professional}/upload/confirm`, {
            ...result.confirmation,
            size: 100
        }),
        400
    );
    const accessResponse = await api(
        f.tokens.admin,
        "GET",
        `/memberships/members/${f.trainee}/documents/${document.id}/access`,
        undefined,
        f.org
    );
    const access = expectStatus(accessResponse, 200),
        url = new URL(access.url);
    assert.equal(
        accessResponse.headers.get("cache-control"),
        "private, no-store"
    );
    assert.equal(url.searchParams.get("public_id"), result.intent.publicId);
    assert.ok(
        Number(url.searchParams.get("expires_at")) - Date.now() / 1000 <= 300
    );
    assert.ok(
        Number(url.searchParams.get("expires_at")) - Date.now() / 1000 > 290
    );
    assert.equal(access.storageKey, undefined);
    expectStatus(
        await api(
            f.tokens.otherAdmin,
            "GET",
            `/memberships/members/${f.trainee}/documents/${document.id}/access`,
            undefined,
            f.otherOrg
        ),
        404
    );
    expectStatus(
        await api(
            f.tokens.applicant,
            "GET",
            `${professional}/${document.id}/access`
        ),
        404
    );
    expectStatus(
        await api(
            f.tokens.platform,
            "GET",
            `/memberships/members/${f.trainee}/documents/${document.id}/access`,
            undefined,
            f.org
        ),
        403
    );
    await model("OrganizationMembership").updateOne(
        { org: f.org, user: f.trainee },
        { $set: { endedAt: new Date() } }
    );
    expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/memberships/members/${f.trainee}/documents/${document.id}/access`,
            undefined,
            f.org
        ),
        404
    );
});

test("profile image confirmation accepts the strict image payload, is repeatable, and supplies a private avatar URL", async () => {
    const f = await fixture(),
        result = await upload(
            f.tokens.applicant,
            "/users/me/professional-profile/profile-image"
        );
    expectStatus(result.response, 200);
    expectStatus(
        await api(
            f.tokens.applicant,
            "POST",
            "/users/me/professional-profile/profile-image/upload/confirm",
            result.confirmation
        ),
        200
    );
    const image = expectStatus(
        await api(
            f.tokens.applicant,
            "GET",
            "/users/me/professional-profile/profile-image"
        ),
        200
    );
    assert.ok(image.url.includes("expires_at="));
    assert.equal(image.storageKey, undefined);
    assert.equal(
        expectStatus(
            await api(
                f.tokens.trainee,
                "GET",
                "/users/me/professional-profile/profile-image"
            ),
            200
        ),
        null
    );
});

test("upload intents reject expiry, unowned folders and invalid image formats", async () => {
    const f = await fixture();
    const metadata = {
        originalName: "image.png",
        mimeType: "image/png",
        size: 100
    };
    const base = "/users/me/professional-profile/profile-image/upload";
    const intent = expectStatus(
        await api(f.tokens.applicant, "POST", `${base}/initiate`, metadata),
        200
    );
    resources.set(intent.publicId, {
        public_id: intent.publicId,
        resource_type: "image",
        type: "authenticated",
        asset_folder: intent.assetFolder,
        bytes: 100,
        format: "svg"
    });
    expectStatus(
        await api(f.tokens.applicant, "POST", `${base}/confirm`, {
            ...metadata,
            publicId: intent.publicId
        }),
        415
    );
    resources.get(intent.publicId).format = "png";
    resources.get(intent.publicId).asset_folder = "another-user";
    expectStatus(
        await api(f.tokens.applicant, "POST", `${base}/confirm`, {
            ...metadata,
            publicId: intent.publicId
        }),
        400
    );
    await model("ProfessionalDocumentUploadIntent").updateOne(
        { publicId: intent.publicId },
        { $set: { expiresAt: new Date(0) } }
    );
    expectStatus(
        await api(f.tokens.applicant, "POST", `${base}/confirm`, {
            ...metadata,
            publicId: intent.publicId
        }),
        409
    );
});

test("organization documents are optional, intent bound, retry safe, and visible only to the applicant or platform reviewer", async () => {
    const f = await fixture(),
        base = `/organizations/applications/${f.pendingOrg}/documents`;
    assert.deepEqual(
        expectStatus(await api(f.tokens.platform, "GET", base), 200),
        []
    );
    const result = await upload(f.tokens.applicant, base),
        document = expectStatus(result.response, 201);
    assert.equal(
        expectStatus(
            await api(
                f.tokens.applicant,
                "POST",
                `${base}/upload/confirm`,
                result.confirmation
            ),
            201
        ).id,
        document.id
    );
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        1
    );
    assert.equal(
        expectStatus(await api(f.tokens.platform, "GET", base), 200).length,
        1
    );
    expectStatus(
        await api(f.tokens.admin, "GET", `${base}/${document.id}/access`),
        404
    );
    expectStatus(
        await api(f.tokens.platform, "GET", `${base}/${document.id}/access`),
        200
    );
    expectStatus(
        await api(f.tokens.applicant, "GET", `${base}/${document.id}/access`),
        200
    );
    await model("Organization").updateOne(
        { _id: f.pendingOrg },
        { $set: { status: "active" } }
    );
    expectStatus(
        await api(f.tokens.applicant, "POST", `${base}/upload/initiate`, {
            originalName: "late-evidence.pdf",
            mimeType: "application/pdf",
            size: 100,
            title: "Late evidence"
        }),
        404
    );
    expectStatus(
        await api(
            f.tokens.applicant,
            "POST",
            `${base}/upload/confirm`,
            result.confirmation
        ),
        404
    );
    assert.equal(
        expectStatus(await api(f.tokens.applicant, "GET", base), 200).length,
        1
    );
    expectStatus(
        await api(f.tokens.applicant, "GET", `${base}/${document.id}/access`),
        200
    );
    expectStatus(
        await api(f.tokens.platform, "GET", `${base}/${document.id}/access`),
        200
    );
});

test("only the applicant can delete a pending application document, with transactional unlinking and private file cleanup", async () => {
    const f = await fixture(),
        base = `/organizations/applications/${f.pendingOrg}/documents`,
        uploaded = await upload(f.tokens.applicant, base),
        document = expectStatus(uploaded.response, 201);

    expectStatus(
        await api(
            f.tokens.trainer,
            "DELETE",
            `${base}/${document.id}`
        ),
        404
    );
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        1
    );

    await model("Organization").updateOne(
        { _id: f.pendingOrg },
        { $set: { status: "active" } }
    );
    expectStatus(
        await api(f.tokens.applicant, "DELETE", `${base}/${document.id}`),
        404
    );
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        1
    );

    await model("Organization").updateOne(
        { _id: f.pendingOrg },
        { $set: { status: "pending" } }
    );
    const deletion = expectStatus(
        await api(f.tokens.applicant, "DELETE", `${base}/${document.id}`),
        200
    );
    assert.deepEqual(deletion, {
        id: document.id,
        cleanupPending: false
    });
    assert.deepEqual(
        expectStatus(await api(f.tokens.applicant, "GET", base), 200),
        []
    );
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        0
    );
    const organization = await model("Organization").findById(f.pendingOrg);
    assert.equal(organization.supportingDocuments.length, 0);
    expectStatus(
        await api(
            f.tokens.applicant,
            "GET",
            `${base}/${document.id}/access`
        ),
        404
    );
    assert.deepEqual(destroyedResources, [uploaded.intent.publicId]);
});

test("platform administrators can inspect delivery status without settings permission, while mutations and tenant access remain protected", async () => {
    const f = await fixture();
    expectStatus(
        await api(
            f.tokens.platform,
            "GET",
            "/notification-operations?scope=platform"
        ),
        200
    );
    expectStatus(
        await api(
            f.tokens.platform,
            "GET",
            "/notification-operations/fanout?scope=platform"
        ),
        200
    );
    expectStatus(
        await api(
            f.tokens.platform,
            "POST",
            `/notification-operations/${oid()}/retry?scope=platform`,
            { reason: "Retry a failed test delivery" }
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.platform,
            "POST",
            "/notification-operations/communications?scope=platform",
            {
                title: "Test announcement",
                message: "This test message should never be queued.",
                kind: "announcement"
            }
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            "/notification-operations?scope=platform"
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.platform,
            "GET",
            "/notification-operations?scope=organization",
            undefined,
            f.org
        ),
        403
    );
});

test("member histories resolve direct links, paginate accurately, expose trainer work, and exclude other organizations", async () => {
    const f = await fixture();
    await model("Course").collection.insertMany([
        {
            _id: f.course,
            org: f.org,
            trainer: f.trainer,
            title: "Connected course",
            trainerAssignment: oid(),
            status: "published",
            createdAt: new Date()
        },
        {
            org: f.otherOrg,
            trainer: f.trainer,
            title: "Private other course",
            trainerAssignment: oid(),
            status: "published"
        }
    ]);
    const moreCourses = Array.from({ length: 12 }, () => oid());
    await model("Course").collection.insertMany(
        moreCourses.map((_id) => ({
            _id,
            org: f.org,
            trainer: f.admin,
            title: "Connected course",
            trainerAssignment: oid(),
            status: "published"
        }))
    );
    await model("Enrollment").collection.insertMany(
        [f.course, ...moreCourses].map((course, index) => ({
            org: f.org,
            course,
            trainee: f.trainee,
            status: "enrolled",
            curriculumVersion: index + 1,
            enrolledAt: new Date()
        }))
    );
    const history = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/memberships/members/${f.trainee}?section=courses&page=2&limit=10`,
            undefined,
            f.org
        ),
        200
    );
    assert.equal(history.member.user.name, "Workspace trainee");
    assert.equal(history.history.items.length, 3);
    assert.equal(history.history.pagination.total, 13);
    assert.equal(history.history.items[0].course.title, "Connected course");
    const trainer = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/memberships/members/${f.trainer}`,
            undefined,
            f.org
        ),
        200
    );
    assert.equal(trainer.summary.courses, 1);
    assert.equal(trainer.history.items[0].course.title, "Connected course");
    for (const section of [
        "lessons",
        "assessments",
        "certificates",
        "assignments",
        "activity",
        "evidence",
        "questionnaires",
        "enrollments"
    ])
        expectStatus(
            await api(
                f.tokens.admin,
                "GET",
                `/memberships/members/${f.trainee}?section=${section}`,
                undefined,
                f.org
            ),
            200
        );
    await model("CourseMaterial").collection.insertOne({
        _id: f.material,
        org: f.org,
        course: f.course,
        title: "Architecture lesson",
        type: "document"
    });
    await model("LearningProgress").collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.trainee,
        material: f.material,
        status: "completed",
        watchedSeconds: 123
    });
    await model("Assessment").collection.insertOne({
        _id: f.assessment,
        org: f.org,
        course: f.course,
        title: "Architecture quiz"
    });
    await model("AssessmentAttempt").collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.trainee,
        assessment: f.assessment,
        status: "evaluated",
        percentage: 80,
        score: 8,
        totalMarks: 10,
        assessmentSnapshot: {
            questions: [{ correctOptionId: "never-return-this" }]
        }
    });
    await model("Questionnaire").collection.insertOne({
        org: f.org,
        course: f.course,
        createdBy: f.trainer,
        title: "Workshop survey",
        status: "published"
    });
    await model("CompetencyEvidence").collection.insertOne({
        org: f.org,
        user: f.trainer,
        title: "Training certificate",
        type: "certification",
        verification: { status: "verified" },
        isDeleted: false
    });
    await model("Enrollment").collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.trainer,
        status: "completed"
    });
    const detail = async (userId, section) =>
        expectStatus(
            await api(
                f.tokens.admin,
                "GET",
                `/memberships/members/${userId}?section=${section}`,
                undefined,
                f.org
            ),
            200
        );
    assert.equal(
        (await detail(f.trainee, "lessons")).history.items[0].material.title,
        "Architecture lesson"
    );
    const attempts = await detail(f.trainee, "assessments");
    assert.equal(
        attempts.history.items[0].assessment.title,
        "Architecture quiz"
    );
    assert.equal(JSON.stringify(attempts).includes("never-return-this"), false);
    assert.equal(
        (await detail(f.trainer, "enrollments")).history.items[0].course.title,
        "Connected course"
    );
    assert.equal(
        (await detail(f.trainer, "questionnaires")).history.items[0].title,
        "Workshop survey"
    );
    assert.equal(
        (await detail(f.trainer, "evidence")).history.items[0].status,
        "verified"
    );
    expectStatus(
        await api(
            f.tokens.otherAdmin,
            "GET",
            `/memberships/members/${f.trainee}`,
            undefined,
            f.otherOrg
        ),
        404
    );
    expectStatus(
        await api(
            f.tokens.trainer,
            "GET",
            `/memberships/members/${f.trainee}`,
            undefined,
            f.org
        ),
        403
    );
    const search = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            "/memberships/members?search=trainee%2Bmember&role=trainee",
            undefined,
            f.org
        ),
        200
    );
    assert.equal(search.length, 1);
    assert.equal(search[0].user.id, String(f.trainee));
});

test("audit detail resolves actor and course labels without rewriting snapshots or leaking platform or tenant events", async () => {
    const f = await fixture();
    await model("Course").collection.insertOne({
        _id: f.course,
        org: f.org,
        trainer: f.trainer,
        title: "Audited course"
    });
    const event = await model("AuditLog").create({
        scope: "organization",
        organizationId: f.org,
        actorId: f.trainer,
        actorType: "user",
        action: "course.updated",
        category: "courses",
        source: "api",
        description: "Course updated",
        resourceType: "course",
        resourceId: String(f.course),
        status: "success",
        severity: "info",
        occurredAt: new Date(),
        metadata: { password: "hidden", courseTitle: "Audited course" }
    });
    const record = expectStatus(
        await api(
            f.tokens.admin,
            "GET",
            `/audit-logs/${event._id}`,
            undefined,
            f.org
        ),
        200
    );
    assert.equal(record.actor.name, "Workspace trainer");
    assert.equal(record.context.course.title, "Audited course");
    assert.equal(record.context.actorHref, `/workspace/members/${f.trainer}`);
    assert.equal(JSON.stringify(record).includes("hidden"), false);
    assert.equal(
        (await model("AuditLog").findById(event._id).lean()).actorName,
        null
    );
    expectStatus(
        await api(
            f.tokens.otherAdmin,
            "GET",
            `/audit-logs/${event._id}`,
            undefined,
            f.otherOrg
        ),
        404
    );
    expectStatus(
        await api(
            f.tokens.platform,
            "GET",
            `/audit-logs/platform/${event._id}`
        ),
        404
    );
});

test("invitation acceptance cannot bypass missing documents and a failed attempt leaves the invitation pending", async () => {
    const f = await fixture(),
        raw = "f".repeat(64);
    await model("OrganizationInvitation").collection.insertOne({
        org: f.org,
        email: "applicant+member@example.test",
        role: "trainer",
        status: "pending",
        tokenHash: createHash("sha256").update(raw).digest("hex"),
        invitedBy: f.admin,
        expiresAt: new Date(Date.now() + 3600000)
    });
    const response = await api(
        f.tokens.applicant,
        "POST",
        "/organization-invitations/accept",
        { token: raw }
    );
    expectStatus(response, 400);
    assert.equal(
        (await model("OrganizationInvitation").findOne().lean()).status,
        "pending"
    );
    assert.equal(
        await model("OrganizationMembership").countDocuments({
            user: f.applicant
        }),
        0
    );
});

test("direct evidence uploads verify provider ownership and file contents, remain idempotent, and preserve review locks", async () => {
    const f = await fixture(),
        profile = oid(),
        evidence = oid(),
        invalidEvidence = oid();
    await model("TrainerProfile").collection.insertOne({
        _id: profile,
        org: f.org,
        user: f.trainer,
        approval: { status: "approved" }
    });
    await model("CompetencyEvidence").collection.insertMany(
        [evidence, invalidEvidence].map((_id) => ({
            _id,
            org: f.org,
            user: f.trainer,
            trainerProfile: profile,
            type: "certification",
            title: "Interview certificate",
            description: "Supporting certificate",
            details: {
                certificateName: "Interview certificate",
                issuer: "Ascendra test board"
            },
            competencies: [],
            skills: [],
            file: null,
            submissionStatus: "draft",
            verification: { status: "self_reported" },
            isDeleted: false,
            supersededBy: null
        }))
    );
    const bytes = Buffer.from("%PDF-1.7\nTest evidence\n");
    const nativeFetch = globalThis.fetch;
    let providerBytes = bytes;
    globalThis.fetch = (url, options) =>
        String(url).startsWith("https://api.cloudinary.com/")
            ? Promise.resolve(new Response(providerBytes, { status: 200 }))
            : nativeFetch(url, options);
    try {
        const body = {
            originalName: "certificate.pdf",
            mimeType: "application/pdf",
            size: bytes.length
        };
        const base = `/evidence/${evidence}/attachment/upload`;
        const intent = expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `${base}/initiate`,
                body,
                f.org
            ),
            200
        );
        resources.set(intent.publicId, {
            public_id: intent.publicId,
            resource_type: "raw",
            type: "authenticated",
            asset_folder: intent.assetFolder,
            bytes: bytes.length,
            asset_id: "validated-provider-asset"
        });
        const confirmation = {
            ...body,
            publicId: intent.publicId,
            resourceType: "raw"
        };
        const result = expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `${base}/confirm`,
                confirmation,
                f.org
            ),
            200
        );
        assert.equal(result.file.available, true);
        assert.equal(result.file.storageKey, undefined);
        expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `${base}/confirm`,
                confirmation,
                f.org
            ),
            200
        );
        assert.equal(
            (
                await model("EvidenceUploadIntent")
                    .findOne({ publicId: intent.publicId })
                    .lean()
            ).status,
            "consumed"
        );
        expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `/evidence/${evidence}/submit`,
                {},
                f.org
            ),
            200
        );
        await model("CompetencyEvidence").collection.updateOne(
            { _id: evidence },
            { $set: { "verification.status": "verified" } }
        );
        expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `${base}/initiate`,
                body,
                f.org
            ),
            409
        );
        const invalidBase = `/evidence/${invalidEvidence}/attachment/upload`;
        const invalidIntent = expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `${invalidBase}/initiate`,
                body,
                f.org
            ),
            200
        );
        resources.set(invalidIntent.publicId, {
            ...resources.get(intent.publicId),
            public_id: invalidIntent.publicId,
            asset_folder: invalidIntent.assetFolder
        });
        providerBytes = Buffer.alloc(bytes.length, 65);
        expectStatus(
            await api(
                f.tokens.trainer,
                "POST",
                `${invalidBase}/confirm`,
                {
                    ...body,
                    publicId: invalidIntent.publicId,
                    resourceType: "raw"
                },
                f.org
            ),
            400
        );
        assert.equal(
            (await model("CompetencyEvidence").findById(invalidEvidence).lean())
                .file,
            null
        );
    } finally {
        globalThis.fetch = nativeFetch;
    }
});

test("calendar capabilities and writes follow membership role and course ownership", async () => {
    const f = await fixture();
    await model("Course").collection.insertOne({
        _id: f.course,
        org: f.org,
        trainer: f.trainer,
        title: "Calendar training",
        status: "published"
    });
    await model("Enrollment").collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.trainee,
        status: "enrolled"
    });
    const body = {
        title: "Training session",
        startsAt: "2026-11-25T10:00:00Z",
        endsAt: "2026-11-25T11:00:00Z",
        timeZone: "Asia/Kolkata",
        audience: "everyone",
        reminderMinutes: 0
    };
    const courseEvent = expectStatus(
        await api(
            f.tokens.admin,
            "POST",
            "/calendar/events",
            {
                ...body,
                courseId: String(f.course)
            },
            f.org
        ),
        201
    );
    const sharedEvent = expectStatus(
        await api(f.tokens.admin, "POST", "/calendar/events", body, f.org),
        201
    );
    const path = `/calendar/events/${courseEvent._id ?? courseEvent.id}`;
    for (const [method, endpoint, payload] of [
        ["POST", "/calendar/events", body],
        [
            "PUT",
            path,
            {
                event: { ...body, courseId: String(f.course) },
                expectedRevision: courseEvent.revision
            }
        ],
        ["POST", `${path}/cancel`, { expectedRevision: courseEvent.revision }]
    ])
        expectStatus(
            await api(f.tokens.trainee, method, endpoint, payload, f.org),
            403
        );
    const query =
        "/calendar/events?from=2026-11-01T00:00:00Z&to=2026-12-01T00:00:00Z&limit=100&page=1";
    for (const role of ["admin", "trainer", "trainee"]) {
        const items = expectStatus(
            await api(f.tokens[role], "GET", query, null, f.org),
            200
        );
        const own = items.find(
            (item) =>
                String(item._id ?? item.id) ===
                String(courseEvent._id ?? courseEvent.id)
        );
        const shared = items.find(
            (item) =>
                String(item._id ?? item.id) ===
                String(sharedEvent._id ?? sharedEvent.id)
        );
        assert.ok(own);
        assert.ok(shared);
        assert.equal(own.canManage, role !== "trainee");
        assert.equal(shared.canManage, role === "admin");
        assert.ok(
            items
                .filter((item) => item.readOnly)
                .every((item) => item.canManage === false)
        );
    }
    expectStatus(
        await api(
            f.tokens.trainer,
            "PUT",
            `/calendar/events/${sharedEvent._id ?? sharedEvent.id}`,
            {
                event: body,
                expectedRevision: sharedEvent.revision
            },
            f.org
        ),
        403
    );
    expectStatus(
        await api(
            f.tokens.trainer,
            "PUT",
            path,
            {
                event: {
                    ...body,
                    title: "Updated training session",
                    courseId: String(f.course)
                },
                expectedRevision: courseEvent.revision
            },
            f.org
        ),
        200
    );
    const persisted = await model("CalendarEvent")
        .findById(courseEvent._id ?? courseEvent.id)
        .lean();
    assert.equal(persisted.status, "scheduled");
    assert.equal(persisted.revision, courseEvent.revision + 1);
});
