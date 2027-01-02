#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import mongoose from "mongoose";

import {
    connectDatabase,
    disconnectDatabase,
    env
} from "../src/config/index.js";
import { hashPassword } from "../src/modules/auth/auth.utils.js";
import User from "../src/modules/auth/user.model.js";
import Session from "../src/modules/sessions/session.model.js";
import PasswordResetToken from "../src/modules/auth/passwordResetToken.model.js";
import Organization from "../src/modules/organizations/organization.model.js";
import { invalidateDemoCache } from "../src/modules/demo/demo.cache.js";
import {
    DEMO_APPLICATION_STATUS_KEYS,
    demoSeedApplicantUserId,
    demoSeedObjectId,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const TARGET_DATABASE = "ascendra_dev";
const PLATFORM_DEMO_DATASET = "ascendra-demo-access-v1";
const PLATFORM_DEMO_EMAIL = "platform-demo@demo.ascendra.invalid";

export function parseArgs(argv) {
    const options = {
        apply: false,
        confirmDb: null,
        dataset: "ascendra-demo-v1",
        platformOnly: false,
        help: false
    };

    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === "--apply") options.apply = true;
        else if (argument === "--platform-only") options.platformOnly = true;
        else if (argument === "--help" || argument === "-h")
            options.help = true;
        else if (argument.startsWith("--")) {
            const value = argv[index + 1];
            if (!value || value.startsWith("--")) {
                throw new Error(`Missing value for ${argument}.`);
            }
            index += 1;
            if (argument === "--confirm-db") options.confirmDb = value;
            else if (argument === "--dataset") options.dataset = value;
            else throw new Error(`Unknown option: ${argument}`);
        } else {
            throw new Error(`Unexpected argument: ${argument}`);
        }
    }

    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error("--dataset must be a 3-51 character seed namespace.");
    }
    if (options.apply && options.confirmDb !== TARGET_DATABASE) {
        throw new Error(`--apply requires --confirm-db ${TARGET_DATABASE}.`);
    }
    return options;
}

function printHelp() {
    console.log(`Usage: npm run seed:demo:password -- [options]

Reconcile deterministic organization-member and applicant passwords to the
locally configured DEMO_SEED_PASSWORD. The separate permission-free platform
preview uses INITIAL_ADMIN_PASSWORD when configured. The command is read-only
unless --apply is supplied and only applies to the development database ascendra_dev.

Options:
  --dataset <namespace>   Seed dataset (default: ascendra-demo-v1)
  --platform-only         Reconcile only the dedicated platform preview
  --apply                 Update matching demo accounts, sessions, and reset tokens
  --confirm-db <name>     Required with --apply; must be ascendra_dev
  --help, -h              Show this help`);
}

export async function collectDemoUserIds(dataset) {
    const organizations = await Organization.find({}).select("_id slug").lean();
    const scopedOrganizations = organizations.filter((organization) =>
        isDemoSeedOrganization(dataset, organization)
    );

    const ids = new Set();
    for (const organization of scopedOrganizations) {
        const match = String(organization.slug).match(/-(\d{3})$/);
        if (!match) continue;
        const organizationKey = `org-${match[1]}`;

        const coreKeys = [
            `${organizationKey}:admin`,
            ...Array.from(
                { length: 40 },
                (_, index) =>
                    `${organizationKey}:trainer-${String(index + 1).padStart(3, "0")}`
            ),
            ...Array.from(
                { length: 200 },
                (_, index) =>
                    `${organizationKey}:trainee-${String(index + 1).padStart(4, "0")}`
            )
        ];
        for (const key of coreKeys) {
            ids.add(String(demoSeedObjectId(dataset, "users", key)));
        }

        for (const statusKey of DEMO_APPLICATION_STATUS_KEYS) {
            ids.add(
                String(
                    demoSeedApplicantUserId(
                        dataset,
                        organization._id,
                        statusKey
                    )
                )
            );
        }
    }
    ids.add(
        String(
            demoSeedObjectId(
                PLATFORM_DEMO_DATASET,
                "users",
                "platform-admin-demo"
            )
        )
    );
    return [...ids];
}

