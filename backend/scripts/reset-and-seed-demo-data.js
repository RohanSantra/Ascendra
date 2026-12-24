#!/usr/bin/env node

/**
 * @file reset-and-seed-demo-data.js
 * @description Backs up, clears, and rebuilds the Ascendra development dataset.
 *
 * This utility is locked to ascendra_dev and the Cloudinary ascendra namespace.
 * It preserves MongoDB collections/indexes, retains unrelated cloud assets, and
 * verifies a compressed Extended JSON backup before any deletion is attempted.
 */

import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createGunzip, createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { createInterface } from "node:readline";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { EJSON } from "bson";
import { v2 as cloudinary } from "cloudinary";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import { getBootstrapConfig } from "./bootstrap.js";
import { listAscendraCloudinaryAssets } from "./lib/seed-assets.js";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(SCRIPT_DIR, "..");
const BACKUP_ROOT = path.join(BACKEND_DIR, ".local-backups");
const TARGET_DATABASE = "ascendra_dev";
const TARGET_CLOUD_FOLDER = "ascendra";
const DEFAULT_DATASET = "ascendra-demo-v1";
const DELETE_BATCH_SIZE = 100;

function parseArgs(argv) {
    const options = {
        apply: false,
        confirmDb: null,
        confirmCloudFolder: null,
        dataset: DEFAULT_DATASET
    };
    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") options.apply = true;
        else if (token === "--help" || token === "-h") options.help = true;
        else if (token.startsWith("--")) {
            const value = argv[index + 1];
            if (!value || value.startsWith("--"))
                throw new Error("Missing value for " + token + ".");
            index += 1;
            const key = {
                "--confirm-db": "confirmDb",
                "--confirm-cloud-folder": "confirmCloudFolder",
                "--dataset": "dataset"
            }[token];
            if (!key) throw new Error("Unknown option: " + token);
            options[key] = value;
        } else throw new Error("Unexpected argument: " + token);
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error("--dataset must be a 3-51 character seed namespace.");
    }
    if (options.apply && options.confirmDb !== TARGET_DATABASE) {
        throw new Error(
            "--apply requires --confirm-db " + TARGET_DATABASE + "."
        );
    }
    if (options.apply && options.confirmCloudFolder !== TARGET_CLOUD_FOLDER) {
        throw new Error("--apply requires --confirm-cloud-folder ascendra.");
    }
    return options;
}

function isManagedResource(resource) {
    const folder = String(resource.asset_folder ?? "");
    const publicId = String(resource.public_id ?? "");
    const managedFolder =
        folder === TARGET_CLOUD_FOLDER ||
        folder.startsWith(TARGET_CLOUD_FOLDER + "/");
    const legacyManagedId =
        !folder && publicId.startsWith(TARGET_CLOUD_FOLDER + "/");
    return managedFolder || legacyManagedId;
}

function getResourceGroups(inventory) {
    const groups = new Map();
    for (const resource of inventory.values()) {
        if (!isManagedResource(resource)) continue;
        const key = resource.resource_type + ":" + resource.type;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(resource);
    }
    return groups;
}

async function getCollections() {
    const descriptions = await mongoose.connection.db
        .listCollections({}, { nameOnly: false })
        .toArray();
    return descriptions
        .filter(
            (item) => item.type !== "view" && !item.name.startsWith("system.")
        )
        .sort((left, right) => left.name.localeCompare(right.name));
}

async function countCollectionDocuments(descriptions) {
    const result = [];
    for (const description of descriptions) {
        const collection = mongoose.connection.db.collection(description.name);
        result.push({
            name: description.name,
            count: await collection.countDocuments({})
        });
    }
    return result;
}

async function backupCollection(collection, destination) {
    const hash = createHash("sha256");
    let count = 0;
    const cursor = collection.find({}, { batchSize: 500 });
    async function* documents() {
        try {
            for await (const document of cursor) {
                const line =
                    EJSON.stringify(document, { relaxed: false }) + "\n";
                hash.update(line);
                count += 1;
                yield line;
            }
        } finally {
            await cursor.close();
        }
    }
    await pipeline(
        documents(),
        createGzip({ level: 9 }),
        createWriteStream(destination, { flags: "wx" })
    );
    return { count, sha256: hash.digest("hex") };
}

