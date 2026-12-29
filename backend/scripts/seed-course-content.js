/**
 * seed-course-content.js
 *
 * Builds a substantial, course-linked learning content library for Ascendra.
 * Each eligible demo course receives reusable authenticated document
 * and video lessons. Every eligible enrollment receives a progress row for
 * every generated material, and material references are reconciled into a
 * multi-chapter course curriculum.
 *
 * Recovery improvements:
 * - Uses paginated Cloudinary Search API inventory instead of an individual
 *   Admin API lookup for every expected asset.
 * - Reuses existing assets only after strict storage verification.
 * - Uploads only assets missing from the inventory.
 * - Persists each course's materials and progress incrementally.
 * - Reconciles each course curriculum only after its material records exist.
 * - Supports deterministic, interruption-safe reruns.
 *
 * Existing unexpected Cloudinary assets are never deleted or modified.
 *
 * @module scripts/seed-course-content.js
 */

import crypto from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import {
    COURSE_DOCUMENTS,
    courseContentObjectId as stableObjectId
} from "./lib/course-content-manifest.js";
import { formatSeedError } from "./lib/seed-error.js";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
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
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import Certificate from "../src/modules/certifications/certificate.model.js";
import CourseMaterial from "../src/modules/courseMaterials/courseMaterial.model.js";
import LearningProgress from "../src/modules/learningProgress/learningProgress.model.js";
import { CurriculumSnapshot } from "../src/modules/courses/curriculum/courseCurriculum.model.js";
import { getCompletion } from "../src/modules/courses/completion/courseCompletion.service.js";
import { issueCertificate } from "../src/modules/certifications/certificate.service.js";

import { reconcileCourseContentCurriculum } from "./lib/reconcile-course-content-curriculum.js";

import { ELIGIBLE_ENROLLMENT_STATUSES } from "./lib/course-curriculum-integrity.js";

import { verifyCourseMaterialResource } from "../src/modules/courseMaterials/courseMaterial.storage.js";
import { courseMaterialType, listSeedAssets } from "./lib/seed-assets.js";
import {
    isDemoSeedCourse,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(SCRIPT_DIR, "..");
const SEED_PROGRESS_DIR = path.join(
    BACKEND_DIR,
    ".local-backups",
    "seed-progress"
);
const DEFAULT_DOCUMENT_DIR = path.join(
    SCRIPT_DIR,
    "assets",
    "course-materials",
    "documents"
);
const DEFAULT_VIDEO_DIR = path.join(
    SCRIPT_DIR,
    "assets",
    "course-materials",
    "videos"
);

const CLOUDINARY_FOLDER_PREFIX = "ascendra/course-materials";
const CLOUDINARY_PAGE_SIZE = 500;
const CLOUDINARY_MAX_PAGES = 100;
const CLOUDINARY_UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const INSERT_BATCH_SIZE = 400;
const FIND_BATCH_SIZE = 800;

const VIDEO_MIME_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".avi": "video/x-msvideo"
};

/**
 * Parses named CLI options in --name value or --name=value form.
 *
 * @param {string[]} argv Arguments after the script path.
 * @returns {object} Validated seed options.
 */
export function parseArgs(argv) {
    const options = {
        dataset: "ascendra-demo-v1",
        documentDir: DEFAULT_DOCUMENT_DIR,
        videoDir: DEFAULT_VIDEO_DIR,
        confirmDb: null,
        apply: false,
        upload: false,
        json: false,
        resume: false,
        restart: false,
        maxCourses: 0,
        skipCourses: 0,
        pdfsPerCourse: 3,
        videosPerCourse: 3
    };

    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        const equals = argument.indexOf("=");
        const inlineValue = equals !== -1;
        const token = inlineValue ? argument.slice(0, equals) : argument;

        if (
            [
                "--apply",
                "--upload",
                "--json",
                "--resume",
                "--restart",
                "--help",
                "-h"
            ].includes(token) &&
            inlineValue
        ) {
            throw new Error(`${token} does not accept a value.`);
        }

        if (token === "--apply") options.apply = true;
        else if (token === "--upload") options.upload = true;
        else if (token === "--json") options.json = true;
        else if (token === "--resume") options.resume = true;
        else if (token === "--restart") options.restart = true;
        else if (token === "--help" || token === "-h") options.help = true;
        else if (token.startsWith("--")) {
            const key = {
                "--dataset": "dataset",
                "--document-dir": "documentDir",
                "--video-dir": "videoDir",
                "--confirm-db": "confirmDb",
                "--max-courses": "maxCourses",
                "--skip-courses": "skipCourses",
                "--pdfs-per-course": "pdfsPerCourse",
                "--documents-per-course": "pdfsPerCourse",
                "--videos-per-course": "videosPerCourse"
            }[token];

            if (!key) throw new Error(`Unknown option: ${token}`);

            const value = inlineValue
                ? argument.slice(equals + 1)
                : argv[index + 1];

            if (!value?.trim() || value.startsWith("--")) {
                throw new Error(`Missing value for ${token}.`);
            }

            if (!inlineValue) index += 1;

            options[key] = [
                "maxCourses",
                "skipCourses",
                "pdfsPerCourse",
                "videosPerCourse"
            ].includes(key)
                ? Number(value)
                : value;
        } else {
            throw new Error(
                `Unexpected argument: ${argument}. Use named options, for example --max-courses=25.`
            );
        }
    }

    options.documentDir = path.resolve(options.documentDir);
    options.videoDir = path.resolve(options.videoDir);

    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error(
            "--dataset must be 3-51 letters, numbers, dots, underscores or hyphens."
        );
    }

    for (const key of ["maxCourses", "skipCourses"]) {
        if (
            !Number.isInteger(options[key]) ||
            options[key] < 0 ||
            options[key] > 10000
        ) {
            throw new Error(`--${key} must be an integer between 0 and 10000.`);
        }
    }

    for (const key of ["pdfsPerCourse", "videosPerCourse"]) {
        if (
            !Number.isInteger(options[key]) ||
            options[key] < 0 ||
            options[key] > 10
        ) {
            throw new Error(`--${key} must be between 0 and 10.`);
        }
    }

    if (options.pdfsPerCourse + options.videosPerCourse < 1) {
        throw new Error(
            "At least one PDF or video material per course is required."
        );
    }

    if (options.upload && !options.apply) {
        throw new Error("--upload requires --apply.");
    }

    if (options.apply && !options.confirmDb) {
        throw new Error("--apply requires --confirm-db <exact-database-name>.");
    }

    if (options.resume && options.restart) {
        throw new Error("Use either --resume or --restart, not both.");
    }
    if ((options.resume || options.restart) && !options.apply) {
        throw new Error("--resume and --restart require --apply.");
    }

    return options;
}

