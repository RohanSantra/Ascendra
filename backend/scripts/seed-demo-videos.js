#!/usr/bin/env node

/**
 * seed-demo-videos.js
 *
 * Uploads real local video files to authenticated Cloudinary storage and
 * creates CourseMaterial and LearningProgress records using the backend's
 * actual verification helper and model schemas.
 *
 * Each video asset receives a deterministic course-specific public ID.
 * If Cloudinary upload succeeds but MongoDB insertion fails, rerunning this
 * script verifies the existing asset and completes the missing database rows.
 *
 * Usage:
 *   node scripts/seed-demo-videos.js --video-dir scripts/assets/course-materials/videos
 *   node scripts/seed-demo-videos.js --video-dir scripts/assets/course-materials/videos \
 *     --apply --upload --confirm-db ascendra_dev
 *
 * External Cloudinary uploads require explicit --upload and --apply flags.
 */

import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdir, stat } from "node:fs/promises";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";

import Organization from "../src/modules/organizations/organization.model.js";
import Course from "../src/modules/courses/course.model.js";
import Enrollment from "../src/modules/enrollments/enrollment.model.js";
import CourseMaterial from "../src/modules/courseMaterials/courseMaterial.model.js";
import LearningProgress from "../src/modules/learningProgress/learningProgress.model.js";
import CourseCurriculum from "../src/modules/courses/curriculum/courseCurriculum.model.js";
import { verifyCourseMaterialResource } from "../src/modules/courseMaterials/courseMaterial.storage.js";
import {
    listAscendraCloudinaryAssets,
    uploadAuthenticatedSeedAsset
} from "./lib/seed-assets.js";
import { formatSeedError } from "./lib/seed-error.js";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_VIDEO_DIR = path.join(
    SCRIPT_DIR,
    "assets",
    "course-materials",
    "videos"
);
const VIDEO_MIME_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".avi": "video/x-msvideo"
};

function parseArgs(argv) {
    const options = {
        dataset: "ascendra-demo-v1",
        videoDir: DEFAULT_VIDEO_DIR,
        confirmDb: null,
        apply: false,
        upload: false,
        maxCourses: 200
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
                "--video-dir": "videoDir",
                "--confirm-db": "confirmDb",
                "--max-courses": "maxCourses"
            }[token];
            if (!key) throw new Error(`Unknown option: ${token}`);
            options[key] = key === "maxCourses" ? Number(value) : value;
        } else {
            throw new Error(`Unexpected argument: ${token}`);
        }
    }

    options.videoDir = path.resolve(options.videoDir);
    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error(
            "--dataset must be 3-51 letters, numbers, dots, underscores or hyphens."
        );
    }
    if (
        !Number.isInteger(options.maxCourses) ||
        options.maxCourses < 0 ||
        options.maxCourses > 10000
    ) {
        throw new Error(
            "--max-courses must be 0 (all) or an integer between 1 and 10000."
        );
    }
    if (options.upload && !options.apply) {
        throw new Error("--upload requires --apply.");
    }
    if (options.apply && !options.confirmDb) {
        throw new Error("--apply requires --confirm-db <exact-database-name>.");
    }
    return options;
}

function stableHex(dataset, key) {
    return crypto
        .createHash("sha256")
        .update(`${dataset}:video:${key}`)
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

async function insertMissing(Model, records, label, batchSize = 500) {
    if (!records.length) return { inserted: 0, existing: 0 };

    const ids = records.map((record) => record._id);
    const existingIds = new Set();

    for (let offset = 0; offset < ids.length; offset += 800) {
        const found = await Model.find({
            _id: { $in: ids.slice(offset, offset + 800) }
        })
            .select("_id")
            .lean();
        found.forEach((item) => existingIds.add(String(item._id)));
    }

    const missing = records.filter(
        (record) => !existingIds.has(String(record._id))
    );
    let inserted = 0;

    for (let offset = 0; offset < missing.length; offset += batchSize) {
        const result = await Model.insertMany(
            missing.slice(offset, offset + batchSize),
            {
                ordered: true
            }
        );
        inserted += result.length;
        console.log(`  ${label}: ${inserted}/${missing.length}`);
    }

    return { inserted, existing: records.length - missing.length };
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

async function getVideoFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        if (!entry.isFile()) continue;
        const extension = path.extname(entry.name).toLowerCase();
        if (!VIDEO_MIME_TYPES[extension]) continue;

        const filePath = path.join(directory, entry.name);
        const fileStats = await stat(filePath);
        if (fileStats.size < 1 || fileStats.size > 500 * 1024 * 1024) {
            throw new Error(`${entry.name} must be between 1 byte and 500 MB.`);
        }

        files.push({
            filePath,
            originalName: entry.name,
            extension,
            mimeType: VIDEO_MIME_TYPES[extension],
            size: fileStats.size
        });
    }

    return files.sort((a, b) => a.originalName.localeCompare(b.originalName));
}

