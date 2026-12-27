#!/usr/bin/env node

/**
 * @file seed-user-documents.js
 * @description Seeds synthetic, verified profile images and professional documents.
 *
 * Asset bytes are reused from scripts/assets and uploaded into per-user
 * authenticated folders. Seeded records never share a private storage key
 * across owners. A single paginated Cloudinary inventory avoids an Admin API
 * lookup for every user document.
 */

import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import ProfessionalDocument from "../src/modules/users/professionalDocuments/professionalDocument.model.js";
import User from "../src/modules/auth/user.model.js";
import {
    listAscendraCloudinaryAssets,
    listSeedAssets,
    SEED_ASSET_ROOT,
    uploadAuthenticatedSeedAsset
} from "./lib/seed-assets.js";
import { formatSeedError } from "./lib/seed-error.js";
import {
    isDemoSeedCoreUser,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
const MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024;
// Keep uploads deliberately small to avoid bursts while still using concurrency.
const UPLOAD_CONCURRENCY = 3;
const PROFESSIONAL_ASSET_DIR = path.join(
    SEED_ASSET_ROOT,
    "professional-documents"
);
const PROFILE_IMAGE_DIR = path.join(SEED_ASSET_ROOT, "profile-images");

function parseArgs(argv) {
    const options = {
        dataset: "ascendra-demo-v1",
        confirmDb: null,
        apply: false,
        upload: false,
        maxUsers: 0,
        includeCertificate: true
    };

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") options.apply = true;
        else if (token === "--upload") options.upload = true;
        else if (token === "--no-trainer-certificates")
            options.includeCertificate = false;
        else if (token === "--help" || token === "-h") options.help = true;
        else if (token.startsWith("--")) {
            const value = argv[index + 1];
            if (!value || value.startsWith("--")) {
                throw new Error(`Missing value for ${token}.`);
            }
            index += 1;
            const key = {
                "--dataset": "dataset",
                "--confirm-db": "confirmDb",
                "--max-users": "maxUsers"
            }[token];
            if (!key) throw new Error(`Unknown option: ${token}`);
            options[key] = key === "maxUsers" ? Number(value) : value;
        } else {
            throw new Error(`Unexpected argument: ${token}`);
        }
    }

    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error("Invalid --dataset value.");
    }
    if (
        !Number.isInteger(options.maxUsers) ||
        options.maxUsers < 0 ||
        options.maxUsers > 100000
    ) {
        throw new Error(
            "--max-users must be 0 (all) or an integer up to 100000."
        );
    }
    if (options.upload && !options.apply)
        throw new Error("--upload requires --apply.");
    if (options.apply && !options.confirmDb) {
        throw new Error("--apply requires --confirm-db <database-name>.");
    }
    return options;
}

function stableHex(dataset, key) {
    return crypto
        .createHash("sha256")
        .update(`${dataset}:user-documents:${key}`)
        .digest("hex");
}

