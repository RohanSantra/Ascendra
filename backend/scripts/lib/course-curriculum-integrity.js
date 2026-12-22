
/**
 * @file course-curriculum-integrity.js
 * @description Read-only curriculum/material/pinned-enrollment integrity checks.
 */

import mongoose from "mongoose";
import Course from "../../src/modules/courses/course.model.js";
import CourseMaterial from "../../src/modules/courseMaterials/courseMaterial.model.js";
import CourseCurriculum, {
    CurriculumSnapshot
} from "../../src/modules/courses/curriculum/courseCurriculum.model.js";
import Enrollment from "../../src/modules/enrollments/enrollment.model.js";
import Organization from "../../src/modules/organizations/organization.model.js";
import Assessment from "../../src/modules/assessments/assessment/assessment.model.js";
import { courseSeedMaterialIds } from "./course-content-manifest.js";

/** Enrollment states covered by content seeding, excluding withdrawn history. */
export const ELIGIBLE_ENROLLMENT_STATUSES = [
    "enrolled",
    "in_progress",
    "completed"
];

/**
 * Collects every lesson reference while recording malformed legacy structures.
 * @param {Array<object>} sections Stored curriculum sections.
 * @returns {{ids: string[], invalidIds: number, malformed: boolean}} Reference inspection.
 */
export function inspectCurriculumReferences(sections) {
    const result = { ids: [], invalidIds: 0, malformed: false };

    const array = (value) => {
        if (value == null) return [];
        if (!Array.isArray(value)) {
            result.malformed = true;
            return [];
        }
        return value;
    };

    for (const section of array(sections)) {
        for (const unit of array(section?.modules)) {
            for (const lesson of array(unit?.lessons)) {
                for (const ref of array(lesson?.materials)) {
                    if (mongoose.isValidObjectId(ref))
                        result.ids.push(String(ref));
                    else result.invalidIds += 1;
                }
            }
        }
    }

    return result;
}

/**
 * Builds a map of records grouped by course ID.
 * @param {Array<object>} records Database records with a course field.
 * @returns {Map<string, Array<object>>} Grouped records.
 */
function groupByCourse(records) {
    const grouped = new Map();

    for (const record of records) {
        const key = String(record.course);
        const bucket = grouped.get(key) ?? [];
        bucket.push(record);
        grouped.set(key, bucket);
    }

    return grouped;
}

/**
 * Reports real curriculum coverage and snapshot assignments without writes.
 * Historical snapshots may legitimately predate newly seeded materials; only
 * current/pinned snapshot seed coverage is treated as a current coverage gap.
 *
 * @param {object} [options] Dataset/course selection.
 * @param {string} [options.dataset="ascendra-demo-v1"] Synthetic dataset namespace.
 * @param {number} [options.maxCourses=0] Selected course limit; zero means all.
 * @param {Array<string|mongoose.Types.ObjectId>} [options.courseIds] Explicit course scope.
 * @returns {Promise<object>} Per-course findings and aggregated issue counts.
 */
