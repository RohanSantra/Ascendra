// Real trainer/admin UI and API workflow. Disposable data, no workers or provider calls.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
process.env.CLIENT_URL = "http://127.0.0.1:4176";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/trainer_matching_uat_only";
process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.SMTP_HOST = "smtp.example.invalid";
process.env.SMTP_USER = "test-only";
process.env.SMTP_PASSWORD = "test-only";
const { default: mongoose } = await import("mongoose");
const { default: bcrypt } = await import("bcryptjs");
const { default: app } = await import("../../src/app.js");
const { startTestDatabase, stopTestDatabase } =
    await import("../helpers/database.js");
const { startFrontendServer } = await import("../helpers/frontendServer.js");
const model = (name) => mongoose.model(name),
    oid = () => new mongoose.Types.ObjectId();
let server;
let frontendServer;
try {
    await startTestDatabase();
    await Promise.all(
        Object.values(mongoose.models).map((Model) => Model.init())
    );
    const org = oid(),
        trainer = oid(),
        admin = oid();
    const passwordHash = await bcrypt.hash("Matching-test-only-password!", 4);
    await model("User").collection.insertMany(
        [
            [trainer, "Trainer"],
            [admin, "Admin"]
        ].map(([_id, lastName]) => ({
            _id,
            firstName: "Live",
            lastName,
            email: `matching.${lastName.toLowerCase()}@example.test`,
            passwordHash,
            status: "active",
            platformRole: "user",
            platformPermissions: []
        }))
    );
    await model("Organization").collection.insertOne({
        _id: org,
        name: "Isolated trainer matching organization",
        slug: "trainer-matching-browser",
        status: "active",
        createdBy: trainer
    });
    await model("OrganizationMembership").collection.insertMany(
        [
            [trainer, "trainer"],
            [admin, "admin"]
        ].map(([user, role]) => ({
            org,
            user,
            role,
            status: "approved",
            createdAt: new Date(),
            joinedAt: new Date()
        }))
    );
    await model("TrainerProfile").create({
        org,
        user: trainer,
        approval: { status: "pending" },
        availability: { maxConcurrentTrainings: 1, status: "available" }
    });
    process.env.TRAINER_MATCHING_ORG_ID = String(org);
    await new Promise((resolve, reject) => {
        server = app.listen(5016, "127.0.0.1", resolve);
        server.once("error", reject);
    });
    frontendServer = await startFrontendServer({
        port: 4176,
        apiUrl: "http://127.0.0.1:5016/api/v1"
    });
    const childEnv = { ...process.env };
    delete childEnv.NO_COLOR;
    const code = await new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [
                "node_modules/@playwright/test/cli.js",
                "test",
                "--config=test/config/playwright.trainer-matching.live.config.js"
            ],
            {
                cwd: fileURLToPath(
                    new URL("../../../frontend/", import.meta.url)
                ),
                stdio: "inherit",
                windowsHide: true,
                env: childEnv
            }
        );
        child.once("error", reject);
        child.once("exit", resolve);
    });
    process.exitCode = code ?? 1;
    if (code === 0) {
        const evidence = await model("CompetencyEvidence")
            .findOne({ org, user: trainer })
            .lean();
        assert.equal(evidence.verification.status, "verified");
        assert.equal(evidence.competencies.length, 1);
        assert.equal(evidence.skills.length, 1);
        const profile = await model("TrainerProfile")
            .findOne({ org, user: trainer })
            .lean();
        assert.equal(profile.evidenceStats.verified, 1);
        assert.equal(profile.approval.status, "approved");
        assert.equal(profile.availability.activeTrainings, 1);
        assert.equal(await model("MatchRun").countDocuments({ org }), 1);
        assert.equal(
            await model("TrainerAssignment").countDocuments({
                org,
                trainer,
                status: "assigned"
            }),
            1
        );
        process.stdout.write(
            "Phase 6 persisted linked evidence, recomputation, approval, match and capacity assertions passed.\n"
        );
    }
} finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await frontendServer?.stop();
    await stopTestDatabase();
}
