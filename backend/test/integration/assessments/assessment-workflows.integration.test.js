import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/assessment_workflows_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
const { default: mongoose } = await import("mongoose");
const { default: app } = await import("../../../src/app.js");
const { generateAccessToken } =
    await import("../../../src/modules/auth/auth.utils.js");
const { startTestDatabase, clearTestDatabase, stopTestDatabase } =
    await import("../../helpers/database.js");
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
            "trainer",
            "foreignTrainer",
            "admin",
            "learner",
            "other",
            "platform",
            "course",
            "otherCourse"
        ].map((key) => [key, oid()])
    );
    const actors = [
        "trainer",
        "foreignTrainer",
        "admin",
        "learner",
        "other",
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
                        : key === "trainer" || key === "foreignTrainer"
                          ? "trainer"
                          : "trainee",
                status: "approved"
            }))
    );
    await model("Course").collection.insertMany(
        [f.course, f.otherCourse].map((_id) => ({
            _id,
            org: f.org,
            trainer: f.trainer,
            trainerAssignment: oid(),
            title: "Phase five course",
            status: "published",
            curriculumEnabled: false
        }))
    );
    await model("Enrollment").collection.insertMany(
        [f.learner, f.other].map((trainee) => ({
            org: f.org,
            course: f.course,
            trainee,
            status: "enrolled",
            enrolledAt: new Date()
        }))
    );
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
async function api(
    f,
    path,
    { actor = "trainer", org = f.org, method = "GET", body } = {}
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
const question = (overrides = {}) => ({
    questionId: "q1",
    questionText: "Choose the safe action",
    options: [
        { optionId: "a", text: "Verify first" },
        { optionId: "b", text: "Skip verification" }
    ],
    correctOptionId: "a",
    marks: 2,
    explanation: "Secret explanation: option A is correct.",
    ...overrides
});
async function quiz(f, overrides = {}) {
    const item = expect(
        await api(f, `/courses/${f.course}/assessments`, {
            method: "POST",
            body: {
                title: "Subject knowledge check",
                kind: "subject",
                subject: "Safety",
                description: "Read each question carefully.",
                durationMinutes: 10,
                maxAttempts: 2,
                passingPercentage: 60,
                questions: [question()],
                ...overrides
            }
        }),
        201
    );
    return expect(
        await api(f, `/assessments/${item._id}/publish`, {
            method: "PATCH",
            body: {}
        })
    );
}
const surveyBody = (f) => ({
    title: "Trainer learning needs",
    description: "Tell your trainer what would help.",
    questions: [
        {
            id: "needs",
            prompt: "What would help you learn?",
            type: "text",
            required: true,
            options: []
        },
        {
            id: "confidence",
            prompt: "Rate your confidence",
            type: "rating",
            required: true,
            options: []
        },
        {
            id: "format",
            prompt: "Choose a learning format",
            type: "single_choice",
            required: false,
            options: ["Practice", "Reading"]
        }
    ],
    assignedTrainees: [String(f.learner)],
    opensAt: null,
    closesAt: null
});
async function survey(f, { publish = true, body = surveyBody(f) } = {}) {
    const base = `/courses/${f.course}/questionnaires`,
        draft = expect(await api(f, base, { method: "POST", body }), 201);
    return publish
        ? expect(
              await api(f, `${base}/${draft.id}/publish`, {
                  method: "POST",
                  body: { expectedRevision: draft.revision }
              })
          )
        : draft;
}
const validAnswers = [
    { questionId: "needs", value: "More practical exercises" },
    { questionId: "confidence", value: 4 },
    { questionId: "format", value: "Practice" }
];

test("question bank edit/search/CAS preserve independent quiz and attempt snapshots", async () => {
    const f = await fixture(),
        bank = `/courses/${f.course}/question-bank`;
    const item = expect(
        await api(f, bank, {
            method: "POST",
            body: {
                question: question(),
                subject: "Safety",
                topic: "Literal .* topic",
                difficulty: "medium"
            }
        }),
        201
    );
    const assessment = await quiz(f, { questions: [item.question] });
    const attempt = expect(
        await api(f, `/assessments/${assessment._id}/attempts`, {
            actor: "learner",
            method: "POST",
            body: {}
        }),
        201
    );
    const payload = {
        question: question({
            questionText: "Edited bank wording",
            correctOptionId: "b"
        }),
        subject: "Safety",
        topic: "New topic",
        difficulty: "hard",
        expectedRevision: 0
    };
    const updated = expect(
        await api(f, `${bank}/${item._id}`, { method: "PUT", body: payload })
    );
    assert.equal(updated.revision, 1);
    expect(
        await api(f, `${bank}/${item._id}`, { method: "PUT", body: payload }),
        409
    );
    const saved = await model("AssessmentAttempt")
        .findById(attempt._id)
        .select(
            "+assessmentSnapshot +assessmentSnapshot.questions.correctOptionId"
        )
        .lean();
    assert.equal(saved.assessmentSnapshot.questions[0].correctOptionId, "a");
    assert.equal(
        saved.assessmentSnapshot.questions[0].questionText,
        "Choose the safe action"
    );
    assert.equal(
        expect(
            await api(f, `${bank}?search=Edited&subject=Safety&difficulty=hard`)
        ).length,
        1
    );
    assert.equal(expect(await api(f, `${bank}?search=.*`)).length, 0);
    for (const actor of ["learner", "platform", "foreignTrainer"])
        expect(await api(f, bank, { actor }), 403);
    expect(
        await api(f, `${bank}/${item._id}/archive`, {
            method: "POST",
            body: {}
        })
    );
    expect(
        await api(f, `${bank}/${item._id}`, {
            method: "PUT",
            body: { ...payload, expectedRevision: 1 }
        }),
        409
    );
});
test("learner assessment lists, details and attempts never expose keys or explanations", async () => {
    const f = await fixture(),
        item = await quiz(f);
    for (const path of [
        `/courses/${f.course}/assessments`,
        `/assessments/${item._id}`
    ]) {
        const data = expect(await api(f, path, { actor: "learner" }));
        assert.equal(JSON.stringify(data).includes("correctOptionId"), false);
        assert.equal(
            JSON.stringify(data).includes("Secret explanation"),
            false
        );
    }
    const attempt = expect(
        await api(f, `/assessments/${item._id}/attempts`, {
            actor: "learner",
            method: "POST",
            body: {}
        }),
        201
    );
    assert.equal(JSON.stringify(attempt).includes("correctOptionId"), false);
    assert.equal(JSON.stringify(attempt).includes("explanation"), false);
    expect(
        await api(f, `/assessment-attempts/${attempt._id}`, { actor: "other" }),
        404
    );
    expect(
        await api(f, `/assessment-attempts/${attempt._id}`, {
            actor: "foreignTrainer"
        }),
        403
    );
    expect(
        await api(f, `/assessment-attempts/${attempt._id}`, { org: f.orgB }),
        403
    );
});
test("saved answers resume their original attempt after a new quiz version is published", async () => {
    const f = await fixture(),
        item = await quiz(f);
    const start = `/assessments/${item._id}/attempts`,
        attempt = expect(
            await api(f, start, { actor: "learner", method: "POST", body: {} }),
            201
        );
    const saved = expect(
        await api(f, `/assessment-attempts/${attempt._id}/answers`, {
            actor: "learner",
            method: "PATCH",
            body: {
                expectedRevision: 0,
                answers: [{ questionId: "q1", selectedOptionId: "a" }]
            }
        })
    );
    assert.equal(saved.answerRevision, 1);
    const next = expect(
        await api(f, `/assessments/${item._id}/versions`, {
            method: "POST",
            body: {}
        }),
        201
    );
    expect(
        await api(f, `/assessments/${next._id}`, {
            method: "PATCH",
            body: {
                questions: [question({ correctOptionId: "b" })],
                expectedRevision: next.__v
            }
        })
    );
    expect(
        await api(f, `/assessments/${next._id}/publish`, {
            method: "PATCH",
            body: {}
        })
    );
    const resumed = expect(
        await api(f, start, { actor: "learner", method: "POST", body: {} }),
        201
    );
    assert.equal(resumed._id, attempt._id);
    assert.equal(resumed.answers[0].selectedOptionId, "a");
    assert.equal(resumed.assessmentVersion, 1);
    const result = expect(
        await api(f, `/assessment-attempts/${attempt._id}/submit`, {
            actor: "learner",
            method: "POST",
            body: { score: 999 }
        })
    );
    assert.equal(result.score, 2);
    assert.equal(result.percentage, 100);
});
test("stale-tab answer saves, repeated submission and post-submit changes cannot overwrite results", async () => {
    const f = await fixture(),
        item = await quiz(f),
        attempt = expect(
            await api(f, `/assessments/${item._id}/attempts`, {
                actor: "learner",
                method: "POST",
                body: {}
            }),
            201
        ),
        path = `/assessment-attempts/${attempt._id}`;
    const saves = await Promise.all(
        ["a", "b"].map((selectedOptionId) =>
            api(f, `${path}/answers`, {
                actor: "learner",
                method: "PATCH",
                body: {
                    expectedRevision: 0,
                    answers: [{ questionId: "q1", selectedOptionId }]
                }
            })
        )
    );
    assert.deepEqual(saves.map((r) => r.status).sort(), [200, 409]);
    assert.equal(
        saves.find((r) => r.status === 409).body.error.code,
        "ASSESSMENT_ANSWERS_CONFLICT"
    );
    const submissions = await Promise.all(
        [1, 2].map(() =>
            api(f, `${path}/submit`, {
                actor: "learner",
                method: "POST",
                body: {}
            })
        )
    );
    assert.deepEqual(submissions.map((r) => r.status).sort(), [200, 409]);
    expect(
        await api(f, `${path}/answers`, {
            actor: "learner",
            method: "PATCH",
            body: {
                expectedRevision: 1,
                answers: [{ questionId: "q1", selectedOptionId: "a" }]
            }
        }),
        409
    );
    assert.equal(
        (await model("AssessmentAttempt").findById(attempt._id).lean()).status,
        "evaluated"
    );
});
test("interrupted submitted evaluation is repairable without reopening answers", async () => {
    const f = await fixture(),
        item = await quiz(f),
        attempt = expect(
            await api(f, `/assessments/${item._id}/attempts`, {
                actor: "learner",
                method: "POST",
                body: {}
            }),
            201
        );
    await model("AssessmentAttempt").collection.updateOne(
        { _id: new mongoose.Types.ObjectId(attempt._id) },
        {
            $set: {
                status: "submitted",
                answers: [{ questionId: "q1", selectedOptionId: "a" }],
                submittedAt: new Date()
            }
        }
    );
    const repaired = expect(
        await api(f, `/assessment-attempts/${attempt._id}`, {
            actor: "learner"
        })
    );
    assert.equal(repaired.status, "evaluated");
    assert.equal(repaired.score, 2);
    assert.equal(JSON.stringify(repaired).includes("correctOptionId"), false);
});
test("availability/deadline boundaries and expired attempts remain server enforced", async () => {
    const f = await fixture(),
        future = await quiz(f, {
            opensAt: new Date(Date.now() + 60000).toISOString()
        });
    expect(
        await api(f, `/assessments/${future._id}/attempts`, {
            actor: "learner",
            method: "POST",
            body: {}
        }),
        409
    );
    const item = await quiz(f, {
            maxAttempts: 1,
            closesAt: new Date(Date.now() + 30000).toISOString()
        }),
        attempt = expect(
            await api(f, `/assessments/${item._id}/attempts`, {
                actor: "learner",
                method: "POST",
                body: {}
            }),
            201
        );
    assert.ok(new Date(attempt.expiresAt) <= new Date(item.closesAt));
    await model("AssessmentAttempt").collection.updateOne(
        { _id: new mongoose.Types.ObjectId(attempt._id) },
        { $set: { expiresAt: new Date() } }
    );
    expect(
        await api(f, `/assessment-attempts/${attempt._id}/answers`, {
            actor: "learner",
            method: "PATCH",
            body: { answers: [{ questionId: "q1", selectedOptionId: "a" }] }
        }),
        409
    );
    assert.equal(
        expect(
            await api(f, `/assessment-attempts/${attempt._id}`, {
                actor: "learner"
            })
        ).status,
        "expired"
    );
    expect(
        await api(f, `/assessments/${item._id}/attempts`, {
            actor: "learner",
            method: "POST",
            body: {}
        }),
        409
    );
});
test("questionnaire assignments, private drafts, submitted reporting and immutable content form a real workflow", async () => {
    const f = await fixture(),
        draft = await survey(f, { publish: false }),
        base = `/courses/${f.course}/questionnaires`,
        path = `${base}/${draft.id}`;
    assert.equal(expect(await api(f, base, { actor: "learner" })).length, 0);
    expect(await api(f, path, { actor: "learner" }), 404);
    const item = expect(
        await api(f, `${path}/publish`, {
            method: "POST",
            body: { expectedRevision: 0 }
        })
    );
    assert.equal(item.status, "published");
    const learner = expect(await api(f, path, { actor: "learner" }));
    assert.equal(learner.assignedTrainees, undefined);
    assert.equal(learner.assignedCount, undefined);
    assert.equal(JSON.stringify(learner).includes("correctOptionId"), false);
    expect(await api(f, path, { actor: "other" }), 404);
    expect(await api(f, path, { actor: "foreignTrainer" }), 403);
    expect(await api(f, path, { actor: "platform" }), 403);
    const notifications = await model("NotificationDelivery")
        .find({ eventKey: `questionnaire:${item.id}:published` })
        .lean();
    assert.equal(notifications.length, 1);
    assert.equal(String(notifications[0].recipient), String(f.learner));
    const saved = expect(
        await api(f, `${path}/my-response`, {
            actor: "learner",
            method: "PUT",
            body: {
                expectedRevision: 0,
                answers: [
                    { questionId: "needs", value: "Private unfinished draft" }
                ]
            }
        })
    );
    assert.equal(saved.revision, 1);
    const reportBefore = await api(f, `${path}/responses`);
    assert.deepEqual(expect(reportBefore), []);
    assert.equal(reportBefore.body.meta.summary.submitted, 0);
    assert.equal(
        JSON.stringify(reportBefore).includes("Private unfinished draft"),
        false
    );
    expect(
        await api(f, `${path}/my-response/submit`, {
            actor: "learner",
            method: "POST",
            body: {
                expectedRevision: 1,
                answers: [{ questionId: "needs", value: "Missing rating" }]
            }
        }),
        422
    );
    expect(
        await api(f, `${path}/my-response/submit`, {
            actor: "learner",
            method: "POST",
            body: { expectedRevision: 1, answers: validAnswers }
        })
    );
    const report = await api(f, `${path}/responses`);
    assert.equal(expect(report)[0].answers[0].value, validAnswers[0].value);
    assert.equal(report.body.meta.summary.pending, 0);
    expect(await api(f, `${path}/responses`, { actor: "learner" }), 403);
    expect(
        await api(f, path, {
            method: "PUT",
            body: {
                ...surveyBody(f),
                expectedRevision: item.revision,
                title: "Changed after publication"
            }
        }),
        409
    );
    expect(
        await api(f, `${path}/my-response/submit`, {
            actor: "learner",
            method: "POST",
            body: { expectedRevision: 2, answers: validAnswers }
        }),
        409
    );
    assert.equal(
        await model("QuestionnaireResponse").countDocuments({
            questionnaire: item.id
        }),
        1
    );
});
test("questionnaire stale writes, invalid assignees/answers and cross-course references are rejected", async () => {
    const f = await fixture(),
        draft = await survey(f, { publish: false }),
        path = `/courses/${f.course}/questionnaires/${draft.id}`;
    expect(
        await api(f, path, {
            method: "PUT",
            body: {
                ...surveyBody(f),
                title: "Latest draft",
                expectedRevision: 0
            }
        })
    );
    expect(
        await api(f, path, {
            method: "PUT",
            body: { ...surveyBody(f), expectedRevision: 0 }
        }),
        409
    );
    expect(
        await api(f, `/courses/${f.otherCourse}/questionnaires/${draft.id}`),
        404
    );
    const invalid = await survey(f, {
        publish: false,
        body: { ...surveyBody(f), assignedTrainees: [String(f.foreignTrainer)] }
    });
    expect(
        await api(
            f,
            `/courses/${f.course}/questionnaires/${invalid.id}/publish`,
            { method: "POST", body: { expectedRevision: 0 } }
        ),
        422
    );
    const item = await survey(f),
        response = `/courses/${f.course}/questionnaires/${item.id}/my-response`;
    for (const answers of [
        [{ questionId: "unknown", value: "No" }],
        [{ questionId: "confidence", value: "five" }],
        [{ questionId: "format", value: "Invalid choice" }]
    ])
        expect(
            await api(f, response, {
                actor: "learner",
                method: "PUT",
                body: { expectedRevision: 0, answers }
            }),
            422
        );
    const races = await Promise.all(
        [1, 2].map(() =>
            api(f, `${response}/submit`, {
                actor: "learner",
                method: "POST",
                body: { expectedRevision: 0, answers: validAnswers }
            })
        )
    );
    assert.deepEqual(races.map((r) => r.status).sort(), [200, 409]);
});
test("questionnaire deadline/archive deny new writes while retaining submitted history", async () => {
    const f = await fixture(),
        item = await survey(f),
        path = `/courses/${f.course}/questionnaires/${item.id}`;
    await model("Questionnaire").collection.updateOne(
        { _id: new mongoose.Types.ObjectId(item.id) },
        { $set: { closesAt: new Date() } }
    );
    expect(
        await api(f, `${path}/my-response/submit`, {
            actor: "learner",
            method: "POST",
            body: { expectedRevision: 0, answers: validAnswers }
        }),
        409
    );
    await model("Questionnaire").collection.updateOne(
        { _id: new mongoose.Types.ObjectId(item.id) },
        { $set: { closesAt: null } }
    );
    expect(
        await api(f, `${path}/my-response/submit`, {
            actor: "learner",
            method: "POST",
            body: { expectedRevision: 0, answers: validAnswers }
        })
    );
    expect(
        await api(f, `${path}/archive`, {
            method: "POST",
            body: { expectedRevision: item.revision }
        })
    );
    assert.equal(
        expect(await api(f, `${path}/my-response`, { actor: "learner" }))
            .status,
        "submitted"
    );
    assert.equal(expect(await api(f, `${path}/responses`)).length, 1);
});
