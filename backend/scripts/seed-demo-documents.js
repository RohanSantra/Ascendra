#!/usr/bin/env node

/**
 * seed-demo-documents.js
 *
 * Creates verified private files for trainer membership applications,
 * organization applications, and competency evidence.
 *
 * The script verifies Cloudinary authenticated storage metadata against each
 * source asset's identity, owner folder, format, and byte count.
 *
 * Uploads are deterministic and recoverable: if Cloudinary succeeds but a
 * MongoDB write fails, rerunning the same dataset reuses and verifies the
 * existing asset before completing the missing document references.
 *
 * Usage:
 *   node scripts/seed-demo-documents.js
 *   node scripts/seed-demo-documents.js --apply --upload --confirm-db ascendra_dev
 */

import crypto from "node:crypto";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";

import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationApplicationDocument from "../src/modules/organizations/applicationDocuments/organizationApplicationDocument.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import ProfessionalDocument from "../src/modules/users/professionalDocuments/professionalDocument.model.js";
import CompetencyEvidence from "../src/modules/competencyEvidence/submissions/competencyEvidence.model.js";
import {
    listAscendraCloudinaryAssets,
    listSeedAssets,
    SEED_ASSET_ROOT,
    uploadAuthenticatedSeedAsset
} from "./lib/seed-assets.js";
import { withProviderReadRetry } from "./lib/provider-retry.js";
import {
    isDemoSeedApplication,
    isDemoSeedCoreUser,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
const PROFESSIONAL_ASSET_DIR = path.join(
    SEED_ASSET_ROOT,
    "professional-documents"
);
const APPLICATION_ASSET_DIR = path.join(
    SEED_ASSET_ROOT,
    "organization-applications"
);
const EVIDENCE_ASSET_DIR = path.join(SEED_ASSET_ROOT, "competency-evidence");

function selectAsset(assets, dataset, key) {
    const hash = stableHex(dataset, key);
    return assets[Number.parseInt(hash.slice(0, 8), 16) % assets.length];
}

function parseArgs(argv) {
    const options = {
        dataset: "ascendra-demo-v1",
        confirmDb: null,
        apply: false,
        upload: false,
        maxTrainers: 100,
        maxApplications: 100
    };

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") options.apply = true;
        else if (token === "--upload") options.upload = true;
        else if (token === "--help" || token === "-h") options.help = true;
        else if (token.startsWith("--")) {
            const value = argv[index + 1];
            if (!value || value.startsWith("--"))
                throw new Error(`Missing value for ${token}.`);
            index += 1;
            const key = {
                "--dataset": "dataset",
                "--confirm-db": "confirmDb",
                "--max-trainers": "maxTrainers",
                "--max-applications": "maxApplications"
            }[token];
            if (!key) throw new Error(`Unknown option: ${token}`);
            options[key] = ["maxTrainers", "maxApplications"].includes(key)
                ? Number(value)
                : value;
        } else {
            throw new Error(`Unexpected argument: ${token}`);
        }
    }

    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error(
            "--dataset must be 3-51 letters, numbers, dots, underscores or hyphens."
        );
    }
    for (const [key, value] of [
        ["max-trainers", options.maxTrainers],
        ["max-applications", options.maxApplications]
    ]) {
        if (!Number.isInteger(value) || value < 0 || value > 10000) {
            throw new Error(
                `--${key} must be 0 (all) or an integer between 1 and 10000.`
            );
        }
    }
    if (options.upload && !options.apply)
        throw new Error("--upload requires --apply.");
    if (options.apply && !options.confirmDb)
        throw new Error("--apply requires --confirm-db <exact-database-name>.");
    return options;
}

function stableHex(dataset, key) {
    return crypto
        .createHash("sha256")
        .update(`${dataset}:documents:${key}`)
        .digest("hex");
}

function stableObjectId(dataset, key) {
    return new mongoose.Types.ObjectId(stableHex(dataset, key).slice(0, 24));
}

function stableUuid(dataset, key) {
    const hex = stableHex(dataset, key).slice(0, 32).split("");
    hex[12] = "4";
    hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
    const value = hex.join("");
    return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function uploadStream(buffer, options) {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            options,
            (error, result) => {
                if (error) reject(error);
                else resolve(result);
            }
        );
        Readable.from([buffer]).pipe(stream);
    });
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
        secure: true,
        hide_sensitive: true
    });
}

