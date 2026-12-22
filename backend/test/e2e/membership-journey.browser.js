// Disposable real UI/API/DB journey; no notification worker or provider calls.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
process.env.CLIENT_URL = "http://127.0.0.1:4177";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/final_membership_test_only";
process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
process.env.SMTP_HOST = "smtp.example.invalid";
process.env.NODE_ENV = "test";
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
        Object.values(mongoose.models).map((Model) => Model.init()),
    );
    const org = oid(),
        admin = oid(),
        learner = oid(),
        membership = oid();
    const passwordHash = await bcrypt.hash("Membership-test-only-password!", 4);
    await model("User").collection.insertMany(
        [
            [admin, "Admin"],
            [learner, "Learner"],
        ].map(([_id, lastName]) => ({
            _id,
            firstName: "Live",
            lastName,
            email: `membership.${lastName.toLowerCase()}@example.test`,
            passwordHash,
            status: "active",
            platformRole: "user",
            platformPermissions: [],
        })),
    );
    await model("Organization").collection.insertOne({
        _id: org,
        name: "Membership lifecycle test",
        slug: "membership-lifecycle-test",
        status: "active",
        createdBy: admin,
        createdAt: new Date(),
        updatedAt: new Date(),
    });
    await model("OrganizationMembership").collection.insertMany(
        [
            { org, user: admin, role: "admin" },
            { _id: membership, org, user: learner, role: "trainee" },
        ].map((row) => ({
            ...row,
            status: "approved",
            joinedAt: new Date(),
            approvedAt: new Date(),
            createdAt: new Date(),
            endedAt: null,
        })),
    );
    await model("ProfessionalDocument").collection.insertMany(
        ["resume", "certificate"].map((type) => ({
            user: learner,
            type,
            title: type,
            originalName: `${type}.pdf`,
            mimeType: "application/pdf",
            size: 100,
            uploadedAt: new Date(),
            storageKey: `raw:test-only/${type}.pdf`,
            resourceType: "raw",
        })),
    );
    process.env.MEMBERSHIP_ORG_ID = String(org);
    process.env.MEMBERSHIP_LEARNER_ID = String(learner);
    await new Promise((resolve, reject) => {
        server = app.listen(5017, "127.0.0.1", resolve);
        server.once("error", reject);
    });
    frontendServer = await startFrontendServer({
        port: 4177,
        apiUrl: "http://127.0.0.1:5017/api/v1"
    });
    const code = await new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [
                "node_modules/@playwright/test/cli.js",
                "test",
                "--config=test/config/playwright.membership.live.config.js",
            ],
            {
                cwd: fileURLToPath(
                    new URL("../../../frontend/", import.meta.url),
                ),
                stdio: "inherit",
                windowsHide: true,
                env: process.env,
            },
        );
        child.once("error", reject);
        child.once("exit", resolve);
    });
    process.exitCode = code ?? 1;
    if (code === 0) {
        const current = await model("OrganizationMembership")
            .findById(membership)
            .lean();
        assert.equal(current.status, "approved");
        assert.equal(current.endedAt, null);
        const history = await model("MembershipHistory")
            .find({ membership })
            .sort({ occurredAt: 1 })
            .lean();
        assert.deepEqual(
            history.map((event) => event.action),
            ["ended", "rejoined", "approved"],
        );
        assert.equal(
            history[1].before.endReason,
            "The agreed learning engagement has concluded.",
        );
        console.log(
            "Real membership UI/API/database end, revoke, reapply, approval and immutable history assertions passed.",
        );
    }
} finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await frontendServer?.stop();
    await stopTestDatabase();
}
