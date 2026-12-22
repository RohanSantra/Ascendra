import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";

/** Inspect topology, duplicate identities/memberships and indexes without model hooks or writes. */
export async function auditDatabaseReadiness(db) {
    const duplicates = async (collection, match, key) => {
        const result = await db
            .collection(collection)
            .aggregate(
                [
                    { $match: match },
                    { $group: { _id: key, count: { $sum: 1 } } },
                    { $match: { count: { $gt: 1 } } },
                    { $count: "groups" }
                ],
                { maxTimeMS: 15000 }
            )
            .toArray();
        return result[0]?.groups || 0;
    };
    const hello = await db.command({ hello: 1 });
    const expected = {
        organizationmemberships: [
            "membership_org_user_unique",
            "membership_one_active_approved_per_user"
        ],
        trainerprofiles: ["trainer_profile_org_user_unique"],
        membershiphistories: ["org_1_user_1_occurredAt_-1__id_-1"]
    };
    const indexes = {};
    for (const [collection, names] of Object.entries(expected)) {
        let actual = [];
        try {
            actual = await db.collection(collection).listIndexes().toArray();
        } catch (error) {
            if (error.code !== 26) throw error;
        }
        indexes[collection] = {
            names: actual.map((index) => index.name),
            missing: names.filter(
                (name) => !actual.some((index) => index.name === name)
            )
        };
    }
    return {
        readOnly: true,
        checkedAt: new Date().toISOString(),
        transactionsSupported: Boolean(
            hello.setName || hello.msg === "isdbgrid"
        ),
        duplicates: {
            organizationUser: await duplicates(
                "organizationmemberships",
                {},
                { org: "$org", user: "$user" }
            ),
            approvedPerUser: await duplicates(
                "organizationmemberships",
                { status: "approved" },
                "$user"
            ),
            normalizedEmail: await duplicates(
                "users",
                { email: { $type: "string" } },
                { $toLower: "$email" }
            )
        },
        platformAdministratorsWithoutOperationsPermissions: await db
            .collection("users")
            .countDocuments({
                platformRole: "platform_admin",
                status: "active",
                platformPermissions: { $nin: ["manage_settings"] }
            }),
        inconsistentEndedApprovedMemberships: await db
            .collection("organizationmemberships")
            .countDocuments({ status: "approved", endedAt: { $ne: null } }),
        legacyPlatformMembershipAuditEvents: await db
            .collection("auditlogs")
            .countDocuments({ scope: "platform", action: /^membership\./ }),
        indexes
    };
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    try {
        if (!process.env.MONGODB_URI) throw new Error("Configuration required");
        await mongoose.connect(process.env.MONGODB_URI, {
            autoIndex: false,
            autoCreate: false,
            serverSelectionTimeoutMS: 5000
        });
        console.log(
            JSON.stringify(
                await auditDatabaseReadiness(mongoose.connection.db),
                null,
                2
            )
        );
    } catch {
        console.error(
            "Read-only database readiness audit failed. Check configuration and read permissions; no changes were attempted."
        );
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
