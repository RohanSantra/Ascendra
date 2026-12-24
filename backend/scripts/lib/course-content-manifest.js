/**
 * @file course-content-manifest.js
 * @description Shared deterministic identities for course content seeding and auditing.
 */
import { createHash } from "node:crypto";
import mongoose from "mongoose";

/**
 * Reusable source files for course materials. Files cycle across courses so
 * every local asset is exercised without generating new bytes for each row.
 */
export const COURSE_DOCUMENTS = [
    "Cybersecurity_Basics_Guide.pdf",
    "DSA_Java_Cheat_Sheet.pdf",
    "DSA_Java_Practice_Worksheet.pdf",
    "DSA_Java_Study_Guide.pdf",
    "Excel_Skills_Guide.pdf",
    "Git_and_GitHub_Basics_Guide.pdf",
    "How_the_Web_Works_Guide.pdf",
    "Money_Basics_Budgeting_Guide.pdf",
    "Public_Speaking_Guide.pdf",
    "React_Basics_Guide.pdf",
    "Resume_and_Interview_Guide.pdf",
    "SQL_Basics_Guide.pdf",
    "Study_Smarter_Guide.pdf",
    "Workplace_Learning_Reference.pdf",
    "Facilitator_Session_Outline.ppt",
    "Workplace_Learning_Template.doc",
    "Learner_Practice_Workbook.docx",
    "Facilitator_Session_Slides.pptx"
].map((filename) => ({
    filename,
    key: filename
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    title: filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "),
    description:
        "Reusable synthetic learning resource from the Ascendra development asset library."
}));

/** Backwards-compatible alias retained for existing audit and test imports. */
export const PDF_LESSONS = COURSE_DOCUMENTS;

/**
 * Builds the existing course-content namespace identity without database access.
 * @param {string} dataset Dataset namespace.
 * @param {string} key Stable record key.
 * @returns {mongoose.Types.ObjectId} Deterministic record identifier.
 */
export function courseContentObjectId(dataset, key) {
    return new mongoose.Types.ObjectId(
        createHash("sha256")
            .update(`${dataset}:course-content:${key}`)
            .digest("hex")
            .slice(0, 24)
    );
}

/**
 * Enumerates possible material IDs so audits detect any supported seed counts.
 * @param {string} dataset Dataset namespace.
 * @param {string|mongoose.Types.ObjectId} courseId Course identifier.
 * @returns {string[]} Candidate seeded material IDs, not a claim they all exist.
 */
export function courseSeedMaterialIds(dataset, courseId) {
    return [
        ...COURSE_DOCUMENTS.map((item) =>
            courseContentObjectId(
                dataset,
                `material:${courseId}:document:${item.key}`
            )
        ),
        ...Array.from({ length: 10 }, (_, index) =>
            courseContentObjectId(
                dataset,
                `material:${courseId}:video:${index + 1}`
            )
        )
    ].map(String);
}