export async function resetDemoAccountPasswords(options = {}) {
    const password = process.env.DEMO_SEED_PASSWORD;
    const platformPassword = process.env.INITIAL_ADMIN_PASSWORD || password;
    if (!options.platformOnly && !password) {
        throw new Error(
            "Set DEMO_SEED_PASSWORD in backend/.env before resetting demo passwords."
        );
    }
    if (!options.platformOnly && password.length < 15) {
        throw new Error("DEMO_SEED_PASSWORD must be at least 15 characters.");
    }
    if (!options.platformOnly && Buffer.byteLength(password, "utf8") > 72) {
        throw new Error("DEMO_SEED_PASSWORD must not exceed 72 UTF-8 bytes.");
    }
    if (options.platformOnly && !platformPassword) {
        throw new Error(
            "Set INITIAL_ADMIN_PASSWORD or DEMO_SEED_PASSWORD before reconciling the platform preview."
        );
    }
    await connectDatabase();
    try {
        if (env.nodeEnv !== "development") {
            throw new Error(
                "Refusing demo password reset outside NODE_ENV=development."
            );
        }
        const databaseName = mongoose.connection.name;
        if (databaseName !== TARGET_DATABASE) {
            throw new Error(
                `Configured database is '${databaseName}', expected '${TARGET_DATABASE}'.`
            );
        }

        const platformDemoId = String(
            demoSeedObjectId(
                PLATFORM_DEMO_DATASET,
                "users",
                "platform-admin-demo"
            )
        );
        const demoUserIds = options.platformOnly
            ? [platformDemoId]
            : await collectDemoUserIds(options.dataset);
        const demoUsers = await User.find({
            _id: { $in: demoUserIds }
        })
            .select(
                "_id email platformRole platformPermissions demoAccess +googleSubject"
            )
            .lean();
        if (!demoUsers.length) {
            throw new Error(
                `No deterministic demo accounts were found for dataset '${options.dataset}'.`
            );
        }
        const platformDemoAccount = demoUsers.find(
            (user) => String(user._id) === platformDemoId
        );
        if (
            platformDemoAccount &&
            (platformDemoAccount.email !== PLATFORM_DEMO_EMAIL ||
                platformDemoAccount.platformRole !== "platform_admin" ||
                platformDemoAccount.platformPermissions?.length ||
                platformDemoAccount.googleSubject ||
                platformDemoAccount.demoAccess?.enabled !== true ||
                platformDemoAccount.demoAccess?.role !== "platform_admin" ||
                platformDemoAccount.demoAccess?.organization)
        ) {
            throw new Error(
                "The dedicated platform demo identity conflicts with its safe seed definition."
            );
        }
        if (platformDemoAccount && platformPassword.length < 15) {
            throw new Error(
                "The platform preview password must be at least 15 characters."
            );
        }
        if (
            platformDemoAccount &&
            Buffer.byteLength(platformPassword, "utf8") > 72
        ) {
            throw new Error(
                "The platform preview password must not exceed 72 UTF-8 bytes."
            );
        }

        if (!options.apply) {
            return {
                dryRun: true,
                accountCount: demoUsers.length,
                platformPasswordSource: platformDemoAccount
                    ? process.env.INITIAL_ADMIN_PASSWORD
                        ? "INITIAL_ADMIN_PASSWORD"
                        : "DEMO_SEED_PASSWORD"
                    : null,
                updatedCount: 0
            };
        }

        const passwordHash = options.platformOnly
            ? null
            : await hashPassword(password);
        const platformPasswordHash = platformDemoAccount
            ? await hashPassword(platformPassword)
            : null;
        const userIds = demoUsers.map((user) => user._id);
        const organizationDemoUserIds = options.platformOnly
            ? []
            : demoUsers
                  .filter((user) => String(user._id) !== platformDemoId)
                  .map((user) => user._id);
        const now = new Date();
        let updatedCount = 0;
        const mongoSession = await mongoose.startSession();
        try {
            await mongoSession.withTransaction(async () => {
                const passwordUpdate = (hash) => ({
                    $set: {
                        passwordHash: hash,
                        passwordChangedAt: now,
                        passwordChangeAuthorizedUntil: null,
                        updatedAt: now
                    },
                    $unset: {
                        passwordChangeCodeHash: "",
                        passwordChangeCodeExpiresAt: "",
                        passwordChangeCodeAttempts: ""
                    }
                });
                if (organizationDemoUserIds.length) {
                    const result = await User.updateMany(
                        { _id: { $in: organizationDemoUserIds } },
                        passwordUpdate(passwordHash),
                        { session: mongoSession }
                    );
                    updatedCount += result.modifiedCount;
                }
                if (platformDemoAccount) {
                    const result = await User.updateOne(
                        {
                            _id: platformDemoAccount._id,
                            email: PLATFORM_DEMO_EMAIL,
                            platformRole: "platform_admin",
                            platformPermissions: { $size: 0 },
                            "demoAccess.enabled": true,
                            "demoAccess.role": "platform_admin",
                            "demoAccess.organization": null,
                            googleSubject: { $in: [null] }
                        },
                        passwordUpdate(platformPasswordHash),
                        { session: mongoSession }
                    );
                    if (result.matchedCount !== 1) {
                        throw new Error(
                            "The dedicated platform demo identity changed during password reconciliation."
                        );
                    }
                    updatedCount += result.modifiedCount;
                }

                await Session.updateMany(
                    {
                        user: { $in: userIds },
                        isActive: true,
                        revokedAt: null
                    },
                    {
                        $set: {
                            isActive: false,
                            revokedAt: now,
                            revokedReason: "password_changed"
                        }
                    },
                    { session: mongoSession }
                );
                await PasswordResetToken.deleteMany(
                    { user: { $in: userIds } },
                    { session: mongoSession }
                );
            });
        } finally {
            await mongoSession.endSession();
        }
        invalidateDemoCache();
        return {
            dryRun: false,
            accountCount: demoUsers.length,
            updatedCount
        };
    } finally {
        await disconnectDatabase();
    }
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        printHelp();
        return;
    }

    const result = await resetDemoAccountPasswords(options);
    const subject = options.platformOnly
        ? "dedicated platform preview"
        : "deterministic demo accounts";
    console.log(
        result.dryRun
            ? `Dry run: ${result.accountCount} ${subject} would be reconciled. Platform preview password source: ${result.platformPasswordSource ?? "not present"}.`
            : `Updated ${result.updatedCount} ${subject}. Platform preview uses INITIAL_ADMIN_PASSWORD when configured.`
    );
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    main().catch((error) => {
        console.error("Demo password reset failed:", error?.message ?? error);
        process.exitCode = 1;
    });
}
