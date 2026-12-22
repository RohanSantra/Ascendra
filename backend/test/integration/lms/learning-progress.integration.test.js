import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/learning_progress_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
const { default: mongoose } = await import("mongoose");
const { default: app } = await import("../../../src/app.js");
const { startTestDatabase, clearTestDatabase, stopTestDatabase } =
    await import("../../helpers/database.js");
const { generateAccessToken } =
    await import("../../../src/modules/auth/auth.utils.js");
const model = (name) => mongoose.model(name),
    oid = () => new mongoose.Types.ObjectId();

test("published preview, real enrollment and private study form one authorized flow", async () => {
    const f = await fixture();
    expect(await request(f, `/courses/${f.discovery}/preview`));
    expect(await request(f, `/courses/${f.discovery}/curriculum`), 403);
    expect(
        await request(f, `/courses/${f.discovery}/enrollments`, {
            method: "POST",
            body: {}
        }),
        201
    );
    assert.equal(
        expect(await request(f, `/courses/${f.discovery}/preview`))
            .enrollmentStatus,
        "enrolled"
    );
    assert.equal(
        expect(await request(f, `/courses/${f.discovery}/curriculum`)).version,
        1
    );
    expect(
        await request(f, `/courses/${f.discovery}/enrollments`, {
            method: "POST",
            body: {}
        }),
        409
    );
    assert.equal(
        (
            await model("Enrollment")
                .findOne({
                    org: f.org,
                    course: f.discovery,
                    trainee: f.learner
                })
                .lean()
        ).curriculumVersion,
        1
    );
});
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
async function request(
    f,
    path,
    { actor = "learner", org = f.org, method = "GET", body } = {}
) {
    const response = await fetch(origin + path, {
        method,
        headers: {
            ...(f.tokens[actor] && {
                Authorization: `Bearer ${f.tokens[actor]}`
            }),
            ...(org && { "X-Organization-Id": String(org) }),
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

test("learning-home pagination stays bounded with a constant database query count", async () => {
    const f = await fixture();
    const extra = Array.from({ length: 13 }, (_, index) => ({
        _id: oid(),
        org: f.org,
        title: `Additional course ${index}`,
        trainer: f.trainer,
        trainerAssignment: oid(),
        status: "published",
        curriculumEnabled: false
    }));
    await model("Course").collection.insertMany(extra);
    await model("Enrollment").collection.insertMany(
        extra.map((course, index) => ({
            org: f.org,
            course: course._id,
            trainee: f.learner,
            enrolledAt: new Date(),
            status: index < 3 ? "completed" : "enrolled"
        }))
    );
    const previous = mongoose.get("debug");
    const count = async (limit) => {
        let queries = 0;
        mongoose.set("debug", () => {
            queries += 1;
        });
        const data = expect(await request(f, `/learning-home?limit=${limit}`));
        return { data, queries };
    };
    try {
        const small = await count(1),
            large = await count(12);
        assert.equal(large.data.items.length, 12);
        assert.equal(large.data.pagination.total, 14);
        assert.equal(large.data.summary.completed, 3);
        assert.equal(large.queries, small.queries);
        assert.ok(large.queries < 20);
    } finally {
        mongoose.set("debug", previous);
    }
});
async function fixture() {
    const f = Object.fromEntries(
        [
            "org",
            "orgB",
            "learner",
            "other",
            "trainer",
            "admin",
            "platform",
            "course",
            "discovery",
            "video",
            "reading",
            "newReading",
            "enrollment",
            "assessment"
        ].map((key) => [key, oid()])
    );
    await model("User").collection.insertMany(
        ["learner", "other", "trainer", "admin", "platform"].map((key) => ({
            _id: f[key],
            firstName: key,
            lastName: "Test",
            email: `${key}@example.test`,
            status: "active",
            platformRole: key === "platform" ? "platform_admin" : "user",
            platformPermissions: []
        }))
    );
    await model("Organization").collection.insertMany([
        {
            _id: f.org,
            name: "Learning A",
            slug: "learning-a",
            status: "active",
            createdBy: f.admin
        },
        {
            _id: f.orgB,
            name: "Learning B",
            slug: "learning-b",
            status: "active",
            createdBy: f.admin
        }
    ]);
    await model("OrganizationMembership").collection.insertMany(
        [
            [f.learner, "trainee", f.org],
            [f.other, "trainee", f.org],
            [f.trainer, "trainer", f.org],
            [f.admin, "admin", f.org]
        ].map(([user, role, org]) => ({ org, user, role, status: "approved" }))
    );
    await model("Course").collection.insertMany([
        {
            _id: f.course,
            org: f.org,
            title: "Pinned historical course",
            trainer: f.trainer,
            trainerAssignment: oid(),
            status: "published",
            curriculumEnabled: true,
            objectives: ["Learning objective"]
        },
        {
            _id: f.discovery,
            org: f.org,
            title: "Available training",
            trainer: f.trainer,
            trainerAssignment: oid(),
            status: "published",
            curriculumEnabled: true
        }
    ]);
    await model("Enrollment").collection.insertOne({
        _id: f.enrollment,
        org: f.org,
        course: f.course,
        trainee: f.learner,
        status: "enrolled",
        enrolledAt: new Date("2026-10-01"),
        curriculumVersion: 1
    });
    const sections = (version) => [
        {
            id: "section",
            title: `Subject ${version}`,
            modules: [
                {
                    id: "unit",
                    title: "Module",
                    lessons:
                        version === 1
                            ? [
                                  {
                                      id: "video-lesson",
                                      title: "Video lesson",
                                      required: true,
                                      materials: [f.video]
                                  },
                                  {
                                      id: "reading-lesson",
                                      title: "Historical reading",
                                      required: true,
                                      materials: [f.reading]
                                  }
                              ]
                            : [
                                  {
                                      id: "new-lesson",
                                      title: "Latest published lesson",
                                      required: true,
                                      materials: [f.newReading]
                                  }
                              ]
                }
            ]
        }
    ];
    await model("CourseCurriculum").collection.insertMany([
        {
            org: f.org,
            course: f.course,
            revision: 3,
            publishedVersion: 2,
            sections: sections(2),
            requiredAssessments: [f.assessment],
            updatedBy: f.trainer
        },
        {
            org: f.org,
            course: f.discovery,
            revision: 2,
            publishedVersion: 1,
            sections: sections(2),
            requiredAssessments: []
        }
    ]);
    await model("CurriculumSnapshot").collection.insertMany([
        {
            org: f.org,
            course: f.course,
            version: 1,
            sections: sections(1),
            requiredAssessments: [f.assessment],
            publishedBy: f.trainer
        },
        {
            org: f.org,
            course: f.course,
            version: 2,
            sections: sections(2),
            requiredAssessments: [],
            publishedBy: f.trainer
        },
        {
            org: f.org,
            course: f.discovery,
            version: 1,
            sections: sections(2),
            requiredAssessments: [],
            publishedBy: f.trainer
        }
    ]);
    await model("CourseMaterial").collection.insertMany(
        [
            [f.video, "video"],
            [f.reading, "pdf"],
            [f.newReading, "pdf"]
        ].map(([_id, materialType]) => ({
            _id,
            org: f.org,
            course: f.course,
            title: "Protected resource",
            materialType,
            status: "active",
            file: {
                durationSeconds: materialType === "video" ? 100 : undefined,
                publicId: "private-asset",
                deliveryType: "authenticated"
            }
        }))
    );
    await model("LearningProgress").collection.insertMany([
        {
            org: f.org,
            course: f.course,
            enrollment: f.enrollment,
            trainee: f.learner,
            material: f.video,
            status: "completed",
            playbackVerified: false,
            positionSeconds: 0,
            watchedSeconds: 0,
            playbackRevision: 0,
            lastPlaybackAt: new Date(Date.now() - 10000),
            lastAccessedAt: new Date("2026-10-10")
        },
        {
            org: f.org,
            course: f.course,
            enrollment: f.enrollment,
            trainee: f.learner,
            material: f.reading,
            status: "completed",
            lastAccessedAt: new Date("2026-10-12")
        },
        {
            org: f.org,
            course: f.course,
            enrollment: oid(),
            trainee: f.other,
            material: f.newReading,
            status: "completed",
            lastAccessedAt: new Date("2030-01-01")
        }
    ]);
    f.tokens = {};
    for (const key of ["learner", "other", "trainer", "admin", "platform"]) {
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
test("learning home uses pinned rules, verified video progress and the learner's own recent resource", async () => {
    const f = await fixture(),
        data = expect(await request(f, "/learning-home"));
    assert.equal(data.items.length, 1);
    assert.equal(data.summary.total, 1);
    assert.equal(data.items[0].curriculumVersion, 1);
    assert.equal(data.items[0].completionPercentage, 50);
    assert.equal(data.items[0].totalLessons, 2);
    assert.equal(data.items[0].lastStudiedAt, "2026-10-12T00:00:00.000Z");
    assert.ok(data.items[0].resumePath.includes("lesson=reading-lesson"));
    assert.ok(data.items[0].resumePath.includes(String(f.reading)));
    assert.equal(data.discoverable.length, 1);
    assert.ok(!JSON.stringify(data).includes("private-asset"));
    assert.equal(JSON.stringify(data).includes("passingPercentage"), false);
    const completion = expect(
        await request(f, `/courses/${f.course}/completion`)
    );
    assert.equal(
        completion.completionPercentage,
        data.items[0].completionPercentage
    );
    assert.deepEqual(completion.resume, {
        lessonId: "reading-lesson",
        materialId: String(f.reading)
    });
    const materialSummary = expect(
        await request(f, `/courses/${f.course}/learning-progress/summary`)
    );
    assert.equal(materialSummary.completedMaterials, 1);
    assert.equal(materialSummary.inProgressMaterials, 1);
});
test("learning home does not pin an unstudied enrollment and reading curriculum pins the published version", async () => {
    const f = await fixture();
    await model("Enrollment").collection.updateOne(
        { _id: f.enrollment },
        { $set: { curriculumVersion: null } }
    );
    const home = expect(await request(f, "/learning-home"));
    assert.equal(home.items[0].curriculumVersion, 2);
    assert.equal(
        (await model("Enrollment").findById(f.enrollment).lean())
            .curriculumVersion,
        null
    );
    const curriculum = expect(
        await request(f, `/courses/${f.course}/curriculum`)
    );
    assert.equal(curriculum.version, 2);
    assert.equal(
        (await model("Enrollment").findById(f.enrollment).lean())
            .curriculumVersion,
        2
    );
});
test("home excludes withdrawn enrollments and inaccessible courses, and supports bounded completion filters", async () => {
    const f = await fixture();
    expect(await request(f, "/learning-home?limit=13"), 422);
    expect(await request(f, "/learning-home?traineeId=" + f.other), 422);
    const completed = expect(await request(f, "/learning-home?view=completed"));
    assert.equal(completed.items.length, 0);
    assert.equal(completed.summary.total, 1);
    await model("Enrollment").collection.updateOne(
        { _id: f.enrollment },
        { $set: { status: "withdrawn" } }
    );
    assert.equal(expect(await request(f, "/learning-home")).summary.total, 0);
    await model("Enrollment").collection.updateOne(
        { _id: f.enrollment },
        { $set: { status: "enrolled" } }
    );
    await model("Course").collection.updateOne(
        { _id: f.course },
        { $set: { status: "draft" } }
    );
    assert.equal(expect(await request(f, "/learning-home")).items.length, 0);
});
test("learning home requires live learner membership and never crosses organization or actor boundaries", async () => {
    const f = await fixture();
    for (const actor of ["trainer", "admin", "platform"])
        expect(await request(f, "/learning-home", { actor }), 403);
    expect(await request(f, "/learning-home", { actor: "anonymous" }), 401);
    expect(await request(f, "/learning-home", { org: null }), 400);
    assert.equal(
        expect(await request(f, "/learning-home", { actor: "other" })).items
            .length,
        0
    );
    expect(await request(f, "/learning-home", { org: f.orgB }), 403);
    await model("OrganizationMembership").collection.updateOne(
        { user: f.learner, org: f.org },
        { $set: { status: "suspended" } }
    );
    expect(await request(f, "/learning-home"), 403);
});
test("discovery preview exposes published structure without granting private study access or pinning an enrollment", async () => {
    const f = await fixture(),
        preview = expect(await request(f, `/courses/${f.discovery}/preview`));
    assert.equal(
        preview.sections[0].modules[0].lessons[0].title,
        "Latest published lesson"
    );
    assert.equal(preview.enrollmentStatus, null);
    const serialized = JSON.stringify(preview);
    for (const forbidden of [
        String(f.newReading),
        "private-asset",
        "requiredAssessments",
        "correctOptionId",
        "materials"
    ])
        assert.ok(!serialized.includes(forbidden), forbidden);
    expect(await request(f, `/courses/${f.discovery}`), 403);
    expect(await request(f, `/courses/${f.discovery}/curriculum`), 403);
    expect(
        await request(f, `/courses/${f.discovery}/preview`, { org: f.orgB }),
        403
    );
    await model("Course").collection.updateOne(
        { _id: f.discovery },
        { $set: { status: "draft" } }
    );
    expect(await request(f, `/courses/${f.discovery}/preview`), 404);
});
test("published preview ignores a newer unsaved draft and denies platform and trainer entry", async () => {
    const f = await fixture();
    await model("CourseCurriculum").collection.updateOne(
        { course: f.course },
        { $set: { "sections.0.title": "Private unsaved draft" } }
    );
    const preview = expect(await request(f, `/courses/${f.course}/preview`));
    assert.equal(preview.sections[0].title, "Subject 2");
    assert.equal(preview.enrollmentStatus, "enrolled");
    for (const actor of ["platform", "trainer"])
        expect(
            await request(f, `/courses/${f.course}/preview`, { actor }),
            403
        );
});

test("published preview includes exact lesson summaries and deduplicated resource counts without private references", async () => {
    const f = await fixture();
    const publishedAt = new Date("2026-11-25T09:00:00.000Z");
    await model("CurriculumSnapshot").collection.insertOne({
        org: f.org,
        course: f.discovery,
        version: 2,
        publishedAt,
        publishedBy: f.trainer,
        requiredAssessments: [f.assessment],
        sections: [
            {
                id: "internal-section-key",
                title: "Published section",
                modules: [
                    {
                        id: "internal-module-key",
                        title: "Practical module",
                        lessons: [
                            {
                                id: "internal-lesson-key",
                                title: "Core concepts",
                                description: "Learn the published foundations.",
                                required: true,
                                materials: [f.video, f.newReading, f.video]
                            },
                            {
                                id: "optional-lesson-key",
                                title: "Further reading",
                                description: "Explore optional examples.",
                                required: false,
                                materials: [f.newReading]
                            }
                        ]
                    }
                ]
            }
        ]
    });
    await model("CourseCurriculum").collection.updateOne(
        { org: f.org, course: f.discovery },
        {
            $set: {
                publishedVersion: 2,
                sections: [{ title: "PRIVATE UNSAVED OUTLINE", modules: [] }]
            }
        }
    );
    const preview = expect(await request(f, `/courses/${f.discovery}/preview`));
    assert.equal(preview.curriculumVersion, 2);
    assert.equal(preview.curriculumPublishedAt, publishedAt.toISOString());
    assert.equal(preview.resourceCount, 2);
    assert.equal(preview.requiredAssessmentCount, 1);
    assert.deepEqual(preview.sections[0].modules[0].lessons, [
        {
            title: "Core concepts",
            description: "Learn the published foundations.",
            required: true,
            resourceCount: 2
        },
        {
            title: "Further reading",
            description: "Explore optional examples.",
            required: false,
            resourceCount: 1
        }
    ]);
    const serialized = JSON.stringify(preview);
    for (const forbidden of [
        String(f.video),
        String(f.newReading),
        String(f.assessment),
        "internal-section-key",
        "internal-module-key",
        "internal-lesson-key",
        "PRIVATE UNSAVED OUTLINE",
        "correctOptionId",
        "storageKey"
    ])
        assert.ok(!serialized.includes(forbidden), forbidden);
    assert.equal(
        await model("Enrollment").countDocuments({
            org: f.org,
            course: f.discovery
        }),
        0
    );
    expect(await request(f, `/courses/${f.discovery}/curriculum`), 403);
});
test("real playback saves position, rejects stale revisions and seeking, and resumes the original curriculum", async () => {
    const f = await fixture(),
        path = `/courses/${f.course}/materials/${f.video}/progress`;
    const saved = expect(
        await request(f, path, {
            method: "PATCH",
            body: {
                status: "in_progress",
                positionSeconds: 10,
                playbackRevision: 0
            }
        })
    );
    assert.equal(saved.positionSeconds, 10);
    assert.equal(saved.playbackRevision, 1);
    assert.equal(saved.playbackVerified, false);
    const again = expect(await request(f, path));
    assert.equal(again.positionSeconds, 10);
    expect(
        await request(f, path, {
            method: "PATCH",
            body: {
                status: "in_progress",
                positionSeconds: 20,
                playbackRevision: 0
            }
        }),
        409
    );
    expect(
        await request(f, path, {
            method: "PATCH",
            body: {
                status: "completed",
                positionSeconds: 100,
                playbackRevision: 1
            }
        }),
        409
    );
    const resume = expect(await request(f, `/courses/${f.course}/completion`));
    assert.equal(resume.resume.lessonId, "video-lesson");
    assert.equal(resume.curriculumVersion, 1);
    assert.equal(resume.eligible, false);
    const home = expect(await request(f, "/learning-home"));
    assert.equal(home.items[0].completionPercentage, 50);
    assert.ok(home.items[0].resumePath.includes("video-lesson"));
});
test("non-video completion is server-persisted and cannot impersonate another learner", async () => {
    const f = await fixture();
    await model("LearningProgress").collection.deleteOne({
        material: f.reading,
        trainee: f.learner
    });
    const path = `/courses/${f.course}/materials/${f.reading}/progress`;
    const completed = expect(
        await request(f, path, {
            method: "PATCH",
            body: { status: "completed" }
        })
    );
    assert.equal(completed.status, "completed");
    expect(
        await request(f, path, {
            method: "PATCH",
            body: { status: "completed", traineeId: String(f.other) }
        }),
        422
    );
    expect(
        await request(f, path, {
            method: "PATCH",
            actor: "trainer",
            body: { status: "completed" }
        }),
        403
    );
    assert.equal(
        expect(await request(f, "/learning-home")).items[0]
            .completionPercentage,
        50
    );
});
