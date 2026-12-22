// Real author/learner UI and API workflow. Disposable data, no workers or provider calls.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
process.env.CLIENT_URL = "http://127.0.0.1:4175";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/assessment_workflows_uat_only";
process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.SMTP_HOST = "smtp.example.invalid";
process.env.SMTP_USER = "test-only";
process.env.SMTP_PASSWORD = "test-only";
const { default: mongoose } = await import("mongoose");
const { default: bcrypt } = await import("bcryptjs");
const { default: app } = await import("../../src/app.js");
const { startTestDatabase, stopTestDatabase } = await import("../helpers/database.js");
const { startFrontendServer } = await import("../helpers/frontendServer.js");
const model = (name) => mongoose.model(name), oid = () => new mongoose.Types.ObjectId();
let server;
let frontendServer;
try {
    await startTestDatabase(); await Promise.all(Object.values(mongoose.models).map((Model) => Model.init()));
    const org = oid(), trainer = oid(), learner = oid(), course = new mongoose.Types.ObjectId("111111111111111111111111");
    const passwordHash = await bcrypt.hash("Assessment-test-only-password!", 4);
    await model("User").collection.insertMany([[trainer, "Trainer"], [learner, "Learner"]].map(([_id, lastName]) => ({ _id, firstName: "Live", lastName, email: `assessment.${lastName.toLowerCase()}@example.test`, passwordHash, status: "active", platformRole: "user", platformPermissions: [] })));
    await model("Organization").collection.insertOne({ _id: org, name: "Isolated assessment organization", slug: "assessment-workflows-browser", status: "active", createdBy: trainer });
    await model("OrganizationMembership").collection.insertMany([[trainer, "trainer"], [learner, "trainee"]].map(([user, role]) => ({ org, user, role, status: "approved", createdAt: new Date(), joinedAt: new Date() })));
    await model("Course").collection.insertOne({ _id: course, org, trainer, trainerAssignment: oid(), title: "Real assessment workflow course", status: "published", curriculumEnabled: false, startDate: new Date("2026-11-01"), endDate: new Date("2026-12-01") });
    await model("Enrollment").collection.insertOne({ org, course, trainee: learner, status: "enrolled", enrolledAt: new Date() });
    await new Promise((resolve, reject) => { server = app.listen(5015, "127.0.0.1", resolve); server.once("error", reject); });
    frontendServer = await startFrontendServer({ port: 4175, apiUrl: "http://127.0.0.1:5015/api/v1" });
    const childEnv = { ...process.env }; delete childEnv.NO_COLOR;
    const code = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", "--config=test/config/playwright.assessments.live.config.js"], { cwd: fileURLToPath(new URL("../../../frontend/", import.meta.url)), stdio: "inherit", windowsHide: true, env: childEnv });
        child.once("error", reject); child.once("exit", resolve);
    });
    process.exitCode = code ?? 1;
    if (code === 0) {
        assert.equal(await model("Assessment").countDocuments({ course, status: "published" }), 1);
        assert.equal(await model("QuestionBankQuestion").countDocuments({ course }), 1);
        const attempt = await model("AssessmentAttempt").findOne({ course, trainee: learner }).lean();
        assert.equal(attempt.status, "evaluated"); assert.equal(attempt.percentage, 100); assert.equal(attempt.attemptNumber, 1);
        assert.equal(await model("Questionnaire").countDocuments({ course, status: "published" }), 1);
        assert.equal(await model("QuestionnaireResponse").countDocuments({ course, trainee: learner, status: "submitted" }), 1);
        assert.equal(await model("AuditLog").countDocuments({ action: "questionnaire.response_submitted" }), 1);
        process.stdout.write("Phase 5 persisted assessment, bank, response and audit assertions passed.\n");
    }
} finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await frontendServer?.stop();
    await stopTestDatabase();
}
