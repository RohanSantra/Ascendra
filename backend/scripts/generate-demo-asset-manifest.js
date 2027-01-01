#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { listSeedAssets, SEED_ASSET_ROOT } from "./lib/seed-assets.js";

const ASSET_VERSION = "2027-01-01";
const MANIFEST_PATH = path.join(SEED_ASSET_ROOT, "manifest.json");

function categoryFor(relativePath) {
    if (relativePath.startsWith("course-materials/documents/")) {
        return "course-materials/documents";
    }
    if (relativePath.startsWith("course-materials/videos/")) {
        return "course-materials/videos";
    }
    if (relativePath.startsWith("profile-images/")) {
        return "profile-images";
    }
    if (relativePath.startsWith("professional-documents/")) {
        return "professional-documents";
    }
    if (relativePath.startsWith("organization-applications/")) {
        return "organization-applications";
    }
    if (relativePath.startsWith("competency-evidence/")) {
        return "competency-evidence";
    }
    if (relativePath.startsWith("support/")) return "support-attachments";
    return "uncategorized";
}

function publicIdFor(relativePath, assetId) {
    const extension = path.extname(relativePath).toLowerCase();
    return `${assetId}${extension}`;
}

export async function buildAssetManifest() {
    const assets = await listSeedAssets(SEED_ASSET_ROOT);
    const manifestAssets = [];
    for (const asset of assets) {
        const relativePath = path
            .relative(SEED_ASSET_ROOT, asset.filePath)
            .split(path.sep)
            .join("/");
        const bytes = await readFile(asset.filePath);
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const assetId = createHash("sha256")
            .update(relativePath)
            .digest("hex")
            .slice(0, 24);
        manifestAssets.push({
            id: assetId,
            relativePath,
            category: categoryFor(relativePath),
            intendedResourceType: asset.resourceType,
            mimeType: asset.mimeType,
            format: asset.extension.slice(1).toLowerCase(),
            fileSize: asset.size,
            sha256,
            cloudinaryResourceType: asset.resourceType,
            cloudinaryPublicId: publicIdFor(relativePath, assetId),
            cloudinaryAssetFolder: `ascendra/shared-demo/${ASSET_VERSION}/${categoryFor(relativePath)}`,
            storageClassification: "shared-synthetic-demo",
            accessClassification: "authenticated",
            assetVersion: ASSET_VERSION
        });
    }

    return {
        schemaVersion: 1,
        assetVersion: ASSET_VERSION,
        generatedAt: new Date().toISOString(),
        assetCount: manifestAssets.length,
        assets: manifestAssets
    };
}

export async function validateAssetManifest(manifestPath = MANIFEST_PATH) {
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    if (
        manifest.assetCount !== manifest.assets.length ||
        manifest.assets.some(
            (asset) =>
                !asset.id ||
                !asset.relativePath ||
                !asset.sha256 ||
                !asset.cloudinaryPublicId ||
                !asset.cloudinaryAssetFolder
        )
    ) {
        throw new Error("Demo asset manifest is incomplete.");
    }
    const ids = new Set(manifest.assets.map((asset) => asset.id));
    const publicIds = new Set(
        manifest.assets.map((asset) => asset.cloudinaryPublicId)
    );
    if (
        ids.size !== manifest.assets.length ||
        publicIds.size !== manifest.assets.length
    ) {
        throw new Error("Demo asset manifest contains duplicate identities.");
    }
    for (const asset of manifest.assets) {
        const assetPath = path.resolve(SEED_ASSET_ROOT, asset.relativePath);
        if (!assetPath.startsWith(`${SEED_ASSET_ROOT}${path.sep}`)) {
            throw new Error(`Unsafe manifest path: ${asset.relativePath}`);
        }
        const bytes = await readFile(assetPath);
        const actualSize = bytes.length;
        const actualHash = createHash("sha256").update(bytes).digest("hex");
        if (actualSize !== asset.fileSize || actualHash !== asset.sha256) {
            throw new Error(`Manifest mismatch for ${asset.relativePath}.`);
        }
    }
    return manifest;
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    buildAssetManifest()
        .then(async (manifest) => {
            await writeFile(
                MANIFEST_PATH,
                `${JSON.stringify(manifest, null, 2)}\n`,
                "utf8"
            );
            await validateAssetManifest();
            console.log(
                `Wrote and validated ${manifest.assetCount} demo assets to ${MANIFEST_PATH}.`
            );
        })
        .catch((error) => {
            console.error(
                "Demo asset manifest generation failed:",
                error?.message ?? error
            );
            process.exitCode = 1;
        });
}
