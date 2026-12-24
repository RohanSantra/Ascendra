/**
 * @file reconcile-course-content-curriculum.js
 * @description Atomically reconciles seeded curriculum references and demo enrollment pins.
 */
import mongoose from "mongoose";
import CourseCurriculum, {
    CurriculumSnapshot
} from "../../src/modules/courses/curriculum/courseCurriculum.model.js";
import CourseMaterial from "../../src/modules/courseMaterials/courseMaterial.model.js";
import Enrollment from "../../src/modules/enrollments/enrollment.model.js";
import { validateCurriculumReferences } from "../../src/modules/courses/curriculum/courseCurriculum.service.js";
import {
    ELIGIBLE_ENROLLMENT_STATUSES,
    inspectCurriculumReferences
} from "./course-curriculum-integrity.js";

const DEMO_CHAPTERS = [
    "Course orientation and learning goals",
    "Baseline knowledge and expectations",
    "Key terms and shared vocabulary",
    "Foundational concepts",
    "How the concepts connect",
    "Principles and decision criteria",
    "Common tools and their purpose",
    "Selecting the right approach",
    "Reading examples and reference material",
    "Quality and safety considerations",
    "Planning a task",
    "Breaking work into manageable steps",
    "Demonstration: a worked example",
    "Guided exercise: first attempt",
    "Guided exercise: review and improve",
    "Troubleshooting common mistakes",
    "Using feedback to improve results",
    "Working through a realistic scenario",
    "Applying the method to a new context",
    "Communicating decisions clearly",
    "Collaborating with stakeholders",
    "Documenting work and outcomes",
    "Handling exceptions and risks",
    "Improving a process over time",
    "Workplace case study",
    "Independent practice",
    "Knowledge review",
    "Applied skills checkpoint",
    "Personal action plan",
    "Final reflection and next steps"
];
const DEMO_SECTIONS = [
    "Orientation and outcomes",
    "Core knowledge",
    "Tools and techniques",
    "Guided practice",
    "Workplace application",
    "Assessment and reflection"
];

function canonical(value) {
    const json = JSON.parse(JSON.stringify(value));
    const sort = (item) =>
        Array.isArray(item)
            ? item.map(sort)
            : item && typeof item === "object"
              ? Object.fromEntries(
                    Object.keys(item)
                        .sort()
                        .map((key) => [key, sort(item[key])])
                )
              : item;
    return JSON.stringify(sort(json));
}

function addMaterials(existingSections, materialRefs) {
    // BSON IDs serialize as castable hex strings; structuredClone loses them.
    const sections = JSON.parse(JSON.stringify(existingSections ?? []));
    const existing = new Set(inspectCurriculumReferences(sections).ids);
    const missing = [...new Set(materialRefs.map(String))].filter(
        (id) => !existing.has(id)
    );
    if (!materialRefs.length) return { sections, changed: false };
    let changed = false;
    if (!sections[0])
        sections[0] = {
            id: "demo-section-1",
            title: "Course Learning Materials",
            modules: []
        };
    sections[0].modules ??= [];
    if (!sections[0].modules[0])
        sections[0].modules[0] = {
            id: "demo-module-1",
            title: "Learning Resources",
            lessons: []
        };
    const unit = sections[0].modules[0];
    unit.lessons ??= [];
    if (!unit.lessons[0])
        unit.lessons[0] = {
            id: "demo-lesson-1",
            title: "Course Resources",
            description: "Synthetic learning resources for frontend testing.",
            required: true,
            materials: []
        };
    let chapterCount = sections.reduce(
        (count, section) => count + (section.modules ?? []).length,
        0
    );
    while (sections.length < DEMO_SECTIONS.length) {
        const index = sections.length;
        sections.push({
            id: `section-${String(index + 1).padStart(2, "0")}`,
            title: DEMO_SECTIONS[index],
            modules: []
        });
        changed = true;
    }
    while (chapterCount < DEMO_CHAPTERS.length) {
        let section = sections.find(
            (candidate) =>
                (candidate.modules ?? []).length <
                DEMO_CHAPTERS.length / DEMO_SECTIONS.length
        );
        if (!section) {
            section = sections.find(
                (candidate) => !(candidate.modules ?? []).length
            );
        }
        if (!section) break;
        const chapterNumber = chapterCount + 1;
        const chapterTitle = DEMO_CHAPTERS[chapterCount];
        section.modules ??= [];
        section.modules.push({
            id: `module-chapter-${String(chapterNumber).padStart(2, "0")}`,
            title: `Chapter ${String(chapterNumber).padStart(2, "0")}: ${chapterTitle}`,
            lessons: [
                {
                    id: `lesson-chapter-${String(chapterNumber).padStart(2, "0")}`,
                    title: chapterTitle,
                    description: `Learn, practice, and apply this part of the course with a short guided activity.`,
                    required: true,
                    materials: []
                }
            ]
        });
        chapterCount += 1;
        changed = true;
    }
    const lessons = sections.flatMap((section) =>
        (section.modules ?? []).flatMap((module) => module.lessons ?? [])
    );
    // Extended demo curricula contain empty lessons. Cover these first, even
    // on reruns where every seed ID is already present in another lesson.
    for (const [index, lesson] of lessons.entries()) {
        if (!lesson.materials?.length) {
            lesson.materials = [
                missing.shift() ??
                    String(materialRefs[index % materialRefs.length])
            ];
            changed = true;
        }
    }
    if (missing.length) {
        lessons[0].materials.push(...missing);
        changed = true;
    }
    return { sections, changed };
}

