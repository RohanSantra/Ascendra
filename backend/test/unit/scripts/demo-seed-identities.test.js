import test from "node:test";
import assert from "node:assert/strict";
import {
    demoSeedObjectId,
    isDemoSeedApplication,
    isDemoSeedCoreUser,
    isDemoSeedCourse,
    isDemoSeedOrganization
} from "../../../scripts/lib/demo-seed-identities.js";

const dataset = "demo-identity-regression";
const organization = {
    _id: demoSeedObjectId(dataset, "organizations", "org-001"),
    slug: "demo-demo-identity-regression-manual-academy-001"
};

test("seed ownership requires the deterministic organization and course IDs", () => {
    assert.equal(isDemoSeedOrganization(dataset, organization), true);
    assert.equal(
        isDemoSeedOrganization(dataset, {
            ...organization,
            _id: demoSeedObjectId(dataset, "organizations", "manual-org")
        }),
        false
    );
    assert.equal(
        isDemoSeedOrganization("another-dataset", organization),
        false
    );

    assert.equal(
        isDemoSeedCourse(
            dataset,
            organization,
            demoSeedObjectId(dataset, "courses", "org-001:course-1")
        ),
        true
    );
    assert.equal(
        isDemoSeedCourse(
            dataset,
            organization,
            demoSeedObjectId(dataset, "courses", "manually-created-course")
        ),
        false
    );
});

test("seed ownership recognizes only deterministic core members and applications", () => {
    const seededUser = demoSeedObjectId(
        dataset,
        "users",
        "org-001:trainee-0001"
    );
    assert.equal(isDemoSeedCoreUser(dataset, organization, seededUser), true);
    assert.equal(
        isDemoSeedCoreUser(
            dataset,
            organization,
            demoSeedObjectId(dataset, "users", "manual-user")
        ),
        false
    );

    const applicationId = demoSeedObjectId(
        dataset,
        "application-organization",
        `${String(organization._id)}:rejected`
    );
    assert.equal(
        isDemoSeedApplication(dataset, organization._id, applicationId),
        true
    );
    assert.equal(
        isDemoSeedApplication(
            dataset,
            organization._id,
            demoSeedObjectId(dataset, "application-organization", "manual")
        ),
        false
    );
});
