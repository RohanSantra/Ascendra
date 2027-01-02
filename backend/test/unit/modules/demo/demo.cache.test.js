import assert from "node:assert/strict";
import test from "node:test";
import {
    getDemoCache,
    invalidateDemoCache,
    setDemoCache
} from "../../../../src/modules/demo/demo.cache.js";

test("demo cache clones values and bounds its entry count", () => {
    invalidateDemoCache();
    const value = { roles: ["trainee"] };
    setDemoCache("cloned", value, 1_000);
    value.roles.push("admin");
    const cached = getDemoCache("cloned");
    assert.deepEqual(cached, { roles: ["trainee"] });
    cached.roles.push("trainer");
    assert.deepEqual(getDemoCache("cloned"), { roles: ["trainee"] });

    for (let index = 0; index < 25; index += 1) {
        setDemoCache(`entry-${index}`, index, 1_000);
    }
    assert.equal(getDemoCache("cloned"), undefined);
    assert.equal(getDemoCache("entry-24"), 24);
    invalidateDemoCache();
});

test("demo cache removes expired entries and supports explicit invalidation", async () => {
    invalidateDemoCache();
    setDemoCache("expired", "value", 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(getDemoCache("expired"), undefined);

    setDemoCache("eligible-accounts", ["account-id"], 1_000);
    invalidateDemoCache();
    assert.equal(getDemoCache("eligible-accounts"), undefined);
});
