#!/usr/bin/env node

/** Idempotently marks only deterministic demo seed accounts for public exploration. */
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import {
    connectDatabase,
    disconnectDatabase,
    env
} from "../src/config/index.js";
import User from "../src/modules/auth/user.model.js";
import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import {
    demoSeedObjectId,
    isDemoSeedCoreUser,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const DEFAULT_DATASET = "ascendra-demo-v1";
const PLATFORM_DEMO_DATASET = "ascendra-demo-access-v1";
const PLATFORM_DEMO_EMAIL = "platform-demo@demo.ascendra.invalid";

function parseArgs(argv) {
    const result = { apply: false, confirmDb: null, dataset: DEFAULT_DATASET };
    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") result.apply = true;
        else if (["--confirm-db", "--dataset"].includes(token)) {
            const value = argv[++index];
            if (!value || value.startsWith("--"))
                throw new Error(`Missing value for ${token}.`);
            if (token === "--confirm-db") result.confirmDb = value;
            else result.dataset = value;
        } else if (token === "--help" || token === "-h") result.help = true;
        else throw new Error(`Unknown option: ${token}`);
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(result.dataset)) {
        throw new Error("--dataset must be a 3-51 character seed namespace.");
    }
    if (result.apply && !result.confirmDb) {
        throw new Error("--apply requires --confirm-db <exact-database-name>.");
    }
    return result;
}

async function seedDemoAccess(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);
    if (options.help) {
        console.log(
            "Demo access designation (additive, idempotent)\n  node scripts/seed-demo-access.js [--dataset NAME] [--apply --confirm-db DB]"
        );
        return;
    }
    if (options.apply && env.nodeEnv !== "development") {
        throw new Error(
            "Refusing demo account designation unless NODE_ENV=development."
        );
    }
    await connectDatabase();
    try {
        const databaseName = mongoose.connection.name;
        if (options.apply && options.confirmDb !== databaseName) {
            throw new Error(
                `Database confirmation mismatch. Connected database is '${databaseName}'.`
            );
        }
        const organizations = await Organization.find({})
            .select("_id slug status")
            .lean();
        const demoOrganizations = organizations.filter((org) =>
            isDemoSeedOrganization(options.dataset, org)
        );
        const userUpdates = [];
        const organizationUpdates = [];

        for (const organization of demoOrganizations) {
            const memberships = await OrganizationMembership.find({
                org: organization._id
            })
                .select("user role")
                .lean();
            const coreMembers = memberships.filter((membership) =>
                isDemoSeedCoreUser(
                    options.dataset,
                    organization,
                    membership.user
                )
            );
            const users = await User.find({
                _id: { $in: coreMembers.map((membership) => membership.user) },
                platformRole: "user"
            })
                .select("_id status")
                .lean();
            const existingIds = new Set(users.map((user) => String(user._id)));
            for (const membership of coreMembers) {
                if (!existingIds.has(String(membership.user))) continue;
                const role = {
                    admin: "organization_admin",
                    trainer: "trainer",
                    trainee: "trainee"
                }[membership.role];
                if (!role) continue;
                userUpdates.push({
                    userId: membership.user,
                    organizationId: organization._id,
                    role
                });
            }
            if (organization.status === "active") {
                organizationUpdates.push(organization._id);
            }
        }

        const platformDemoId = demoSeedObjectId(
            PLATFORM_DEMO_DATASET,
            "users",
            "platform-admin-demo"
        );
        const existingPlatformById = await User.findById(platformDemoId)
            .select(
                "email platformRole platformPermissions +passwordHash +googleSubject"
            )
            .lean();
        const existingPlatformByEmail = await User.findOne({
            email: PLATFORM_DEMO_EMAIL
        })
            .select("_id")
            .lean();
        if (
            (existingPlatformById &&
                (existingPlatformById.email !== PLATFORM_DEMO_EMAIL ||
                    existingPlatformById.platformRole !== "platform_admin" ||
                    existingPlatformById.platformPermissions?.length ||
                    existingPlatformById.passwordHash ||
                    existingPlatformById.googleSubject)) ||
            (existingPlatformByEmail &&
                String(existingPlatformByEmail._id) !== String(platformDemoId))
        ) {
            throw new Error(
                "The dedicated platform demo identity conflicts with an existing account; no records were changed."
            );
        }

        console.log(`Database: ${databaseName}`);
        console.log(`Dataset: ${options.dataset}`);
        console.log(`Demo organizations: ${organizationUpdates.length}`);
        console.log(`Approved core memberships: ${userUpdates.length}`);
        console.log(
            `Dedicated platform demo account: ${existingPlatformById ? "already present" : "will be created"}`
        );
        if (!options.apply) {
            console.log(
                "Dry run only. Rerun with --apply --confirm-db <exact database name> to apply additive designations."
            );
            return;
        }

        if (organizationUpdates.length) {
            await Organization.bulkWrite(
                organizationUpdates.map((organizationId) => ({
                    updateOne: {
                        filter: { _id: organizationId },
                        update: {
                            $set: {
                                "demoAccess.enabled": true,
                                "demoAccess.dataset": options.dataset
                            }
                        }
                    }
                })),
                { ordered: false }
            );
        }
        if (userUpdates.length) {
            await User.bulkWrite(
                userUpdates.map((update) => ({
                    updateOne: {
                        filter: {
                            _id: update.userId,
                            platformRole: "user"
                        },
                        update: {
                            $set: {
                                demoAccess: {
                                    enabled: true,
                                    role: update.role,
                                    organization: update.organizationId,
                                    recommended: false,
                                    recommendation: ""
                                }
                            }
                        }
                    }
                })),
                { ordered: false }
            );
        }
        if (!existingPlatformById) {
            await User.create({
                _id: platformDemoId,
                firstName: "Ascendra",
                lastName: "Demo Administrator",
                email: PLATFORM_DEMO_EMAIL,
                platformRole: "platform_admin",
                platformPermissions: [],
                status: "active",
                emailVerifiedAt: new Date(),
                demoAccess: {
                    enabled: true,
                    role: "platform_admin",
                    organization: null,
                    recommended: false,
                    recommendation: ""
                }
            });
        } else {
            await User.updateOne(
                {
                    _id: platformDemoId,
                    platformRole: "platform_admin",
                    platformPermissions: { $size: 0 },
                    passwordHash: { $exists: false },
                    googleSubject: { $exists: false }
                },
                {
                    $set: {
                        demoAccess: {
                            enabled: true,
                            role: "platform_admin",
                            organization: null,
                            recommended: false,
                            recommendation: ""
                        }
                    }
                }
            );
        }
        console.log(
            "Demo account designation completed. No passwords or credentials were created or changed."
        );
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    try {
        await seedDemoAccess();
    } catch (error) {
        console.error(`Demo account designation failed: ${error.message}`);
        process.exitCode = 1;
    }
}

export { seedDemoAccess };