async function uploadOrReuseVideo({ file, publicId, assetFolder, inventory }) {
    const resource = (
        await uploadAuthenticatedSeedAsset({
            asset: { ...file, resourceType: "video" },
            publicId,
            assetFolder,
            inventory
        })
    ).resource;

    return verifyCourseMaterialResource({
        resource,
        publicId,
        resourceType: "video",
        orgId: assetFolder.split("/")[2],
        courseId: assetFolder.split("/")[3],
        expectedSize: file.size,
        mimeType: file.mimeType,
        originalName: file.originalName
    });
}

function createProgressRecord({
    dataset,
    course,
    enrollment,
    materialId,
    durationSeconds,
    now
}) {
    const enrollmentStatus = enrollment.status;
    const status =
        enrollmentStatus === "completed"
            ? "completed"
            : enrollmentStatus === "in_progress"
              ? "in_progress"
              : "not_started";

    const duration = Math.max(1, Math.floor(durationSeconds ?? 15));
    const watchedSeconds =
        status === "completed"
            ? duration
            : status === "in_progress"
              ? Math.max(1, Math.floor(duration * 0.45))
              : 0;
    const positionSeconds =
        status === "completed"
            ? duration
            : status === "in_progress"
              ? Math.max(watchedSeconds, Math.floor(duration * 0.62))
              : 0;
    const startedAt =
        status === "not_started"
            ? null
            : (enrollment.startedAt ?? enrollment.enrolledAt ?? now);

    return {
        _id: stableObjectId(
            dataset,
            `${String(course._id)}:${String(enrollment.trainee)}:${String(materialId)}`
        ),
        org: course.org,
        course: course._id,
        enrollment: enrollment._id,
        trainee: enrollment.trainee,
        material: materialId,
        status,
        positionSeconds,
        watchedSeconds,
        watchedRanges:
            watchedSeconds > 0 ? [{ start: 0, end: watchedSeconds }] : [],
        maxPositionSeconds: positionSeconds,
        lastPlaybackAt:
            status === "not_started" ? null : (enrollment.updatedAt ?? now),
        playbackRevision:
            status === "completed" ? 4 : status === "in_progress" ? 2 : 0,
        playbackVerified: status !== "not_started",
        startedAt,
        lastAccessedAt:
            status === "not_started" ? null : (enrollment.updatedAt ?? now),
        completedAt:
            status === "completed" ? (enrollment.completedAt ?? now) : null,
        createdAt: startedAt ?? enrollment.enrolledAt ?? now,
        updatedAt: enrollment.updatedAt ?? now
    };
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log(`
Ascendra video material seeder

  --video-dir DIRECTORY   Folder containing MP4, WEBM, MOV or AVI files
  --dataset NAME          Dataset namespace (default ascendra-demo-v1)
  --max-courses N         Maximum courses to upload; 0 means all (default 200)
  --apply                 Write CourseMaterial and LearningProgress records
  --upload                Upload authenticated Cloudinary video assets
  --confirm-db NAME       Exact database name required with --apply

Dry-run is the default. External uploads require both --apply and --upload.
`);
        return;
    }

    if (env.nodeEnv === "production")
        throw new Error("Refusing video seeding in production.");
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

        const files = await getVideoFiles(options.videoDir);
        if (!files.length) {
            throw new Error(
                `No supported video files found in '${options.videoDir}'. Run generate-demo-videos.js first.`
            );
        }

        const datasetSlug = options.dataset
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const orgPrefix = `demo-${datasetSlug}-`;
        const organizations = await Organization.find({
            slug: new RegExp(
                `^${orgPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
            ),
            status: "active"
        })
            .select("_id")
            .lean();

        const orgIds = organizations.map((org) => org._id);
        const courses = await Course.find({
            org: { $in: orgIds },
            status: { $ne: "cancelled" }
        })
            .sort({ org: 1, _id: 1 })
            .lean();

        const selectedCourses =
            options.maxCourses === 0
                ? courses
                : courses.slice(0, options.maxCourses);

        const courseIds = selectedCourses.map((course) => course._id);
        const enrollments = await Enrollment.find({
            course: { $in: courseIds }
        }).lean();

        const enrollmentsByCourse = new Map();
        for (const enrollment of enrollments) {
            const key = String(enrollment.course);
            if (!enrollmentsByCourse.has(key)) enrollmentsByCourse.set(key, []);
            enrollmentsByCourse.get(key).push(enrollment);
        }

        const plannedProgress = selectedCourses.reduce(
            (total, course) =>
                total +
                (enrollmentsByCourse.get(String(course._id))?.length ?? 0),
            0
        );

        console.log("\nASCENDRA VIDEO MATERIAL SEEDER");
        console.log("--------------------------------");
        console.log(`Database: ${databaseName}`);
        console.log(`Dataset: ${options.dataset}`);
        console.log(`Video files: ${files.length}`);
        console.log(`Eligible courses: ${courses.length}`);
        console.log(`Selected courses: ${selectedCourses.length}`);
        console.log(`Potential progress rows: ${plannedProgress}`);
        console.log(`Mode: ${options.apply ? "APPLY" : "DRY RUN"}`);

        if (!options.apply) {
            console.log(
                "\nDry run complete. No Cloudinary uploads or database writes were performed."
            );
            return;
        }
        if (!options.upload) {
            throw new Error(
                "Video seeding writes require --upload because CourseMaterial requires a verified external video asset."
            );
        }

        configureCloudinary();
        const inventory = await listAscendraCloudinaryAssets();

        const materials = [];
        const progressRows = [];
        const now = new Date();

        for (let index = 0; index < selectedCourses.length; index += 1) {
            const course = selectedCourses[index];
            const file = files[index % files.length];
            const orgId = String(course.org);
            const courseId = String(course._id);
            const materialId = stableObjectId(
                options.dataset,
                `${courseId}:video:1`
            );
            const existingMaterial =
                await CourseMaterial.findById(materialId).lean();
            let verifiedFile;

            if (existingMaterial) {
                console.log(
                    `  Reusing existing material ${index + 1}/${selectedCourses.length}: ${course.title}`
                );
                verifiedFile = existingMaterial.file;
            } else {
                const publicId = stableUuid(
                    options.dataset,
                    `${courseId}:video:1`
                );
                const assetFolder = `ascendra/course-materials/${orgId}/${courseId}`;

                console.log(
                    `  Uploading ${index + 1}/${selectedCourses.length}: ${course.title}`
                );
                verifiedFile = await uploadOrReuseVideo({
                    file,
                    publicId,
                    assetFolder,
                    inventory
                });

                materials.push({
                    _id: materialId,
                    org: course.org,
                    course: course._id,
                    title: `${course.title} - Training Video`,
                    description:
                        "Synthetic video material uploaded to authenticated Cloudinary storage for frontend testing.",
                    materialType: "video",
                    file: {
                        ...verifiedFile,
                        uploadedAt: now
                    },
                    uploadedBy: course.trainer,
                    displayOrder: 1,
                    status:
                        course.status === "archived" ? "archived" : "active",
                    createdAt: now,
                    updatedAt: now
                });
            }

            const courseEnrollments = enrollmentsByCourse.get(courseId) ?? [];
            for (const enrollment of courseEnrollments) {
                progressRows.push(
                    createProgressRecord({
                        dataset: options.dataset,
                        course,
                        enrollment,
                        materialId,
                        durationSeconds: verifiedFile.durationSeconds,
                        now
                    })
                );
            }

            await CourseCurriculum.updateOne(
                { org: course.org, course: course._id },
                {
                    $addToSet: {
                        "sections.0.modules.0.lessons.0.materials": materialId
                    },
                    $set: { updatedAt: now }
                }
            );
        }

        const materialResult = await insertMissing(
            CourseMaterial,
            materials,
            "CourseMaterial"
        );
        const progressResult = await insertMissing(
            LearningProgress,
            progressRows,
            "LearningProgress"
        );

        console.log("\nVideo seeding completed.");
        console.log(
            `CourseMaterial inserted: ${materialResult.inserted}; already present: ${materialResult.existing}`
        );
        console.log(
            `LearningProgress inserted: ${progressResult.inserted}; already present: ${progressResult.existing}`
        );
        console.log(
            "Cloudinary assets use authenticated delivery; the script does not create public URLs."
        );
        console.log(
            "If MongoDB insertion fails after an upload, rerun with the same dataset to reuse the deterministic Cloudinary asset."
        );
    } finally {
        await disconnectDatabase();
    }
}

main().catch((error) => {
    console.error(
        "\nVideo seeding failed:",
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
