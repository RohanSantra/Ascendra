import test from "node:test";
import assert from "node:assert/strict";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-support-service";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-support-service";

const { submitCase } =
    await import("../../../../src/modules/support/supportCase.submission.service.js");
const { default: PlatformSettings } =
    await import("../../../../src/modules/settings/platformSettings.model.js");

test("rejects platform administrator support submissions before database access", async (t) => {
    const settingsLookup = t.mock.method(PlatformSettings, "findOne", () => {
        throw new Error(
            "Platform administrators must not reach case creation."
        );
    });

    for (const scope of ["platform", "organization"]) {
        await assert.rejects(
            () =>
                submitCase(
                    {
                        userId: "507f1f77bcf86cd799439011",
                        platformRole: "platform_admin",
                        scope
                    },
                    {
                        subject: "Support request",
                        description: "A sufficiently detailed support request.",
                        category: "technical"
                    }
                ),
            (error) =>
                error.statusCode === 403 &&
                error.code === "PLATFORM_SUPPORT_SUBMISSION_FORBIDDEN"
        );
    }

    assert.equal(settingsLookup.mock.callCount(), 0);
});
