import mongoose from "mongoose";
import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import User from "../src/modules/auth/user.model.js";
import { recordAuditEvent } from "../src/modules/auditLogs/auditLog.service.js";

// Explicit local migration for the configured initial administrator. This script does
// not promote users, create accounts, modify memberships or print configuration secrets.
try {
    if (!env.bootstrap.admin.email)
        throw new Error(
            "Configure INITIAL_ADMIN_EMAIL for the existing initial platform administrator."
        );
    await connectDatabase();
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            const user = await User.findOneAndUpdate(
                {
                    email: env.bootstrap.admin.email.toLowerCase(),
                    platformRole: "platform_admin",
                    status: "active"
                },
                {
                    $addToSet: {
                        platformPermissions: {
                            $each: [
                                "manage_administrators",
                                "manage_settings",
                                "confidential_cases"
                            ]
                        }
                    }
                },
                { session, returnDocument: "after" }
            );
            if (!user)
                throw new Error(
                    "The configured active initial platform administrator was not found."
                );
            await recordAuditEvent({
                scope: "platform",
                actor: { type: "system" },
                action: "user.initial_permissions.provisioned",
                category: "security",
                description:
                    "Explicit initial administrator permission migration completed.",
                resource: { type: "user", id: String(user._id) },
                status: "success",
                severity: "critical",
                source: "system",
                session
            });
        });
    } finally {
        await session.endSession();
    }
    console.log("Initial platform administrator permissions provisioned.");
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await disconnectDatabase();
}
