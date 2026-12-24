#!/usr/bin/env node

/**
 * Read-only reconciliation of one course-content seeding batch.
 *
 * Compares selected MongoDB courses and CourseMaterial records against
 * authenticated Cloudinary assets in the Ascendra course-material folder.
 *
 * Uses pagination so assets beyond the first 500 are not silently missed.
 * This script performs no uploads, updates, deletions, or database writes.
 *
 * @module scripts/audit-course-content-cloudinary.js
 */

import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";

import Organization from "../src/modules/organizations/organization.model.js";
import Course from "../src/modules/courses/course.model.js";
import CourseMaterial from "../src/modules/courseMaterials/courseMaterial.model.js";

const DATASET = "ascendra-demo-v1";
const MAX_COURSES = 540;

const EXPECTED_PDFS_PER_COURSE = 3;
const EXPECTED_VIDEOS_PER_COURSE = 3;

const CLOUDINARY_PAGE_SIZE = 500;
const MAX_CLOUDINARY_PAGES = 10;

function configureCloudinary() {
    const { cloudName, apiKey, apiSecret } = env.cloudinary;

    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error("Cloudinary credentials are not configured.");
    }

    cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true
    });
}

function getAssetFolder(orgId, courseId) {
    return `ascendra/course-materials/${orgId}/${courseId}`;
}

function getStorageKey(resource) {
    return `${resource.resource_type}:${resource.public_id}`;
}

/**
 * Retrieves every matching authenticated course-material asset.
 *
 * Each page is a read-only Cloudinary Search API request. The function
 * refuses to return an incomplete inventory if pagination cannot finish.
 *
 * @returns {Promise<{resources: object[], totalCount: number, requests: number}>}
 */
async function getAllCloudinaryAssets() {
    const expression =
        "asset_folder:ascendra/course-materials/* AND type=authenticated";

    const resources = [];
    const seenAssetIds = new Set();
    const seenCursors = new Set();

    let nextCursor = null;
    let totalCount = null;
    let requests = 0;

    do {
        if (requests >= MAX_CLOUDINARY_PAGES) {
            throw new Error(
                `Cloudinary pagination exceeded the safety limit of ${MAX_CLOUDINARY_PAGES} pages. Inventory is incomplete.`
            );
        }

        let search = cloudinary.search
            .expression(expression)
            .max_results(CLOUDINARY_PAGE_SIZE);

        if (nextCursor) {
            if (seenCursors.has(nextCursor)) {
                throw new Error(
                    "Cloudinary returned a repeated pagination cursor. Inventory is incomplete."
                );
            }

            seenCursors.add(nextCursor);
            search = search.next_cursor(nextCursor);
        }

        const result = await search.execute();
        requests += 1;

        if (totalCount === null) {
            totalCount = result.total_count ?? 0;
        }

        for (const resource of result.resources ?? []) {
            const assetId = resource.asset_id || getStorageKey(resource);

            if (!seenAssetIds.has(assetId)) {
                seenAssetIds.add(assetId);
                resources.push(resource);
            }
        }

        nextCursor = result.next_cursor ?? null;
    } while (nextCursor);

    if (resources.length < totalCount) {
        throw new Error(
            `Incomplete Cloudinary inventory: expected ${totalCount} assets but retrieved ${resources.length}.`
        );
    }

    return {
        resources,
        totalCount,
        requests
    };
}

/**
 * Loads and reconciles the selected course batch without modifying data.
 */
