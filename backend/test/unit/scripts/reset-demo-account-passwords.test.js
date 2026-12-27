import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/demo_password_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");

const { parseArgs } =
    await import("../../../scripts/reset-demo-account-passwords.js");
const {
    DEMO_APPLICATION_STATUS_KEYS,
    demoSeedApplicantUserId,
    demoSeedObjectId
} = await import("../../../scripts/lib/demo-seed-identities.js");

test("demo password reconciliation validates apply confirmation and dataset", () => {
    assert.deepEqual(parseArgs([]), {
        apply: false,
        confirmDb: null,
        dataset: "ascendra-demo-v1",
        help: false
    });
    assert.deepEqual(
        parseArgs([
            "--apply",
            "--confirm-db",
            "ascendra_dev",
            "--dataset",
            "ascendra-standard-v1"
        ]),
        {
            apply: true,
            confirmDb: "ascendra_dev",
            dataset: "ascendra-standard-v1",
            help: false
        }
    );
    assert.throws(
        () => parseArgs(["--apply", "--confirm-db", "other_database"]),
        /requires --confirm-db ascendra_dev/
    );
    assert.throws(() => parseArgs(["--dataset", "x"]), /3-51 character/);
});

test("applicant account IDs share the extended-seed identity scheme", () => {
    assert.deepEqual(DEMO_APPLICATION_STATUS_KEYS, [
        "pending",
        "rejected",
        "suspended",
        "deactivated",
        "pending-5"
    ]);
    const first = demoSeedApplicantUserId(
        "ascendra-demo-v1",
        "organization",
        "pending"
    );
    const repeated = demoSeedObjectId(
        "ascendra-demo-v1",
        "applicant-user",
        "organization:pending"
    );
    assert.equal(String(first), String(repeated));
    assert.notEqual(
        String(first),
        String(
            demoSeedApplicantUserId(
                "ascendra-demo-v1",
                "organization",
                "rejected"
            )
        )
    );
});
