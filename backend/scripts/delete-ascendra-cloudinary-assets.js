#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import { v2 as cloudinary } from "cloudinary";

import { env } from "../src/config/index.js";
import { listAscendraCloudinaryAssets } from "./lib/seed-assets.js";

const TARGET_PREFIX = "ascendra";
const DELETE_BATCH_SIZE = 100;

export function isManagedResource(resource) {
    const folder = String(resource?.asset_folder ?? "");
    const publicId = String(resource?.public_id ?? "");
    return (
        folder === TARGET_PREFIX ||
        folder.startsWith(`${TARGET_PREFIX}/`) ||
        (!folder && publicId.startsWith(`${TARGET_PREFIX}/`))
    );
}

export function groupManagedResources(inventory) {
    const groups = new Map();
    for (const resource of inventory.values()) {
        if (!isManagedResource(resource)) continue;
        const key = `${resource.resource_type}:${resource.type}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(resource);
    }
    return groups;
}

export async function deleteManagedCloudinaryAssets({
    apply = false,
    inventory
} = {}) {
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

    const resources = inventory ?? (await listAscendraCloudinaryAssets());
    const groups = groupManagedResources(resources);
    const count = [...groups.values()].reduce(
        (total, rows) => total + rows.length,
        0
    );
    if (!apply) return { dryRun: true, count, groups };

    let deleted = 0;
    for (const [key, rows] of groups) {
        const [resourceType, type] = key.split(":");
        for (
            let offset = 0;
            offset < rows.length;
            offset += DELETE_BATCH_SIZE
        ) {
            const batch = rows
                .slice(offset, offset + DELETE_BATCH_SIZE)
                .map((resource) => resource.public_id);
            const response = await cloudinary.api.delete_resources(batch, {
                resource_type: resourceType,
                type
            });
            const statuses = Object.values(response?.deleted ?? {});
            const acceptable = new Set(["deleted", "not_found", "not found"]);
            if (
                statuses.length !== batch.length ||
                statuses.some(
                    (status) => !acceptable.has(String(status).toLowerCase())
                )
            ) {
                throw new Error(
                    `Cloudinary did not confirm deletion for ${key}.`
                );
            }
            deleted += batch.length;
        }
    }
    return { dryRun: false, count, deleted };
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    const apply = process.argv.includes("--apply");
    deleteManagedCloudinaryAssets({ apply })
        .then((result) => {
            console.log(
                result.dryRun
                    ? `Dry run: ${result.count} Ascendra-managed Cloudinary assets would be deleted.`
                    : `Deleted ${result.deleted} Ascendra-managed Cloudinary assets.`
            );
        })
        .catch((error) => {
            console.error(
                "Ascendra Cloudinary cleanup failed:",
                error?.message ?? error
            );
            process.exitCode = 1;
        });
}