async function auditBatch() {
    await connectDatabase();

    try {
        const databaseName = mongoose.connection.name;

        if (databaseName !== "ascendra_dev") {
            throw new Error(
                `Expected ascendra_dev; connected to ${databaseName}.`
            );
        }

        configureCloudinary();

        const datasetSlug = DATASET.toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");

        const organizations = await Organization.find({
            slug: new RegExp(`^demo-${datasetSlug}-`),
            status: "active"
        })
            .select("_id")
            .lean();

        const orgIds = organizations.map((item) => item._id);

        const allCourses = await Course.find({
            org: { $in: orgIds },
            status: { $ne: "cancelled" }
        })
            .sort({ org: 1, _id: 1 })
            .select("_id org title trainer status")
            .lean();

        if (allCourses.length !== MAX_COURSES) {
            throw new Error(
                `Expected ${MAX_COURSES} courses; found ${allCourses.length}.`
            );
        }

        const courses = allCourses;

        const courseIds = courses.map((course) => course._id);

        const materials = await CourseMaterial.find({
            org: { $in: orgIds },
            course: { $in: courseIds }
        })
            .select(
                "_id org course materialType file.storageKey file.resourceType file.size status"
            )
            .lean();

        console.log("\nASCENDRA CLOUDINARY RECONCILIATION");
        console.log("---------------------------------");
        console.log(`Database: ${databaseName}`);
        console.log(`Dataset: ${DATASET}`);
        console.log(`Total eligible courses: ${allCourses.length}`);
        console.log(`Selected courses: ${courses.length}`);
        console.log("Skipped courses: 0");
        console.log(`MongoDB material records in batch: ${materials.length}`);
        console.log("Write operations: 0");

        const inventory = await getAllCloudinaryAssets();
        const resources = inventory.resources;

        console.log(`Cloudinary matching assets: ${inventory.totalCount}`);
        console.log(`Assets returned: ${resources.length}`);
        console.log(`Cloudinary requests completed: ${inventory.requests}`);

        const assetsByFolder = new Map();

        for (const resource of resources) {
            const folder = resource.asset_folder;

            if (!folder) {
                throw new Error(
                    "Cloudinary did not return asset_folder. Cannot safely reconcile."
                );
            }

            if (!assetsByFolder.has(folder)) {
                assetsByFolder.set(folder, []);
            }

            assetsByFolder.get(folder).push(resource);
        }

        const materialsByCourse = new Map();

        for (const material of materials) {
            const courseId = String(material.course);

            if (!materialsByCourse.has(courseId)) {
                materialsByCourse.set(courseId, []);
            }

            materialsByCourse.get(courseId).push(material);
        }

        const report = courses.map((course) => {
            const courseId = String(course._id);
            const folder = getAssetFolder(course.org, course._id);

            const assets = assetsByFolder.get(folder) ?? [];
            const courseMaterials = materialsByCourse.get(courseId) ?? [];

            const rawAssets = assets.filter(
                (asset) => asset.resource_type === "raw"
            );

            const videoAssets = assets.filter(
                (asset) => asset.resource_type === "video"
            );

            const cloudinaryKeys = new Set(assets.map(getStorageKey));

            const databaseKeys = courseMaterials
                .map((material) => material.file?.storageKey)
                .filter(Boolean);

            const databaseKeySet = new Set(databaseKeys);

            const matchedRecords = databaseKeys.filter((key) =>
                cloudinaryKeys.has(key)
            ).length;

            const missingCloudinaryRecords = databaseKeys.filter(
                (key) => !cloudinaryKeys.has(key)
            );

            const unreferencedAssets = assets.filter(
                (asset) => !databaseKeySet.has(getStorageKey(asset))
            );

            const expectedAssets = course.trainer
                ? EXPECTED_PDFS_PER_COURSE + EXPECTED_VIDEOS_PER_COURSE
                : 0;

            return {
                courseId,
                title: course.title,
                trainerPresent: Boolean(course.trainer),
                expectedAssets,
                cloudinaryAssets: assets.length,
                rawAssets: rawAssets.length,
                videoAssets: videoAssets.length,
                mongoMaterials: courseMaterials.length,
                matchedRecords,
                missingCloudinaryRecords: missingCloudinaryRecords.length,
                unreferencedAssets: unreferencedAssets.length,
                countMatches:
                    assets.length === expectedAssets &&
                    rawAssets.length ===
                        (course.trainer ? EXPECTED_PDFS_PER_COURSE : 0) &&
                    videoAssets.length ===
                        (course.trainer ? EXPECTED_VIDEOS_PER_COURSE : 0)
            };
        });

        const totals = report.reduce(
            (result, item) => {
                result.expectedAssets += item.expectedAssets;
                result.cloudinaryAssets += item.cloudinaryAssets;
                result.mongoMaterials += item.mongoMaterials;
                result.matchedRecords += item.matchedRecords;
                result.missingCloudinaryRecords +=
                    item.missingCloudinaryRecords;
                result.unreferencedAssets += item.unreferencedAssets;

                return result;
            },
            {
                expectedAssets: 0,
                cloudinaryAssets: 0,
                mongoMaterials: 0,
                matchedRecords: 0,
                missingCloudinaryRecords: 0,
                unreferencedAssets: 0
            }
        );

        console.log("\nBATCH SUMMARY");
        console.table(totals);

        console.log("\nPER-COURSE RESULTS");
        console.table(
            report.map((item) => ({
                courseId: item.courseId,
                trainer: item.trainerPresent,
                expected: item.expectedAssets,
                cloudinary: item.cloudinaryAssets,
                raw: item.rawAssets,
                video: item.videoAssets,
                mongo: item.mongoMaterials,
                matched: item.matchedRecords,
                missing: item.missingCloudinaryRecords,
                unreferenced: item.unreferencedAssets,
                countMatches: item.countMatches
            }))
        );

        const coursesWithUnexpectedCounts = report.filter(
            (item) => !item.countMatches
        ).length;

        console.log("\nRECONCILIATION COMPLETE");
        console.log(
            `Courses with unexpected asset counts: ${coursesWithUnexpectedCounts}`
        );
        console.log("No MongoDB records were modified.");
        console.log("No Cloudinary assets were uploaded or deleted.");
    } finally {
        await disconnectDatabase();
    }
}

auditBatch().catch((error) => {
    console.error(
        "\nCloudinary reconciliation failed:",
        error?.stack || error?.message || error
    );

    process.exitCode = 1;
});
