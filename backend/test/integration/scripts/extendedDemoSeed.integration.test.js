import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { demoSeedObjectId } from "../../../scripts/lib/demo-seed-identities.js";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/extended_seed_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");

const { default: mongoose } = await import("mongoose");
await import("../../../src/app.js");
const runFile = promisify(execFile);
const backend = fileURLToPath(new URL("../../../", import.meta.url));
const dataset = "extended-seed-regression";
const database = "extended_seed_regression";
const oid = () => new mongoose.Types.ObjectId();
const model = (name) => mongoose.model(name);
let replicaSet;

before(async () => {
    replicaSet = await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: "wiredTiger" }
    });
    await mongoose.connect(replicaSet.getUri(database));
    await model("Course").init();
});

after(async () => {
    await mongoose.disconnect();
    if (replicaSet) await replicaSet.stop();
});

/** Runs the actual CLI against this test's temporary replica set only. */
async function runSeeder(platformEmail, apply = false) {
    return runFile(
        process.execPath,
        [
            "scripts/seed-extended-demo-data.js",
            "--dataset",
            dataset,
            "--support-cases-per-org",
            "8",
            ...(apply ? ["--apply", "--confirm-db", database] : [])
        ],
        {
            cwd: backend,
            env: {
                ...process.env,
                NODE_ENV: "development",
                MONGODB_URI: replicaSet.getUri(database),
                INITIAL_ADMIN_EMAIL: platformEmail,
                BCRYPT_SALT_ROUNDS: "4",
                DEMO_SEED_PASSWORD: "SyntheticSeedTest@2026"
            },
            timeout: 30_000,
            maxBuffer: 2 * 1024 * 1024
        }
    );
}