/**
 * Reuses or uploads a private PDF and verifies its provider metadata.
 * @param {object} input Expected bytes, deterministic public ID and owner folder.
 * @param {Buffer} input.buffer Generated PDF bytes.
 * @param {string} input.publicId Server-generated asset ID including .pdf.
 * @param {string} input.assetFolder Expected private owner folder.
 * @returns {Promise<object>} Verified Cloudinary resource.
 * @throws {Error} When provider access fails or resource metadata differs.
 */
export async function ensurePrivatePdf({ buffer, publicId, assetFolder }) {
    let resource;
    try {
        resource = await withProviderReadRetry(
            () =>
                cloudinary.api.resource(publicId, {
                    resource_type: "raw",
                    type: "authenticated"
                }),
            { label: `Cloudinary document lookup ${path.basename(publicId)}` }
        );
    } catch (error) {
        const status = error?.http_code ?? error?.error?.http_code;
        if (status !== 404) throw error;

        await uploadStream(buffer, {
            resource_type: "raw",
            type: "authenticated",
            asset_folder: assetFolder,
            public_id: publicId,
            overwrite: false,
            unique_filename: false,
            use_filename: false
        });

        // Read back only a newly uploaded asset. An existing asset's first
        // response already contains all metadata needed for verification.
        resource = await withProviderReadRetry(
            () =>
                cloudinary.api.resource(publicId, {
                    resource_type: "raw",
                    type: "authenticated"
                }),
            {
                label: `Cloudinary document verification ${path.basename(publicId)}`
            }
        );
    }

    // Raw assets include the extension in public_id and may omit format.
    // Only use that extension when format is absent; an explicit mismatch fails.
    const format =
        resource.format == null
            ? path
                  .extname(resource.public_id ?? "")
                  .slice(1)
                  .toLowerCase()
            : String(resource.format).toLowerCase();
    const expected = {
        public_id: publicId,
        resource_type: "raw",
        type: "authenticated",
        asset_folder: assetFolder,
        bytes: buffer.length
    };
    const mismatches = Object.keys(expected).filter(
        (field) => resource[field] !== expected[field]
    );
    if (format !== "pdf") mismatches.push("format");

    if (mismatches.length) {
        throw new Error(
            `Cloudinary verification failed for ${publicId}: mismatched ${mismatches.join(", ")}.`
        );
    }

    return resource;
}

/**
 * Formats failures without printing Cloudinary request options or credentials.
 * @param {unknown} error Local validation or provider failure.
 * @returns {string} Safe actionable CLI message.
 */
export function formatPrivateDocumentSeedError(error) {
    const status = Number(error?.http_code ?? error?.error?.http_code);
    if (status === 420 || status === 429) {
        const message = error?.error?.message ?? error?.message;
        const reset =
            typeof message === "string"
                ? message.match(
                      /Try again on (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) UTC/i
                  )?.[1]
                : null;
        const resetDate = reset
            ? new Date(reset.replace(" ", "T") + "Z")
            : null;
        const when =
            resetDate && Number.isFinite(resetDate.getTime())
                ? new Intl.DateTimeFormat("en-IN", {
                      timeZone: "Asia/Kolkata",
                      dateStyle: "medium",
                      timeStyle: "short"
                  }).format(resetDate) + " IST"
                : "the provider's quota reset";
        const machineReset =
            resetDate && Number.isFinite(resetDate.getTime())
                ? ` RATE_LIMIT_RESET_AT=${resetDate.toISOString()}.`
                : "";
        return (
            `Cloudinary Admin API rate limit reached (HTTP ${status}). Retry after ${when}.${machineReset} ` +
            "Completed document records and links are saved. Rerun the same command to resume; " +
            "a file uploaded immediately before failure will be verified and recovered."
        );
    }
    if (Number.isFinite(status) && status > 0) {
        return (
            `Cloudinary request failed (HTTP ${status}). ` +
            (status === 401 || status === 403
                ? "Check the provider credentials and access permissions in backend/.env."
                : "Retry after resolving the provider error; completed documents are saved.")
        );
    }
    let message =
        error instanceof Error
            ? error.message
            : "Unexpected failure; no request details were logged.";
    for (const value of [env.cloudinary.apiKey, env.cloudinary.apiSecret]) {
        if (value) message = message.split(value).join("[redacted]");
    }
    return message;
}

