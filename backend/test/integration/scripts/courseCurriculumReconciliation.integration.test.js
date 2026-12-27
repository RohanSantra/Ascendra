import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||=
    "mongodb://127.0.0.1:1/curriculum_reconciliation_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
const { default: mongoose } = await import("mongoose");
await import("../../../src/app.js");
const { startTestDatabase, clearTestDatabase, stopTestDatabase } =
    await import("../../helpers/database.js");
const { reconcileCourseContentCurriculum } =
    await import("../../../scripts/lib/reconcile-course-content-curriculum.js");
const { auditCourseCurricula } =
    await import("../../../scripts/lib/course-curriculum-integrity.js");
const { courseContentObjectId } =
    await import("../../../scripts/lib/course-content-manifest.js");
const { demoSeedObjectId } =
    await import("../../../scripts/lib/demo-seed-identities.js");
const { auditDemoDataset, parseAuditArgs } =
    await import("../../../scripts/audit-demo-dataset.js");
const model = (name) => mongoose.model(name);
const oid = () => new mongoose.Types.ObjectId();
const dataset = "reconciliation-demo";

before(async () => {
    await startTestDatabase();
    await Promise.all(
        Object.values(mongoose.models).map((Model) => Model.init())
    );
});
beforeEach(clearTestDatabase);
after(stopTestDatabase);

function sections(refs = []) {
    return [
        {
            id: "section",
            title: "Foundations",
            modules: [
                {
                    id: "unit",
                    title: "Practice",
                    lessons: [
                        {
                            id: "lesson",
                            title: "Resources",
                            required: true,
                            materials: refs
                        }
                    ]
                }
            ]
        }
    ];
}

async function fixture({
    version = 1,
    linked = false,
    courseStatus = "published",
    withDraft = true
} = {}) {
    const f = {
        org: demoSeedObjectId(dataset, "organizations", "org-001"),
        otherOrg: oid(),
        course: demoSeedObjectId(dataset, "courses", "org-001:course-1"),
        otherCourse: oid(),
        trainer: oid(),
        oldMaterial: oid(),
        assessment: oid()
    };
    f.material = courseContentObjectId(
        dataset,
        `material:${f.course}:document:cybersecurity-basics-guide-pdf`
    );
    f.courseRecord = {
        _id: f.course,
        org: f.org,
        trainer: f.trainer,
        trainerAssignment: oid(),
        title: "Seeded course",
        status: courseStatus
    };
    await model("Organization").collection.insertOne({
        _id: f.org,
        slug: `demo-${dataset}-reconciliation-organization-001`,
        name: "Demo",
        status: "active"
    });
    await model("Course").collection.insertMany([
        f.courseRecord,
        {
            _id: f.otherCourse,
            org: f.otherOrg,
            trainer: f.trainer,
            trainerAssignment: oid(),
            title: "Foreign course",
            status: "published"
        }
    ]);
    await model("CourseMaterial").collection.insertMany(
        [f.material, f.oldMaterial].map((_id) => ({
            _id,
            org: f.org,
            course: f.course,
            status: "active",
            materialType: "pdf"
        }))
    );
    await model("Assessment").collection.insertOne({
        _id: f.assessment,
        org: f.org,
        course: f.course,
        status: "published"
    });
    if (withDraft)
        f.draft = await model("CourseCurriculum").create({
            org: f.org,
            course: f.course,
            revision: 1,
            publishedVersion: version,
            sections: sections(
                linked ? [f.oldMaterial, f.material] : [f.oldMaterial]
            ),
            requiredAssessments: [f.assessment],
            updatedBy: f.trainer
        });
    f.enrollments = ["enrolled", "in_progress", "completed", "withdrawn"].map(
        (status) => ({
            _id: oid(),
            org: f.org,
            course: f.course,
            trainee: oid(),
            status,
            curriculumVersion: version || null
        })
    );
    await model("Enrollment").collection.insertMany(f.enrollments);
    return f;
}

async function snapshot(f, version, refs, extra = {}) {
    return model("CurriculumSnapshot").create({
        org: f.org,
        course: f.course,
        version,
        sections: sections(refs),
        requiredAssessments: [f.assessment],
        publishedBy: f.trainer,
        ...extra
    });
}

