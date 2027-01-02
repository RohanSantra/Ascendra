import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/manual_guide_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");

const { parseArgs, renderManualTestGuide } =
    await import("../../../scripts/generate-manual-test-guide.js");

test("manual guide accepts a dataset and rejects malformed arguments", () => {
    assert.deepEqual(parseArgs(["--dataset=manual-test"]), {
        dataset: "manual-test",
        help: false
    });
    assert.throws(() => parseArgs(["--dataset"]), /requires a dataset/);
    assert.throws(() => parseArgs(["--upload"]), /Unknown manual-guide/);
});

test("manual guide lists only useful account and scenario details, never credentials", () => {
    const guide = renderManualTestGuide({
        dataset: "manual-test",
        generatedAt: "2026-01-01T00:00:00.000Z",
        organizations: [
            { name: "Synthetic Academy", slug: "synthetic-academy" }
        ],
        accounts: [
            {
                organization: "Synthetic Academy",
                role: "trainee",
                name: "Test Learner",
                email: "learner@example.test"
            },
            {
                organization: "Synthetic Academy Application",
                role: "applicant (pending)",
                name: "Demo Applicant",
                email: "applicant@example.test"
            }
        ],
        courses: [
            {
                organization: "Synthetic Academy",
                title: "MANUAL - Approval required",
                status: "published",
                enrollmentMode: "approval_required"
            }
        ],
        enrollments: [{ _id: "fixture-enrollment" }]
    });

    assert.match(guide, /learner@example\.test/);
    assert.match(guide, /applicant@example\.test/);
    assert.match(guide, /permission-free platform preview/);
    assert.match(guide, /approval_required/);
    assert.match(guide, /locally configured `DEMO_SEED_PASSWORD`/);
    assert.match(guide, /1 enrollment records/);
    assert.doesNotMatch(guide, /passwordHash|synthetic-password/);
});
