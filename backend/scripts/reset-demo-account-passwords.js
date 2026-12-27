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
import {
    DEMO_APPLICATION_STATUS_KEYS,
    demoSeedApplicantUserId,
    demoSeedObjectId,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const TARGET_DATABASE = "ascendra_dev";

export function parseArgs(argv) {
    const options = {
        apply: false,
        confirmDb: null,
        dataset: "ascendra-demo-v1",
        help: false
    };

    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === "--apply") options.apply = true;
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
locally configured DEMO_SEED_PASSWORD. The command is read-only unless --apply
is supplied and only applies to the development database ascendra_dev.

Options:
  --dataset <namespace>   Seed dataset (default: ascendra-demo-v1)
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
    return [...ids];
}

export async function resetDemoAccountPasswords(options = {}) {
    const password = process.env.DEMO_SEED_PASSWORD;
    if (!password) {
        throw new Error(
            "Set DEMO_SEED_PASSWORD in backend/.env before resetting demo passwords."
        );
    }
    if (password.length < 15) {
        throw new Error("DEMO_SEED_PASSWORD must be at least 15 characters.");
    }
    if (Buffer.byteLength(password, "utf8") > 72) {
        throw new Error("DEMO_SEED_PASSWORD must not exceed 72 UTF-8 bytes.");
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

        const demoUserIds = await collectDemoUserIds(options.dataset);
        const demoUsers = await User.find({
            _id: { $in: demoUserIds }
        })
            .select("_id")
            .lean();
        if (!demoUsers.length) {
            throw new Error(
                `No deterministic demo accounts were found for dataset '${options.dataset}'.`
            );
        }

        if (!options.apply) {
            return {
                dryRun: true,
                accountCount: demoUsers.length,
                updatedCount: 0
            };
        }

        const passwordHash = await hashPassword(password);
        const userIds = demoUsers.map((user) => user._id);
        const now = new Date();
        let updatedCount = 0;
        const mongoSession = await mongoose.startSession();
        try {
            await mongoSession.withTransaction(async () => {
                const result = await User.updateMany(
                    { _id: { $in: userIds } },
                    {
                        $set: {
                            passwordHash,
                            passwordChangedAt: now,
                            passwordChangeAuthorizedUntil: null,
                            updatedAt: now
                        },
                        $unset: {
                            passwordChangeCodeHash: "",
                            passwordChangeCodeExpiresAt: "",
                            passwordChangeCodeAttempts: ""
                        }
                    },
                    { session: mongoSession }
                );
                updatedCount = result.modifiedCount;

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
    console.log(
        result.dryRun
            ? `Dry run: ${result.accountCount} deterministic demo accounts would use DEMO_SEED_PASSWORD.`
            : `Updated ${result.updatedCount} deterministic demo accounts to DEMO_SEED_PASSWORD.`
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
