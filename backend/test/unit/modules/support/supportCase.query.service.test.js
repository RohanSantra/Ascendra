import test from "node:test";
import assert from "node:assert/strict";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-support-query";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-support-query";

const { listCases } =
    await import("../../../../src/modules/support/supportCase.query.service.js");
const { default: SupportCase } =
    await import("../../../../src/modules/support/supportCase.model.js");

test("defaults platform administrator case listings to the support inbox", async (t) => {
    const userId = "507f1f77bcf86cd799439011";
    let queryFilter;

    t.mock.method(SupportCase, "find", (filter) => {
        queryFilter = filter;

        return {
            select() {
                return this;
            },
            sort() {
                return this;
            },
            skip() {
                return this;
            },
            limit() {
                return this;
            },
            lean: async () => []
        };
    });
    t.mock.method(SupportCase, "countDocuments", async () => 0);

    await listCases(
        {
            scope: "platform",
            userId,
            platformRole: "platform_admin",
            platformPermissions: []
        },
        { page: 1, limit: 15 }
    );

    assert.deepEqual(queryFilter, {
        scope: "platform",
        $or: [{ confidential: false }],
        reporter: { $ne: userId }
    });
});
