/**
 * @file demoIdentity.js
 * @module demo/demoIdentity.js
 * @description Resolves only the deterministic identities in seeded demo datasets.
 */

import { createHash } from "node:crypto";

const MAX_ORGANIZATIONS = 50;
const MAX_TRAINERS_PER_ORGANIZATION = 40;
const MAX_TRAINEES_PER_ORGANIZATION = 200;
const APPLICATION_STATUS_KEYS = [
    "pending",
    "rejected",
    "suspended",
    "deactivated",
    "pending-5"
];

/** Stable dataset namespace for the isolated platform preview identity. */
export const PLATFORM_DEMO_DATASET = "ascendra-demo-access-v1";

/**
 * Derives the MongoDB ObjectId used by the additive demo seed scripts.
 * @param {string} dataset - Seed dataset namespace.
 * @param {string} collection - Seeded collection name.
 * @param {string} key - Deterministic record key.
 * @returns {string} Stable 24-character hexadecimal identifier.
 */
export function demoSeedObjectId(dataset, collection, key) {
    return createHash("sha256")
        .update(`${dataset}:${collection}:${key}`)
        .digest("hex")
        .slice(0, 24);
}

function organizationIndex(organization) {
    const match = String(organization?.slug ?? "").match(/-(\d{3})$/);
    if (!match) return null;
    const index = Number(match[1]);
    return index >= 1 && index <= MAX_ORGANIZATIONS ? index : null;
}

/**
 * Confirms an organization ID and slug match a deterministic dataset identity.
 * @param {string} dataset - Seed dataset namespace.
 * @param {object} organization - Organization record with `_id` and `slug`.
 * @returns {boolean} Whether this is a seeded demo organization.
 */
export function isDemoSeedOrganization(dataset, organization) {
    const index = organizationIndex(organization);
    if (index === null) return false;
    const key = `org-${String(index).padStart(3, "0")}`;
    return (
        String(organization._id) ===
        demoSeedObjectId(dataset, "organizations", key)
    );
}

/**
 * Lists deterministic member IDs and roles for one seeded organization.
 * @param {string} dataset - Seed dataset namespace.
 * @param {object} organization - Seeded organization record.
 * @returns {Map<string, {role: string|null, kind: string}>} Seed identities.
 */
export function getDeterministicDemoMemberIds(dataset, organization) {
    const index = organizationIndex(organization);
    if (index === null || !isDemoSeedOrganization(dataset, organization))
        return new Map();

    const organizationKey = `org-${String(index).padStart(3, "0")}`;
    const identities = new Map();
    const add = (key, role) =>
        identities.set(demoSeedObjectId(dataset, "users", key), {
            role,
            kind: "core"
        });

    add(`${organizationKey}:admin`, "admin");
    for (
        let trainerIndex = 1;
        trainerIndex <= MAX_TRAINERS_PER_ORGANIZATION;
        trainerIndex += 1
    ) {
        add(
            `${organizationKey}:trainer-${String(trainerIndex).padStart(3, "0")}`,
            "trainer"
        );
    }
    for (
        let traineeIndex = 1;
        traineeIndex <= MAX_TRAINEES_PER_ORGANIZATION;
        traineeIndex += 1
    ) {
        add(
            `${organizationKey}:trainee-${String(traineeIndex).padStart(4, "0")}`,
            "trainee"
        );
    }
    for (const statusKey of APPLICATION_STATUS_KEYS) {
        const userId = demoSeedObjectId(
            dataset,
            "applicant-user",
            `${String(organization._id)}:${statusKey}`
        );
        identities.set(userId, { role: null, kind: "applicant" });
    }
    return identities;
}

/**
 * Returns the stable ID of the permission-free platform demo identity.
 * @returns {string} Stable 24-character hexadecimal identifier.
 */
export function demoPlatformAccountId() {
    return demoSeedObjectId(
        PLATFORM_DEMO_DATASET,
        "users",
        "platform-admin-demo"
    );
}
