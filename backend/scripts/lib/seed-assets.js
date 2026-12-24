/**
 * @file seed-assets.js
 * @description Asset catalog, MIME metadata and authenticated Cloudinary inventory helpers for demo seeders.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdir, stat } from "node:fs/promises";
import { v2 as cloudinary } from "cloudinary";
import { withProviderReadRetry } from "./provider-retry.js";

const SCRIPT_DIR = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);

export const SEED_ASSET_ROOT = path.join(SCRIPT_DIR, "assets");
const CLOUDINARY_UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

/** Supported file metadata shared by the seed asset groups. */
export const SEED_FILE_TYPES = Object.freeze({
    ".pdf": { mimeType: "application/pdf", resourceType: "raw" },
    ".doc": { mimeType: "application/msword", resourceType: "raw" },
    ".docx": {
        mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        resourceType: "raw"
    },
    ".ppt": { mimeType: "application/vnd.ms-powerpoint", resourceType: "raw" },
    ".pptx": {
        mimeType:
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        resourceType: "raw"
    },
    ".jpg": { mimeType: "image/jpeg", resourceType: "image" },
    ".jpeg": { mimeType: "image/jpeg", resourceType: "image" },
    ".png": { mimeType: "image/png", resourceType: "image" },
    ".webp": { mimeType: "image/webp", resourceType: "image" },
    ".mp4": { mimeType: "video/mp4", resourceType: "video" },
    ".webm": { mimeType: "video/webm", resourceType: "video" },
    ".mov": { mimeType: "video/quicktime", resourceType: "video" },
    ".avi": { mimeType: "video/x-msvideo", resourceType: "video" }
});

/**
 * Resolves every supported file in a source directory and checks its byte size.
 * @param {string} directory Asset source directory.
 * @param {object} [options] Source validation options.
 * @param {number} [options.maxBytes] Maximum accepted file size.
 * @param {string[]} [options.extensions] Optional allowlist of file extensions.
 * @returns {Promise<object[]>} Sorted source assets with verified local metadata.
 */
export async function listSeedAssets(
    directory,
    { maxBytes = 500 * 1024 * 1024, extensions } = {}
) {
    const root = path.resolve(directory);
    const extensionAllowlist = extensions
        ? new Set(extensions.map((extension) => extension.toLowerCase()))
        : null;
    const files = [];

    async function visit(current) {
        const entries = await readdir(current, { withFileTypes: true });
        for (const entry of entries) {
            const filePath = path.join(current, entry.name);
            if (entry.isDirectory()) {
                await visit(filePath);
                continue;
            }
            if (!entry.isFile()) continue;

            const extension = path.extname(entry.name).toLowerCase();
            const definition = SEED_FILE_TYPES[extension];
            if (
                !definition ||
                (extensionAllowlist && !extensionAllowlist.has(extension))
            ) {
                continue;
            }

            const fileStats = await stat(filePath);
            if (fileStats.size < 1 || fileStats.size > maxBytes) {
                throw new Error(
                    `${path.basename(filePath)} must be between 1 byte and ${maxBytes} bytes.`
                );
            }

            files.push({
                filePath,
                originalName: entry.name,
                extension,
                mimeType: definition.mimeType,
                resourceType: definition.resourceType,
                size: fileStats.size
            });
        }
    }

    await visit(root);
    return files.sort((left, right) =>
        left.originalName.localeCompare(right.originalName)
    );
}

/** Maps a supported course file extension to its persisted material category. */
export function courseMaterialType(extension) {
    const normalized = extension.toLowerCase();
    if (normalized === ".pdf") return "pdf";
    if ([".doc", ".docx"].includes(normalized)) return "document";
    if ([".ppt", ".pptx"].includes(normalized)) return "presentation";
    if ([".mp4", ".webm", ".mov", ".avi"].includes(normalized)) return "video";
    return "other";
}

/**
 * Confirms provider metadata from a paginated Search API result or upload response.
 * This local check avoids one Admin API lookup per seeded asset.
 * @param {object} resource Cloudinary resource metadata.
 * @param {object} expected Expected resource identity and ownership.
 * @returns {object} Verified provider metadata.
 */