test("repairs stale/null/missing enrollment pins without creating another complete snapshot", async () => {
    const f = await fixture({ linked: true });
    await snapshot(f, 1, [f.oldMaterial]);
    await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    const latest = await model("CurriculumSnapshot")
        .findOne({ course: f.course, version: 2 })
        .lean();
    for (const [index, value] of [null, 1, 99].entries()) {
        await model("Enrollment").collection.updateOne(
            { _id: f.enrollments[index]._id },
            { $set: { curriculumVersion: value } }
        );
    }
    const foreign = {
        _id: oid(),
        org: f.otherOrg,
        course: f.course,
        trainee: oid(),
        status: "enrolled",
        curriculumVersion: 1
    };
    await model("Enrollment").collection.insertOne(foreign);
    const before = await auditCourseCurricula({ dataset });
    const row = before.courses[0];
    assert.equal(row.unassignedEnrollmentVersions, 1);
    assert.equal(row.missingPinnedSnapshots, 1);
    assert.equal(row.pinnedSnapshotsMissingSeededMaterials, 1);
    assert.equal(row.seededDemoEnrollmentsNotOnPublishedVersion, 3);
    const result = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(result.snapshotsCreated, 0);
    assert.equal(result.snapshotsReused, 1);
    assert.equal(result.draftContentRowsModified, 0);
    assert.equal(result.enrollmentsPinned, 3);
    assert.equal(
        await model("Enrollment").countDocuments({
            org: f.org,
            status: { $ne: "withdrawn" },
            curriculumVersion: 2
        }),
        3
    );
    assert.equal(
        (await model("Enrollment").findById(foreign._id).lean())
            .curriculumVersion,
        1
    );
    assert.deepEqual(
        await model("CurriculumSnapshot").findById(latest._id).lean(),
        latest
    );
    const rerun = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(rerun.enrollmentsPinned, 0);
    assert.equal(rerun.enrollmentsAlreadyPinned, 3);
});

test("recovers a compatible snapshot above the draft publication pointer", async () => {
    const f = await fixture({ linked: true });
    await snapshot(f, 1, [f.oldMaterial]);
    await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    const ready = await model("CurriculumSnapshot")
        .findOne({ course: f.course, version: 2 })
        .lean();
    await model("CourseCurriculum").updateOne(
        { _id: f.draft._id },
        { $set: { publishedVersion: 1 } }
    );
    await model("Enrollment").updateMany(
        { course: f.course, org: f.org, status: { $ne: "withdrawn" } },
        { $set: { curriculumVersion: 1 } }
    );
    const result = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(result.snapshotsCreated, 0);
    assert.equal(result.snapshotsReused, 1);
    assert.equal(result.publishedPointerRowsModified, 1);
    assert.equal(result.publishedVersion, 2);
    assert.equal(result.enrollmentsPinned, 3);
    assert.equal(await model("CurriculumSnapshot").countDocuments(), 2);
    assert.deepEqual(
        await model("CurriculumSnapshot").findById(ready._id).lean(),
        ready
    );
});

test("does not publish or overwrite an incompatible occupied next version", async () => {
    const f = await fixture();
    await snapshot(f, 1, [f.oldMaterial]);
    const occupied = await snapshot(f, 2, [f.material]);
    const result = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(result.snapshotsCreated, 1);
    assert.equal(result.publishedVersion, 3);
    assert.deepEqual(
        await model("CurriculumSnapshot").findById(occupied._id).lean(),
        occupied.toObject()
    );
    const created = await model("CurriculumSnapshot")
        .findOne({ course: f.course, version: 3 })
        .lean();
    assert.deepEqual(
        new Set(
            created.sections.flatMap((section) =>
                section.modules.flatMap((module) =>
                    module.lessons.flatMap((lesson) =>
                        lesson.materials.map(String)
                    )
                )
            )
        ),
        new Set([f.oldMaterial, f.material].map(String))
    );
});

test("initializes a published course with no draft and pins only eligible enrollments", async () => {
    const f = await fixture({ withDraft: false, version: 0 });
    const result = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(result.draftsCreated, 1);
    assert.equal(result.snapshotsCreated, 1);
    assert.equal(result.publishedVersion, 1);
    assert.equal(result.enrollmentsPinned, 3);
    assert.equal(
        (await model("Enrollment").findById(f.enrollments[3]._id).lean())
            .curriculumVersion,
        null
    );
});

