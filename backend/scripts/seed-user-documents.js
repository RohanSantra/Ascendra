#!/usr/bin/env node

/**
 * @file seed-user-documents.js
 * @description Seeds synthetic, verified profile images and professional documents.
 *
 * Asset bytes are reused from the canonical shared demo manifest. Seeded
 * records reference the same authenticated Cloudinary resources across
 * owners instead of creating owner-scoped copies.
 */

import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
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
    SEED_ASSET_ROOT,
    verifySeedAssetMetadata
} from "./lib/seed-assets.js";
import { formatSeedError } from "./lib/seed-error.js";
import {
    isDemoSeedCoreUser,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const ASSET_MANIFEST_PATH = path.join(SEED_ASSET_ROOT, "manifest.json");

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

function stableObjectId(dataset, key) {
    return new mongoose.Types.ObjectId(stableHex(dataset, key).slice(0, 24));
}

function selectAsset(assets, dataset, userId, kind) {
    const digest = stableHex(dataset, `${userId}:${kind}`);
    const index = Number.parseInt(digest.slice(0, 8), 16) % assets.length;
    return assets[index];
}

function selectUniqueAsset(assets, dataset, userId, kind, usedAssets) {
    const digest = stableHex(dataset, `${userId}:${kind}`);
    const start = Number.parseInt(digest.slice(0, 8), 16) % assets.length;
    for (let offset = 0; offset < assets.length; offset += 1) {
        const asset = assets[(start + offset) % assets.length];
        if (!usedAssets.has(asset.id)) {
            usedAssets.add(asset.id);
            return asset;
        }
    }
    throw new Error(
        `No distinct canonical demo asset remains for ${kind} user ${userId}.`
    );
}

function configureCloudinary() {
    if (
        !env.cloudinary.cloudName ||
        !env.cloudinary.apiKey ||
        !env.cloudinary.apiSecret
    ) {
        throw new Error("Cloudinary credentials are not configured.");
    }
    cloudinary.config({
        cloud_name: env.cloudinary.cloudName,
        api_key: env.cloudinary.apiKey,
        api_secret: env.cloudinary.apiSecret,
        secure: true,
        hide_sensitive: true
    });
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
                "  --apply --upload --confirm-db <database>  Persist canonical shared asset references\n"
        );
        return;
    }

    if (env.nodeEnv === "production")
        throw new Error("Refusing to seed user documents in production.");

    const manifest = JSON.parse(await readFile(ASSET_MANIFEST_PATH, "utf8"));
    const professionalAssets = manifest.assets
        .filter((asset) => asset.category === "professional-documents")
        .map((asset) => ({
            ...asset,
            originalName: path.basename(asset.relativePath),
            size: asset.fileSize
        }));
    const profileImages = manifest.assets
        .filter((asset) => asset.category === "profile-images")
        .map((asset) => ({
            ...asset,
            originalName: path.basename(asset.relativePath),
            size: asset.fileSize
        }));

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
            const usedAssets = new Set();
            plan.push(
                {
                    userId,
                    type: "resume",
                    asset: selectUniqueAsset(
                        resumeAssets,
                        options.dataset,
                        userId,
                        "resume",
                        usedAssets
                    )
                },
                {
                    userId,
                    type: "other",
                    asset: selectUniqueAsset(
                        supportingAssets,
                        options.dataset,
                        userId,
                        "supporting",
                        usedAssets
                    )
                }
            );
            if (options.includeCertificate && roles.has("trainer")) {
                const certificatePool = [
                    ...certificateAssets,
                    ...professionalAssets.filter(
                        (asset) =>
                            !certificateAssets.some(
                                (certificate) => certificate.id === asset.id
                            )
                    )
                ];
                plan.push({
                    userId,
                    type: "certificate",
                    asset: selectUniqueAsset(
                        certificatePool,
                        options.dataset,
                        userId,
                        "certificate",
                        usedAssets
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
        const canonicalAssets = [
            ...resumeAssets,
            ...supportingAssets,
            ...certificateAssets,
            ...profileImages
        ].filter(
            (asset, index, rows) =>
                rows.findIndex((candidate) => candidate.id === asset.id) ===
                index
        );
        for (const asset of canonicalAssets) {
            const resource = inventory.get(
                `${asset.cloudinaryResourceType}:authenticated:${asset.cloudinaryPublicId}`
            );
            if (!resource) {
                throw new Error(
                    `Canonical demo asset is missing from Cloudinary: ${asset.relativePath}.`
                );
            }
            verifySeedAssetMetadata(resource, {
                publicId: asset.cloudinaryPublicId,
                resourceType: asset.cloudinaryResourceType,
                assetFolder: asset.cloudinaryAssetFolder,
                originalName: asset.originalName,
                extension: `.${asset.format}`,
                mimeType: asset.mimeType,
                size: asset.fileSize
            });
        }
        const now = new Date();
        const records = [];
        const assetsReused = canonicalAssets.length;
        const assetsUploaded = 0;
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

        for (const item of pendingDocuments) {
            const userId = String(item.userId);
            const key = `${userId}:${item.type}`;
            const documentId = stableObjectId(options.dataset, key);
            const publicId = item.asset.cloudinaryPublicId;
            const resource = inventory.get(
                `${item.asset.cloudinaryResourceType}:authenticated:${publicId}`
            );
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
                storageKey: `${item.asset.cloudinaryResourceType}:${publicId}`,
                resourceType: item.asset.cloudinaryResourceType,
                mimeType: item.asset.mimeType,
                size: item.asset.fileSize,
                assetId: resource?.asset_id ?? null,
                uploadedAt: now,
                createdAt: now,
                updatedAt: now
            });
        }

        const documentResult = await insertMissing(records);

        const users = await User.find({
            _id: { $in: selectedUsers.map(([userId]) => userId) }
        })
            .select("_id profileImage")
            .lean();
        const userById = new Map(users.map((user) => [String(user._id), user]));
        for (const [userId] of selectedUsers) {
            const image = selectAsset(
                profileImages,
                options.dataset,
                userId,
                "profile-image"
            );
            const publicId = image.cloudinaryPublicId;
            const resource = inventory.get(
                `${image.cloudinaryResourceType}:authenticated:${publicId}`
            );
            const storageKey = `${image.cloudinaryResourceType}:${publicId}`;
            if (
                userById.get(String(userId))?.profileImage?.storageKey !==
                storageKey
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
                                size: resource.bytes,
                                checksum: null,
                                uploadedAt: now
                            }
                        }
                    }
                );
            }
        }

        console.log(
            `\nProfessionalDocument inserted: ${documentResult.inserted}; already present: ${documentResult.existing}`
        );
        console.log(`Profile images linked: ${selectedUsers.length}`);
        console.log(
            `Cloudinary assets reused: ${assetsReused}; uploaded: ${assetsUploaded}`
        );
        console.log(
            "All file references were verified against canonical authenticated Cloudinary assets."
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
