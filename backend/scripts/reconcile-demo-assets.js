#!/usr/bin/env node

import path from "node:path";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { v2 as cloudinary } from "cloudinary";

import { env } from "../src/config/index.js";
import {
    SEED_ASSET_ROOT,
    verifySeedAssetMetadata,
    listAscendraCloudinaryAssets
} from "./lib/seed-assets.js";
import { withProviderReadRetry } from "./lib/provider-retry.js";

const MANIFEST_PATH = path.join(SEED_ASSET_ROOT, "manifest.json");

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

function parseArgs(argv) {
    const options = { apply: false, concurrency: 2 };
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
            if (argument === "--concurrency") {
                options.concurrency = Number(value);
            } else {
                throw new Error(`Unknown option: ${argument}`);
            }
        } else {
            throw new Error(`Unexpected argument: ${argument}`);
        }
    }
    if (
        !Number.isInteger(options.concurrency) ||
        options.concurrency < 1 ||
        options.concurrency > 4
    ) {
        throw new Error("--concurrency must be an integer from 1 to 4.");
    }
    return options;
}

function resourceKey(asset) {
    return `${asset.cloudinaryResourceType}:authenticated:${asset.cloudinaryPublicId}`;
}

function expectedMetadata(asset) {
    return {
        publicId: asset.cloudinaryPublicId,
        resourceType: asset.cloudinaryResourceType,
        assetFolder: asset.cloudinaryAssetFolder,
        originalName: path.basename(asset.relativePath),
        extension: `.${asset.format}`,
        mimeType: asset.mimeType,
        size: asset.fileSize
    };
}

async function reconcileOne(asset, inventory) {
    const key = resourceKey(asset);
    const existing = inventory.get(key);
    if (existing) {
        verifySeedAssetMetadata(existing, expectedMetadata(asset));
        return { reused: true };
    }

    const sourcePath = path.resolve(SEED_ASSET_ROOT, asset.relativePath);
    const resource = await cloudinary.uploader.upload(sourcePath, {
        resource_type: asset.cloudinaryResourceType,
        type: "authenticated",
        asset_folder: asset.cloudinaryAssetFolder,
        public_id: asset.cloudinaryPublicId,
        timeout: 5 * 60 * 1000,
        overwrite: false,
        unique_filename: false,
        use_filename: false
    });
    const verified = verifySeedAssetMetadata(resource, expectedMetadata(asset));
    inventory.set(key, verified);
    return { reused: false };
}

async function reconcileAll(manifest, options) {
    const inventory = await withProviderReadRetry(
        () => listAscendraCloudinaryAssets(),
        { label: "Cloudinary demo asset inventory" }
    );
    const missing = manifest.assets.filter(
        (asset) => !inventory.has(resourceKey(asset))
    );
    let reused = manifest.assets.length - missing.length;
    let uploaded = 0;
    if (!options.apply) {
        return { dryRun: true, reused, uploaded: 0, missing: missing.length };
    }

    let cursor = 0;
    async function worker() {
        while (cursor < missing.length) {
            const index = cursor;
            cursor += 1;
            const asset = missing[index];
            try {
                const result = await reconcileOne(asset, inventory);
                uploaded += result.reused ? 0 : 1;
                reused += result.reused ? 1 : 0;
            } catch (error) {
                const refreshed = await listAscendraCloudinaryAssets();
                const existing = refreshed.get(resourceKey(asset));
                if (existing) {
                    verifySeedAssetMetadata(existing, expectedMetadata(asset));
                    inventory.set(resourceKey(asset), existing);
                    reused += 1;
                    continue;
                }
                throw error;
            }
        }
    }
    await Promise.all(
        Array.from(
            { length: Math.min(options.concurrency, missing.length) },
            () => worker()
        )
    );
    return { dryRun: false, reused, uploaded, missing: missing.length };
}

export async function reconcileDemoAssets(options = {}) {
    configureCloudinary();
    const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
    if (manifest.assetCount !== manifest.assets.length) {
        throw new Error("Demo asset manifest has an inconsistent asset count.");
    }
    return reconcileAll(manifest, {
        apply: Boolean(options.apply),
        concurrency: options.concurrency ?? 2
    });
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log(
            "Reconciles the canonical demo asset library. Use --apply to upload missing assets; no database changes are made."
        );
    } else {
        reconcileDemoAssets(options)
            .then((result) => {
                console.log(
                    result.dryRun
                        ? `Dry run: ${result.reused} assets reusable; ${result.missing} assets missing.`
                        : `Reconciled demo assets: ${result.reused} reused, ${result.uploaded} uploaded, ${result.missing} missing before reconciliation.`
                );
            })
            .catch((error) => {
                console.error(
                    "Demo asset reconciliation failed:",
                    error?.message ?? error
                );
                process.exitCode = 1;
            });
    }
}