function stableUuid(dataset, key) {
    const hex = stableHex(dataset, key).slice(0, 32).split("");
    hex[12] = "4";
    hex[16] = ((Number.parseInt(hex[16], 16) & 3) | 8).toString(16);
    const value = hex.join("");
    return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function stableObjectId(dataset, key) {
    return new mongoose.Types.ObjectId(stableHex(dataset, key).slice(0, 24));
}

function configureCloudinary() {
    if (
        !env.cloudinary.cloudName ||
        !env.cloudinary.apiKey ||
        !env.cloudinary.apiSecret
    ) {
        throw new Error(
            "Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET."
        );
    }
    cloudinary.config({
        cloud_name: env.cloudinary.cloudName,
        api_key: env.cloudinary.apiKey,
        api_secret: env.cloudinary.apiSecret,
        secure: true
    });
}

function selectAsset(assets, dataset, userId, kind) {
    const digest = stableHex(dataset, `${userId}:${kind}`);
    const index = Number.parseInt(digest.slice(0, 8), 16) % assets.length;
    return assets[index];
}

async function insertMissing(records) {
    if (!records.length) return { inserted: 0, existing: 0 };
    const ids = records.map((record) => record._id);
    const existingIds = new Set();
    for (let offset = 0; offset < ids.length; offset += 800) {
        const existing = await ProfessionalDocument.find({
            _id: { $in: ids.slice(offset, offset + 800) }
        })
            .select("_id")
            .lean();
        existing.forEach((record) => existingIds.add(String(record._id)));
    }

    const missing = records.filter(
        (record) => !existingIds.has(String(record._id))
    );
    let inserted = 0;
    for (let offset = 0; offset < missing.length; offset += 250) {
        const batch = missing.slice(offset, offset + 250);
        const created = await ProfessionalDocument.insertMany(batch, {
            ordered: true
        });
        inserted += created.length;
        console.log(`  ProfessionalDocument ${inserted}/${missing.length}`);
    }
    return { inserted, existing: records.length - missing.length };
}

async function seedUserDocuments(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);
    if (options.help) {
        console.log(
            "\nAscendra synthetic user-document seeder\n" +
                "  --max-users N  0 means every distinct demo member (default)\n" +
                "  --no-trainer-certificates  Skip trainer certificate samples\n" +
                "  --apply --upload --confirm-db <database>  Persist verified private assets\n"
        );
        return;
    }

    if (env.nodeEnv === "production")
        throw new Error("Refusing to seed user documents in production.");

    const [professionalAssets, profileImages] = await Promise.all([
        listSeedAssets(PROFESSIONAL_ASSET_DIR, {
            maxBytes: MAX_DOCUMENT_SIZE,
            extensions: [".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"]
        }),
        listSeedAssets(PROFILE_IMAGE_DIR, {
            maxBytes: MAX_PROFILE_IMAGE_SIZE,
            extensions: [".jpg", ".jpeg", ".png", ".webp"]
        })
    ]);

    const resumeAssets = professionalAssets.filter((asset) =>
        [
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ].includes(asset.mimeType)
    );
    const supportingAssets = professionalAssets.filter((asset) =>
        ["application/pdf", "image/jpeg", "image/png"].includes(asset.mimeType)
    );
    const certificateAssets = professionalAssets.filter(
        (asset) =>
            asset.originalName.includes("Certificate") &&
            ["application/pdf", "image/jpeg"].includes(asset.mimeType)
    );

    if (
        !resumeAssets.length ||
        !supportingAssets.length ||
        !certificateAssets.length ||
        !profileImages.length
    ) {
        throw new Error(
            "Seed asset catalog is missing a resume, supporting document, certificate, or profile image fixture."
        );
    }

    await connectDatabase();
    try {
        const databaseName = mongoose.connection.name;
        if (/prod|production|live/i.test(databaseName)) {
            throw new Error(
                `Refusing production-looking database '${databaseName}'.`
            );
        }
        if (options.apply && options.confirmDb !== databaseName) {
            throw new Error(
                `Database confirmation mismatch: connected to '${databaseName}'.`
            );
        }

        const datasetSlug = options.dataset
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const escaped = datasetSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const organizations = await Organization.find({
            slug: new RegExp(`^demo-${escaped}-`),
            status: "active"
        })
            .select("_id slug")
            .lean()
            .then((rows) =>
                rows.filter((organization) =>
                    isDemoSeedOrganization(options.dataset, organization)
                )
            );
        const memberships = await OrganizationMembership.find({
            org: { $in: organizations.map((item) => item._id) }
        })
            .select("org user role")
            .lean()
            .then((rows) =>
                rows.filter((membership) => {
                    const organization = organizations.find(
                        (item) => String(item._id) === String(membership.org)
                    );
                    return isDemoSeedCoreUser(
                        options.dataset,
                        organization,
                        membership.user
                    );
                })
            );

        const rolesByUser = new Map();
        for (const membership of memberships) {
            const userId = String(membership.user);
            if (!rolesByUser.has(userId)) rolesByUser.set(userId, new Set());
            rolesByUser.get(userId).add(membership.role);
        }
        const selectedUsers = [...rolesByUser.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .slice(0, options.maxUsers || undefined);

        const plan = [];
        for (const [userId, roles] of selectedUsers) {
            plan.push(
                {
                    userId,
                    type: "resume",
                    asset: selectAsset(
                        resumeAssets,
                        options.dataset,
                        userId,
                        "resume"
                    )
                },
                {
                    userId,
                    type: "other",
                    asset: selectAsset(
                        supportingAssets,
                        options.dataset,
                        userId,
                        "supporting"
                    )
                }
            );
            if (options.includeCertificate && roles.has("trainer")) {
                plan.push({
                    userId,
                    type: "certificate",
                    asset: selectAsset(
                        certificateAssets,
                        options.dataset,
                        userId,
                        "certificate"
                    )
                });
            }
        }

        console.log("\nASCENDRA USER DOCUMENT SEEDER");
        console.log(`Database: ${databaseName}`);
        console.log(`Demo organizations: ${organizations.length}`);
        console.log(`Distinct demo users: ${selectedUsers.length}`);
        console.log(`Professional documents planned: ${plan.length}`);
        console.log(`Private profile images planned: ${selectedUsers.length}`);
        console.log(`Mode: ${options.apply ? "APPLY" : "DRY RUN"}`);
        if (!options.apply) {
            console.log("Dry run complete. No assets or records were created.");
            return;
        }
        if (!options.upload)
            throw new Error(
                "Document records require verified Cloudinary assets. Supply --upload."
            );

        configureCloudinary();
        const inventory = await listAscendraCloudinaryAssets();
        const now = new Date();
        const records = [];
        let assetsReused = 0;
        let assetsUploaded = 0;
        const plannedDocumentIds = plan.map((item) =>
            stableObjectId(
                options.dataset,
                `${String(item.userId)}:${item.type}`
            )
        );
        const existingDocumentRows = await ProfessionalDocument.find({
            _id: { $in: plannedDocumentIds }
        })
            .select("_id")
            .lean();
        const existingDocumentIds = new Set(
            existingDocumentRows.map((record) => String(record._id))
        );
        const pendingDocuments = plan.filter(
            (item) =>
                !existingDocumentIds.has(
                    String(
                        stableObjectId(
                            options.dataset,
                            `${String(item.userId)}:${item.type}`
                        )
                    )
                )
        );

        for (
            let offset = 0;
            offset < pendingDocuments.length;
            offset += UPLOAD_CONCURRENCY
        ) {
            const batch = pendingDocuments.slice(
                offset,
                offset + UPLOAD_CONCURRENCY
            );
            const uploaded = await Promise.all(
                batch.map(async (item) => {
                    const userId = String(item.userId);
                    const key = `${userId}:${item.type}`;
                    const documentId = stableObjectId(options.dataset, key);
                    const assetFolder = `ascendra/users/${userId}/professional-documents`;
                    const publicId =
                        item.asset.resourceType === "raw"
                            ? `${stableUuid(options.dataset, key)}${item.asset.extension}`
                            : stableUuid(options.dataset, key);
                    const outcome = await uploadAuthenticatedSeedAsset({
                        asset: item.asset,
                        publicId,
                        assetFolder,
                        inventory
                    });
                    return { item, userId, documentId, publicId, outcome };
                })
            );

            for (const {
                item,
                userId,
                documentId,
                publicId,
                outcome
            } of uploaded) {
                if (outcome.reused) assetsReused += 1;
                else assetsUploaded += 1;
                records.push({
                    _id: documentId,
                    user: new mongoose.Types.ObjectId(userId),
                    type: item.type,
                    title:
                        item.type === "resume"
                            ? "Demo professional resume"
                            : item.type === "certificate"
                              ? "Demo learning participation certificate"
                              : "Demo supporting document",
                    originalName: item.asset.originalName,
                    storageProvider: "cloudinary",
                    storageKey: `${item.asset.resourceType}:${publicId}`,
                    resourceType: item.asset.resourceType,
                    mimeType: item.asset.mimeType,
                    size: outcome.resource.bytes,
                    assetId: outcome.resource.asset_id ?? null,
                    uploadedAt: now,
                    createdAt: now,
                    updatedAt: now
                });
            }
            console.log(
                `Verified private documents ${Math.min(offset + batch.length, pendingDocuments.length)}/${pendingDocuments.length}`
            );
        }

        const documentResult = await insertMissing(records);

        const users = await User.find({
            _id: { $in: selectedUsers.map(([userId]) => userId) }
        })
            .select("_id profileImage")
            .lean();
        const userById = new Map(users.map((user) => [String(user._id), user]));
        for (
            let offset = 0;
            offset < selectedUsers.length;
            offset += UPLOAD_CONCURRENCY
        ) {
            const batch = selectedUsers.slice(
                offset,
                offset + UPLOAD_CONCURRENCY
            );
            await Promise.all(
                batch.map(async ([userId]) => {
                    const image = selectAsset(
                        profileImages,
                        options.dataset,
                        userId,
                        "profile-image"
                    );
                    const assetFolder = `ascendra/users/${userId}/profile-images`;
                    const publicId = stableUuid(
                        options.dataset,
                        `${userId}:profile-image`
                    );
                    const outcome = await uploadAuthenticatedSeedAsset({
                        asset: image,
                        publicId,
                        assetFolder,
                        inventory
                    });
                    if (outcome.reused) assetsReused += 1;
                    else assetsUploaded += 1;

                    const storageKey = `image:${publicId}`;
                    if (
                        userById.get(String(userId))?.profileImage
                            ?.storageKey !== storageKey
                    ) {
                        await User.updateOne(
                            { _id: userId },
                            {
                                $set: {
                                    profileImage: {
                                        originalName: image.originalName,
                                        storageProvider: "cloudinary",
                                        storageKey,
                                        mimeType: image.mimeType,
                                        size: outcome.resource.bytes,
                                        checksum: null,
                                        uploadedAt: now
                                    }
                                }
                            }
                        );
                    }
                })
            );
            console.log(
                `Verified profile images ${Math.min(offset + batch.length, selectedUsers.length)}/${selectedUsers.length}`
            );
        }

        console.log(
            `\nProfessionalDocument inserted: ${documentResult.inserted}; already present: ${documentResult.existing}`
        );
        console.log(`Profile images linked: ${selectedUsers.length}`);
        console.log(
            `Cloudinary assets reused: ${assetsReused}; uploaded: ${assetsUploaded}`
        );
        console.log(
            "All file references were verified against authenticated, owner-scoped Cloudinary folders."
        );
        console.log(
            "All source files are clearly synthetic development fixtures."
        );
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    seedUserDocuments().catch((error) => {
        console.error(
            "\nUser document seeding failed:",
            formatSeedError(error, {
                secrets: [
                    env.database.uri,
                    env.cloudinary.apiKey,
                    env.cloudinary.apiSecret
                ]
            })
        );
        process.exitCode = 1;
    });
}