async function verifyBackup(filePath, expectedCount, expectedHash) {
    const input = createReadStream(filePath).pipe(createGunzip());
    const lines = createInterface({ input, crlfDelay: Infinity });
    const hash = createHash("sha256");
    let count = 0;
    for await (const line of lines) {
        if (!line) continue;
        EJSON.parse(line);
        hash.update(line + "\n");
        count += 1;
    }
    if (count !== expectedCount || hash.digest("hex") !== expectedHash) {
        throw new Error(
            "Backup verification failed for " + path.basename(filePath) + "."
        );
    }
}

async function createVerifiedBackup(databaseName, descriptions) {
    await mkdir(BACKUP_ROOT, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const directory = path.join(BACKUP_ROOT, stamp + "-" + databaseName);
    await mkdir(directory, { recursive: false });
    const savedCollections = [];
    for (const description of descriptions) {
        const collection = mongoose.connection.db.collection(description.name);
        const indexes = await collection.indexes();
        const filename = description.name + ".jsonl.gz";
        const destination = path.join(directory, filename);
        const saved = await backupCollection(collection, destination);
        await verifyBackup(destination, saved.count, saved.sha256);
        savedCollections.push({
            name: description.name,
            filename,
            count: saved.count,
            sha256: saved.sha256,
            options: description.options ?? {},
            indexes
        });
        console.log(
            "  Backed up and verified " +
                description.name +
                ": " +
                saved.count +
                " records"
        );
    }
    const manifest = {
        format: "gzip-compressed MongoDB Extended JSON Lines",
        createdAt: new Date().toISOString(),
        database: databaseName,
        host: mongoose.connection.host,
        collections: savedCollections
    };
    await writeFile(
        path.join(directory, "manifest.json"),
        JSON.stringify(manifest, null, 2) + "\n",
        { flag: "wx" }
    );
    return { directory, manifest };
}

function configureCloudinary() {
    if (
        !env.cloudinary.cloudName ||
        !env.cloudinary.apiKey ||
        !env.cloudinary.apiSecret
    ) {
        throw new Error(
            "Cloudinary credentials are not configured in backend/.env."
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

async function deleteManagedCloudinaryAssets(inventory) {
    const groups = getResourceGroups(inventory);
    let deleted = 0;
    for (const [key, resources] of groups) {
        const parts = key.split(":");
        const publicIds = resources.map((resource) => resource.public_id);
        for (
            let offset = 0;
            offset < publicIds.length;
            offset += DELETE_BATCH_SIZE
        ) {
            const batch = publicIds.slice(offset, offset + DELETE_BATCH_SIZE);
            const response = await cloudinary.api.delete_resources(batch, {
                resource_type: parts[0],
                type: parts[1]
            });
            const statuses = Object.values(response?.deleted ?? {});
            const acceptable = new Set(["deleted", "not found", "not_found"]);
            if (
                statuses.length !== batch.length ||
                statuses.some(
                    (status) => !acceptable.has(String(status).toLowerCase())
                )
            ) {
                throw new Error(
                    "Cloudinary deletion did not confirm every asset in " +
                        key +
                        "."
                );
            }
            deleted += statuses.filter(
                (status) => String(status).toLowerCase() === "deleted"
            ).length;
            console.log(
                "  Cloudinary " +
                    key +
                    ": " +
                    Math.min(offset + batch.length, publicIds.length) +
                    "/" +
                    publicIds.length
            );
        }
    }
    const remainingGroups = getResourceGroups(
        await listAscendraCloudinaryAssets()
    );
    const remaining = [...remainingGroups.values()].reduce(
        (total, rows) => total + rows.length,
        0
    );
    if (remaining)
        throw new Error(
            "Cloudinary cleanup left " +
                remaining +
                " resources in the Ascendra namespace."
        );
    return deleted;
}

async function clearDatabaseRecords(descriptions, counts) {
    const expected = new Map(counts.map((item) => [item.name, item.count]));
    let deleted = 0;
    for (const description of descriptions) {
        const collection = mongoose.connection.db.collection(description.name);
        const result = await collection.deleteMany({});
        if (await collection.countDocuments({})) {
            throw new Error(
                "Database cleanup stopped: " +
                    description.name +
                    " still contains records."
            );
        }
        if (result.deletedCount !== expected.get(description.name)) {
            console.warn(
                "  " +
                    description.name +
                    ": a concurrent write may have changed the original count."
            );
        }
        deleted += result.deletedCount;
        console.log(
            "  Cleared " +
                description.name +
                ": " +
                result.deletedCount +
                " records"
        );
    }
    return deleted;
}

function runNodeScript(script, args) {
    return new Promise((resolve, reject) => {
        console.log("\n$ node scripts/" + script + " " + args.join(" "));
        const child = spawn(
            process.execPath,
            [path.join(SCRIPT_DIR, script), ...args],
            {
                cwd: BACKEND_DIR,
                env: process.env,
                stdio: "inherit",
                windowsHide: true
            }
        );
        child.once("error", reject);
        child.once("exit", (code, signal) => {
            if (code === 0) resolve();
            else
                reject(
                    new Error(
                        script +
                            " exited " +
                            (signal ? "after " + signal : "with code " + code) +
                            "."
                    )
                );
        });
    });
}

async function rebuildDataset(options) {
    await runNodeScript("seed-all-demo-data.js", [
        "--apply",
        "--confirm-db",
        TARGET_DATABASE,
        "--dataset",
        options.dataset,
        "--fresh"
    ]);
}

function safeErrorMessage(error) {
    let message =
        error instanceof Error ? error.message : "Unexpected reset failure.";
    for (const secret of [
        env.database.uri,
        env.cloudinary.apiKey,
        env.cloudinary.apiSecret
    ]) {
        if (secret) message = message.split(secret).join("[redacted]");
    }
    return message;
}

async function main(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);
    if (options.help) {
        console.log(
            "\nAscendra development reset\n" +
                "  --apply --confirm-db ascendra_dev --confirm-cloud-folder ascendra\n" +
                "  --dataset NAME  Seed namespace (default " +
                DEFAULT_DATASET +
                ")\n\n" +
                "Without --apply, this is a read-only inventory. Apply mode creates and verifies\n" +
                "a local compressed backup before deleting data or media.\n"
        );
        return;
    }
    if (env.nodeEnv !== "development")
        throw new Error("Refusing reset unless NODE_ENV=development.");
    if (options.apply) getBootstrapConfig();
    configureCloudinary();
    await connectDatabase();
    try {
        const databaseName = mongoose.connection.name;
        if (databaseName !== TARGET_DATABASE) {
            throw new Error(
                "Refusing reset: configured database is not " +
                    TARGET_DATABASE +
                    "."
            );
        }
        const descriptions = await getCollections();
        const [counts, inventory] = await Promise.all([
            countCollectionDocuments(descriptions),
            listAscendraCloudinaryAssets()
        ]);
        const groups = getResourceGroups(inventory);
        const cloudCount = [...groups.values()].reduce(
            (total, rows) => total + rows.length,
            0
        );
        const recordCount = counts.reduce(
            (total, item) => total + item.count,
            0
        );
        console.log("\nASCENDRA DEVELOPMENT RESET SCOPE");
        console.log("--------------------------------");
        console.log("Database: " + databaseName);
        console.log("Cloudinary cloud: " + env.cloudinary.cloudName);
        console.log("Collections: " + descriptions.length);
        console.log("MongoDB records to clear: " + recordCount);
        console.log("Ascendra Cloudinary assets to clear: " + cloudCount);
        for (const [key, resources] of groups)
            console.log("  " + key + ": " + resources.length);
        console.log("Mode: " + (options.apply ? "APPLY" : "DRY RUN"));
        if (!options.apply) {
            console.log(
                "\nDry run complete. No data or Cloudinary assets were changed."
            );
            return;
        }

        console.log("\nCreating and verifying the local database backup...");
        const backup = await createVerifiedBackup(databaseName, descriptions);
        console.log("Verified backup: " + backup.directory);
        console.log(
            "\nRemoving only resources in the confirmed Ascendra namespace..."
        );
        const cloudDeleted = await deleteManagedCloudinaryAssets(inventory);
        console.log(
            "\nClearing MongoDB records and preserving collection indexes..."
        );
        const recordsDeleted = await clearDatabaseRecords(descriptions, counts);
        await disconnectDatabase();
        console.log(
            "\nReset complete: " +
                recordsDeleted +
                " MongoDB records and " +
                cloudDeleted +
                " Cloudinary assets removed."
        );
        console.log("Verified backup retained locally at " + backup.directory);
        await rebuildDataset(options);
        console.log("\nDemo data rebuild and read-only audit completed.");
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    main().catch((error) => {
        console.error("\nDemo reset failed:", safeErrorMessage(error));
        process.exitCode = 1;
    });
}

export {
    clearDatabaseRecords,
    createVerifiedBackup,
    getResourceGroups,
    parseArgs
};
