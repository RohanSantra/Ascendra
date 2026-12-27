import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/course_lifecycle_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
process.env.CLOUDINARY_CLOUD_NAME ||= "test-cloud";
process.env.CLOUDINARY_API_KEY ||= "test-key";
process.env.CLOUDINARY_API_SECRET ||= "test-secret";
const { default: mongoose } = await import("mongoose");
const { default: app } = await import("../../../src/app.js");
const { v2: cloudinary } = await import("cloudinary");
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
        Object.values(mongoose.models).map((Model) => Model.init())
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
async function fixture() {
    const f = Object.fromEntries(
        [
            "org",
            "orgB",
            "admin",
            "trainer",
            "foreignTrainer",
            "learner",
            "other",
            "third",
            "platform",
            "assignment",
            "profile",
            "requirement",
            "course"
        ].map((key) => [key, oid()])
    );
    const actors = [
        "admin",
        "trainer",
        "foreignTrainer",
        "learner",
        "other",
        "third",
        "platform"
    ];
    await model("User").collection.insertMany(
        actors.map((key) => ({
            _id: f[key],
            firstName: key,
            lastName: "Test",
            email: `${key}@example.test`,
            status: "active",
            platformRole: key === "platform" ? "platform_admin" : "user",
            platformPermissions: []
        }))
    );
    await model("Organization").collection.insertMany(
        [f.org, f.orgB].map((org) => ({
            _id: org,
            name: String(org),
            slug: String(org),
            status: "active",
            createdBy: f.admin
        }))
    );
    await model("OrganizationMembership").collection.insertMany(
        actors
            .filter((key) => key !== "platform")
            .map((key) => ({
                org: f.org,
                user: f[key],
                role:
                    key === "admin"
                        ? "admin"
                        : key.includes("Trainer") || key === "trainer"
                          ? "trainer"
                          : "trainee",
                status: "approved"
            }))
    );
    await model("TrainerProfile").collection.insertOne({
        _id: f.profile,
        org: f.org,
        user: f.trainer,
        approval: { status: "approved" }
    });
    await model("TrainingRequirement").collection.insertOne({
        _id: f.requirement,
        org: f.org,
        title: "Approved training",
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
    await model("Course").collection.insertOne({
        _id: f.course,
        org: f.org,
        trainer: f.trainer,
        trainerAssignment: oid(),
        title: "Legacy unlimited course",
        status: "published",
        curriculumEnabled: false
    });
    f.tokens = {};
    for (const key of actors) {
        const session = oid();
        await model("Session").collection.insertOne({
            _id: session,
            user: f[key],
            refreshTokenHash: String(session),
            isActive: true,
            revokedAt: null,
            expiresAt: new Date(Date.now() + 3600000)
        });
        f.tokens[key] = generateAccessToken({
            userId: String(f[key]),
            sessionId: String(session)
        });
    }
    return f;
}
async function request(
    f,
    path,
    { actor = "learner", org = f.org, method = "GET", body } = {}
) {
    const response = await fetch(origin + path, {
        method,
        headers: {
            Authorization: `Bearer ${f.tokens[actor]}`,
            "X-Organization-Id": String(org),
            ...(body && { "Content-Type": "application/json" })
        },
        ...(body && { body: JSON.stringify(body) })
    });
    return { status: response.status, body: await response.json() };
}
function expect(response, status = 200) {
    assert.equal(response.status, status, JSON.stringify(response.body));
    return response.body.data;
}
const policyBody = (overrides = {}) => ({
    capacity: 1,
    enrollmentOpen: true,
    expectedRevision: 0,
    reason: "Adjust enrollment availability for this training.",
    ...overrides
});
const creationBody = (f) => ({
    trainerAssignmentId: String(f.assignment),
    title: "Practical Phase Four",
    description: "A complete authoring workflow",
    category: "Engineering",
    objectives: ["Apply a safe workflow"],
    learningOutcomes: ["Explain the process"],
    startDate: "2026-11-01",
    endDate: "2026-12-01"
});

test("admin creates on behalf of the assigned trainer; ownership and tenant boundaries stay enforced", async () => {
    const f = await fixture(),
        body = creationBody(f);
    expect(
        await request(f, "/courses", {
            actor: "foreignTrainer",
            method: "POST",
            body
        }),
        403
    );
    expect(
        await request(f, "/courses", {
            actor: "platform",
            method: "POST",
            body
        }),
        403
    );
    expect(
        await request(f, "/courses", {
            actor: "admin",
            org: f.orgB,
            method: "POST",
            body
        }),
        403
    );
    const course = expect(
        await request(f, "/courses", { actor: "admin", method: "POST", body }),
        201
    );
    assert.equal(course.trainer, String(f.trainer));
    assert.equal(course.createdBy, String(f.admin));
    expect(
        await request(f, "/courses", {
            actor: "trainer",
            method: "POST",
            body
        }),
        409
    );
    expect(
        await request(f, `/courses/${course._id}`, {
            actor: "foreignTrainer",
            method: "PATCH",
            body: { title: "Foreign change" }
        }),
        403
    );
    expect(
        await request(f, "/courses", {
            actor: "admin",
            method: "POST",
            body: { ...body, trainer: String(f.admin) }
        }),
        422
    );
});
test("admin cannot author for an inactive or platform assignment owner", async () => {
    const f = await fixture();
    for (const update of [
        { status: "suspended" },
        { status: "active", platformRole: "platform_admin" }
    ]) {
        await model("User").collection.updateOne(
            { _id: f.trainer },
            { $set: update }
        );
        const response = await request(f, "/courses", {
            actor: "admin",
            method: "POST",
            body: creationBody(f)
        });
        expect(response, 409);
        assert.equal(response.body.error.code, "ASSIGNED_TRAINER_UNAVAILABLE");
    }
});
test("concurrent joins cannot overbook; policy revisions and withdrawal release are enforced", async () => {
    const f = await fixture(),
        path = `/courses/${f.course}/enrollment-policy`,
        join = `/courses/${f.course}/enrollments`;
    const first = expect(
        await request(f, path, {
            actor: "admin",
            method: "PUT",
            body: policyBody()
        })
    );
    assert.equal(first.remainingSeats, 1);
    assert.equal(first.revision, 1);
    const results = await Promise.all(
        ["learner", "other"].map((actor) =>
            request(f, join, { actor, method: "POST", body: {} })
        )
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(
        results.find((r) => r.status === 409).body.error.code,
        "COURSE_FULL"
    );
    assert.equal(
        await model("Enrollment").countDocuments({ course: f.course }),
        1
    );
    const preview = expect(await request(f, `/courses/${f.course}/preview`));
    assert.equal(preview.enrollmentAvailability.state, "full");
    const listing = expect(await request(f, "/courses"));
    assert.equal(listing[0].enrollmentAvailability.remainingSeats, 0);
    const stale = await request(f, path, {
        actor: "trainer",
        method: "PUT",
        body: policyBody()
    });
    expect(stale, 409);
    assert.equal(stale.body.error.code, "ENROLLMENT_POLICY_CONFLICT");
    const winner = results[0].status === 201 ? "learner" : "other",
        loser = winner === "learner" ? "other" : "learner";
    const enrollment = expect(
        results.find((r) => r.status === 201),
        201
    );
    expect(
        await request(f, `/enrollments/${enrollment._id}/status`, {
            actor: winner,
            method: "PATCH",
            body: { status: "withdrawn" }
        })
    );
    expect(
        await request(f, join, { actor: loser, method: "POST", body: {} }),
        201
    );
    expect(
        await request(f, join, { actor: winner, method: "POST", body: {} }),
        409
    );
    assert.equal(
        await model("AuditLog").countDocuments({
            action: "course.enrollment_policy.updated"
        }),
        1
    );
});
test("legacy courses are unlimited; closed courses, stale policies and invalid capacities deny writes", async () => {
    const f = await fixture(),
        path = `/courses/${f.course}/enrollment-policy`;
    const original = expect(await request(f, path, { actor: "trainer" }));
    assert.equal(original.capacity, null);
    assert.equal(original.enrollmentOpen, true);
    expect(await request(f, path), 403);
    expect(await request(f, path, { actor: "foreignTrainer" }), 403);
    expect(
        await request(f, path, {
            actor: "admin",
            method: "PUT",
            body: policyBody({ capacity: 0 })
        }),
        422
    );
    expect(
        await request(f, path, {
            actor: "admin",
            method: "PUT",
            body: policyBody({ enrollmentOpen: false })
        })
    );
    const response = await request(f, `/courses/${f.course}/enrollments`, {
        method: "POST",
        body: {}
    });
    expect(response, 409);
    assert.equal(response.body.error.code, "COURSE_ENROLLMENT_CLOSED");
    expect(
        await request(f, path, {
            actor: "trainer",
            method: "PUT",
            body: policyBody({ capacity: null, expectedRevision: 1 })
        })
    );
    expect(
        await request(f, `/courses/${f.course}/enrollments`, {
            method: "POST",
            body: {}
        }),
        201
    );
    expect(
        await request(f, `/courses/${f.course}/enrollments`, {
            actor: "other",
            method: "POST",
            body: {}
        }),
        201
    );
    const lower = await request(f, path, {
        actor: "admin",
        method: "PUT",
        body: policyBody({ expectedRevision: 2 })
    });
    expect(lower, 409);
    assert.equal(lower.body.error.code, "COURSE_CAPACITY_IN_USE");
});
test("approval and invitation admission enforce policy, tenant membership, history and capacity transitions", async () => {
    const f = await fixture(),
        policyPath = `/courses/${f.course}/enrollment-policy`;
    expect(
        await request(f, policyPath, {
            actor: "admin",
            method: "PUT",
            body: policyBody({
                capacity: null,
                enrollmentMode: "approval_required"
            })
        })
    );

    const directJoin = await request(f, `/courses/${f.course}/enrollments`, {
        actor: "learner",
        method: "POST",
        body: {}
    });
    expect(directJoin, 409);
    assert.equal(directJoin.body.error.code, "COURSE_ADMISSION_REQUIRED");

    const submitted = expect(
        await request(f, `/courses/${f.course}/enrollment-requests`, {
            actor: "learner",
            method: "POST",
            body: {}
        }),
        201
    );
    assert.equal(submitted.status, "pending");
    const duplicateRequest = await request(
        f,
        `/courses/${f.course}/enrollment-requests`,
        { actor: "learner", method: "POST", body: {} }
    );
    expect(duplicateRequest, 409);
    assert.equal(duplicateRequest.body.error.code, "RESOURCE_CONFLICT");
    assert.equal(
        await model("CourseEnrollmentRequest").countDocuments({
            org: f.org,
            course: f.course,
            trainee: f.learner,
            status: "pending"
        }),
        1
    );
    assert.equal(
        await model("NotificationDelivery").countDocuments({
            org: f.org,
            recipient: f.admin,
            title: "Course enrollment request"
        }),
        1
    );
    const pendingForManager = expect(
        await request(f, `/courses/${f.course}/enrollment-requests`, {
            actor: "trainer"
        })
    );
    assert.equal(pendingForManager.length, 1);
    assert.equal(String(pendingForManager[0].trainee._id), String(f.learner));
    const approved = expect(
        await request(
            f,
            `/courses/enrollment-requests/${submitted._id}/decision`,
            { actor: "trainer", method: "PATCH", body: { decision: "approve" } }
        )
    );
    assert.equal(approved.status, "approved");
    assert.equal(
        await model("Enrollment").countDocuments({
            org: f.org,
            course: f.course,
            trainee: f.learner,
            status: "enrolled"
        }),
        1
    );

    const secondRequest = expect(
        await request(f, `/courses/${f.course}/enrollment-requests`, {
            actor: "other",
            method: "POST",
            body: {}
        }),
        201
    );
    expect(
        await request(f, policyPath, {
            actor: "admin",
            method: "PUT",
            body: policyBody({
                capacity: null,
                enrollmentMode: "invitation_only",
                expectedRevision: 1
            })
        })
    );
    const closedRequest = await model("CourseEnrollmentRequest")
        .findById(secondRequest._id)
        .lean();
    assert.equal(closedRequest.status, "cancelled");

    const hiddenCourses = expect(
        await request(f, "/courses", { actor: "third" })
    );
    assert.equal(hiddenCourses.length, 0);
    expect(
        await request(f, `/courses/${f.course}/preview`, { actor: "third" }),
        404
    );
    const invitation = expect(
        await request(f, `/courses/${f.course}/enrollment-invitations`, {
            actor: "admin",
            method: "POST",
            body: { traineeId: String(f.third) }
        }),
        201
    );
    const duplicateInvitation = await request(
        f,
        `/courses/${f.course}/enrollment-invitations`,
        {
            actor: "admin",
            method: "POST",
            body: { traineeId: String(f.third) }
        }
    );
    expect(duplicateInvitation, 409);
    assert.equal(duplicateInvitation.body.error.code, "RESOURCE_CONFLICT");
    assert.equal(
        await model("CourseEnrollmentInvitation").countDocuments({
            org: f.org,
            course: f.course,
            trainee: f.third,
            status: "pending"
        }),
        1
    );
    assert.equal(
        await model("NotificationDelivery").countDocuments({
            org: f.org,
            recipient: f.third,
            title: "Course invitation"
        }),
        1
    );
    const visibleCourse = expect(
        await request(f, "/courses", { actor: "third" })
    );
    assert.equal(visibleCourse.length, 1);
    const preview = expect(
        await request(f, `/courses/${f.course}/preview`, { actor: "third" })
    );
    assert.equal(preview.enrollmentInvitationId, String(invitation._id));
    const bypass = await request(f, `/courses/${f.course}/enrollments`, {
        actor: "third",
        method: "POST",
        body: {}
    });
    expect(bypass, 409);
    assert.equal(bypass.body.error.code, "COURSE_ADMISSION_REQUIRED");
    const accepted = expect(
        await request(
            f,
            `/courses/enrollment-invitations/${invitation._id}/respond`,
            { actor: "third", method: "PATCH", body: { response: "accept" } }
        )
    );
    assert.equal(accepted.status, "accepted");
    assert.equal(
        await model("Enrollment").countDocuments({
            org: f.org,
            course: f.course,
            trainee: f.third,
            status: "enrolled"
        }),
        1
    );

    await model("OrganizationMembership").collection.updateOne(
        { org: f.org, user: f.other, role: "trainee" },
        { $set: { endedAt: new Date() } }
    );
    const endedMemberRequest = await request(
        f,
        `/courses/${f.course}/enrollment-invitations`,
        { actor: "admin", method: "POST", body: { traineeId: String(f.other) } }
    );
    expect(endedMemberRequest, 403);
});
test("course status transitions atomically cancel pending enrollment requests", async () => {
    const f = await fixture();
    expect(
        await request(f, `/courses/${f.course}/enrollment-policy`, {
            actor: "admin",
            method: "PUT",
            body: policyBody({
                capacity: null,
                enrollmentMode: "approval_required"
            })
        })
    );
    const pendingRequest = expect(
        await request(f, `/courses/${f.course}/enrollment-requests`, {
            actor: "learner",
            method: "POST",
            body: {}
        }),
        201
    );
    expect(
        await request(f, `/courses/${f.course}/status`, {
            actor: "trainer",
            method: "PATCH",
            body: { status: "ongoing" }
        })
    );
    assert.equal(
        (
            await model("CourseEnrollmentRequest")
                .findById(pendingRequest._id)
                .lean()
        ).status,
        "cancelled"
    );
});
test("course status transitions atomically cancel pending invitations", async () => {
    const f = await fixture();
    expect(
        await request(f, `/courses/${f.course}/enrollment-policy`, {
            actor: "admin",
            method: "PUT",
            body: policyBody({
                capacity: null,
                enrollmentMode: "invitation_only"
            })
        })
    );
    const pendingInvitation = expect(
        await request(f, `/courses/${f.course}/enrollment-invitations`, {
            actor: "admin",
            method: "POST",
            body: { traineeId: String(f.learner) }
        }),
        201
    );
    expect(
        await request(f, `/courses/${f.course}/status`, {
            actor: "trainer",
            method: "PATCH",
            body: { status: "ongoing" }
        })
    );
    assert.equal(
        (
            await model("CourseEnrollmentInvitation")
                .findById(pendingInvitation._id)
                .lean()
        ).status,
        "cancelled"
    );
});
test("enrollment rechecks a stale target identity before an admin grants access", async () => {
    const f = await fixture();
    await model("User").collection.updateOne(
        { _id: f.other },
        { $set: { platformRole: "platform_admin" } }
    );
    const response = await request(f, `/courses/${f.course}/enrollments`, {
        actor: "admin",
        method: "POST",
        body: { traineeId: String(f.other) }
    });
    expect(response, 409);
    assert.equal(response.body.error.code, "TENANT_IDENTITY_CONFLICT");
    assert.equal(
        await model("Enrollment").countDocuments({ course: f.course }),
        0
    );
});
test("real authoring, verified registration, assessment, publication and enrollment form one private learning flow", async (t) => {
    const f = await fixture();
    const course = expect(
            await request(f, "/courses", {
                actor: "admin",
                method: "POST",
                body: creationBody(f)
            }),
            201
        ),
        path = `/courses/${course._id}`;
    const file = {
        originalName: "lesson.pdf",
        mimeType: "application/pdf",
        size: 1024
    };
    const intent = expect(
        await request(f, `${path}/materials/upload/initiate`, {
            actor: "trainer",
            method: "POST",
            body: file
        })
    );
    const upload = intent.upload;
    let providerFailed = true;
    t.mock.method(cloudinary.api, "resource", async () => {
        if (providerFailed) throw new Error("Test provider unavailable");
        return {
            public_id: upload.publicId,
            resource_type: "raw",
            type: "authenticated",
            asset_folder: `ascendra/course-materials/${f.org}/${course._id}`,
            bytes: 1024,
            asset_id: "course-verified-test-asset",
            format: "pdf"
        };
    });
    const payload = {
        ...file,
        publicId: upload.publicId,
        resourceType: "raw",
        materialType: "pdf",
        title: "Learning resource",
        description: "Private PDF",
        displayOrder: 0
    };
    expect(
        await request(f, `${path}/materials/upload/confirm`, {
            actor: "trainer",
            method: "POST",
            body: payload
        }),
        502
    );
    assert.equal(
        await model("CourseMaterial").countDocuments({ course: course._id }),
        0
    );
    providerFailed = false;
    const material = expect(
        await request(f, `${path}/materials/upload/confirm`, {
            actor: "trainer",
            method: "POST",
            body: payload
        }),
        201
    );
    const replay = expect(
        await request(f, `${path}/materials/upload/confirm`, {
            actor: "trainer",
            method: "POST",
            body: payload
        }),
        201
    );
    assert.equal(replay._id, material._id);
    assert.equal(
        await model("CourseMaterial").countDocuments({ course: course._id }),
        1
    );
    expect(
        await request(f, `${path}/materials/upload/confirm`, {
            actor: "admin",
            method: "POST",
            body: payload
        }),
        400
    );
    const assessment = expect(
        await request(f, `${path}/assessments`, {
            actor: "trainer",
            method: "POST",
            body: {
                title: "Final knowledge check",
                durationMinutes: 10,
                questions: [
                    {
                        questionId: "q1",
                        questionText: "What is the correct process?",
                        options: [
                            { optionId: "a", text: "Verified process" },
                            { optionId: "b", text: "Unverified process" }
                        ],
                        correctOptionId: "a",
                        marks: 1
                    }
                ]
            }
        }),
        201
    );
    expect(
        await request(f, `/assessments/${assessment._id}/publish`, {
            actor: "trainer",
            method: "PATCH",
            body: {}
        })
    );
    const content = {
        sections: [
            {
                id: "section",
                title: "Foundations",
                modules: [
                    {
                        id: "module",
                        title: "Practice",
                        lessons: [
                            {
                                id: "lesson",
                                title: "Read the guide",
                                required: true,
                                materials: [material._id]
                            }
                        ]
                    }
                ]
            }
        ],
        requiredAssessments: [assessment._id]
    };
    const invalid = structuredClone(content);
    invalid.sections[0].modules[0].lessons[0].materials = [String(oid())];
    expect(
        await request(f, `${path}/curriculum`, {
            actor: "trainer",
            method: "PUT",
            body: { expectedRevision: 0, content: invalid }
        }),
        422
    );
    expect(
        await request(f, `${path}/status`, {
            actor: "admin",
            method: "PATCH",
            body: { status: "published" }
        }),
        409
    );
    const draft = expect(
        await request(f, `${path}/curriculum`, {
            actor: "trainer",
            method: "PUT",
            body: { expectedRevision: 0, content }
        })
    );
    expect(
        await request(f, `${path}/curriculum/publish`, {
            actor: "trainer",
            method: "POST",
            body: { expectedRevision: draft.revision }
        })
    );
    expect(
        await request(f, `${path}/status`, {
            actor: "admin",
            method: "PATCH",
            body: { status: "published" }
        })
    );
    const preview = expect(await request(f, `${path}/preview`));
    assert.equal(
        preview.sections[0].modules[0].lessons[0].title,
        "Read the guide"
    );
    assert.equal(JSON.stringify(preview).includes(material._id), false);
    assert.equal(JSON.stringify(preview).includes("correctOptionId"), false);
    expect(await request(f, `${path}/materials/${material._id}/access`), 403);
    expect(await request(f, `${path}/curriculum`), 403);
    expect(
        await request(f, `${path}/enrollments`, { method: "POST", body: {} }),
        201
    );
    assert.equal(expect(await request(f, `${path}/curriculum`)).version, 1);
    const access = expect(
        await request(f, `${path}/materials/${material._id}/access`)
    );
    assert.ok(access.access.url);
    const home = expect(await request(f, "/learning-home"));
    assert.equal(home.items[0].course.title, course.title);
});