async function insertMissing(Model, records, label) {
    if (!records.length) return { inserted: 0, existing: 0 };

    const existing = await Model.find({
        _id: { $in: records.map((record) => record._id) }
    })
        .select("_id")
        .lean();
    const existingIds = new Set(existing.map((record) => String(record._id)));
    const missing = records.filter(
        (record) => !existingIds.has(String(record._id))
    );

    let inserted = 0;
    for (let offset = 0; offset < missing.length; offset += 300) {
        const batch = missing.slice(offset, offset + 300);
        const result = await Model.insertMany(batch, { ordered: true });
        inserted += result.length;
        console.log(`  ${label}: ${inserted}/${missing.length}`);
    }

    return { inserted, existing: records.length - missing.length };
}

/**
 * Seeds verified private assets, saving each completed document before continuing.
 * @param {string[]} [argv] CLI options, with dry-run as the default.
 * @returns {Promise<void>} Completes or stops at the first verification failure.
 */
export async function seedPrivateDocuments(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);
    if (options.help) {
        console.log(`
Ascendra external document fixture seeder

  --dataset NAME             Dataset namespace (default ascendra-demo-v1)
  --max-trainers N           Maximum trainer documents; 0 means all (default 100)
  --max-applications N       Maximum organization application documents; 0 means all (default 100)
  --apply                    Write document metadata to MongoDB
  --upload                   Upload verified authenticated Cloudinary assets
  --confirm-db NAME          Exact connected database name required with --apply

Dry-run is the default. External uploads require both --apply and --upload.
`);
        return;
    }

    if (env.nodeEnv === "production")
        throw new Error("Refusing document seeding in production.");
    const [professionalAssets, applicationAssets, evidenceAssets] =
        await Promise.all([
            listSeedAssets(PROFESSIONAL_ASSET_DIR, {
                maxBytes: MAX_DOCUMENT_SIZE,
                extensions: [".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"]
            }),
            listSeedAssets(APPLICATION_ASSET_DIR, {
                maxBytes: MAX_DOCUMENT_SIZE,
                extensions: [".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"]
            }),
            listSeedAssets(EVIDENCE_ASSET_DIR, {
                maxBytes: 10 * 1024 * 1024,
                extensions: [".pdf", ".jpg", ".jpeg", ".png"]
            })
        ]);
    const resumeAssets = professionalAssets.filter((asset) =>
        [
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ].includes(asset.mimeType)
    );
    if (
        !resumeAssets.length ||
        !applicationAssets.length ||
        !evidenceAssets.length
    ) {
        throw new Error(
            "Professional, organization application, or competency evidence seed assets are missing."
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
                `Database confirmation mismatch. Connected to '${databaseName}'.`
            );
        }

        const datasetSlug = options.dataset
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const escapedDataset = datasetSlug.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
        );
        const coreOrgRegex = new RegExp(`^demo-${escapedDataset}-`);
        const applicationRegex = new RegExp(`^application-${escapedDataset}-`);

        const [coreOrganizationRows, applicationOrganizationRows] =
            await Promise.all([
                Organization.find({ slug: coreOrgRegex, status: "active" })
                    .select("_id slug name")
                    .lean(),
                Organization.find({ slug: applicationRegex })
                    .select("_id slug name status createdBy")
                    .lean()
            ]);

        const coreOrganizations = coreOrganizationRows.filter((organization) =>
            isDemoSeedOrganization(options.dataset, organization)
        );
        const coreOrganizationById = new Map(
            coreOrganizations.map((organization) => [
                String(organization._id),
                organization
            ])
        );
        const applicationOrganizations = applicationOrganizationRows.filter(
            (organization) =>
                [...coreOrganizationById.values()].some((coreOrganization) =>
                    isDemoSeedApplication(
                        options.dataset,
                        coreOrganization._id,
                        organization._id
                    )
                )
        );

        applicationOrganizations.sort((left, right) =>
            left.slug.localeCompare(right.slug)
        );
        const coreOrgIds = coreOrganizations.map((org) => org._id);
        const trainerMemberships = await OrganizationMembership.find({
            org: { $in: coreOrgIds },
            role: "trainer"
        })
            .select("_id org user status applicationDocuments")
            .sort({ org: 1, _id: 1 })
            .lean()
            .then((rows) =>
                rows.filter((membership) =>
                    isDemoSeedCoreUser(
                        options.dataset,
                        coreOrganizationById.get(String(membership.org)),
                        membership.user
                    )
                )
            );

        const selectedTrainerMemberships =
            options.maxTrainers === 0
                ? trainerMemberships
                : trainerMemberships.slice(0, options.maxTrainers);

        const selectedApplications =
            options.maxApplications === 0
                ? applicationOrganizations
                : applicationOrganizations.slice(0, options.maxApplications);

        const evidenceRows = await CompetencyEvidence.find({
            org: { $in: coreOrgIds },
            isDeleted: { $ne: true }
        })
            .select("_id org user file")
            .sort({ org: 1, _id: 1 })
            .lean()
            .then((rows) =>
                rows.filter((evidence) =>
                    isDemoSeedCoreUser(
                        options.dataset,
                        coreOrganizationById.get(String(evidence.org)),
                        evidence.user
                    )
                )
            );
        const evidenceByTrainer = new Map();
        for (const evidence of evidenceRows) {
            const trainerId = String(evidence.user);
            if (!evidenceByTrainer.has(trainerId) && !evidence.file) {
                evidenceByTrainer.set(trainerId, evidence);
            }
        }
        const selectedEvidence = [...evidenceByTrainer.values()];

        console.log("\nASCENDRA PRIVATE DOCUMENT SEEDER");
        console.log("----------------------------------");
        console.log(`Database: ${databaseName}`);
        console.log(`Dataset: ${options.dataset}`);
        console.log(
            `Trainer membership documents: ${selectedTrainerMemberships.length}`
        );
        console.log(
            `Organization application documents: ${selectedApplications.length}`
        );
        console.log(
            `Competency evidence attachments: ${selectedEvidence.length}`
        );
        console.log(`Mode: ${options.apply ? "APPLY" : "DRY RUN"}`);

        if (!options.apply) {
            console.log(
                "\nDry run complete. No Cloudinary uploads or database writes were performed."
            );
            return;
        }
        if (!options.upload) {
            throw new Error(
                "Document metadata must not be created without a verified Cloudinary upload. Supply --upload."
            );
        }

        configureCloudinary();
        const inventory = await listAscendraCloudinaryAssets();

        const professionalResult = { inserted: 0, existing: 0 };
        const applicationResult = { inserted: 0, existing: 0 };
        let evidenceAttachmentsCreated = 0;
        const now = new Date();

        for (
            let index = 0;
            index < selectedTrainerMemberships.length;
            index += 1
        ) {
            const membership = selectedTrainerMemberships[index];
            const userId = String(membership.user);
            const existingResume = await ProfessionalDocument.findOne({
                user: membership.user,
                type: "resume"
            })
                .sort({ createdAt: 1 })
                .lean();
            let linkedDocumentId = existingResume?._id;

            if (existingResume) {
                professionalResult.existing += 1;
            } else {
                const documentId = stableObjectId(
                    options.dataset,
                    `professional:${userId}:resume`
                );
                const asset = selectAsset(
                    resumeAssets,
                    options.dataset,
                    `trainer-resume:${userId}`
                );
                const publicId =
                    asset.resourceType === "raw"
                        ? `${stableUuid(options.dataset, `professional:${userId}:resume`)}${asset.extension}`
                        : stableUuid(
                              options.dataset,
                              `professional:${userId}:resume`
                          );
                const assetFolder = `ascendra/users/${userId}/professional-documents`;

                console.log(
                    `  Trainer document ${index + 1}/${selectedTrainerMemberships.length}`
                );
                const resource = (
                    await uploadAuthenticatedSeedAsset({
                        asset,
                        publicId,
                        assetFolder,
                        inventory
                    })
                ).resource;

                const result = await insertMissing(
                    ProfessionalDocument,
                    [
                        {
                            _id: documentId,
                            user: membership.user,
                            type: "resume",
                            title: "Demo professional resume",
                            originalName: asset.originalName,
                            storageProvider: "cloudinary",
                            storageKey: `${asset.resourceType}:${publicId}`,
                            resourceType: asset.resourceType,
                            mimeType: asset.mimeType,
                            size: resource.bytes,
                            assetId: resource.asset_id ?? null,
                            uploadedAt: now,
                            createdAt: now,
                            updatedAt: now
                        }
                    ],
                    "ProfessionalDocument"
                );
                professionalResult.inserted += result.inserted;
                professionalResult.existing += result.existing;
                linkedDocumentId = documentId;
            }

            // Link immediately; reruns also repair a link if a previous write
            // stopped after persisting metadata but before linking the member.
            await OrganizationMembership.updateOne(
                { _id: membership._id },
                { $addToSet: { applicationDocuments: linkedDocumentId } }
            );
        }

        for (let index = 0; index < selectedApplications.length; index += 1) {
            const organization = selectedApplications[index];
            const organizationId = String(organization._id);
            const documentId = stableObjectId(
                options.dataset,
                `organization-application:${organizationId}:supporting-document`
            );
            const existing =
                await OrganizationApplicationDocument.findById(
                    documentId
                ).lean();

            if (!existing) {
                const asset =
                    applicationAssets[index % applicationAssets.length];
                const publicId =
                    asset.resourceType === "raw"
                        ? `${stableUuid(options.dataset, `organization-application:${organizationId}:document`)}${asset.extension}`
                        : stableUuid(
                              options.dataset,
                              `organization-application:${organizationId}:document`
                          );
                const assetFolder = `ascendra/organization-applications/${organizationId}`;

                console.log(
                    `  Organization application document ${index + 1}/${selectedApplications.length}`
                );
                const resource = (
                    await uploadAuthenticatedSeedAsset({
                        asset,
                        publicId,
                        assetFolder,
                        inventory
                    })
                ).resource;

                const result = await insertMissing(
                    OrganizationApplicationDocument,
                    [
                        {
                            _id: documentId,
                            originalName: asset.originalName,
                            title: "Demo supporting document",
                            storageKey: `${asset.resourceType}:${publicId}`,
                            resourceType: asset.resourceType,
                            mimeType: asset.mimeType,
                            size: resource.bytes,
                            uploadedAt: now,
                            createdAt: now,
                            updatedAt: now
                        }
                    ],
                    "OrganizationApplicationDocument"
                );
                applicationResult.inserted += result.inserted;
                applicationResult.existing += result.existing;
            } else {
                applicationResult.existing += 1;
            }

            await Organization.updateOne(
                { _id: organization._id },
                { $addToSet: { supportingDocuments: documentId } }
            );
        }

        for (let index = 0; index < selectedEvidence.length; index += 1) {
            const evidence = selectedEvidence[index];
            const orgId = String(evidence.org);
            const evidenceId = String(evidence._id);
            const sourceAsset = evidenceAssets[index % evidenceAssets.length];
            // Evidence attachments are always stored as authenticated raw
            // resources, including the generated JPEG fixture.
            const asset = { ...sourceAsset, resourceType: "raw" };
            const publicId = `ascendra/evidence/${orgId}/${evidenceId}/${stableUuid(options.dataset, `evidence:${evidenceId}`)}${asset.extension}`;
            const assetFolder = `ascendra/evidence/${orgId}/${evidenceId}`;
            const resource = (
                await uploadAuthenticatedSeedAsset({
                    asset,
                    publicId,
                    assetFolder,
                    inventory
                })
            ).resource;
            const buffer = await readFile(asset.filePath);
            const file = {
                originalName: asset.originalName,
                storageProvider: "cloudinary",
                storageKey: publicId,
                mimeType: asset.mimeType,
                size: resource.bytes,
                checksum: crypto
                    .createHash("sha256")
                    .update(buffer)
                    .digest("hex"),
                uploadedAt: now,
                verifiedUpload: true
            };
            const write = await CompetencyEvidence.updateOne(
                { _id: evidence._id, file: null },
                { $set: { file } },
                { runValidators: true }
            );
            evidenceAttachmentsCreated += write.modifiedCount;
        }

        console.log("\nPrivate document seeding completed.");
        console.log(
            `ProfessionalDocument inserted: ${professionalResult.inserted}; already present: ${professionalResult.existing}`
        );
        console.log(
            `OrganizationApplicationDocument inserted: ${applicationResult.inserted}; already present: ${applicationResult.existing}`
        );
        console.log(
            `CompetencyEvidence attachments created: ${evidenceAttachmentsCreated}`
        );
        console.log(
            "Every stored file reference was verified against authenticated Cloudinary storage."
        );
        console.log(
            "Synthetic documents are not real qualifications or legal organization records."
        );
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    seedPrivateDocuments().catch((error) => {
        console.error(
            "\nPrivate document seeding failed:",
            formatPrivateDocumentSeedError(error)
        );
        process.exitCode = 1;
    });
}
