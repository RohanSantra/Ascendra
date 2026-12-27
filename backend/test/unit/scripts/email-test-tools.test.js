import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/email_tools_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
process.env.EMAIL_PROVIDER = "smtp";
process.env.SMTP_HOST = "smtp.example.test";
process.env.SMTP_PORT = "587";
process.env.SMTP_USER = "synthetic-user";
process.env.SMTP_PASSWORD = "synthetic-password";
process.env.EMAIL_FROM = "Ascendra <no-reply@example.test>";

const { updateEnvironmentFile } =
    await import("../../../scripts/setup-ethereal-email.js");
const {
    parseArgs: parseVerifyArgs,
    verifyEmail
} =
    await import("../../../scripts/verify-email.js");

test("Ethereal setup updates only provider settings and preserves other local environment values", () => {
    const updated = updateEnvironmentFile(
        "CLIENT_URL=http://localhost:3000\r\nEMAIL_PROVIDER=smtp\r\nSMTP_USER=old\r\n",
        {
            EMAIL_PROVIDER: "ethereal",
            SMTP_USER: "test-user",
            ETHEREAL_PASSWORD: "test-password"
        }
    );

    assert.match(updated, /CLIENT_URL=http:\/\/localhost:3000/);
    assert.match(updated, /EMAIL_PROVIDER=ethereal/);
    assert.match(updated, /SMTP_USER=test-user/);
    assert.match(updated, /ETHEREAL_PASSWORD=test-password/);
    assert.equal((updated.match(/^EMAIL_PROVIDER=/gm) ?? []).length, 1);
    assert.ok(updated.includes("\r\n"));
});

test("email verification requires an explicit recipient before a real SMTP test send", async () => {
    assert.deepEqual(parseVerifyArgs([]), {
        sendTest: false,
        to: null,
        help: false
    });
    assert.deepEqual(
        parseVerifyArgs(["--send-test", "--to", "qa@example.test"]),
        {
            sendTest: true,
            to: "qa@example.test",
            help: false
        }
    );
    assert.throws(
        () => parseVerifyArgs(["--to", "qa@example.test"]),
        /only valid with --send-test/
    );
    assert.throws(
        () => parseVerifyArgs(["--send-test", "--to"]),
        /requires a recipient/
    );
    await assert.rejects(
        verifyEmail({ sendTest: true, to: null, help: false }),
        /specify the recipient explicitly/
    );
});