export function verifySeedAssetMetadata(resource, expected) {
    const mismatches = [];
    if (resource?.public_id !== expected.publicId) mismatches.push("public ID");
    if (resource?.resource_type !== expected.resourceType)
        mismatches.push("resource type");
    if (resource?.type !== "authenticated") mismatches.push("delivery type");
    if (resource?.asset_folder !== expected.assetFolder)
        mismatches.push("asset folder");
    if (resource?.bytes !== expected.size) mismatches.push("byte size");

    const actualFormat =
        typeof resource?.format === "string" && resource.format
            ? resource.format.toLowerCase()
            : expected.resourceType === "raw"
              ? path
                    .extname(resource?.public_id ?? "")
                    .slice(1)
                    .toLowerCase()
              : null;
    const expectedFormat = expected.extension
        ? expected.extension.replace(/^\./, "").toLowerCase()
        : path.extname(expected.publicId).slice(1).toLowerCase();
    const acceptableFormats =
        expected.mimeType === "image/jpeg" ? ["jpg", "jpeg"] : [expectedFormat];
    if (!actualFormat || !acceptableFormats.includes(actualFormat)) {
        mismatches.push("format");
    }

    if (mismatches.length) {
        throw new Error(
            `Cloudinary verification failed for ${expected.originalName}: ${mismatches.join(", ")}.`
        );
    }

    return resource;
}

/** Uploads one missing private source file or reuses its verified inventory row. */
export async function uploadAuthenticatedSeedAsset({
    asset,
    publicId,
    assetFolder,
    inventory
}) {
    const expected = {
        publicId,
        resourceType: asset.resourceType,
        assetFolder,
        originalName: asset.originalName,
        extension: asset.extension,
        mimeType: asset.mimeType,
        size: asset.size
    };
    const key = `${asset.resourceType}:authenticated:${publicId}`;
    const existing = inventory.get(key);
    if (existing) {
        return {
            resource: verifySeedAssetMetadata(existing, expected),
            reused: true
        };
    }

    const resource = await cloudinary.uploader.upload(asset.filePath, {
        resource_type: asset.resourceType,
        type: "authenticated",
        asset_folder: assetFolder,
        public_id: publicId,
        timeout: CLOUDINARY_UPLOAD_TIMEOUT_MS,
        overwrite: false,
        unique_filename: false,
        use_filename: false
    });
    const verified = verifySeedAssetMetadata(resource, expected);
    inventory.set(key, verified);
    return { resource: verified, reused: false };
}

/** Loads all Ascendra-managed Cloudinary resources through a bounded search inventory. */
export async function listAscendraCloudinaryAssets({ maxPages = 100 } = {}) {
    const inventory = new Map();
    let page = 0;
    for (const expression of [
        "asset_folder:ascendra/*",
        "asset_folder:ascendra",
        "public_id:ascendra/*"
    ]) {
        let cursor;
        do {
            page += 1;
            if (page > maxPages) {
                throw new Error(
                    `Cloudinary inventory exceeded ${maxPages} pages; refusing to use an incomplete inventory.`
                );
            }

            let query = cloudinary.search
                .expression(expression)
                .max_results(500);
            if (cursor) query = query.next_cursor(cursor);

            const response = await withProviderReadRetry(
                () => query.execute(),
                { label: `Cloudinary inventory page ${page}` }
            );
            const resources = response?.resources ?? [];
            for (const resource of resources) {
                if (
                    !resource?.public_id ||
                    !resource?.resource_type ||
                    !resource?.type
                ) {
                    throw new Error(
                        "Cloudinary inventory returned a resource without its complete identity."
                    );
                }
                const folder = String(resource.asset_folder ?? "");
                const hasAscendraFolder =
                    folder === "ascendra" || folder.startsWith("ascendra/");
                const hasAscendraPublicId = String(
                    resource.public_id
                ).startsWith("ascendra/");
                if (!hasAscendraFolder && !hasAscendraPublicId) continue;

                const key = `${resource.resource_type}:${resource.type}:${resource.public_id}`;
                if (!inventory.has(key)) inventory.set(key, resource);
            }
            cursor = response?.next_cursor || null;
        } while (cursor);
    }

    return inventory;
}
