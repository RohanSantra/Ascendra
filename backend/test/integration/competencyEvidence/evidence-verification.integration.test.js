import { Writable } from "node:stream";
import { v2 as cloudinary } from "cloudinary";
import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||=
    "mongodb://127.0.0.1:1/evidence_verification_test_only";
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
    f.profile = (
        await model("TrainerProfile").create({
            org: f.org,
            user: f.trainer,
            approval: { status: "pending" },
            availability: { status: "available", maxConcurrentTrainings: 1 }
        })
    )._id;
    await model("TrainerProfile").create({
        org: f.org,
        user: f.foreignTrainer,
        approval: { status: "approved" }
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
            ...(body &&
                !(body instanceof FormData) && {
                    "Content-Type": "application/json"
                })
        },
        ...(body && {
            body: body instanceof FormData ? body : JSON.stringify(body)
        })
    });
    return { status: response.status, body: await response.json() };
}
function expect(response, status = 200) {
    assert.equal(response.status, status, JSON.stringify(response.body));
    return response.body.data;
}

async function catalog(f) {
    const competency = expect(
        await api(f, "/competencies", {
            actor: "admin",
            method: "POST",
            body: { name: "Software Development" }
        }),
        201
    );
    const skill = expect(
        await api(f, "/skills", {
            actor: "admin",
            method: "POST",
            body: { name: "JavaScript", competencies: [competency.id] }
        }),
        201
    );
    await api(f, "/matching-config", {
        actor: "admin",
        method: "POST",
        body: {
            weights: {
                competency: 1,
                skills: 0,
                qualification: 0,
                experience: 0,
                teaching: 0,
                certification: 0
            }
        }
    }).then((r) => expect(r, 201));
    return { competency: competency.id, skill: skill.id };
}
async function requirement(f, c, title = "Software trainer requirement") {
    return expect(
        await api(f, "/training-requirements", {
            actor: "admin",
            method: "POST",
            body: {
                title,
                status: "ready",
                competencies: [
                    { competency: c.competency, minLevel: 1, mustHave: true }
                ],
                requiredSkills: [{ skill: c.skill, mustHave: true }]
            }
        }),
        201
    ).requirement.id;
}
function evidenceBody(c) {
    return {
        type: "qualification",
        title: "Computer Science Degree",
        competencies: [c.competency],
        skills: [c.skill],
        details: {
            qualificationName: "BSc Computer Science",
            institution: "Test University"
        }
    };
}
async function submit(f, c) {
    return expect(
        await api(f, "/evidence", { method: "POST", body: evidenceBody(c) }),
        201
    );
}
async function createDraft(f, c) {
    return expect(
        await api(f, "/evidence", {
            method: "POST",
            body: { ...evidenceBody(c), submissionStatus: "draft" }
        }),
        201
    );
}
async function submitDraft(f, evidenceId) {
    return expect(
        await api(f, `/evidence/${evidenceId}/submit`, { method: "POST" })
    );
}
async function run(f, requirementId) {
    return expect(
        await api(f, `/matching/requirements/${requirementId}/execute`, {
            actor: "admin",
            method: "POST"
        }),
        201
    ).matchRun;
}
async function approve(f, evidenceId) {
    return expect(
        await api(f, `/evidence/verification/${evidenceId}/approve`, {
            actor: "admin",
            method: "PATCH"
        })
    );
}
async function approveProfile(f) {
    return expect(
        await api(f, `/trainer-approvals/${f.profile}/approve`, {
            actor: "admin",
            method: "PATCH"
        })
    );
}
function assignment(f, requirementId, matchRunId, overrides = {}) {
    return api(f, `/trainer-assignments/requirements/${requirementId}`, {
        actor: "admin",
        method: "POST",
        body: {
            matchRunId: String(matchRunId),
            trainerProfileId: String(f.profile),
            startDate: "2027-01-01",
            endDate: "2027-01-03",
            ...overrides
        }
    });
}