test("extended seed scopes owned courses, creates admission fixtures and does not certify status-only completions", async () => {
    const courseIndexes = await model("Course").collection.indexes();
    assert.ok(
        courseIndexes.some(
            (index) =>
                index.name === "course_trainer_assignment_unique" &&
                index.unique &&
                index.key.trainerAssignment === 1
        ),
        "course fixture setup must retain the unique trainer assignment index"
    );
    const ids = Object.fromEntries(
        [
            "platform",
            "admin",
            "trainer",
            "trainee",
            "org",
            "course",
            "assessment",
            "enrollment"
        ].map((name) => [name, oid()])
    );
    ids.admin = demoSeedObjectId(dataset, "users", "org-001:admin");
    ids.trainer = demoSeedObjectId(dataset, "users", "org-001:trainer-001");
    ids.trainee = demoSeedObjectId(dataset, "users", "org-001:trainee-0001");
    ids.org = demoSeedObjectId(dataset, "organizations", "org-001");
    ids.course = demoSeedObjectId(dataset, "courses", "org-001:course-1");
    ids.invitationCourse = demoSeedObjectId(
        dataset,
        "courses",
        "org-001:course-2"
    );
    const traineeIds = [
        ids.trainee,
        ...["0002", "0003", "0004", "0005", "0006"].map((index) =>
            demoSeedObjectId(dataset, "users", `org-001:trainee-${index}`)
        )
    ];
    const now = new Date();
    const platformEmail = "platform@seed-regression.test";

    // Establish only the base dataset prerequisites; all extended records are
    // generated and validated by the real CLI's model insertion paths.
    await model("User").collection.insertMany([
        {
            _id: ids.platform,
            firstName: "Platform",
            lastName: "Operator",
            email: platformEmail,
            platformRole: "platform_admin",
            platformPermissions: ["manage_administrators"],
            status: "active"
        },
        ...["admin", "trainer"].map((role) => ({
            _id: ids[role],
            firstName: "Demo",
            lastName: role,
            email: `${role}@${dataset}.test`,
            platformRole: "user",
            status: "active"
        })),
        ...traineeIds.map((id, index) => ({
            _id: id,
            firstName: "Demo",
            lastName: `trainee-${index + 1}`,
            email: `trainee-${index + 1}@${dataset}.test`,
            platformRole: "user",
            status: "active"
        }))
    ]);
    await model("Organization").collection.insertOne({
        _id: ids.org,
        name: "Seed Regression Organization",
        slug: `demo-${dataset}-seed-regression-organization-001`,
        status: "active",
        createdBy: ids.admin,
        createdAt: now,
        updatedAt: now
    });
    await model("OrganizationMembership").collection.insertMany([
        ...["admin", "trainer"].map((role) => ({
            _id: oid(),
            org: ids.org,
            user: ids[role],
            role,
            status: "approved",
            requestedAt: now,
            approvedAt: now,
            approvedBy: ids.admin,
            joinedAt: now,
            endedAt: null,
            createdAt: now,
            updatedAt: now
        })),
        ...traineeIds.map((user) => ({
            _id: oid(),
            org: ids.org,
            user,
            role: "trainee",
            status: "approved",
            requestedAt: now,
            approvedAt: now,
            approvedBy: ids.admin,
            joinedAt: now,
            endedAt: null,
            createdAt: now,
            updatedAt: now
        }))
    ]);
    await model("Course").collection.insertOne({
        _id: ids.course,
        org: ids.org,
        trainer: ids.trainer,
        trainerAssignment: oid(),
        title: "Seed Regression Course",
        status: "published",
        enrollmentMode: "approval_required",
        startDate: now,
        endDate: new Date(now.getTime() + 86400000),
        createdAt: now,
        updatedAt: now
    });
    await model("Course").collection.insertMany([
        {
            _id: ids.invitationCourse,
            org: ids.org,
            trainer: ids.trainer,
            trainerAssignment: oid(),
            title: "Seed Invitation Course",
            status: "published",
            enrollmentMode: "invitation_only",
            startDate: now,
            endDate: new Date(now.getTime() + 86400000),
            createdAt: now,
            updatedAt: now
        },
        {
            _id: oid(),
            org: ids.org,
            trainer: ids.trainer,
            trainerAssignment: oid(),
            title: "Manually created course in demo tenant",
            status: "published",
            enrollmentMode: "approval_required",
            createdAt: now,
            updatedAt: now
        }
    ]);
    await model("Enrollment").collection.insertOne({
        _id: ids.enrollment,
        org: ids.org,
        course: ids.course,
        trainee: ids.trainee,
        status: "completed",
        enrolledAt: now,
        completedAt: now,
        createdAt: now,
        updatedAt: now
    });
    await model("Enrollment").collection.insertOne({
        _id: oid(),
        org: ids.org,
        course: ids.invitationCourse,
        trainee: traineeIds[1],
        status: "in_progress",
        enrolledAt: now,
        createdAt: now,
        updatedAt: now
    });
    await model("Assessment").collection.insertOne({
        _id: ids.assessment,
        org: ids.org,
        course: ids.course,
        createdBy: ids.trainer,
        title: "Source assessment",
        status: "published",
        questions: [
            {
                questionId: "retained-answer",
                questionText: "Which answer is correct?",
                options: [
                    { optionId: "first", text: "Incorrect" },
                    { optionId: "second", text: "Correct" }
                ],
                correctOptionId: "second",
                marks: 2,
                explanation: "Preserve the original answer."
            }
        ],
        createdAt: now,
        updatedAt: now
    });

    const ordinaryAssessment = await model("Assessment")
        .findById(ids.assessment)
        .lean();
    assert.equal(ordinaryAssessment.questions[0].correctOptionId, undefined);

    const preview = await runSeeder(platformEmail);
    assert.match(
        preview.stdout,
        /Dry run complete\. No records were written\./
    );
    assert.equal(await model("QuestionBankQuestion").countDocuments(), 0);
    assert.equal(await model("ProfessionalProfile").countDocuments(), 0);

    const applied = await runSeeder(platformEmail, true);
    assert.match(applied.stdout, /Extended demo seeding completed\./);
    const bank = await model("QuestionBankQuestion")
        .findOne({ course: ids.course })
        .select("+question.correctOptionId")
        .lean();
    assert.equal(bank.question.correctOptionId, "second");
    assert.equal(bank.question.marks, 2);
    assert.equal(bank.question.explanation, "Preserve the original answer.");
    await new (model("QuestionBankQuestion"))(bank).validate();
    assert.equal(
        await model("Certificate").countDocuments({ course: ids.course }),
        0,
        "completion status alone must not generate a certificate"
    );
    assert.deepEqual(
        (
            await model("CourseEnrollmentRequest")
                .find({ course: ids.course })
                .distinct("status")
        ).sort(),
        ["approved", "cancelled", "pending", "rejected", "resolved"]
    );
    assert.deepEqual(
        (
            await model("CourseEnrollmentInvitation")
                .find({ course: ids.invitationCourse })
                .distinct("status")
        ).sort(),
        ["accepted", "cancelled", "declined", "pending", "resolved", "revoked"]
    );
    assert.equal(
        await model("CourseEnrollmentRequest").countDocuments({
            course: { $nin: [ids.course] }
        }),
        0,
        "the extended stage must not seed manually created courses"
    );
    assert.equal(
        await model("QuestionnaireResponse").countDocuments({
            course: ids.course
        }),
        1
    );
    assert.equal(await model("SupportCase").countDocuments(), 28);
    const settings = await model("PlatformSettings")
        .findOne({ key: "platform" })
        .lean();
    assert.ok(settings.createdAt instanceof Date);
    assert.ok(settings.updatedAt instanceof Date);

    const repeated = await runSeeder(platformEmail, true);
    assert.match(repeated.stdout, /Extended demo seeding completed\./);
    assert.equal(
        await model("QuestionBankQuestion").countDocuments({
            course: ids.course
        }),
        1
    );
    assert.equal(
        await model("Certificate").countDocuments({ course: ids.course }),
        0
    );
    assert.equal(await model("Session").countDocuments({ isActive: true }), 0);
    assert.deepEqual(
        await model("PlatformSettings").findOne({ key: "platform" }).lean(),
        settings
    );

    // Loading answers for a development-only copy must not relax default reads.
    const ordinaryBank = await model("QuestionBankQuestion")
        .findById(bank._id)
        .lean();
    assert.equal(ordinaryBank.question.correctOptionId, undefined);
    assert.equal(
        (await model("Assessment").findById(ids.assessment).lean()).questions[0]
            .correctOptionId,
        undefined
    );
});
