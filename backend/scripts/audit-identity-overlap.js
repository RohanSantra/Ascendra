import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";

/**
 * Read-only, bounded reconciliation report. Uses raw collections so inspection
 * cannot create indexes, run model hooks, or change identity/membership records.
 * Results contain identifiers/statuses only, never email or tenant learning data.
 * @param {import("mongodb").Db} db Connected database.
 * @param {{limit?:number, after?:string}} options Cursor and maximum rows.
 * @returns {Promise<object[]>} Platform identities with incompatible tenant state.
 */
export async function scanIdentityOverlaps(db, { limit = 1000, after } = {}) {
    if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 10000 ||
        (after && !mongoose.isValidObjectId(after))
    )
        throw new Error(
            "Use a limit from 1 to 10000 and a valid optional after ID."
        );
    return db
        .collection("users")
        .aggregate([
            {
                $match: {
                    platformRole: "platform_admin",
                    ...(after && {
                        _id: { $gt: new mongoose.Types.ObjectId(after) }
                    })
                }
            },
            {
                $lookup: {
                    from: "organizationmemberships",
                    let: { user: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: { $eq: ["$user", "$$user"] },
                                status: {
                                    $in: ["pending", "approved", "suspended"]
                                }
                            }
                        },
                        { $project: { org: 1, role: 1, status: 1 } }
                    ],
                    as: "memberships"
                }
            },
            {
                $lookup: {
                    from: "organizations",
                    let: { user: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: { $eq: ["$createdBy", "$$user"] },
                                status: "pending"
                            }
                        },
                        { $project: { status: 1 } }
                    ],
                    as: "pendingApplications"
                }
            },
            {
                $match: {
                    $or: [
                        { "memberships.0": { $exists: true } },
                        { "pendingApplications.0": { $exists: true } }
                    ]
                }
            },
            { $sort: { _id: 1 } },
            { $limit: limit },
            {
                $project: {
                    _id: 1,
                    status: 1,
                    memberships: 1,
                    pendingApplications: 1
                }
            }
        ])
        .toArray();
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    try {
        if (!process.env.MONGODB_URI)
            throw new Error(
                "Configure MONGODB_URI before running this read-only report."
            );
        await mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 5000,
            autoIndex: false,
            autoCreate: false
        });
        const items = await scanIdentityOverlaps(mongoose.connection.db, {
            limit: Number(process.env.IDENTITY_AUDIT_LIMIT || 1000),
            after: process.env.IDENTITY_AUDIT_AFTER
        });
        console.log(
            JSON.stringify(
                {
                    readOnly: true,
                    checkedAt: new Date().toISOString(),
                    count: items.length,
                    nextAfter: items.at(-1)?._id ?? null,
                    items
                },
                null,
                2
            )
        );
    } catch {
        console.error(
            "Identity overlap report failed. Check database access and report options; no reconciliation was attempted."
        );
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