/**
 * Saves one course's seed changes in a transaction; reruns repair enrollment
 * pins even when the correct snapshot already exists. Immutable history is
 * never updated, and incompatible existing version numbers are not reused.
 * @param {object} input Course, verified material IDs and operation time.
 * @param {object} input.course Selected synthetic course.
 * @param {Array<mongoose.Types.ObjectId>} input.materialRefs Stored material IDs.
 * @param {Date} [input.now] Timestamp for this run.
 * @returns {Promise<object>} Committed row-operation counts and resulting version.
 */
export async function reconcileCourseContentCurriculum({
    course,
    materialRefs,
    now = new Date()
}) {
    const session = await mongoose.startSession();
    let committed;
    try {
        await session.withTransaction(async () => {
            const scope = { org: course.org, course: course._id };
            const result = {
                courseId: String(course._id),
                title: course.title,
                status: course.status,
                materialReferences: new Set(materialRefs.map(String)).size,
                draftsCreated: 0,
                draftContentRowsModified: 0,
                publishedPointerRowsModified: 0,
                snapshotsCreated: 0,
                snapshotsReused: 0,
                enrollmentsPinned: 0,
                enrollmentsAlreadyPinned: 0,
                eligibleEnrollments: 0,
                publishedVersion: 0,
                publication: "draft-only"
            };
            const stored = await CourseMaterial.countDocuments({
                ...scope,
                _id: { $in: materialRefs }
            }).session(session);
            if (stored !== result.materialReferences)
                throw new Error(
                    `Course ${course._id} has missing or foreign seeded material records.`
                );
            let draft = await CourseCurriculum.findOne(scope)
                .session(session)
                .lean();
            const previousVersion = draft?.publishedVersion ?? 0;
            const publishedExpected =
                previousVersion > 0 ||
                ["published", "ongoing", "completed"].includes(course.status);
            const context = { orgId: course.org, courseId: course._id };
            const existingLessons = (draft?.sections ?? []).flatMap((section) =>
                (section.modules ?? []).flatMap(
                    (module) => module.lessons ?? []
                )
            );
            if (
                publishedExpected &&
                existingLessons.length &&
                existingLessons.every((lesson) => lesson.required === false)
            ) {
                await validateCurriculumReferences(context, draft, {
                    publishing: true,
                    session
                });
            }
            const updated = addMaterials(draft?.sections, materialRefs);
            if (!draft) {
                const [created] = await CourseCurriculum.create(
                    [
                        {
                            ...scope,
                            revision: 1,
                            publishedVersion: 0,
                            sections: updated.sections,
                            requiredAssessments: [],
                            updatedBy: course.trainer
                        }
                    ],
                    { session }
                );
                draft = created.toObject();
                result.draftsCreated = 1;
            } else if (updated.changed) {
                const write = await CourseCurriculum.updateOne(
                    { ...scope, _id: draft._id, revision: draft.revision },
                    {
                        $set: {
                            sections: updated.sections,
                            updatedBy: course.trainer,
                            updatedAt: now
                        },
                        $inc: { revision: 1 }
                    },
                    { session, runValidators: true }
                );
                if (write.matchedCount !== 1)
                    throw new Error(
                        `Course ${course._id} curriculum changed concurrently; rerun the seed.`
                    );
                result.draftContentRowsModified = write.modifiedCount;
                draft = await CourseCurriculum.findById(draft._id)
                    .session(session)
                    .lean();
            }
            if (!publishedExpected) {
                committed = result;
                return;
            }
            // Use the application's publication rules, not just Mongoose
            // casting: each lesson needs a resource and assessments must be
            // published. Any failure rolls back this course's transaction.
            await validateCurriculumReferences(context, draft, {
                publishing: true,
                session
            });
            const snapshots = await CurriculumSnapshot.find(scope)
                .sort({ version: 1 })
                .session(session)
                .lean();
            const coversMaterials = (snapshot) => {
                if (!snapshot) return false;
                const references = new Set(
                    inspectCurriculumReferences(snapshot.sections).ids
                );
                return materialRefs.every((id) => references.has(String(id)));
            };
            const isPublishable = async (snapshot) => {
                if (!coversMaterials(snapshot)) return false;
                try {
                    await validateCurriculumReferences(context, snapshot, {
                        publishing: true,
                        session
                    });
                    return true;
                } catch (error) {
                    if (
                        [
                            "CURRICULUM_EMPTY",
                            "CURRICULUM_REFERENCE_INVALID"
                        ].includes(error.code)
                    )
                        return false;
                    throw error;
                }
            };
            let target = snapshots.find(
                (item) => item.version === previousVersion
            );
            if (!(await isPublishable(target))) {
                // Recover a compatible snapshot left by an older interrupted
                // run, but do not publish an unrelated occupied next version.
                const candidates = snapshots.filter(
                    (item) =>
                        item.version > previousVersion &&
                        coversMaterials(item) &&
                        canonical(item.sections) ===
                            canonical(draft.sections) &&
                        canonical(
                            (item.requiredAssessments ?? []).map(String).sort()
                        ) ===
                            canonical(
                                (draft.requiredAssessments ?? [])
                                    .map(String)
                                    .sort()
                            )
                );
                target = undefined;
                for (const candidate of candidates) {
                    if (await isPublishable(candidate)) {
                        target = candidate;
                        break;
                    }
                }
                if (!target) {
                    const version =
                        Math.max(
                            previousVersion,
                            ...snapshots.map((item) => item.version),
                            0
                        ) + 1;
                    const [created] = await CurriculumSnapshot.create(
                        [
                            {
                                ...scope,
                                version,
                                sections: draft.sections,
                                requiredAssessments:
                                    draft.requiredAssessments ?? [],
                                publishedBy: course.trainer,
                                publishedAt: now
                            }
                        ],
                        { session }
                    );
                    target = created.toObject();
                    result.snapshotsCreated = 1;
                } else result.snapshotsReused = 1;
            } else result.snapshotsReused = 1;
            if (target.version !== previousVersion) {
                const write = await CourseCurriculum.updateOne(
                    {
                        ...scope,
                        _id: draft._id,
                        publishedVersion: draft.publishedVersion
                    },
                    {
                        $set: {
                            publishedVersion: target.version,
                            updatedAt: now
                        }
                    },
                    { session, runValidators: true }
                );
                if (write.matchedCount !== 1)
                    throw new Error(
                        `Course ${course._id} publication changed concurrently; rerun the seed.`
                    );
                result.publishedPointerRowsModified = write.modifiedCount;
            }
            const enrollmentScope = {
                ...scope,
                status: { $in: ELIGIBLE_ENROLLMENT_STATUSES }
            };
            result.eligibleEnrollments =
                await Enrollment.countDocuments(enrollmentScope).session(
                    session
                );
            result.enrollmentsAlreadyPinned = await Enrollment.countDocuments({
                ...enrollmentScope,
                curriculumVersion: target.version
            }).session(session);
            // Always reconcile pins, including reruns that create no snapshot.
            const pinned = await Enrollment.updateMany(
                {
                    ...enrollmentScope,
                    curriculumVersion: { $ne: target.version }
                },
                {
                    $set: { curriculumVersion: target.version }
                },
                { session, runValidators: true }
            );
            result.enrollmentsPinned = pinned.modifiedCount;
            result.publishedVersion = target.version;
            result.publication = result.snapshotsCreated ? "created" : "reused";
            committed = result;
        });
        return committed;
    } finally {
        await session.endSession();
    }
}