export async function auditCourseCurricula({
    dataset = "ascendra-demo-v1",
    maxCourses = 0,
    courseIds
} = {}) {
    const slug = dataset
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const prefix = `demo-${slug}-`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const organizations = await Organization.find({
        slug: new RegExp(`^${prefix}`),
        status: "active"
    })
        .select("_id")
        .lean();

    let query = Course.find({
        org: { $in: organizations.map((item) => item._id) },
        status: { $ne: "cancelled" },
        ...(courseIds && { _id: { $in: courseIds } })
    })
        .select("_id org title status")
        .sort({ org: 1, _id: 1 });

    if (maxCourses > 0) query = query.limit(maxCourses);

    const courses = await query.lean();
    const ids = courses.map((item) => item._id);

    const [materials, drafts, snapshots, enrollments] = await Promise.all([
        CourseMaterial.find({ course: { $in: ids } })
            .select("_id org course status materialType")
            .lean(),
        CourseCurriculum.find({ course: { $in: ids } }).lean(),
        CurriculumSnapshot.find({ course: { $in: ids } })
            .sort({ version: 1 })
            .lean(),
        Enrollment.find({
            course: { $in: ids },
            status: { $in: ELIGIBLE_ENROLLMENT_STATUSES }
        })
            .select("_id org course status curriculumVersion")
            .lean()
    ]);

    const referencedIds = [
        ...new Set(
            [...drafts, ...snapshots].flatMap(
                (item) => inspectCurriculumReferences(item.sections).ids
            )
        )
    ];

    const assessmentIds = [
        ...new Set(
            [...drafts, ...snapshots]
                .flatMap((item) =>
                    Array.isArray(item.requiredAssessments)
                        ? item.requiredAssessments
                        : []
                )
                .filter((id) => mongoose.isValidObjectId(id))
                .map(String)
        )
    ];

    const [referencedMaterials, referencedAssessments] = await Promise.all([
        CourseMaterial.find({ _id: { $in: referencedIds } })
            .select("_id org course status")
            .lean(),
        Assessment.find({ _id: { $in: assessmentIds } })
            .select("_id org course status")
            .lean()
    ]);

    const materialById = new Map(
        referencedMaterials.map((item) => [String(item._id), item])
    );

    const assessmentById = new Map(
        referencedAssessments.map((item) => [String(item._id), item])
    );

    // Group once instead of repeatedly scanning every collection for every course.
    const materialsByCourse = groupByCourse(materials);
    const draftsByCourse = groupByCourse(drafts);
    const snapshotsByCourse = groupByCourse(snapshots);
    const enrollmentsByCourse = groupByCourse(enrollments);

    const rows = [];

    for (const course of courses) {
        const courseKey = String(course._id);

        const sameCourse = (item) =>
            String(item.course) === courseKey;

        const sameTenant = (item) =>
            String(item.org) === String(course.org);

        const courseMaterials = materialsByCourse.get(courseKey) ?? [];
        const courseDrafts = draftsByCourse.get(courseKey) ?? [];
        const courseSnapshots = snapshotsByCourse.get(courseKey) ?? [];
        const courseEnrollments = enrollmentsByCourse.get(courseKey) ?? [];

        const candidates = new Set(
            courseSeedMaterialIds(dataset, course._id)
        );

        const seeded = courseMaterials
            .filter(
                (item) =>
                    sameCourse(item) &&
                    sameTenant(item) &&
                    candidates.has(String(item._id))
            )
            .map((item) => String(item._id));

        const tenantScopedDrafts = courseDrafts.filter(sameTenant);
        const tenantScopedSnapshots = courseSnapshots.filter(sameTenant);
        const eligible = courseEnrollments.filter(sameTenant);

        const tenantMismatches = [
            ...courseDrafts,
            ...courseSnapshots,
            ...courseEnrollments,
            ...courseMaterials
        ].filter((item) => sameCourse(item) && !sameTenant(item)).length;

        const issues = [];

        /**
         * Inspects a draft or immutable snapshot without additional database
         * queries. The already-loaded reference maps provide the same
         * organization, course, lifecycle and publication checks as the
         * application reference validator.
         *
         * @param {object} record Curriculum record.
         * @param {mongoose.Model} Model Corresponding Mongoose model.
         * @returns {Promise<object>} Curriculum record report.
         */
        const describe = async (record, Model) => {
            const inspection = inspectCurriculumReferences(record.sections);
            const available = new Set(inspection.ids);

            const missingReferences = [...available].filter(
                (id) => !materialById.has(id)
            );

            const foreignReferences = [...available].filter(
                (id) =>
                    materialById.has(id) &&
                    (!sameCourse(materialById.get(id)) ||
                        !sameTenant(materialById.get(id)))
            );

            const invalidRequiredAssessments = (
                Array.isArray(record.requiredAssessments)
                    ? record.requiredAssessments
                    : []
            )
                .map(String)
                .filter(
                    (id) =>
                        !assessmentById.has(id) ||
                        !sameCourse(assessmentById.get(id)) ||
                        !sameTenant(assessmentById.get(id))
                );

            const unavailableMaterialReferences = [...available].filter(
                (id) =>
                    materialById.has(id) &&
                    sameCourse(materialById.get(id)) &&
                    sameTenant(materialById.get(id)) &&
                    materialById.get(id).status !== "active"
            );

            const unpublishedRequiredAssessments = (
                Array.isArray(record.requiredAssessments)
                    ? record.requiredAssessments
                    : []
            )
                .map(String)
                .filter(
                    (id) =>
                        assessmentById.has(id) &&
                        sameCourse(assessmentById.get(id)) &&
                        sameTenant(assessmentById.get(id)) &&
                        assessmentById.get(id).status !== "published"
                );

            // Keep Mongoose's real schema validation, including nested validation.
            const document = Model.hydrate(record);
            let schemaErrors = [];

            try {
                await document.validate();
            } catch (error) {
                if (error.name !== "ValidationError") throw error;
                schemaErrors = Object.keys(error.errors ?? {});
            }

            const lessons = (document.sections ?? []).flatMap((section) =>
                (section.modules ?? []).flatMap(
                    (unit) => unit.lessons ?? []
                )
            );

            const publicationErrors = [];

            if (
                !schemaErrors.length &&
                !inspection.malformed &&
                !inspection.invalidIds
            ) {
                /*
                 * Match validateCurriculumReferences() semantics:
                 * reference validation happens before publication-content
                 * requirements, so a reference failure takes precedence.
                 */
                const hasInvalidMaterialReference =
                    missingReferences.length > 0 ||
                    foreignReferences.length > 0 ||
                    unavailableMaterialReferences.length > 0;

                const hasInvalidAssessmentReference =
                    invalidRequiredAssessments.length > 0 ||
                    unpublishedRequiredAssessments.length > 0;

                if (
                    hasInvalidMaterialReference ||
                    hasInvalidAssessmentReference
                ) {
                    publicationErrors.push(
                        "CURRICULUM_REFERENCE_INVALID"
                    );
                } else if (
                    !lessons.length ||
                    !lessons.some(
                        (lesson) => lesson.required !== false
                    ) ||
                    lessons.some(
                        (lesson) => !lesson.materials.length
                    )
                ) {
                    publicationErrors.push("CURRICULUM_EMPTY");
                }
            }

            return {
                id: String(record._id),
                ...(record.version !== undefined && {
                    version: record.version,
                    publishedAt: record.publishedAt
                }),
                referencedMaterials: available.size,
                missingSeededMaterials: seeded.filter(
                    (id) => !available.has(id)
                ),
                missingMaterialReferences: missingReferences,
                foreignMaterialReferences: foreignReferences,
                invalidMaterialIds: inspection.invalidIds,
                malformedSections: inspection.malformed,
                invalidRequiredAssessments,
                unavailableMaterialReferences,
                unpublishedRequiredAssessments,
                lessonCount: lessons.length,
                lessonsWithoutMaterials: lessons
                    .filter((lesson) => !lesson.materials?.length)
                    .map((lesson) => lesson.id),
                publicationErrors,
                schemaErrors
            };
        };

        const draft = tenantScopedDrafts[0];

        const draftReport = draft
            ? {
                  ...(await describe(draft, CourseCurriculum)),
                  revision: draft.revision,
                  publishedVersion: draft.publishedVersion ?? 0
              }
            : null;

        const snapshotReports = await Promise.all(
            tenantScopedSnapshots.map((item) =>
                describe(item, CurriculumSnapshot)
            )
        );

        const current = snapshotReports.find(
            (item) =>
                item.version === draftReport?.publishedVersion
        );

        if (!draft) issues.push("MISSING_CURRICULUM_DRAFT");
        if (tenantScopedDrafts.length > 1)
            issues.push("DUPLICATE_CURRICULUM_DRAFTS");

        if (draftReport?.missingSeededMaterials.length)
            issues.push("DRAFT_MISSING_SEEDED_MATERIALS");

        const publishedExpected =
            (draftReport?.publishedVersion ?? 0) > 0 ||
            ["published", "ongoing", "completed"].includes(course.status);

        if (publishedExpected && !current)
            issues.push("MISSING_CURRENT_PUBLISHED_SNAPSHOT");

        if (current?.missingSeededMaterials.length)
            issues.push("PUBLISHED_SNAPSHOT_MISSING_SEEDED_MATERIALS");

        const currentSnapshotFailsPublication = Boolean(
            current &&
                (current.publicationErrors.length ||
                    current.schemaErrors.length ||
                    current.malformedSections ||
                    current.invalidMaterialIds)
        );

        if (currentSnapshotFailsPublication)
            issues.push("CURRENT_SNAPSHOT_NOT_PUBLISHABLE");

        const allRecords = [
            ...(draftReport ? [draftReport] : []),
            ...snapshotReports
        ];

        if (
            allRecords.some(
                (item) =>
                    item.schemaErrors.length ||
                    item.malformedSections ||
                    item.invalidMaterialIds
            )
        )
            issues.push("INVALID_CURRICULUM_STRUCTURE");

        if (
            allRecords.some(
                (item) => item.missingMaterialReferences.length
            )
        )
            issues.push("DANGLING_CURRICULUM_MATERIAL_REFERENCES");

        if (
            allRecords.some(
                (item) => item.foreignMaterialReferences.length
            )
        )
            issues.push("FOREIGN_CURRICULUM_MATERIAL_REFERENCES");

        if (
            allRecords.some(
                (item) => item.invalidRequiredAssessments.length
            )
        )
            issues.push("INVALID_REQUIRED_ASSESSMENT_REFERENCES");

        if (
            new Set(snapshotReports.map((item) => item.version)).size !==
            snapshotReports.length
        )
            issues.push("DUPLICATE_SNAPSHOT_VERSIONS");

        const newerSnapshots = snapshotReports
            .filter(
                (item) =>
                    item.version >
                    (draftReport?.publishedVersion ?? 0)
            )
            .map((item) => item.version);

        if (newerSnapshots.length)
            issues.push("SNAPSHOTS_ABOVE_PUBLISHED_POINTER");

        let unassigned = 0;
        let missingPinned = 0;
        let incompletePinned = 0;
        let notOnCurrent = 0;
        let invalidPinned = 0;

        const versions = {};

        for (const enrollment of eligible) {
            const version = enrollment.curriculumVersion;

            versions[version ?? "unassigned"] =
                (versions[version ?? "unassigned"] ?? 0) + 1;

            const pinned = snapshotReports.find(
                (item) => item.version === version
            );

            if (!Number.isInteger(version) || version <= 0)
                unassigned += 1;
            else if (!pinned)
                missingPinned += 1;

            if (pinned?.missingSeededMaterials.length)
                incompletePinned += 1;

            if (
                pinned &&
                (pinned.publicationErrors.length ||
                    pinned.schemaErrors.length ||
                    pinned.malformedSections ||
                    pinned.invalidMaterialIds)
            )
                invalidPinned += 1;

            if (
                seeded.length &&
                current &&
                version !== current.version
            )
                notOnCurrent += 1;
        }

        if (unassigned)
            issues.push("UNASSIGNED_ELIGIBLE_ENROLLMENT_VERSIONS");

        if (missingPinned)
            issues.push("MISSING_PINNED_SNAPSHOTS");

        if (incompletePinned)
            issues.push("PINNED_SNAPSHOTS_MISSING_SEEDED_MATERIALS");

        if (notOnCurrent)
            issues.push("SEEDED_DEMO_ENROLLMENTS_NOT_ON_PUBLISHED_VERSION");

        if (invalidPinned)
            issues.push("PINNED_SNAPSHOT_NOT_PUBLISHABLE");

        if (tenantMismatches)
            issues.push("COURSE_TENANT_MISMATCH");

        rows.push({
            courseId: String(course._id),
            title: course.title,
            status: course.status,
            seededMaterialCount: seeded.length,
            seededMaterialIds: seeded,
            draft: draftReport,
            snapshots: snapshotReports,
            snapshotsAbovePublishedVersion: newerSnapshots,
            eligibleEnrollments: eligible.length,
            enrollmentVersions: versions,
            unassignedEnrollmentVersions: unassigned,
            missingPinnedSnapshots: missingPinned,
            pinnedSnapshotsMissingSeededMaterials: incompletePinned,
            seededDemoEnrollmentsNotOnPublishedVersion: notOnCurrent,
            currentSnapshotFailsPublication,
            enrollmentsPinnedToInvalidSnapshots: invalidPinned,
            tenantMismatches,
            issues
        });
    }

    const sum = (field) =>
        rows.reduce((total, item) => total + item[field], 0);

    return {
        dataset,
        selectedCourses: rows.length,
        seededCourses: rows.filter(
            (item) => item.seededMaterialCount > 0
        ).length,
        summary: {
            coursesWithIssues: rows.filter(
                (item) => item.issues.length
            ).length,
            seededMaterials: sum("seededMaterialCount"),
            eligibleEnrollments: sum("eligibleEnrollments"),
            publishedSnapshotsFailingValidation: rows.filter(
                (item) => item.currentSnapshotFailsPublication
            ).length,
            enrollmentsPinnedToInvalidSnapshots: sum(
                "enrollmentsPinnedToInvalidSnapshots"
            ),
            unassignedEnrollmentVersions: sum(
                "unassignedEnrollmentVersions"
            ),
            missingPinnedSnapshots: sum("missingPinnedSnapshots"),
            pinnedSnapshotsMissingSeededMaterials: sum(
                "pinnedSnapshotsMissingSeededMaterials"
            ),
            seededDemoEnrollmentsNotOnPublishedVersion: sum(
                "seededDemoEnrollmentsNotOnPublishedVersion"
            )
        },
        courses: rows,
        note: "Historical snapshots can legitimately omit later materials. Current/pinned seed coverage is checked separately. Latest-version pinning is expected here only for this synthetic seeded dataset, not as a universal production enrollment policy."
    };
}
