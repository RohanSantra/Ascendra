// Runs the real UI/API journey against a disposable replica set. No production
// database, outbox worker or provider request is used by this harness.
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
process.env.CLIENT_URL = "http://127.0.0.1:4174";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/learning_journey_uat_only";
process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.CLOUDINARY_CLOUD_NAME = "learning-test-cloud";
process.env.CLOUDINARY_API_KEY = "test-only-key";
process.env.CLOUDINARY_API_SECRET = randomBytes(32).toString("hex");
const { default: mongoose } = await import("mongoose");
const { default: bcrypt } = await import("bcryptjs");
const { default: app } = await import("../../src/app.js");
const { startTestDatabase, stopTestDatabase } = await import("../helpers/database.js");
const { startFrontendServer } = await import("../helpers/frontendServer.js");
const model = (name) => mongoose.model(name),
    oid = () => new mongoose.Types.ObjectId();
let server;
let frontendServer;
try {
    await startTestDatabase();
    await Promise.all(Object.values(mongoose.models).map((Model) => Model.init()));
    const org = oid(),
        learner = oid(),
        trainer = oid(),
        course = new mongoose.Types.ObjectId("111111111111111111111111"),
        enrollment = oid(),
        materials = [oid(), oid()];
    await model("User").collection.insertMany([
        {
            _id: learner,
            firstName: "Live",
            lastName: "Learner",
            email: "learning.learner@example.test",
            passwordHash: await bcrypt.hash("Learning-test-only-password!", 4),
            status: "active",
            platformRole: "user",
            platformPermissions: []
        },
        {
            _id: trainer,
            firstName: "Live",
            lastName: "Trainer",
            email: "learning.trainer@example.test",
            status: "active",
            platformRole: "user"
        }
    ]);
    await model("Organization").collection.insertOne({
        _id: org,
        name: "Isolated browser organization",
        slug: "isolated-browser",
        status: "active",
        createdBy: trainer
    });
    await model("OrganizationMembership").collection.insertMany([
        {
            org,
            user: learner,
            role: "trainee",
            status: "approved",
            createdAt: new Date(),
            joinedAt: new Date()
        },
        {
            org,
            user: trainer,
            role: "trainer",
            status: "approved",
            createdAt: new Date(),
            joinedAt: new Date()
        }
    ]);
    await model("Course").collection.insertOne({
        _id: course,
        org,
        title: "Real API study journey",
        description: "Isolated UI and API learning verification",
        trainer,
        trainerAssignment: oid(),
        status: "published",
        curriculumEnabled: true,
        startDate: new Date("2026-11-01"),
        endDate: new Date("2026-12-01")
    });
    await model("Enrollment").collection.insertOne({
        _id: enrollment,
        org,
        course,
        trainee: learner,
        status: "enrolled",
        enrolledAt: new Date(),
        curriculumVersion: 1
    });
    const sections = [
        {
            id: "section",
            title: "Learning foundation",
            modules: [
                {
                    id: "module",
                    title: "Practical study",
                    lessons: materials.map((material, index) => ({
                        id: `lesson-${index + 1}`,
                        title: `Live lesson ${index + 1}`,
                        required: true,
                        materials: [material]
                    }))
                }
            ]
        }
    ];
    await model("CourseCurriculum").collection.insertOne({
        org,
        course,
        revision: 2,
        publishedVersion: 1,
        sections,
        requiredAssessments: [],
        updatedBy: trainer
    });
    await model("CurriculumSnapshot").collection.insertOne({
        org,
        course,
        version: 1,
        sections,
        requiredAssessments: [],
        publishedBy: trainer
    });
    await model("CourseMaterial").create(
        materials.map((_id, index) => ({
            _id,
            org,
            course,
            title: `Live reading ${index + 1}`,
            materialType: "pdf",
            status: "active",
            uploadedBy: trainer,
            file: {
                storageProvider: "cloudinary",
                storageKey: `raw:${randomUUID()}.pdf`,
                originalName: `reading-${index + 1}.pdf`,
                mimeType: "application/pdf",
                size: 16,
                format: "pdf",
                uploadedAt: new Date()
            }
        }))
    );
    await new Promise((resolve, reject) => {
        server = app.listen(5013, "127.0.0.1", resolve);
        server.once("error", reject);
    });
    frontendServer = await startFrontendServer({
        port: 4174,
        apiUrl: "http://127.0.0.1:5013/api/v1"
    });
    const frontend = fileURLToPath(new URL("../../../frontend/", import.meta.url));
    const code = await new Promise((resolve, reject) => {
        const childEnv = { ...process.env, VITE_API_BASE_URL: "http://127.0.0.1:5013/api/v1" };
        delete childEnv.NO_COLOR;
        const child = spawn(
            process.execPath,
            [
                "node_modules/@playwright/test/cli.js",
                "test",
                "--config=test/config/playwright.learning.live.config.js"
            ],
            { cwd: frontend, stdio: "inherit", windowsHide: true, env: childEnv }
        );
        child.once("error", reject);
        child.once("exit", resolve);
    });
    process.exitCode = code ?? 1;
} finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await frontendServer?.stop();
    await stopTestDatabase();
}