function getCourseCheckpointPath(dataset) {
    const datasetSlug = dataset
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    return path.join(SEED_PROGRESS_DIR, `${datasetSlug}-course-content.json`);
}

function formatEta(milliseconds) {
    if (milliseconds <= 0) return "complete";
    const minutes = Math.max(1, Math.ceil(milliseconds / 60000));
    if (minutes < 60) return `about ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    return remaining
        ? `about ${hours} hr ${remaining} min`
        : `about ${hours} hr`;
}

async function saveCourseCheckpoint(checkpointPath, checkpoint) {
    await mkdir(path.dirname(checkpointPath), { recursive: true });
    const temporaryPath = `${checkpointPath}.tmp`;
    await writeFile(
        temporaryPath,
        `${JSON.stringify(checkpoint, null, 2)}\n`,
        "utf8"
    );
    await rename(temporaryPath, checkpointPath);
}

async function loadCourseCheckpoint({
    checkpointPath,
    options,
    databaseName,
    selectedCourseIds
}) {
    const freshCheckpoint = {
        version: 1,
        dataset: options.dataset,
        database: databaseName,
        selectedCourseIds,
        settings: {
            documentsPerCourse: options.pdfsPerCourse,
            videosPerCourse: options.videosPerCourse,
            skipCourses: options.skipCourses,
            maxCourses: options.maxCourses
        },
        completedCourseIds: [],
        updatedAt: new Date().toISOString()
    };

    if (options.restart) {
        await saveCourseCheckpoint(checkpointPath, freshCheckpoint);
        return freshCheckpoint;
    }

    if (!options.resume) return null;

    try {
        const checkpoint = JSON.parse(await readFile(checkpointPath, "utf8"));
        const matches =
            checkpoint.version === freshCheckpoint.version &&
            checkpoint.dataset === options.dataset &&
            checkpoint.database === databaseName &&
            JSON.stringify(checkpoint.settings) ===
                JSON.stringify(freshCheckpoint.settings) &&
            JSON.stringify(checkpoint.selectedCourseIds) ===
                JSON.stringify(selectedCourseIds) &&
            Array.isArray(checkpoint.completedCourseIds);

        if (!matches) {
            throw new Error(
                "Course checkpoint does not match this dataset, database, course list, or options. Use --restart after confirming the target data."
            );
        }

        return checkpoint;
    } catch (error) {
        if (error?.code === "ENOENT") {
            await saveCourseCheckpoint(checkpointPath, freshCheckpoint);
            return freshCheckpoint;
        }
        throw error;
    }
}

/**
 * Creates a deterministic SHA-256 hexadecimal namespace value.
 *
 * @param {string} dataset Dataset namespace.
 * @param {string} key Stable record key.
 * @returns {string} SHA-256 digest.
 */
function stableHex(dataset, key) {
    return crypto
        .createHash("sha256")
        .update(`${dataset}:course-content:${key}`)
        .digest("hex");
}

/**
 * Creates a deterministic UUID for an external asset.
 *
 * @param {string} dataset Dataset namespace.
 * @param {string} key Stable asset key.
 * @returns {string} Deterministic UUID.
 */
function stableUuid(dataset, key) {
    const hex = stableHex(dataset, key).slice(0, 32).split("");

    hex[12] = "4";
    hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);

    const value = hex.join("");

    return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

/**
 * Uploads a buffer to Cloudinary using a streaming upload.
 *
 * @param {Buffer} buffer Asset bytes.
 * @param {object} options Cloudinary upload options.
 * @returns {Promise<object>} Cloudinary upload response.
 */
function uploadBuffer(buffer, options) {
    const mimeType =
        typeof options?.mimeType === "string"
            ? options.mimeType
            : "application/pdf";
    return cloudinary.uploader.upload(
        `data:${mimeType};base64,${buffer.toString("base64")}`,
        options
    );
}

/**
 * Configures Cloudinary from application environment values.
 */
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

/**
 * Finds supported video files and validates their sizes.
 *
 * @param {string} directory Video source directory.
 * @returns {Promise<object[]>} Sorted video metadata.
 */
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

/**
 * Loads the documented reusable course files and confirms every manifest entry
 * exists in the organized source directory before the seeder contacts storage.
 */
async function getCourseDocumentFiles(directory) {
    const sourceAssets = await listSeedAssets(directory, {
        maxBytes: 500 * 1024 * 1024
    });
    const assetsByName = new Map(
        sourceAssets.map((asset) => [asset.originalName, asset])
    );
    const missing = COURSE_DOCUMENTS.filter(
        (definition) => !assetsByName.has(definition.filename)
    );

    if (missing.length) {
        throw new Error(
            `Course asset catalog is incomplete. Missing: ${missing.map((item) => item.filename).join(", ")}.`
        );
    }

    return Promise.all(
        COURSE_DOCUMENTS.map(async (definition) => {
            const asset = assetsByName.get(definition.filename);
            return {
                ...asset,
                ...definition,
                buffer: await readFile(asset.filePath)
            };
        })
    );
}

/**
 * Builds a complete, paginated inventory of authenticated demo course assets.
 *
 * The Cloudinary Search API returns the metadata required by the storage
 * verifier. This avoids one Admin API resource lookup per expected asset.
 *
 * @returns {Promise<Map<string, object>>} Assets indexed by resource type and public ID.
 */
async function buildCloudinaryInventory() {
    const inventory = new Map();
    let cursor;
    let pages = 0;
    let totalAssets = 0;

    do {
        pages += 1;

        if (pages > CLOUDINARY_MAX_PAGES) {
            throw new Error(
                `Cloudinary inventory exceeded ${CLOUDINARY_MAX_PAGES} pages. Refusing to use an incomplete inventory.`
            );
        }

        let query = cloudinary.search
            .expression(
                `asset_folder:${CLOUDINARY_FOLDER_PREFIX}/* AND type=authenticated`
            )
            .max_results(CLOUDINARY_PAGE_SIZE);

        if (cursor) {
            query = query.next_cursor(cursor);
        }

        const response = await query.execute();
        const resources = response?.resources ?? [];

        for (const resource of resources) {
            if (!resource?.public_id || !resource?.resource_type) {
                throw new Error(
                    "Cloudinary inventory returned an asset without its public ID or resource type."
                );
            }

            const key = `${resource.resource_type}:${resource.public_id}`;

            if (inventory.has(key)) {
                throw new Error(
                    `Cloudinary inventory contains duplicate asset identity '${key}'.`
                );
            }

            inventory.set(key, resource);
            totalAssets += 1;
        }

        cursor = response?.next_cursor || null;

        console.log(
            `  Cloudinary inventory page ${pages}: ${resources.length} assets; total ${totalAssets}`
        );
    } while (cursor);

    console.log(
        `Cloudinary inventory complete: ${totalAssets} assets across ${pages} Search API request(s).`
    );

    return inventory;
}

/**
 * Validates an existing Cloudinary inventory entry for one expected asset.
 *
 * Unexpected assets are never adopted merely because they share a folder.
 *
 * @param {object} resource Cloudinary Search API resource.
 * @param {object} expected Expected asset identity and metadata.
 * @returns {object} Verified CourseMaterial file metadata.
 */
function verifyInventoryAsset(resource, expected) {
    const expectedFolder = `${CLOUDINARY_FOLDER_PREFIX}/${expected.orgId}/${expected.courseId}`;

    if (resource.type !== "authenticated") {
        throw new Error(`Asset '${expected.publicId}' is not authenticated.`);
    }

    if (resource.asset_folder !== expectedFolder) {
        throw new Error(
            `Asset '${expected.publicId}' is in an unexpected Cloudinary folder. Expected '${expectedFolder}', received '${resource.asset_folder ?? "missing"}'.`
        );
    }

    return verifyCourseMaterialResource({
        publicId: expected.publicId,
        resourceType: expected.resourceType,
        orgId: expected.orgId,
        courseId: expected.courseId,
        expectedSize: expected.size,
        mimeType: expected.mimeType,
        originalName: expected.originalName,
        resource
    });
}

/**
 * Uploads a missing deterministic asset.
 *
 * A follow-up lookup is used only if the upload response does not contain
 * asset_folder, because folder ownership is mandatory for verification.
 *
 * @param {object} expected Asset metadata and source.
 * @returns {Promise<object>} Verified file metadata.
 */
async function uploadMissingAsset(expected) {
    const assetFolder = `${CLOUDINARY_FOLDER_PREFIX}/${expected.orgId}/${expected.courseId}`;

    let resource;

    if (expected.resourceType === "video") {
        resource = await cloudinary.uploader.upload(
            expected.videoFile.filePath,
            {
                resource_type: "video",
                type: "authenticated",
                asset_folder: assetFolder,
                public_id: expected.publicId,
                timeout: CLOUDINARY_UPLOAD_TIMEOUT_MS,
                overwrite: false,
                unique_filename: false,
                use_filename: false
            }
        );
    } else {
        resource = await uploadBuffer(expected.buffer, {
            resource_type: "raw",
            type: "authenticated",
            mimeType: expected.mimeType,
            asset_folder: assetFolder,
            public_id: expected.publicId,
            timeout: CLOUDINARY_UPLOAD_TIMEOUT_MS,
            overwrite: false,
            unique_filename: false,
            use_filename: false
        });
    }

    if (!resource?.asset_folder) {
        resource = await cloudinary.api.resource(expected.publicId, {
            resource_type: expected.resourceType,
            type: "authenticated"
        });
    }

    return verifyCourseMaterialResource({
        publicId: expected.publicId,
        resourceType: expected.resourceType,
        orgId: expected.orgId,
        courseId: expected.courseId,
        expectedSize: expected.size,
        mimeType: expected.mimeType,
        originalName: expected.originalName,
        resource
    });
}

/**
 * Reuses a verified inventory asset or uploads it if it is genuinely absent.
 *
 * The inventory is updated immediately after an upload so subsequent
 * operations in the same run cannot mistake that asset for a missing one.
 *
 * @param {object} input Asset identity, expected metadata and source.
 * @returns {Promise<{file:object,reused:boolean}>} Verified file and reuse flag.
 */
async function findOrUploadAsset(input) {
    const key = `${input.resourceType}:${input.publicId}`;
    const existing = input.inventory.get(key);

    if (existing) {
        return {
            file: verifyInventoryAsset(existing, input),
            reused: true
        };
    }

    const file = await uploadMissingAsset(input);

    // Keep the in-memory inventory consistent after a successful upload.
    // The upload response is the metadata that was just verified.
    input.inventory.set(key, {
        public_id: input.publicId,
        resource_type: input.resourceType,
        type: "authenticated",
        asset_folder: `${CLOUDINARY_FOLDER_PREFIX}/${input.orgId}/${input.courseId}`,
        bytes: input.size,
        format: file.format,
        duration: file.durationSeconds
    });

    return { file, reused: false };
}

/**
 * Inserts only records whose deterministic IDs are not already stored.
 *
 * @param {object} Model Mongoose model.
 * @param {object[]} records Records to insert.
 * @param {string} label Progress label.
 * @param {number} [batchSize=400] Insert batch size.
 * @returns {Promise<{inserted:number,existing:number}>} Insert counters.
 */
async function insertMissing(
    Model,
    records,
    label,
    batchSize = INSERT_BATCH_SIZE
) {
    if (!records.length) {
        return { inserted: 0, existing: 0 };
    }

    const ids = records.map((record) => record._id);
    const existingIds = new Set();

    for (let offset = 0; offset < ids.length; offset += FIND_BATCH_SIZE) {
        const found = await Model.find({
            _id: { $in: ids.slice(offset, offset + FIND_BATCH_SIZE) }
        })
            .select("_id")
            .lean();

        found.forEach((record) => {
            existingIds.add(String(record._id));
        });
    }

    const missing = records.filter(
        (record) => !existingIds.has(String(record._id))
    );

    let inserted = 0;

    for (let offset = 0; offset < missing.length; offset += batchSize) {
        const batch = missing.slice(offset, offset + batchSize);

        const result = await Model.insertMany(batch, {
            ordered: true
        });

        inserted += result.length;

        console.log(`  ${label}: ${inserted}/${missing.length} inserted`);
    }

    return {
        inserted,
        existing: records.length - missing.length
    };
}

/**
 * Creates a deterministic learning-progress record.
 *
 * @param {object} input Progress-generation context.
 * @returns {object} LearningProgress record.
 */
function createProgress({
    dataset,
    course,
    enrollment,
    materialId,
    durationSeconds,
    materialIndex,
    now
}) {
    const enrollmentStatus = enrollment.status;
    let status = "not_started";

    if (enrollmentStatus === "completed") {
        status = "completed";
    } else if (enrollmentStatus === "in_progress") {
        const bucket =
            Number.parseInt(
                stableHex(dataset, `${enrollment._id}:${materialId}`).slice(
                    0,
                    2
                ),
                16
            ) % 100;

        status =
            bucket < 22
                ? "completed"
                : bucket < 72
                  ? "in_progress"
                  : "not_started";
    }

    const duration = Math.max(0, Math.floor(durationSeconds ?? 0));

    const watchedSeconds =
        duration > 0 && status === "completed"
            ? duration
            : status === "in_progress" && duration > 0
              ? Math.max(
                    1,
                    Math.floor(duration * (0.2 + (materialIndex % 5) * 0.12))
                )
              : 0;

    const positionSeconds = status === "completed" ? duration : watchedSeconds;

    const startedAt =
        status === "not_started"
            ? null
            : (enrollment.startedAt ?? enrollment.enrolledAt ?? now);

    return {
        _id: stableObjectId(
            dataset,
            `progress:${course._id}:${enrollment.trainee}:${materialId}`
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
        playbackVerified: duration > 0 && status !== "not_started",
        startedAt,
        lastAccessedAt:
            status === "not_started" ? null : (enrollment.updatedAt ?? now),
        completedAt:
            status === "completed" ? (enrollment.completedAt ?? now) : null,
        createdAt: startedAt ?? enrollment.enrolledAt ?? now,
        updatedAt: enrollment.updatedAt ?? now
    };
}

async function issueEligibleCertificates(courses, enrollmentsByCourse) {
    const totals = { issued: 0, existing: 0, ineligible: 0 };
    const adminByOrganization = new Map();

    for (const course of courses) {
        if (course.status !== "published" || !course.curriculumEnabled) {
            continue;
        }
        const completedEnrollments = (
            enrollmentsByCourse.get(String(course._id)) ?? []
        ).filter((enrollment) => enrollment.status === "completed");

        for (const enrollment of completedEnrollments) {
            const orgId = String(course.org);
            const courseId = String(course._id);
            const learnerContext = {
                orgId,
                courseId,
                userId: String(enrollment.trainee),
                role: "trainee"
            };
            const completion = await getCompletion(learnerContext);
            if (!completion.eligible || !completion.certificationEnabled) {
                totals.ineligible += 1;
                continue;
            }

            let admin = adminByOrganization.get(orgId);
            if (!admin) {
                admin = await OrganizationMembership.findOne({
                    org: course.org,
                    role: "admin",
                    status: "approved",
                    endedAt: null
                })
                    .select("user")
                    .lean();
                adminByOrganization.set(orgId, admin);
            }
            if (!admin?.user) {
                throw new Error(
                    `Cannot issue an eligible demo certificate for course ${courseId}: no active organization administrator membership exists.`
                );
            }

            const existingCertificate = await Certificate.exists({
                org: course.org,
                course: course._id,
                trainee: enrollment.trainee
            });
            await issueCertificate(
                {
                    orgId,
                    courseId,
                    userId: String(admin.user),
                    role: "admin"
                },
                { courseId, traineeId: String(enrollment.trainee) },
                { sendEmail: false }
            );
            if (existingCertificate) totals.existing += 1;
            else totals.issued += 1;
        }
    }

    return totals;
}

/**
 * Processes one course and persists its records before continuing.
 *
 * The order is intentional:
 * 1. Verify or upload every expected asset for this course.
 * 2. Insert missing CourseMaterial records.
 * 3. Insert missing LearningProgress records.
 * 4. Reconcile curriculum and enrollment pins.
 *
 * If a later step fails, a rerun finds deterministic assets and records
 * already created by earlier steps and continues without duplicating them.
 *
 * @param {object} input Course processing context.
 * @returns {Promise<object>} Course outcome and persistence counters.
 */
async function processCourse({
    course,
    courseIndex,
    coursePosition,
    options,
    documents,
    videos,
    inventory,
    enrollments,
    now
}) {
    const courseId = String(course._id);
    const orgId = String(course.org);
    const uploadedBy = course.trainer;

    if (!uploadedBy) {
        console.warn(
            `Skipping course without trainer/uploader: ${course.title} (${courseId})`
        );

        return {
            courseId,
            title: course.title,
            skipped: true,
            reason: "missing-trainer"
        };
    }

    const enrollmentRows = enrollments.filter(
        (enrollment) => String(enrollment.org) === String(course.org)
    );

    const eligibleEnrollments = enrollmentRows.filter((enrollment) =>
        ELIGIBLE_ENROLLMENT_STATUSES.includes(enrollment.status)
    );

    const materialRecords = [];
    const progressRecords = [];
    const materialRefs = [];

    let materialIndex = 0;
    let materialsReused = 0;
    let assetsReused = 0;
    let assetsUploaded = 0;

    /**
     * Existing material IDs are deterministic. A found record must still
     * belong to this exact organization and course before it can be reused.
     */
    async function findExistingMaterial(materialId) {
        const existing = await CourseMaterial.findById(materialId).lean();

        if (!existing) return null;

        if (
            String(existing.org) !== orgId ||
            String(existing.course) !== courseId
        ) {
            throw new Error(
                `Material ${materialId} exists outside its expected organization/course. Refusing to reuse it.`
            );
        }

        return existing;
    }

    // Keep existing materials in the plan when a later run increases the count.
    const documentLimit = Math.min(options.pdfsPerCourse, documents.length);
    const rotation = documentLimit
        ? (coursePosition * options.pdfsPerCourse) % documents.length
        : 0;
    const candidates = [
        ...documents.slice(rotation),
        ...documents.slice(0, rotation)
    ].map((document) => {
        const materialKey = `${courseId}:document:${document.key}`;
        return {
            document,
            materialKey,
            id: stableObjectId(options.dataset, `material:${materialKey}`)
        };
    });
    const existingIds = documentLimit
        ? new Set(
              (
                  await CourseMaterial.distinct("_id", {
                      org: course.org,
                      course: course._id,
                      _id: { $in: candidates.map(({ id }) => id) }
                  })
              ).map(String)
          )
        : new Set();
    const selectedDocuments = [
        ...candidates.filter(({ id }) => existingIds.has(String(id))),
        ...candidates.filter(({ id }) => !existingIds.has(String(id)))
    ].slice(0, documentLimit);

    for (const { document, materialKey, id: materialId } of selectedDocuments) {
        const originalName = document.originalName;
        const buffer = document.buffer;
        const publicId =
            document.resourceType === "raw"
                ? `${stableUuid(options.dataset, `asset:${materialKey}`)}${document.extension}`
                : stableUuid(options.dataset, `asset:${materialKey}`);

        const existing = await findExistingMaterial(materialId);

        if (existing) {
            materialsReused += 1;
        } else {
            const asset = await findOrUploadAsset({
                inventory,
                publicId,
                resourceType: document.resourceType,
                orgId,
                courseId,
                originalName,
                mimeType: document.mimeType,
                size: buffer.length,
                buffer
            });

            const file = asset.file;

            if (asset.reused) assetsReused += 1;
            else assetsUploaded += 1;

            materialRecords.push({
                _id: materialId,
                org: course.org,
                course: course._id,
                title: `${course.title} - ${document.title}`,
                description: document.description,
                materialType: courseMaterialType(document.extension),
                file: { ...file, uploadedAt: now },
                uploadedBy,
                displayOrder: materialIndex + 1,
                status: course.status === "archived" ? "archived" : "active",
                createdAt: now,
                updatedAt: now
            });
        }

        materialRefs.push(materialId);
        materialIndex += 1;
    }

    // Generate and reconcile video materials.
    for (
        let videoIndex = 0;
        videoIndex < options.videosPerCourse;
        videoIndex += 1
    ) {
        let video =
            videos[
                ((options.skipCourses + courseIndex) * options.videosPerCourse +
                    videoIndex) %
                    videos.length
            ];

        const materialKey = `${courseId}:video:${videoIndex + 1}`;

        const materialId = stableObjectId(
            options.dataset,
            `material:${materialKey}`
        );

        const publicId = stableUuid(options.dataset, `asset:${materialKey}`);

        // Older runs may have uploaded a different checked-in video to this
        // deterministic asset ID. Reuse the existing asset only when its
        // stored byte count maps to a local source file, then persist that
        // source's name and size so metadata remains accurate.
        const existingVideoAsset = inventory.get(`video:${publicId}`);

        if (existingVideoAsset && existingVideoAsset.bytes !== video.size) {
            const matchingVideo = videos.find(
                (candidate) => candidate.size === existingVideoAsset.bytes
            );

            if (!matchingVideo) {
                throw new Error(
                    `Existing video asset '${publicId}' is ${existingVideoAsset.bytes} bytes, but no checked-in source video matches that size.`
                );
            }

            console.log(
                `  Existing video asset matches ${matchingVideo.originalName}; reconciling its stored metadata.`
            );
            video = matchingVideo;
        }

        const existing = await findExistingMaterial(materialId);

        if (existing) {
            materialsReused += 1;
        } else {
            const asset = await findOrUploadAsset({
                inventory,
                publicId,
                resourceType: "video",
                orgId,
                courseId,
                originalName: video.originalName,
                mimeType: video.mimeType,
                size: video.size,
                videoFile: video
            });

            const file = asset.file;

            if (asset.reused) assetsReused += 1;
            else assetsUploaded += 1;

            materialRecords.push({
                _id: materialId,
                org: course.org,
                course: course._id,
                title: `${course.title} - Video Lesson ${videoIndex + 1}`,
                description: `Synthetic training video: ${path.basename(video.originalName, video.extension).replace(/[-_]/g, " ")}.`,
                materialType: "video",
                file: { ...file, uploadedAt: now },
                uploadedBy,
                displayOrder: materialIndex + 1,
                status: course.status === "archived" ? "archived" : "active",
                createdAt: now,
                updatedAt: now
            });
        }

        materialRefs.push(materialId);
        materialIndex += 1;
    }

    // Persist this course's material records before progress or curriculum.
    const materialResult = await insertMissing(
        CourseMaterial,
        materialRecords,
        `CourseMaterial [${courseIndex + 1}]`
    );

    // Confirm every material reference exists in the correct course scope.
    const storedMaterialCount = await CourseMaterial.countDocuments({
        _id: { $in: materialRefs },
        org: course.org,
        course: course._id
    });

    if (storedMaterialCount !== materialRefs.length) {
        throw new Error(
            `Course ${courseId}: expected ${materialRefs.length} material records, found ${storedMaterialCount}. Curriculum reconciliation was not attempted.`
        );
    }

    // Include every material already attached to the course, not only the
    // records planned by this seeder version. This also repairs eligible
    // progress gaps left by earlier material sets.
    const courseMaterials = await CourseMaterial.find({
        org: course.org,
        course: course._id
    })
        .select("_id materialType file.durationSeconds")
        .sort({ displayOrder: 1, _id: 1 })
        .lean();

    const existingProgress =
        eligibleEnrollments.length && courseMaterials.length
            ? await LearningProgress.find({
                  org: course.org,
                  course: course._id,
                  trainee: {
                      $in: eligibleEnrollments.map(
                          (enrollment) => enrollment.trainee
                      )
                  },
                  material: {
                      $in: courseMaterials.map((material) => material._id)
                  }
              })
                  .select("_id trainee material status playbackVerified")
                  .lean()
            : [];

    const progressPairKey = (traineeId, materialId) =>
        `${String(traineeId)}:${String(materialId)}`;
    const existingProgressPairs = new Set(
        existingProgress.map((progress) =>
            progressPairKey(progress.trainee, progress.material)
        )
    );
    const existingProgressByPair = new Map(
        existingProgress.map((progress) => [
            progressPairKey(progress.trainee, progress.material),
            progress
        ])
    );
    const playbackRepairs = [];

    let courseMaterialIndex = 0;

    for (const material of courseMaterials) {
        for (const enrollment of eligibleEnrollments) {
            const key = progressPairKey(enrollment.trainee, material._id);

            if (existingProgressPairs.has(key)) {
                const current = existingProgressByPair.get(key);
                const expected = createProgress({
                    dataset: options.dataset,
                    course,
                    enrollment,
                    materialId: material._id,
                    durationSeconds: material.file?.durationSeconds,
                    materialIndex: courseMaterialIndex,
                    now
                });

                // Early demo runs omitted nested file duration metadata when
                // building progress. Repair only deterministic seeded rows
                // for videos, and only when their current state still matches
                // the seed enrollment state.
                if (
                    material.materialType === "video" &&
                    current &&
                    !current.playbackVerified &&
                    ["in_progress", "completed"].includes(current.status) &&
                    current.status === expected.status &&
                    String(current._id) === String(expected._id) &&
                    expected.playbackVerified
                ) {
                    playbackRepairs.push({
                        updateOne: {
                            filter: {
                                _id: current._id,
                                playbackVerified: { $ne: true }
                            },
                            update: {
                                $set: {
                                    positionSeconds: expected.positionSeconds,
                                    watchedSeconds: expected.watchedSeconds,
                                    watchedRanges: expected.watchedRanges,
                                    maxPositionSeconds:
                                        expected.maxPositionSeconds,
                                    lastPlaybackAt: expected.lastPlaybackAt,
                                    playbackRevision: expected.playbackRevision,
                                    playbackVerified: expected.playbackVerified
                                }
                            }
                        }
                    });
                }

                continue;
            }

            existingProgressPairs.add(key);
            progressRecords.push(
                createProgress({
                    dataset: options.dataset,
                    course,
                    enrollment,
                    materialId: material._id,
                    durationSeconds: material.file?.durationSeconds,
                    materialIndex: courseMaterialIndex,
                    now
                })
            );
        }

        courseMaterialIndex += 1;
    }

    // Progress is independently idempotent and can be resumed after failure.
    const progressResult = await insertMissing(
        LearningProgress,
        progressRecords,
        `LearningProgress [${courseIndex + 1}]`
    );

    if (playbackRepairs.length) {
        const repaired = await LearningProgress.bulkWrite(playbackRepairs, {
            ordered: false
        });
        console.log(
            `  LearningProgress playback metadata repaired: ${repaired.modifiedCount}`
        );
    }

    // The helper retains the application's transaction and publication rules.
    const curriculum = await reconcileCourseContentCurriculum({
        course,
        materialRefs,
        now
    });

    return {
        courseId,
        title: course.title,
        skipped: false,
        materials: {
            planned: materialRefs.length,
            inserted: materialResult.inserted,
            existing: materialResult.existing + materialsReused,
            stored: storedMaterialCount
        },
        assets: {
            reused: assetsReused,
            uploaded: assetsUploaded
        },
        progress: {
            planned: courseMaterials.length * eligibleEnrollments.length,
            inserted: progressResult.inserted,
            existing: existingProgress.length
        },
        curriculum
    };
}

/**
 * Seeds course materials, progress and curriculum versions for a demo dataset.
 *
 * @param {string[]} [argv] CLI arguments.
 * @returns {Promise<object|void>} Run summary or help.
 */
export async function seedCourseContent(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);

    if (options.help) {
        console.log(
            `\nAscendra course content seeder\n\n` +
                `  --documents-per-course N  Reusable document resources per course (0-10; default 3)\n` +
                `  --pdfs-per-course N       Backward-compatible alias for --documents-per-course\n` +
                `  --document-dir DIR      Source PDF/DOC/DOCX/PPT/PPTX files\n` +
                `  --videos-per-course N   Number of videos per course (0-10; default 3)\n` +
                `  --video-dir DIRECTORY   Directory containing MP4/WEBM/MOV/AVI files\n` +
                `  --max-courses N         Maximum courses after skipping; 0 means all\n` +
                `  --skip-courses N        Skip first N courses after sorting\n` +
                `  --json                  Print machine-readable counters\n` +
                `  --dataset NAME          Dataset namespace\n` +
                `  --resume                Resume completed course checkpoints (requires --apply)\n` +
                `  --restart               Clear only this dataset's course checkpoint (requires --apply)\n` +
                `  --apply                 Write MongoDB records\n` +
                `  --upload                Upload missing authenticated Cloudinary assets\n` +
                `  --confirm-db NAME       Exact database name required with --apply\n\n` +
                `Dry-run is the default.`
        );

        return;
    }

    if (env.nodeEnv === "production") {
        throw new Error("Refusing course content seeding in production.");
    }

    const startedAt = new Date();
    const runId = crypto.randomUUID();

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

        const documents =
            options.pdfsPerCourse > 0
                ? await getCourseDocumentFiles(options.documentDir)
                : [];

        if (options.pdfsPerCourse > 0 && !documents.length) {
            throw new Error(
                `No supported course documents found in '${options.documentDir}'.`
            );
        }

        const videos =
            options.videosPerCourse > 0
                ? await getVideoFiles(options.videoDir)
                : [];

        if (options.videosPerCourse > 0 && !videos.length) {
            throw new Error(
                `No supported video files found in '${options.videoDir}'.`
            );
        }

        const datasetSlug = options.dataset
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");

        const prefix = `demo-${datasetSlug}-`;

        const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        const organizations = await Organization.find({
            slug: new RegExp(`^${escapedPrefix}`),
            status: "active"
        })
            .select("_id slug")
            .lean()
            .then((rows) =>
                rows.filter((organization) =>
                    isDemoSeedOrganization(options.dataset, organization)
                )
            );

        const orgIds = organizations.map((item) => item._id);

        const allCourses = await Course.find({
            org: { $in: orgIds },
            status: { $ne: "cancelled" }
        })
            .sort({ org: 1, _id: 1 })
            .lean()
            .then((rows) =>
                rows.filter((course) => {
                    const organization = organizations.find(
                        (item) => String(item._id) === String(course.org)
                    );
                    return isDemoSeedCourse(
                        options.dataset,
                        organization,
                        course._id
                    );
                })
            );

        const skippedCourses = allCourses.slice(0, options.skipCourses);

        const remainingCourses = allCourses.slice(options.skipCourses);

        const courses =
            options.maxCourses === 0
                ? remainingCourses
                : remainingCourses.slice(0, options.maxCourses);

        const selectedCourseIds = courses.map((course) => String(course._id));
        const courseCheckpointPath = getCourseCheckpointPath(options.dataset);
        const courseCheckpoint = options.apply
            ? await loadCourseCheckpoint({
                  checkpointPath: courseCheckpointPath,
                  options,
                  databaseName,
                  selectedCourseIds
              })
            : null;
        const completedCourseIds = new Set(
            courseCheckpoint?.completedCourseIds ?? []
        );
        const resumedCourseCount = completedCourseIds.size;
        const courseEntries = courses
            .map((course, courseIndex) => ({
                course,
                courseIndex,
                coursePosition: options.skipCourses + courseIndex
            }))
            .filter(
                ({ course }) => !completedCourseIds.has(String(course._id))
            );
        const coursesToProcess = courseEntries.map(({ course }) => course);
        const courseIds = courses.map((course) => course._id);

        const enrollments = await Enrollment.find({
            org: { $in: orgIds },
            course: { $in: courseIds }
        }).lean();

        const enrollmentsByCourse = new Map();

        for (const enrollment of enrollments) {
            const key = String(enrollment.course);

            if (!enrollmentsByCourse.has(key)) {
                enrollmentsByCourse.set(key, []);
            }

            enrollmentsByCourse.get(key).push(enrollment);
        }

        const effectiveDocumentCount = Math.min(
            options.pdfsPerCourse,
            documents.length
        );

        const perCourse = effectiveDocumentCount + options.videosPerCourse;

        const plannedMaterials = coursesToProcess.length * perCourse;

        const eligibleEnrollmentCount = coursesToProcess.reduce(
            (total, course) =>
                total +
                (enrollmentsByCourse.get(String(course._id)) ?? []).filter(
                    (enrollment) =>
                        ELIGIBLE_ENROLLMENT_STATUSES.includes(
                            enrollment.status
                        ) && String(enrollment.org) === String(course.org)
                ).length,
            0
        );

        const plannedProgress = eligibleEnrollmentCount * perCourse;

        console.log(
            "\nASCENDRA COURSE CONTENT SEEDER\n------------------------------"
        );

        console.log(`Database: ${databaseName}`);
        console.log(`Run ID: ${runId}`);
        console.log(`Dataset: ${options.dataset}`);
        console.log(`Organizations: ${organizations.length}`);
        console.log(`Eligible courses: ${allCourses.length}`);
        console.log(`Skipped before selection: ${skippedCourses.length}`);
        console.log(`Course range selected: ${courses.length}`);
        console.log(
            `Already complete in checkpoint: ${completedCourseIds.size}`
        );
        console.log(`Courses remaining this run: ${coursesToProcess.length}`);

        console.log(
            `Documents per course: ${effectiveDocumentCount}; videos per course: ${options.videosPerCourse}`
        );

        if (effectiveDocumentCount !== options.pdfsPerCourse) {
            console.log(
                `Requested ${options.pdfsPerCourse} documents; ${effectiveDocumentCount} source files are available.`
            );
        }

        console.log(`Planned course materials: ${plannedMaterials}`);

        console.log(
            `Enrollments found: ${enrollments.length}; eligible for progress: ${eligibleEnrollmentCount}`
        );

        console.log(
            `Planned progress rows for requested course materials: ${plannedProgress}`
        );
        console.log(`Video source files: ${videos.length}`);
        console.log(`Mode: ${options.apply ? "APPLY" : "DRY RUN"}`);

        if (!options.apply) {
            console.log(
                "\nDry run complete. No uploads or database writes were performed."
            );

            return {
                mode: "dry-run",
                runId,
                eligibleCourses: allCourses.length,
                skippedBeforeSelection: skippedCourses.length,
                remainingCourses: remainingCourses.length,
                selectedCourses: courses.length,
                coursesRemaining: coursesToProcess.length,
                plannedMaterials,
                plannedProgress
            };
        }

        if (!coursesToProcess.length) {
            console.log(
                "\nResume checkpoint already contains every selected course. Course files need no work; completion eligibility will still be checked."
            );
        }

        if (coursesToProcess.length && !options.upload) {
            throw new Error(
                "Course content writes require --upload because CourseMaterial requires verified external assets."
            );
        }

        if (coursesToProcess.length) configureCloudinary();

        // Build the Cloudinary inventory once before processing courses.
        // A failed or incomplete inventory aborts before any course writes.
        const inventory = coursesToProcess.length
            ? await buildCloudinaryInventory()
            : new Map();

        const now = new Date();

        const outcomes = [];

        let totalMaterialPlanned = 0;
        let totalMaterialInserted = 0;
        let totalMaterialExisting = 0;
        let totalMaterialStored = 0;
        let totalProgressPlanned = 0;
        let totalProgressInserted = 0;
        let totalProgressExisting = 0;
        let totalAssetsReused = 0;
        let totalAssetsUploaded = 0;

        let processedCourses = 0;
        let skippedSelectedCourses = 0;

        const snapshotScope = {
            course: { $in: courseIds },
            org: { $in: orgIds }
        };

        const snapshotsBefore =
            await CurriculumSnapshot.countDocuments(snapshotScope);

        console.log(
            `\nStarting incremental processing for ${courses.length} courses.`
        );

        console.log(`Existing Cloudinary inventory entries: ${inventory.size}`);

        const processingStartedAt = Date.now();

        for (const [processingIndex, entry] of courseEntries.entries()) {
            const { course, courseIndex, coursePosition } = entry;
            console.log(
                `\n[${processingIndex + 1}/${courseEntries.length}] ${course.title} (${course._id})`
            );

            const outcome = await processCourse({
                course,
                courseIndex,
                coursePosition,
                options,
                documents,
                videos,
                inventory,
                enrollments: enrollmentsByCourse.get(String(course._id)) ?? [],
                now
            });

            outcomes.push(outcome);

            if (courseCheckpoint && !outcome.skipped) {
                completedCourseIds.add(String(course._id));
                courseCheckpoint.completedCourseIds = [...completedCourseIds];
                courseCheckpoint.updatedAt = new Date().toISOString();
                await saveCourseCheckpoint(
                    courseCheckpointPath,
                    courseCheckpoint
                );
            }

            if (outcome.skipped) {
                skippedSelectedCourses += 1;
                console.warn(`  Skipped: ${outcome.reason}`);
                continue;
            }

            processedCourses += 1;

            totalMaterialPlanned += outcome.materials.planned;

            totalMaterialInserted += outcome.materials.inserted;

            totalMaterialExisting += outcome.materials.existing;

            totalMaterialStored += outcome.materials.stored;

            totalProgressPlanned += outcome.progress.planned;

            totalProgressInserted += outcome.progress.inserted;

            totalProgressExisting += outcome.progress.existing;

            totalAssetsReused += outcome.assets.reused;

            totalAssetsUploaded += outcome.assets.uploaded;

            console.log(
                `  Course saved: materials ${outcome.materials.inserted} inserted / ${outcome.materials.existing} existing; progress ${outcome.progress.inserted} inserted / ${outcome.progress.existing} existing`
            );

            console.log(
                `  Assets: ${outcome.assets.reused} reused; ${outcome.assets.uploaded} uploaded`
            );

            console.log(
                `  Curriculum: ${outcome.curriculum.publication}; version ${outcome.curriculum.publishedVersion}; enrollment pins modified ${outcome.curriculum.enrollmentsPinned}`
            );

            const processedInThisRun = processingIndex + 1;
            const coursesRemaining = courseEntries.length - processedInThisRun;
            const averageCourseMs =
                (Date.now() - processingStartedAt) / processedInThisRun;
            console.log(
                `  Progress: ${processedInThisRun}/${courseEntries.length}; estimated remaining ${formatEta(averageCourseMs * coursesRemaining)}.`
            );

            if (
                processedInThisRun % 25 === 0 ||
                processedInThisRun === courseEntries.length
            ) {
                console.log(
                    `\nBATCH CHECKPOINT: ${processedCourses} processed; ${skippedSelectedCourses} skipped; ${totalAssetsReused} assets reused; ${totalAssetsUploaded} uploaded.`
                );
            }
        }

        const certificateTotals = await issueEligibleCertificates(
            courses,
            enrollmentsByCourse
        );

        const processedCourseIds = outcomes
            .filter((item) => !item.skipped)
            .map((item) => item.courseId);

        const processedObjectIds = processedCourseIds.map(
            (id) => new mongoose.Types.ObjectId(id)
        );

        const processedSnapshotScope = {
            course: { $in: processedObjectIds },
            org: { $in: orgIds }
        };

        const snapshotsAfter = await CurriculumSnapshot.countDocuments(
            processedSnapshotScope
        );

        const sum = (field) =>
            outcomes
                .filter((item) => !item.skipped)
                .reduce(
                    (total, item) => total + (item.curriculum?.[field] ?? 0),
                    0
                );

        const updatedCourses = outcomes.filter(
            (item) =>
                !item.skipped &&
                !item.curriculum.draftsCreated &&
                (item.curriculum.draftContentRowsModified ||
                    item.curriculum.publishedPointerRowsModified)
        ).length;

        const createdCourses = sum("draftsCreated");

        const summary = {
            runId,
            startedAt: startedAt.toISOString(),
            completedAt: new Date().toISOString(),
            mode: "apply",
            dataset: options.dataset,
            database: databaseName,

            eligibleCourses: allCourses.length,
            skippedBeforeSelection: skippedCourses.length,
            remainingCourses: remainingCourses.length,
            selectedCourses: courses.length,
            resumedCourses: resumedCourseCount,
            processedCourses,
            skippedSelectedCourses,

            cloudinary: {
                inventoryEntries: inventory.size,
                reused: totalAssetsReused,
                uploaded: totalAssetsUploaded
            },

            materials: {
                planned: totalMaterialPlanned,
                inserted: totalMaterialInserted,
                reused: totalMaterialExisting,
                stored: totalMaterialStored
            },

            progress: {
                planned: totalProgressPlanned,
                inserted: totalProgressInserted,
                reused: totalProgressExisting
            },

            curricula: {
                created: createdCourses,
                updated: updatedCourses,
                unchanged: outcomes.filter(
                    (item) =>
                        !item.skipped &&
                        !item.curriculum.draftsCreated &&
                        !item.curriculum.draftContentRowsModified &&
                        !item.curriculum.publishedPointerRowsModified
                ).length,
                contentRowsModified: sum("draftContentRowsModified"),
                publishedPointerRowsModified: sum(
                    "publishedPointerRowsModified"
                )
            },

            snapshots: {
                created: sum("snapshotsCreated"),
                reused: sum("snapshotsReused"),
                scopedBefore: snapshotsBefore,
                scopedAfter: snapshotsAfter,
                draftOnlyCourses: outcomes.filter(
                    (item) =>
                        !item.skipped &&
                        item.curriculum.publication === "draft-only"
                ).length
            },

            enrollments: {
                eligibleForPublishedSnapshot: sum("eligibleEnrollments"),
                pinsModified: sum("enrollmentsPinned"),
                alreadyPinned: sum("enrollmentsAlreadyPinned")
            },
            certificates: certificateTotals,

            courses: outcomes
        };

        console.log("\nCOURSE CONTENT SEEDING COMPLETED");

        console.log(
            `Courses processed: ${processedCourses}; skipped: ${skippedSelectedCourses}`
        );

        console.log(
            `Cloudinary assets reused: ${totalAssetsReused}; uploaded: ${totalAssetsUploaded}`
        );

        console.log(
            `CourseMaterial inserted: ${totalMaterialInserted}; reused: ${totalMaterialExisting}; stored for planned references: ${totalMaterialStored}`
        );

        console.log(
            `LearningProgress inserted: ${totalProgressInserted}; existing: ${totalProgressExisting}`
        );

        console.log(
            `Curricula updated: ${updatedCourses}; created: ${createdCourses}`
        );

        console.log(
            `Immutable snapshots created: ${summary.snapshots.created}; reused: ${summary.snapshots.reused}; draft-only courses: ${summary.snapshots.draftOnlyCourses}`
        );

        console.log(
            `Processed-course snapshot total: ${snapshotsBefore} -> ${snapshotsAfter}`
        );

        console.log(
            `Enrollment pins modified: ${summary.enrollments.pinsModified}; already correct: ${summary.enrollments.alreadyPinned}`
        );
        console.log(
            `Eligible certificates issued: ${certificateTotals.issued}; already present: ${certificateTotals.existing}; completion-ineligible: ${certificateTotals.ineligible}`
        );

        console.log(
            `Batch selection: eligible ${summary.eligibleCourses}; skipped ${summary.skippedBeforeSelection}; selected ${summary.selectedCourses}; processed ${summary.processedCourses}; skipped after selection ${summary.skippedSelectedCourses}`
        );

        console.log(`Run ID: ${runId}; completed: ${summary.completedAt}`);

        console.log(
            "Each completed course was persisted independently. If a later course fails, rerun the same batch to resume."
        );

        if (options.json) {
            console.log(`SEED_JSON=${JSON.stringify(summary)}`);
        }

        return summary;
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    seedCourseContent().catch((error) => {
        console.error(
            "\nCourse content seeding failed:",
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