test("rolls back draft, pointer and snapshot changes if pin persistence fails", async (t) => {
    const f = await fixture();
    await snapshot(f, 1, [f.oldMaterial]);
    const original = await model("CourseCurriculum")
        .findById(f.draft._id)
        .lean();
    t.mock.method(model("Enrollment"), "updateMany", () => {
        throw new Error("Synthetic enrollment pin failure");
    });
    await assert.rejects(
        reconcileCourseContentCurriculum({
            course: f.courseRecord,
            materialRefs: [f.material]
        }),
        /Synthetic enrollment pin failure/
    );
    assert.deepEqual(
        await model("CourseCurriculum").findById(f.draft._id).lean(),
        original
    );
    assert.equal(await model("CurriculumSnapshot").countDocuments(), 1);
    assert.equal(
        await model("Enrollment").countDocuments({ curriculumVersion: 1 }),
        4
    );
});

test("audits missing/foreign references and preserves valid historical snapshots without writes", async () => {
    const f = await fixture({ linked: true });
    await snapshot(f, 1, [f.oldMaterial, f.material]);
    const missing = oid(),
        foreign = oid();
    await model("CourseMaterial").collection.insertOne({
        _id: foreign,
        org: f.otherOrg,
        course: f.otherCourse
    });
    await model("CourseCurriculum").collection.updateOne(
        { _id: f.draft._id },
        {
            $set: {
                "sections.0.modules.0.lessons.0.materials": [
                    f.oldMaterial,
                    missing,
                    foreign
                ]
            }
        }
    );
    const before = await model("CourseCurriculum").findById(f.draft._id).lean();
    const report = await auditCourseCurricula({ dataset });
    const row = report.courses[0];
    assert.ok(row.issues.includes("DRAFT_MISSING_SEEDED_MATERIALS"));
    assert.ok(row.issues.includes("DANGLING_CURRICULUM_MATERIAL_REFERENCES"));
    assert.ok(row.issues.includes("FOREIGN_CURRICULUM_MATERIAL_REFERENCES"));
    assert.deepEqual(row.draft.missingMaterialReferences, [String(missing)]);
    assert.deepEqual(row.draft.foreignMaterialReferences, [String(foreign)]);
    assert.equal(row.pinnedSnapshotsMissingSeededMaterials, 0);
    assert.deepEqual(
        await model("CourseCurriculum").findById(f.draft._id).lean(),
        before
    );
});

test("audit detects malformed BSON-shaped references and unassigned publication pointers", async () => {
    const f = await fixture({ version: 0 });
    await model("CourseCurriculum").collection.updateOne(
        { _id: f.draft._id },
        {
            $set: {
                "sections.0.modules.0.lessons.0.materials": [
                    { buffer: Buffer.alloc(12) }
                ]
            }
        }
    );
    const row = (await auditCourseCurricula({ dataset })).courses[0];
    assert.equal(row.draft.invalidMaterialIds, 1);
    assert.ok(row.issues.includes("INVALID_CURRICULUM_STRUCTURE"));
    assert.ok(row.issues.includes("MISSING_CURRENT_PUBLISHED_SNAPSHOT"));
    assert.equal(row.unassignedEnrollmentVersions, 3);
});

test("complete dataset audit returns curriculum diagnostics without modifying counts", async () => {
    const f = await fixture({ linked: true });
    await snapshot(f, 1, [f.oldMaterial, f.material]);
    const uri = mongoose.connection.getClient().s.url;
    const before = await model("CurriculumSnapshot").countDocuments();
    await mongoose.disconnect();
    const output = await auditDemoDataset({
        dataset,
        maxCourses: 1,
        connectionUri: uri,
        print: false
    });
    assert.equal(output.relationships.curricula.selectedCourses, 1);
    assert.equal(output.relationships.curricula.summary.coursesWithIssues, 0);
    await mongoose.connect(uri);
    assert.equal(await model("CurriculumSnapshot").countDocuments(), before);
    assert.deepEqual(
        parseAuditArgs(["--dataset", dataset, "--max-courses=5", "--json"]),
        { dataset, maxCourses: 5, json: true }
    );
    assert.throws(() => parseAuditArgs(["--apply"]), /Unknown audit argument/);
});