test("Phase 6: pending intake ? linked verification ? recomputation ? trusted matching ? concurrent capacity assignment", async () => {
    const f = await fixture(),
        c = await catalog(f);
    const catalogItems = expect(await api(f, "/competencies?status=all"));
    assert.ok(catalogItems.some((item) => item.id === c.competency));
    const e = await submit(f, c);
    assert.deepEqual(e.competencies, [c.competency]);
    assert.equal(e.verification.status, "self_reported");
    let profile = expect(await api(f, "/trainer-profiles/me")).trainerProfile;
    assert.equal(profile.approval.status, "pending");
    assert.equal(profile.evidenceStats.verified, 0);
    assert.equal(
        profile.competencySummary[0].competencyName,
        "Software Development"
    );
    const pending = expect(
        await api(f, "/trainer-approvals/pending", { actor: "admin" })
    );
    assert.deepEqual(pending[0].professionalDetails, {});
    const requirementId = await requirement(f, c);
    assert.ok(
        !(await run(f, requirementId)).results.some(
            (r) => String(r.trainerProfile) === String(f.profile)
        ),
        "Pending eligibility is excluded"
    );
    await approveProfile(f);
    const untrusted = await run(f, requirementId);
    const provisional = untrusted.results.find(
        (r) => String(r.trainerProfile) === String(f.profile)
    );
    assert.equal(provisional.tier, "none");
    assert.ok(provisional.failedMustHave.length > 0);
    expect(await assignment(f, requirementId, untrusted._id), 409);
    await approve(f, e.id);
    profile = expect(await api(f, "/trainer-profiles/me")).trainerProfile;
    assert.equal(profile.evidenceStats.verified, 1);
    assert.equal(profile.competencySummary[0].verifiedEvidenceCount, 1);
    assert.equal(profile.skills[0].verified, true);
    const trusted = await run(f, requirementId);
    assert.equal(
        trusted.results.find(
            (r) => String(r.trainerProfile) === String(f.profile)
        ).tier,
        "strong"
    );
    const savedRun = await model("MatchRun").findById(trusted._id).lean();
    expect(await assignment(f, requirementId, untrusted._id), 409);
    const requirementB = await requirement(
            f,
            c,
            "Second software trainer requirement"
        ),
        matchB = await run(f, requirementB);
    const results = await Promise.all([
        assignment(f, requirementId, trusted._id),
        assignment(f, requirementB, matchB._id)
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(
        (await model("TrainerProfile").findById(f.profile)).availability
            .activeTrainings,
        1
    );
    assert.equal(
        await model("TrainerAssignment").countDocuments({
            trainerProfile: f.profile
        }),
        1
    );
    const afterRun = await model("MatchRun").findById(trusted._id).lean();
    assert.deepEqual(
        afterRun,
        savedRun,
        "Assignment does not rewrite immutable history"
    );
    const assigned = results.find((r) => r.status === 201).body.data.assignment;
    const dashboard = expect(
        await api(f, "/organization-admin/reports/matching", { actor: "admin" })
    );
    assert.equal(dashboard.assignments.total, 1);
    const mine = expect(await api(f, "/trainer-assignments"));
    assert.equal(mine.assignments.length, 1);
    assert.equal(String(mine.assignments[0]._id), String(assigned._id));
    expect(
        await api(f, `/trainer-approvals/${f.profile}/suspend`, {
            actor: "admin",
            method: "PATCH",
            body: { reason: "Eligibility under review" }
        })
    );
    assert.equal(
        (await model("TrainerAssignment").findById(assigned._id)).status,
        "assigned"
    );
    assert.equal(
        (await model("TrainerProfile").findById(f.profile)).availability
            .activeTrainings,
        1
    );
    expect(await api(f, "/evidence"), 403);
});

test("Phase 6: catalog writes, archived links, foreign IDs, profile trust and assignment availability fail closed", async () => {
    const f = await fixture(),
        c = await catalog(f);
    expect(
        await api(f, "/competencies", {
            method: "POST",
            body: { name: "Not allowed" }
        }),
        403
    );
    const foreign = await api(f, "/competencies", {
        actor: "admin",
        org: f.orgB,
        method: "POST",
        body: { name: "Other tenant competency" }
    });
    expect(foreign, 403);
    const foreignId = String(oid());
    expect(
        await api(f, "/competencies", {
            actor: "trainer"
        }),
        200
    );
    expect(await api(f, `/competencies/${foreignId}`), 404);
    expect(
        await api(f, "/evidence", {
            method: "POST",
            body: { ...evidenceBody(c), competencies: [foreignId] }
        }),
        404
    );
    expect(await api(f, "/skills", { actor: "learner" }), 403);
    expect(await api(f, "/competencies", { actor: "platform" }), 403);
    expect(
        await api(f, "/evidence", {
            method: "POST",
            body: { ...evidenceBody(c), file: { storageKey: "arbitrary" } }
        }),
        422
    );
    expect(
        await api(f, "/evidence", {
            method: "POST",
            body: { ...evidenceBody(c), competencies: [String(oid())] }
        }),
        404
    );
    const archived = expect(
        await api(f, "/competencies", {
            actor: "admin",
            method: "POST",
            body: { name: "Archived competency" }
        }),
        201
    );
    expect(
        await api(f, `/competencies/${archived.id}/archive`, {
            actor: "admin",
            method: "PATCH"
        })
    );
    assert.ok(
        !expect(await api(f, "/competencies?status=all")).some(
            (item) => item.id === archived.id
        )
    );
    expect(await api(f, `/competencies/${archived.id}`), 404);
    expect(
        await api(f, "/evidence", {
            method: "POST",
            body: { ...evidenceBody(c), competencies: [archived.id] }
        }),
        409
    );
    expect(
        await api(f, "/trainer-profiles/me/professional-details", {
            method: "PATCH",
            body: {
                competencySummary: [{ competency: c.competency, levelNum: 4 }]
            }
        }),
        422
    );
    await submit(f, c).then((e) => approve(f, e.id));
    await approveProfile(f);
    const rid = await requirement(f, c),
        match = await run(f, rid);
    expect(
        await api(f, "/trainer-profiles/me/availability", {
            method: "PATCH",
            body: { status: "on_leave" }
        })
    );
    expect(await assignment(f, rid, match._id), 409);
    assert.equal(await model("TrainerAssignment").countDocuments(), 0);
    expect(
        await api(f, "/trainer-profiles/me/availability", {
            method: "PATCH",
            body: { status: "available" }
        })
    );
    await model("User").updateOne(
        { _id: f.trainer },
        { $set: { status: "suspended" } }
    );
    expect(await assignment(f, rid, match._id), 409);
    assert.ok(
        !(await run(f, rid)).results.some(
            (r) => String(r.trainerProfile) === String(f.profile)
        )
    );
});

test("Phase 6: review rejection history and professional completeness stay separate from trainer eligibility", async () => {
    const f = await fixture(),
        c = await catalog(f),
        e = await submit(f, c);
    expect(
        await api(f, `/evidence/verification/${e.id}/reject`, {
            actor: "admin",
            method: "PATCH",
            body: { reason: "Credential issuer could not be confirmed" }
        })
    );
    const history = expect(await api(f, `/evidence/${e.id}`));
    assert.equal(history.verification.status, "rejected");
    assert.equal(history.verification.rejectedBy, String(f.admin));
    assert.ok(history.verification.rejectedAt);
    assert.equal(
        history.verification.rejectionReason,
        "Credential issuer could not be confirmed"
    );
    const saved = expect(
        await api(f, "/trainer-profiles/me/professional-details", {
            method: "PATCH",
            body: {
                headline: "Trainer",
                bio: "Training experience",
                specialization: "Software",
                currentDesignation: "Instructor"
            }
        })
    ).trainerProfile;
    assert.equal(saved.completion.percentage, 100);
    assert.ok(saved.completion.profileCompletedAt);
    assert.equal(saved.approval.status, "pending");
    assert.equal(saved.evidenceStats.verified, 0);
    assert.deepEqual(saved.competencySummary, []);
    expect(
        await api(f, `/trainer-approvals/${f.profile}/reject`, {
            actor: "admin",
            method: "PATCH",
            body: { reason: "Additional evidence required" }
        })
    );
    expect(
        await api(f, "/evidence", { method: "POST", body: evidenceBody(c) }),
        403
    );
    expect(await api(f, `/evidence/${e.id}`));
});

function documentForm(
    content = Buffer.from("%PDF-1.7\nTest evidence\n%%EOF"),
    name = "degree.pdf",
    mime = "application/pdf"
) {
    const form = new FormData();
    form.append("file", new Blob([content], { type: mime }), name);
    return form;
}
function fakeStorage(t, { failure = false, beforeComplete } = {}) {
    process.env.CLOUDINARY_CLOUD_NAME = "evidence-test-only";
    process.env.CLOUDINARY_API_KEY = "evidence-test-key";
    process.env.CLOUDINARY_API_SECRET = "evidence-test-secret";
    const destroyed = [],
        uploaded = [];
    t.mock.method(cloudinary.uploader, "destroy", async (publicId) => {
        destroyed.push(publicId);
        return { result: "ok" };
    });
    t.mock.method(cloudinary.uploader, "upload_stream", (options, callback) => {
        let bytes = 0;
        return new Writable({
            write(chunk, encoding, next) {
                bytes += chunk.length;
                next();
            },
            final(next) {
                uploaded.push(options.public_id);
                Promise.resolve(beforeComplete?.())
                    .then(() => {
                        if (failure)
                            callback(new Error("provider unavailable"));
                        else
                            callback(null, {
                                public_id: options.public_id,
                                resource_type: options.resource_type,
                                type: options.type,
                                bytes,
                                asset_id: "provider-test-asset"
                            });
                        next();
                    })
                    .catch(next);
            }
        });
    });
    return { destroyed, uploaded };
}

test("Phase 6: real multipart attachment registration, idempotent retry, authorized expiring access and review lock (storage substituted)", async (t) => {
    const f = await fixture(),
        c = await catalog(f),
        e = await createDraft(f, c);
    const storage = fakeStorage(t);
    const path = `/evidence/${e.id}/attachment`;
    expect(
        await api(f, path, {
            actor: "foreignTrainer",
            method: "POST",
            body: documentForm()
        }),
        404
    );
    expect(
        await api(f, path, {
            actor: "learner",
            method: "POST",
            body: documentForm()
        }),
        403
    );
    expect(
        await api(f, path, {
            actor: "admin",
            method: "POST",
            body: documentForm()
        }),
        403
    );
    expect(
        await api(f, path, {
            method: "POST",
            body: documentForm(Buffer.from("<html>spoof</html>"))
        }),
        400
    );
    expect(
        await api(f, path, {
            method: "POST",
            body: documentForm(Buffer.alloc(10 * 1024 * 1024 + 1))
        }),
        413
    );
    assert.equal(storage.uploaded.length, 0);
    const saved = expect(
        await api(f, path, { method: "POST", body: documentForm() })
    );
    assert.equal(saved.file.available, true);
    assert.equal(saved.file.storageKey, undefined);
    assert.equal(saved.file.checksum, undefined);
    expect(await api(f, path, { method: "POST", body: documentForm() }));
    assert.equal(
        storage.uploaded.length,
        1,
        "Identical registration retry does not upload again"
    );
    expect(
        await api(f, path, {
            method: "POST",
            body: documentForm(Buffer.from("%PDF-2.0 different"))
        }),
        409
    );
    const access = expect(await api(f, path + "/access"));
    assert.match(access.url, /^https:\/\/api.cloudinary.com/);
    assert.ok(Date.parse(access.expiresAt) > Date.now());
    assert.ok(Date.parse(access.expiresAt) <= Date.now() + 300000);
    expect(await api(f, path + "/access", { actor: "admin" }));
    expect(await api(f, path + "/access", { actor: "foreignTrainer" }), 404);
    expect(await api(f, path + "/access", { actor: "learner" }), 403);
    expect(await api(f, path + "/access", { actor: "platform" }), 403);
    expect(await api(f, path + "/access", { org: f.orgB }), 403);
    await submitDraft(f, e.id);
    await approve(f, e.id);
    expect(await api(f, path, { method: "POST", body: documentForm() }), 409);
    expect(await api(f, `/evidence/${e.id}`, { method: "DELETE" }), 409);
    expect(await api(f, path + "/access", { actor: "admin" }));
});

test("Phase 6: attachment provider failures and submission-during-upload leave evidence intact; uploaded loser is cleaned up", async (t) => {
    const f = await fixture(),
        c = await catalog(f),
        e = await createDraft(f, c);
    const path = `/evidence/${e.id}/attachment`;
    const failing = fakeStorage(t, { failure: true });
    expect(await api(f, path, { method: "POST", body: documentForm() }), 502);
    assert.equal((await model("CompetencyEvidence").findById(e.id)).file, null);
    assert.equal(failing.uploaded.length, 1);
    t.mock.restoreAll();
    const raced = fakeStorage(t, {
        beforeComplete: () => submitDraft(f, e.id)
    });
    expect(await api(f, path, { method: "POST", body: documentForm() }), 409);
    assert.deepEqual(raced.destroyed, raced.uploaded);
    const result = await model("CompetencyEvidence").findById(e.id);
    assert.equal(result.submissionStatus, "submitted");
    assert.equal(result.verification.status, "self_reported");
    assert.equal(result.file, null);
});

test("Phase 6: submitted evidence cannot be deleted or silently alter match history", async () => {
    const f = await fixture(),
        c = await catalog(f);
    expect(
        await api(f, "/users/me/professional-profile", {
            method: "PUT",
            body: {
                expectedRevision: 0,
                headline: "Expert",
                bio: "Self-entered experience",
                qualifications: [],
                experience: [],
                skills: ["JavaScript"],
                interests: []
            }
        })
    );
    const before = expect(await api(f, "/trainer-profiles/me")).trainerProfile;
    assert.equal(before.evidenceStats.total, 0);
    assert.deepEqual(before.competencySummary, []);
    const e = await submit(f, c);
    await approveProfile(f);
    const rid = expect(
        await api(f, "/training-requirements", {
            actor: "admin",
            method: "POST",
            body: {
                title: "Optional competency requirement",
                status: "ready",
                competencies: [
                    { competency: c.competency, minLevel: 1, mustHave: false }
                ]
            }
        }),
        201
    ).requirement.id;
    const match = await run(f, rid);
    assert.equal(
        match.results.find(
            (r) => String(r.trainerProfile) === String(f.profile)
        ).tier,
        "strong"
    );
    const denied = await api(f, `/evidence/${e.id}`, { method: "DELETE" });
    expect(denied, 409);
    assert.equal(denied.body.error.code, "RESOURCE_CONFLICT");
    assert.equal(
        (await model("CompetencyEvidence").findById(e.id)).isDeleted,
        false
    );
    assert.equal(
        (await model("MatchRun").findById(match._id)).results.find(
            (r) => String(r.trainerProfile) === String(f.profile)
        ).tier,
        "strong"
    );
    assert.equal(await model("TrainerAssignment").countDocuments(), 0);
});

test("Phase 7: evidence review is tenant-authorized, not self-reviewable, and retains audit history", async () => {
    const f = await fixture(),
        c = await catalog(f),
        pending = await submit(f, c);

    expect(
        await api(f, `/evidence/verification/${pending.id}/approve`, {
            actor: "trainer",
            method: "PATCH"
        }),
        403
    );
    expect(
        await api(f, `/evidence/verification/${pending.id}/approve`, {
            actor: "admin",
            org: f.orgB,
            method: "PATCH"
        }),
        403
    );

    const selfOwnedEvidence = await model("CompetencyEvidence").create({
        org: f.org,
        user: f.admin,
        trainerProfile: f.profile,
        type: "qualification",
        competencies: [c.competency],
        skills: [c.skill],
        title: "Admin-owned legacy evidence",
        verification: { status: "self_reported" }
    });
    expect(
        await api(
            f,
            `/evidence/verification/${selfOwnedEvidence._id}/approve`,
            { actor: "admin", method: "PATCH" }
        ),
        403
    );
    assert.equal(
        (
            await model("CompetencyEvidence")
                .findById(selfOwnedEvidence._id)
                .lean()
        ).verification.status,
        "self_reported"
    );

    const approvedEvidence = await submit(f, c),
        rejectedEvidence = await submit(f, c);
    expect(
        await api(f, `/evidence/verification/${approvedEvidence.id}/approve`, {
            actor: "admin",
            method: "PATCH"
        })
    );
    expect(
        await api(f, `/evidence/verification/${rejectedEvidence.id}/reject`, {
            actor: "admin",
            method: "PATCH",
            body: { reason: "Issuer could not validate the credential." }
        })
    );

    const history = await model("AuditLog")
        .find({
            action: {
                $in: [
                    "competency_evidence.verified",
                    "competency_evidence.rejected"
                ]
            }
        })
        .lean();
    assert.equal(history.length, 2);
    assert.deepEqual(history.map((entry) => entry.action).sort(), [
        "competency_evidence.rejected",
        "competency_evidence.verified"
    ]);
    for (const event of history) {
        assert.equal(String(event.organizationId), String(f.org));
        assert.equal(String(event.actorId), String(f.admin));
        assert.equal(event.status, "success");
    }

    expect(
        await api(f, `/evidence/verification/${approvedEvidence.id}/reject`, {
            actor: "admin",
            method: "PATCH",
            body: { reason: "A second review must not overwrite history." }
        }),
        409
    );
    assert.equal(
        await model("AuditLog").countDocuments({
            action: {
                $in: [
                    "competency_evidence.verified",
                    "competency_evidence.rejected"
                ]
            }
        }),
        2
    );
});
