import { createHash } from "node:crypto";
import mongoose from "mongoose";

const MAX_ORGANIZATIONS = 50;
const MAX_REQUIREMENTS_PER_ORGANIZATION = 200;
const MAX_TRAINERS_PER_ORGANIZATION = 40;
const MAX_TRAINEES_PER_ORGANIZATION = 200;
const coreUserIdsByOrganization = new Map();
export const DEMO_APPLICATION_STATUS_KEYS = Object.freeze([
    "pending",
    "rejected",
    "suspended",
    "deactivated",
    "pending-5"
]);

export function demoSeedObjectId(dataset, collection, key) {
    return new mongoose.Types.ObjectId(
        createHash("sha256")
            .update(`${dataset}:${collection}:${key}`)
            .digest("hex")
            .slice(0, 24)
    );
}

function organizationIndex(organization) {
    const match = String(organization?.slug ?? "").match(/-(\d{3})$/);
    if (!match) return null;
    const index = Number(match[1]);
    return index >= 1 && index <= MAX_ORGANIZATIONS ? index : null;
}

export function isDemoSeedOrganization(dataset, organization) {
    const index = organizationIndex(organization);
    if (index === null) return false;

    const key = `org-${String(index).padStart(3, "0")}`;
    return (
        String(organization._id) ===
        String(demoSeedObjectId(dataset, "organizations", key))
    );
}

export function isDemoSeedCoreUser(dataset, organization, userId) {
    const index = organizationIndex(organization);
    if (index === null || !isDemoSeedOrganization(dataset, organization))
        return false;

    const cacheKey = `${dataset}:${String(organization._id)}`;
    let userIds = coreUserIdsByOrganization.get(cacheKey);
    if (!userIds) {
        const organizationKey = `org-${String(index).padStart(3, "0")}`;
        const keys = [
            `${organizationKey}:admin`,
            ...Array.from(
                { length: MAX_TRAINERS_PER_ORGANIZATION },
                (_, trainerIndex) =>
                    `${organizationKey}:trainer-${String(trainerIndex + 1).padStart(3, "0")}`
            ),
            ...Array.from(
                { length: MAX_TRAINEES_PER_ORGANIZATION },
                (_, traineeIndex) =>
                    `${organizationKey}:trainee-${String(traineeIndex + 1).padStart(4, "0")}`
            )
        ];
        userIds = new Set(
            keys.map((key) => String(demoSeedObjectId(dataset, "users", key)))
        );
        coreUserIdsByOrganization.set(cacheKey, userIds);
    }
    return userIds.has(String(userId));
}

export function demoSeedApplicantUserId(dataset, organizationId, statusKey) {
    return demoSeedObjectId(
        dataset,
        "applicant-user",
        `${String(organizationId)}:${statusKey}`
    );
}

export function isDemoSeedApplication(dataset, organizationId, applicationId) {
    return DEMO_APPLICATION_STATUS_KEYS.some(
        (status) =>
            String(applicationId) ===
            String(
                demoSeedObjectId(
                    dataset,
                    "application-organization",
                    `${String(organizationId)}:${status}`
                )
            )
    );
}

export function isDemoSeedCourse(dataset, organization, courseId) {
    const index = organizationIndex(organization);
    if (index === null || !isDemoSeedOrganization(dataset, organization))
        return false;

    const organizationKey = `org-${String(index).padStart(3, "0")}`;
    for (
        let courseIndex = 1;
        courseIndex <= MAX_REQUIREMENTS_PER_ORGANIZATION;
        courseIndex += 1
    ) {
        if (
            String(courseId) ===
            String(
                demoSeedObjectId(
                    dataset,
                    "courses",
                    `${organizationKey}:course-${courseIndex}`
                )
            )
        ) {
            return true;
        }
    }

    return false;
}