test("repairs empty lessons even when every seeded material is already referenced", async () => {
    const f = await fixture({ linked: true });
    const content = sections([f.oldMaterial, f.material]);
    content[0].modules[0].lessons.push(
        {
            id: "empty-required",
            title: "Practice",
            required: true,
            materials: []
        },
        {
            id: "empty-optional",
            title: "Reflection",
            required: false,
            materials: []
        }
    );
    await model("CourseCurriculum").updateOne(
        { _id: f.draft._id },
        { $set: { sections: content } }
    );
    const old = await snapshot(f, 1, [], { sections: content });
    const before = (await auditCourseCurricula({ dataset })).courses[0];
    assert.deepEqual(before.snapshots[0].lessonsWithoutMaterials, [
        "empty-required",
        "empty-optional"
    ]);
    assert.ok(before.issues.includes("CURRENT_SNAPSHOT_NOT_PUBLISHABLE"));
    assert.equal(before.enrollmentsPinnedToInvalidSnapshots, 3);
    const result = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(result.draftContentRowsModified, 1);
    assert.equal(result.snapshotsCreated, 1);
    assert.equal(result.publishedVersion, 2);
    assert.equal(result.enrollmentsPinned, 3);
    assert.deepEqual(
        await model("CurriculumSnapshot").findById(old._id).lean(),
        old.toObject()
    );
    const after = (await auditCourseCurricula({ dataset })).courses[0];
    assert.deepEqual(after.draft.lessonsWithoutMaterials, []);
    assert.deepEqual(
        after.snapshots.find((item) => item.version === 2).publicationErrors,
        []
    );
    assert.deepEqual(after.issues, []);
    const repeated = await reconcileCourseContentCurriculum({
        course: f.courseRecord,
        materialRefs: [f.material]
    });
    assert.equal(repeated.draftContentRowsModified, 0);
    assert.equal(repeated.snapshotsCreated, 0);
    assert.equal(repeated.enrollmentsPinned, 0);
});

for (const unavailable of ["assessment", "material"]) {
    test(`refuses publication with an unavailable ${unavailable} and rolls back changes`, async () => {
        const f = await fixture();
        await snapshot(f, 1, [f.oldMaterial]);
        if (unavailable === "assessment")
            await model("Assessment").collection.updateOne(
                { _id: f.assessment },
                { $set: { status: "draft" } }
            );
        else
            await model("CourseMaterial").collection.updateOne(
                { _id: f.oldMaterial },
                { $set: { status: "archived" } }
            );
        const original = await model("CourseCurriculum")
            .findById(f.draft._id)
            .lean();
        await assert.rejects(
            reconcileCourseContentCurriculum({
                course: f.courseRecord,
                materialRefs: [f.material]
            }),
            { code: "CURRICULUM_REFERENCE_INVALID" }
        );
        assert.deepEqual(
            await model("CourseCurriculum").findById(f.draft._id).lean(),
            original
        );
        assert.equal(await model("CurriculumSnapshot").countDocuments(), 1);
        const row = (await auditCourseCurricula({ dataset })).courses[0];
        assert.ok(row.issues.includes("CURRENT_SNAPSHOT_NOT_PUBLISHABLE"));
        assert.equal(row.enrollmentsPinnedToInvalidSnapshots, 3);
        assert.deepEqual(
            row.snapshots[0][
                unavailable === "assessment"
                    ? "unpublishedRequiredAssessments"
                    : "unavailableMaterialReferences"
            ],
            [
                String(
                    unavailable === "assessment" ? f.assessment : f.oldMaterial
                )
            ]
        );
    });
}

test("audit and reconciliation reject a curriculum containing only optional lessons", async () => {
    const f = await fixture({ linked: true });
    const content = sections([f.oldMaterial, f.material]);
    content[0].modules[0].lessons[0].required = false;
    await model("CourseCurriculum").updateOne(
        { _id: f.draft._id },
        { $set: { sections: content } }
    );
    await snapshot(f, 1, [], { sections: content });
    const row = (await auditCourseCurricula({ dataset })).courses[0];
    assert.deepEqual(row.snapshots[0].publicationErrors, ["CURRICULUM_EMPTY"]);
    await assert.rejects(
        reconcileCourseContentCurriculum({
            course: f.courseRecord,
            materialRefs: [f.material]
        }),
        { code: "CURRICULUM_EMPTY" }
    );
    assert.equal(await model("CurriculumSnapshot").countDocuments(), 1);
});
