import assert from "node:assert/strict";
import test from "node:test";
import {
    rankRecommendedAccounts,
    scoreAccount
} from "../../../../src/modules/demo/demo.service.js";
import {
    DEFAULT_DEMO_ACCESS,
    normalizeDemoAccess
} from "../../../../src/modules/settings/settings.service.js";

const maps = (values = {}) =>
    Object.fromEntries(
        [
            "coursesByOrg",
            "membersByOrg",
            "enrollmentsByOrg",
            "coursesByTrainer",
            "assignmentsByTrainer",
            "enrollmentsByTrainee",
            "progressByTrainee",
            "attemptsByTrainee",
            "certificatesByTrainee"
        ].map((key) => [key, new Map(values[key] ?? [])])
    );

test("demo settings normalize missing values to disabled secure defaults", () => {
    assert.deepEqual(normalizeDemoAccess(undefined), {
        enabled: false,
        roles: { ...DEFAULT_DEMO_ACCESS.roles },
        entryPoints: { ...DEFAULT_DEMO_ACCESS.entryPoints }
    });
    assert.equal(
        normalizeDemoAccess({ enabled: true }).roles.platform_admin,
        false
    );
});

test("trainee recommendation scoring rewards representative learning records", () => {
    const trainee = {
        _id: "trainee-1",
        demoAccess: { role: "trainee", organization: "org-1" }
    };
    const score = scoreAccount(
        trainee,
        maps({
            enrollmentsByTrainee: [["trainee-1", 3]],
            progressByTrainee: [["trainee-1", 2]],
            attemptsByTrainee: [["trainee-1", 1]],
            certificatesByTrainee: [["trainee-1", 1]]
        })
    );
    assert.equal(score, 33);
});

test("recommendations pick one strongest account per enabled role deterministically", () => {
    const candidates = [
        {
            _id: "trainee-b",
            firstName: "Bea",
            lastName: "Learner",
            email: "bea@example.test",
            demoAccess: { role: "trainee", organization: "org-1" },
            organization: {
                _id: "org-1",
                name: "Sample Academy",
                slug: "sample"
            }
        },
        {
            _id: "trainee-a",
            firstName: "Ari",
            lastName: "Learner",
            email: "ari@example.test",
            demoAccess: { role: "trainee", organization: "org-1" },
            organization: {
                _id: "org-1",
                name: "Sample Academy",
                slug: "sample"
            }
        }
    ];
    const ranked = rankRecommendedAccounts(candidates, ["trainee"], maps());
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].id, "trainee-a");
    assert.equal(ranked[0].recommended, true);
    assert.equal(ranked[0].organization.name, "Sample Academy");
});
