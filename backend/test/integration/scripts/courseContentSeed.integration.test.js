import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { v2 as cloudinary } from "cloudinary";

test("course content seeding preserves existing BSON material references, published history and rerun counts", async (t) => {
    const replicaSet = await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: "wiredTiger" }
    });
    t.after(async () => {
        await mongoose.disconnect();
        await replicaSet.stop();
    });
    const database = "course_content_seed_regression";
    const uri = replicaSet.getUri(database);
    process.env.MONGODB_URI = uri;
    process.env.CLIENT_URL ||= "http://localhost:3000";
    process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
    process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
    process.env.NODE_ENV = "development";
    process.env.CLOUDINARY_CLOUD_NAME = "course-seed-test";
    process.env.CLOUDINARY_API_KEY = "synthetic-key";
    process.env.CLOUDINARY_API_SECRET = "synthetic-secret";
    await import("../../../src/app.js");
    const { seedCourseContent } =
        await import("../../../scripts/seed-course-content.js");
    const { courseContentObjectId } =
        await import("../../../scripts/lib/course-content-manifest.js");
    const { demoSeedObjectId } =
        await import("../../../scripts/lib/demo-seed-identities.js");
    const model = (name) => mongoose.model(name);
    const oid = () => new mongoose.Types.ObjectId();
    const dataset = "course-seed-regression";
    const org = demoSeedObjectId(dataset, "organizations", "org-001"),
        trainer = oid(),
        courses = [
            demoSeedObjectId(dataset, "courses", "org-001:course-1"),
            demoSeedObjectId(dataset, "courses", "org-001:course-2")
        ];
    const learners = [oid(), oid(), oid()];
    const oldMaterials = [oid(), oid()];
    const assessment = oid();
    const now = new Date();
    const manifest = JSON.parse(
        await readFile(
            new URL("../../../scripts/assets/manifest.json", import.meta.url),
            "utf8"
        )
    );
    const sharedDocuments = manifest.assets.filter(
        (asset) => asset.category === "course-materials/documents"
    );
    const generatedMaterials = courses.map((id, index) =>
        courseContentObjectId(
            dataset,
            `material:${id}:shared-document:${sharedDocuments[index].id}`
        )
    );
    await mongoose.connect(uri);
    await model("Assessment").collection.insertOne({
        _id: assessment,
        org,
        course: courses[0],
        status: "published"
    });
    await model("User").collection.insertMany(
        [trainer, ...learners].map((id, index) => ({
            _id: id,
            firstName: "Synthetic",
            lastName: `Learner${index}`,
            email: `user${index}@course-seed.test`,
            platformRole: "user",
            status: "active"
        }))
    );
    await model("Organization").collection.insertOne({
        _id: org,
        name: "Course Seed Organization",
        slug: `demo-${dataset}-course-seed-organization-001`,
        status: "active",
        createdBy: trainer
    });
    await model("Course").collection.insertMany(
        courses.map((id, index) => ({
            _id: id,
            org,
            trainer,
            trainerAssignment: oid(),
            title: `Course ${index}`,
            status: index === 0 ? "published" : "draft",
            createdAt: now,
            updatedAt: now
        }))
    );
    await model("Enrollment").collection.insertMany(
        learners.map((trainee, index) => ({
            _id: oid(),
            org,
            course: courses[0],
            trainee,
            status: ["enrolled", "in_progress", "completed"][index],
            curriculumVersion: 1,
            enrolledAt: now,
            startedAt: index ? now : null,
            completedAt: index === 2 ? now : null,
            createdAt: now,
            updatedAt: now
        }))
    );
    // Existing material rows simulate recovery after uploads/material insertion
    // succeeded but curriculum linking failed. No live asset calls are allowed.
    await model("CourseMaterial").collection.insertMany(
        [
            ...oldMaterials.map((id, index) => ({
                _id: id,
                course: courses[0],
                title: `Original material ${index}`
            })),
            ...generatedMaterials.map((id, index) => ({
                _id: id,
                course: courses[index],
                title: "Seeded learner guide"
            }))
        ].map((item) => ({
            ...item,
            org,
            materialType: "pdf",
            status: "active",
            uploadedBy: trainer,
            file: {
                storageProvider: "cloudinary",
                storageKey: `raw:${item._id}.pdf`,
                resourceType: "raw",
                originalName: "fixture.pdf",
                mimeType: "application/pdf",
                size: 100,
                uploadedAt: now
            },
            displayOrder: 1,
            createdAt: now,
            updatedAt: now
        }))
    );
    const sections = [
        {
            id: "section-foundations",
            title: "Foundations and core concepts",
            modules: [
                {
                    id: "module-introduction",
                    title: "Introduction",
                    lessons: [
                        {
                            id: "lesson-overview",
                            title: "Overview",
                            required: true,
                            materials: [oldMaterials[0]]
                        },
                        {
                            id: "lesson-principles",
                            title: "Core principles",
                            required: true,
                            materials: [oldMaterials[1]]
                        }
                    ]
                }
            ]
        }
    ];
    await model("CourseCurriculum").create({
        org,
        course: courses[0],
        revision: 1,
        publishedVersion: 1,
        sections,
        requiredAssessments: [assessment],
        updatedBy: trainer
    });
    const snapshot = await model("CurriculumSnapshot").create({
        org,
        course: courses[0],
        version: 1,
        sections,
        requiredAssessments: [assessment],
        publishedBy: trainer,
        publishedAt: now
    });
    const originalSnapshot = snapshot.toObject();
    await mongoose.disconnect();
    const assets = new Map();
    for (const sharedDocument of manifest.assets.filter(
        (asset) =>
            asset.category === "course-materials/documents" ||
            asset.category === "course-materials/presentations"
    )) {
        assets.set(
            `${sharedDocument.cloudinaryResourceType}:authenticated:${sharedDocument.cloudinaryPublicId}`,
            {
                public_id: sharedDocument.cloudinaryPublicId,
                resource_type: sharedDocument.cloudinaryResourceType,
                type: "authenticated",
                asset_folder: sharedDocument.cloudinaryAssetFolder,
                bytes: sharedDocument.fileSize,
                format: sharedDocument.format
            }
        );
    }
    const inventoryQuery = {
        max_results() {
            return this;
        },
        next_cursor() {
            return this;
        },
        execute: async () => ({ resources: [...assets.values()] })
    };
    t.mock.method(cloudinary.search, "expression", () => inventoryQuery);
    const read = t.mock.method(cloudinary.api, "resource", () =>
        assert.fail("Existing material rows must bypass provider reads.")
    );
    const upload = t.mock.method(cloudinary.uploader, "upload", () =>
        assert.fail("No upload expected.")
    );
    const args = [
        "--dataset",
        dataset,
        "--pdfs-per-course",
        "1",
        "--videos-per-course",
        "0",
        "--apply",
        "--upload",
        "--confirm-db",
        database
    ];
    const firstRun = await seedCourseContent(args);
    assert.deepEqual(firstRun.materials, {
        planned: 2,
        inserted: 0,
        reused: 2,
        stored: 2
    });
    assert.equal(firstRun.curricula.created, 1);
    assert.equal(firstRun.curricula.updated, 1);
    assert.equal(firstRun.snapshots.created, 1);
    assert.equal(firstRun.enrollments.pinsModified, 3);

    await mongoose.connect(uri);
    const draft = await model("CourseCurriculum")
        .findOne({ course: courses[0] })
        .lean();
    const lessons = draft.sections[0].modules[0].lessons;
    assert.equal(draft.revision, 2);
    assert.equal(draft.publishedVersion, 2);
    assert.deepEqual(
        lessons[0].materials.map(String),
        [oldMaterials[0]].map(String)
    );
    assert.deepEqual(lessons[1].materials.map(String), [
        String(oldMaterials[1])
    ]);
    const references = draft.sections.flatMap((section) =>
        section.modules.flatMap((module) =>
            module.lessons.flatMap((lesson) => lesson.materials)
        )
    );
    assert.ok(references.every((id) => id instanceof mongoose.Types.ObjectId));
    assert.ok(references.map(String).includes(String(generatedMaterials[0])));
    assert.deepEqual(draft.requiredAssessments.map(String), [
        String(assessment)
    ]);
    assert.deepEqual(
        await model("CurriculumSnapshot").findById(snapshot._id).lean(),
        originalSnapshot
    );
    const published = await model("CurriculumSnapshot")
        .findOne({ course: courses[0], version: 2 })
        .lean();
    assert.deepEqual(published.sections, draft.sections);
    assert.deepEqual(published.requiredAssessments, draft.requiredAssessments);
    assert.equal(
        await model("Enrollment").countDocuments({
            course: courses[0],
            curriculumVersion: 2
        }),
        3
    );
    assert.equal(
        await model("LearningProgress").countDocuments({
            course: courses[0],
            material: generatedMaterials[0]
        }),
        3
    );
    const fallback = await model("CourseCurriculum")
        .findOne({ course: courses[1] })
        .lean();
    assert.deepEqual(
        fallback.sections[0].modules[0].lessons[0].materials.map(String),
        [String(generatedMaterials[1])]
    );
    const counts = await Promise.all([
        model("CourseMaterial").countDocuments(),
        model("LearningProgress").countDocuments(),
        model("CurriculumSnapshot").countDocuments()
    ]);
    await mongoose.disconnect();

    const repeatedRun = await seedCourseContent(args);
    assert.deepEqual(repeatedRun.materials, {
        planned: 2,
        inserted: 0,
        reused: 2,
        stored: 2
    });
    assert.equal(repeatedRun.curricula.updated, 0);
    assert.equal(repeatedRun.curricula.unchanged, 2);
    assert.equal(repeatedRun.snapshots.created, 0);
    assert.equal(repeatedRun.snapshots.reused, 1);
    assert.equal(repeatedRun.enrollments.pinsModified, 0);
    assert.equal(repeatedRun.enrollments.alreadyPinned, 3);
    await mongoose.connect(uri);
    assert.deepEqual(
        await Promise.all([
            model("CourseMaterial").countDocuments(),
            model("LearningProgress").countDocuments(),
            model("CurriculumSnapshot").countDocuments()
        ]),
        counts
    );
    assert.equal(
        (await model("CourseCurriculum").findById(draft._id).lean()).revision,
        2
    );
    assert.equal(
        (await model("CourseCurriculum").findById(draft._id).lean())
            .publishedVersion,
        2
    );
    assert.equal(read.mock.callCount(), 0);
    assert.equal(upload.mock.callCount(), 0);

    // Increase content volume: verify real new-row counts alongside reused rows.
    await mongoose.disconnect();
    read.mock.restore();
    upload.mock.restore();
    t.mock.method(cloudinary.api, "resource", async (id) => {
        if (!assets.has(id)) throw { http_code: 404 };
        return assets.get(id);
    });
    t.mock.method(cloudinary.uploader, "upload", async (dataUri, options) => {
        const commaIndex = dataUri.indexOf(",");
        const bytes = Buffer.from(
            dataUri.slice(commaIndex + 1),
            "base64"
        ).length;
        const provider = {
            public_id: options.public_id,
            resource_type: "raw",
            type: "authenticated",
            asset_folder: options.asset_folder,
            bytes,
            format: "pdf",
            asset_id: options.public_id
        };
        assets.set(options.public_id, provider);
        return provider;
    });
    const expanded = [...args];
    expanded[expanded.indexOf("--pdfs-per-course") + 1] = "2";
    const output = [];
    t.mock.method(console, "log", (...values) => output.push(values.join(" ")));
    const fresh = await seedCourseContent([...expanded, "--json"]);
    assert.deepEqual(fresh.materials, {
        planned: 4,
        inserted: 2,
        reused: 2,
        stored: 4
    });
    // Each of the three learners has progress for two original and two seeded resources.
    assert.deepEqual(fresh.progress, { planned: 12, inserted: 3, reused: 9 });
    assert.equal(fresh.snapshots.created, 1);
    assert.equal(fresh.snapshots.scopedAfter - fresh.snapshots.scopedBefore, 1);
    assert.equal(fresh.curricula.updated, 2);
    assert.deepEqual(
        JSON.parse(
            output
                .find((line) => line.startsWith("SEED_JSON="))
                .slice("SEED_JSON=".length)
        ),
        fresh
    );
    const finalRerun = await seedCourseContent(expanded);
    assert.deepEqual(finalRerun.materials, {
        planned: 4,
        inserted: 0,
        reused: 4,
        stored: 4
    });
    assert.deepEqual(finalRerun.progress, {
        planned: 12,
        inserted: 0,
        reused: 12
    });
    assert.equal(finalRerun.snapshots.created, 0);
    assert.equal(finalRerun.curricula.unchanged, 2);
});
