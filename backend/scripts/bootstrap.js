import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import User from "../src/modules/auth/user.model.js";
import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import MembershipHistory from "../src/modules/organizationMemberships/history/membershipHistory.model.js";
import GovernanceGuard from "../src/modules/users/administration/governanceGuard.model.js";
import { hashPassword } from "../src/modules/auth/auth.utils.js";

/** Validate initial platform credentials without creating a tenant identity. */
export function getBootstrapConfig(admin = env.bootstrap.admin) {
    const config = {
        firstName: admin.firstName?.trim(),
        lastName: admin.lastName?.trim(),
        email: admin.email?.trim().toLowerCase(),
        password: admin.password
    };
    const missing = Object.entries(config)
        .filter(([, value]) => !value)
        .map(([key]) => key);
    if (missing.length)
        throw new Error(
            `Missing bootstrap configuration: ${missing.join(", ")}`
        );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.email))
        throw new Error("Invalid initial administrator email address.");
    if (config.password.length < 15)
        throw new Error(
            "Initial administrator password must be at least 15 characters."
        );
    if (Buffer.byteLength(config.password, "utf8") > 72)
        throw new Error(
            "Initial administrator password must not exceed 72 UTF-8 bytes."
        );
    return config;
}

/**
 * Initialize only the first platform administrator on an already connected database.
 * The existing governance guard also serializes concurrent bootstrap attempts and
 * role administration. Existing accounts, credentials and tenant history are never
 * converted or reconciled by setup. Callers own database connection lifetime.
 */
export async function initializePlatformAdministrator(admin) {
    const config = getBootstrapConfig(admin);
    await GovernanceGuard.init();
    await GovernanceGuard.updateOne(
        { key: "platform-admins" },
        { $setOnInsert: { revision: 0 } },
        { upsert: true }
    );
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(async () => {
            await GovernanceGuard.updateOne(
                { key: "platform-admins" },
                { $inc: { revision: 1 } },
                { session }
            );
            const current = await User.findOne({ email: config.email })
                .select("firstName lastName email platformRole status")
                .session(session)
                .lean();
            if (current) {
                if (
                    current.platformRole !== "platform_admin" ||
                    current.status !== "active"
                ) {
                    throw new Error(
                        "A conflicting initial administrator account exists. Inspect it before continuing."
                    );
                }
                /*
                 * Platform administrators are platform operators only.
                 * Any organization membership record, including a rejected
                 * or historical one, is an identity overlap that must be
                 * reconciled explicitly rather than silently retained.
                 */
                const membership = await OrganizationMembership.exists({
                    user: current._id
                }).session(session);
                const membershipHistory = await MembershipHistory.exists({
                    user: current._id
                }).session(session);
                const application = await Organization.exists({
                    createdBy: current._id
                }).session(session);
                if (membership || membershipHistory || application) {
                    throw new Error(
                        "The initial platform identity has an organization membership or application history. Run the read-only identity overlap report and review reconciliation separately."
                    );
                }
                return { alreadyConfigured: true, administrator: current };
            }
            if (
                await User.exists({ platformRole: "platform_admin" }).session(
                    session
                )
            ) {
                throw new Error(
                    "A Platform Administrator already exists. Bootstrap cannot create another initial administrator."
                );
            }
            const [created] = await User.create(
                [
                    {
                        firstName: config.firstName,
                        lastName: config.lastName,
                        email: config.email,
                        passwordHash: await hashPassword(config.password),
                        platformRole: "platform_admin",
                        platformPermissions: [
                            "manage_administrators",
                            "manage_settings",
                            "confidential_cases"
                        ],
                        status: "active"
                    }
                ],
                { session }
            );
            return {
                alreadyConfigured: false,
                administrator: {
                    _id: created._id,
                    firstName: created.firstName,
                    lastName: created.lastName,
                    email: created.email,
                    platformRole: created.platformRole,
                    status: created.status
                }
            };
        });
    } finally {
        await session.endSession();
    }
}

async function bootstrapAscendra() {
    // Validate before opening a database connection.
    getBootstrapConfig();
    try {
        await connectDatabase();
        const result = await initializePlatformAdministrator();
        console.log(
            result.alreadyConfigured
                ? "Ascendra platform bootstrap is already complete; identity records are unchanged."
                : "Ascendra platform bootstrap completed."
        );
        console.log(`Platform Administrator ID: ${result.administrator._id}`);
        console.log(
            "Create organization administrator identities separately through organization applications."
        );
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    bootstrapAscendra().catch((error) => {
        console.error("Ascendra bootstrap failed.");
        console.error(error.message);
        process.exitCode = 1;
    });
}
