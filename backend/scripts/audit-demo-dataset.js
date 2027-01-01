#!/usr/bin/env node

/**
 * @file audit-demo-dataset.js
 *
 * Reports actual MongoDB counts for every registered Ascendra Mongoose model,
 * status distributions where available, and high-value relationship gaps.
 * It is read-only and intentionally does not create, update, or delete data.
 *
 * @module scripts/audit-demo-dataset.js
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { disconnectDatabase, env } from "../src/config/index.js";

const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "src",
    "modules"
);

const ELIGIBLE_STATUSES = ["enrolled", "in_progress", "completed"];

const EPHEMERAL_MODELS = new Set([
    "GoogleSignInChallenge",
    "PasswordResetToken",
    "RegistrationChallenge",
    "ProfessionalDocumentUploadIntent",
    "EvidenceUploadIntent",
    "CourseMaterialUploadIntent",
    "OrganizationApplicationUploadIntent",
    "DeadlineDispatch"
]);

const SINGLETON_MODELS = new Set(["GovernanceGuard", "PlatformSettings"]);

/** Logs the duration of a read-only audit stage. */
async function runStage(label, operation) {
    const startedAt = Date.now();
    console.log(`[AUDIT] ${label} started.`);

    try {
        const result = await operation();
        console.log(
            `[AUDIT] ${label} completed in ${(
                (Date.now() - startedAt) /
                1000
            ).toFixed(2)}s.`
        );
        return result;
    } catch (error) {
        console.error(
            `[AUDIT] ${label} failed after ${(
                (Date.now() - startedAt) /
                1000
            ).toFixed(2)}s: ${error?.message ?? "Unknown error"}`
        );
        throw error;
    }
}

/** Recursively discovers model modules so the report follows the backend model tree. */
async function findModelFiles(directory) {
    const entries = await fs.readdir(directory, {
        withFileTypes: true
    });

    const files = [];

    for (const entry of entries) {
        const fullPath = path.join(directory, entry.name);

        if (entry.isDirectory())
            files.push(...(await findModelFiles(fullPath)));
        else if (entry.isFile() && entry.name.endsWith(".model.js"))
            files.push(fullPath);
    }

    return files;
}

/** Imports each model module once to register the complete application model catalogue. */
async function registerModels() {
    const files = await findModelFiles(ROOT);

    for (const file of files.sort()) await import(pathToFileURL(file).href);

    return files.length;
}

async function getStatusDistribution(Model) {
    const statusPath = Model.schema.path("status");
    if (!statusPath)
        return { counts: null, definedStates: [], missingStates: [] };

    const rows = await Model.aggregate([
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 }
            }
        },
        {
            $sort: { _id: 1 }
        }
    ]).option({ allowDiskUse: true });

    const counts = Object.fromEntries(
        rows.map((row) => [row._id ?? "(missing)", row.count])
    );
    const definedStates = statusPath.enumValues ?? [];

    return {
        counts,
        definedStates,
        missingStates: definedStates.filter(
            (status) => (counts[status] ?? 0) === 0
        )
    };
}

async function countAggregation(Model, pipeline) {
    const rows = await Model.aggregate([
        ...pipeline,
        { $count: "count" }
    ]).option({ allowDiskUse: true });
    return rows[0]?.count ?? 0;
}

/**
 * Performs database-wide relationship checks.
 *
 * Aggregations are deliberately staged so that the audit reports which
 * operation is slow instead of launching every expensive aggregation at once.
 *
 * @param {object} curricula Curriculum audit result.
 * @returns {Promise<object>} Relationship report.
 */
async function relationshipAudit(curricula) {
    const Course = mongoose.model("Course");
    const CourseMaterial = mongoose.model("CourseMaterial");
    const Enrollment = mongoose.model("Enrollment");
    const LearningProgress = mongoose.model("LearningProgress");
    const ProfessionalDocument = mongoose.model("ProfessionalDocument");
    const User = mongoose.model("User");
    const Assessment = mongoose.model("Assessment");
    const AssessmentAttempt = mongoose.model("AssessmentAttempt");
    const Certificate = mongoose.model("Certificate");

    const totals = await runStage("Relationship totals", async () => {
        const [
            courses,
            materials,
            enrollments,
            eligibleEnrollments,
            progress,
            professionalDocuments
        ] = await Promise.all([
            Course.countDocuments(),
            CourseMaterial.countDocuments(),
            Enrollment.countDocuments(),
            Enrollment.countDocuments({
                status: { $in: ELIGIBLE_STATUSES }
            }),
            LearningProgress.countDocuments(),
            ProfessionalDocument.countDocuments()
        ]);

        return {
            courses,
            materials,
            enrollments,
            eligibleEnrollments,
            progress,
            professionalDocuments
        };
    });

    const orphanDocuments = await runStage(
        "Professional documents without users",
        async () => {
            const rows = await ProfessionalDocument.aggregate([
                {
                    $lookup: {
                        from: User.collection.name,
                        localField: "user",
                        foreignField: "_id",
                        as: "owner"
                    }
                },
                {
                    $match: {
                        owner: { $eq: [] }
                    }
                },
                {
                    $count: "count"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    const tenantIntegrity = await runStage(
        "Tenant and learning-record ownership",
        async () => {
            const [
                courseMaterialsWithTenantMismatch,
                enrollmentsWithTenantMismatch,
                progressWithTenantMismatch,
                attemptsWithAssessmentMismatch,
                certificatesWithoutCompletedEnrollment
            ] = await Promise.all([
                countAggregation(CourseMaterial, [
                    {
                        $lookup: {
                            from: Course.collection.name,
                            localField: "course",
                            foreignField: "_id",
                            as: "courseRecord"
                        }
                    },
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $gt: [{ $size: "$courseRecord" }, 0] },
                                    {
                                        $ne: [
                                            "$org",
                                            {
                                                $arrayElemAt: [
                                                    "$courseRecord.org",
                                                    0
                                                ]
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    }
                ]),
                countAggregation(Enrollment, [
                    {
                        $lookup: {
                            from: Course.collection.name,
                            localField: "course",
                            foreignField: "_id",
                            as: "courseRecord"
                        }
                    },
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $gt: [{ $size: "$courseRecord" }, 0] },
                                    {
                                        $ne: [
                                            "$org",
                                            {
                                                $arrayElemAt: [
                                                    "$courseRecord.org",
                                                    0
                                                ]
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    }
                ]),
                countAggregation(LearningProgress, [
                    {
                        $lookup: {
                            from: Enrollment.collection.name,
                            localField: "enrollment",
                            foreignField: "_id",
                            as: "enrollmentRecord"
                        }
                    },
                    {
                        $lookup: {
                            from: CourseMaterial.collection.name,
                            localField: "material",
                            foreignField: "_id",
                            as: "materialRecord"
                        }
                    },
                    {
                        $match: {
                            $expr: {
                                $or: [
                                    {
                                        $and: [
                                            {
                                                $gt: [
                                                    {
                                                        $size: "$enrollmentRecord"
                                                    },
                                                    0
                                                ]
                                            },
                                            {
                                                $or: [
                                                    {
                                                        $ne: [
                                                            "$org",
                                                            {
                                                                $arrayElemAt: [
                                                                    "$enrollmentRecord.org",
                                                                    0
                                                                ]
                                                            }
                                                        ]
                                                    },
                                                    {
                                                        $ne: [
                                                            "$course",
                                                            {
                                                                $arrayElemAt: [
                                                                    "$enrollmentRecord.course",
                                                                    0
                                                                ]
                                                            }
                                                        ]
                                                    },
                                                    {
                                                        $ne: [
                                                            "$trainee",
                                                            {
                                                                $arrayElemAt: [
                                                                    "$enrollmentRecord.trainee",
                                                                    0
                                                                ]
                                                            }
                                                        ]
                                                    }
                                                ]
                                            }
                                        ]
                                    },
                                    {
                                        $and: [
                                            {
                                                $gt: [
                                                    {
                                                        $size: "$materialRecord"
                                                    },
                                                    0
                                                ]
                                            },
                                            {
                                                $or: [
                                                    {
                                                        $ne: [
                                                            "$org",
                                                            {
                                                                $arrayElemAt: [
                                                                    "$materialRecord.org",
                                                                    0
                                                                ]
                                                            }
                                                        ]
                                                    },
                                                    {
                                                        $ne: [
                                                            "$course",
                                                            {
                                                                $arrayElemAt: [
                                                                    "$materialRecord.course",
                                                                    0
                                                                ]
                                                            }
                                                        ]
                                                    }
                                                ]
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    }
                ]),
                countAggregation(AssessmentAttempt, [
                    {
                        $lookup: {
                            from: Assessment.collection.name,
                            localField: "assessment",
                            foreignField: "_id",
                            as: "assessmentRecord"
                        }
                    },
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    {
                                        $gt: [{ $size: "$assessmentRecord" }, 0]
                                    },
                                    {
                                        $or: [
                                            {
                                                $ne: [
                                                    "$org",
                                                    {
                                                        $arrayElemAt: [
                                                            "$assessmentRecord.org",
                                                            0
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                $ne: [
                                                    "$course",
                                                    {
                                                        $arrayElemAt: [
                                                            "$assessmentRecord.course",
                                                            0
                                                        ]
                                                    }
                                                ]
                                            }
                                        ]
                                    }
                                ]
                            }
                        }
                    }
                ]),
                countAggregation(Certificate, [
                    {
                        $lookup: {
                            from: Enrollment.collection.name,
                            let: {
                                orgId: "$org",
                                courseId: "$course",
                                traineeId: "$trainee",
                                curriculumVersion: "$curriculumVersion"
                            },
                            pipeline: [
                                {
                                    $match: {
                                        $expr: {
                                            $and: [
                                                { $eq: ["$org", "$$orgId"] },
                                                {
                                                    $eq: [
                                                        "$course",
                                                        "$$courseId"
                                                    ]
                                                },
                                                {
                                                    $eq: [
                                                        "$trainee",
                                                        "$$traineeId"
                                                    ]
                                                },
                                                {
                                                    $eq: [
                                                        "$status",
                                                        "completed"
                                                    ]
                                                },
                                                {
                                                    $eq: [
                                                        "$curriculumVersion",
                                                        "$$curriculumVersion"
                                                    ]
                                                }
                                            ]
                                        }
                                    }
                                },
                                { $limit: 1 }
                            ],
                            as: "completedEnrollment"
                        }
                    },
                    {
                        $match: {
                            completedEnrollment: { $eq: [] }
                        }
                    }
                ])
            ]);

            return {
                courseMaterialsWithTenantMismatch,
                enrollmentsWithTenantMismatch,
                progressWithTenantMismatch,
                attemptsWithAssessmentMismatch,
                certificatesWithoutCompletedEnrollment
            };
        }
    );

    const coursesWithoutMaterials = await runStage(
        "Courses without materials",
        async () => {
            const rows = await Course.aggregate([
                {
                    $match: {
                        status: { $ne: "cancelled" }
                    }
                },
                {
                    $lookup: {
                        from: CourseMaterial.collection.name,
                        let: {
                            courseId: "$_id"
                        },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $eq: ["$course", "$$courseId"]
                                    }
                                }
                            },
                            {
                                $limit: 1
                            }
                        ],
                        as: "materials"
                    }
                },
                {
                    $match: {
                        materials: { $eq: [] }
                    }
                },
                {
                    $count: "count"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    const materialsWithoutCourse = await runStage(
        "Materials without courses",
        async () => {
            const rows = await CourseMaterial.aggregate([
                {
                    $lookup: {
                        from: Course.collection.name,
                        localField: "course",
                        foreignField: "_id",
                        as: "courseRecord"
                    }
                },
                {
                    $match: {
                        courseRecord: { $eq: [] }
                    }
                },
                {
                    $count: "count"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    const progressWithoutEnrollment = await runStage(
        "Progress without enrollments",
        async () => {
            const rows = await LearningProgress.aggregate([
                {
                    $lookup: {
                        from: Enrollment.collection.name,
                        localField: "enrollment",
                        foreignField: "_id",
                        as: "enrollmentRecord"
                    }
                },
                {
                    $match: {
                        enrollmentRecord: { $eq: [] }
                    }
                },
                {
                    $count: "count"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    const progressWithoutMaterial = await runStage(
        "Progress without materials",
        async () => {
            const rows = await LearningProgress.aggregate([
                {
                    $lookup: {
                        from: CourseMaterial.collection.name,
                        localField: "material",
                        foreignField: "_id",
                        as: "materialRecord"
                    }
                },
                {
                    $match: {
                        materialRecord: { $eq: [] }
                    }
                },
                {
                    $count: "count"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    const duplicateEnrollmentMaterialPairs = await runStage(
        "Duplicate learning progress pairs",
        async () => {
            const rows = await LearningProgress.aggregate([
                {
                    $group: {
                        _id: {
                            org: "$org",
                            course: "$course",
                            trainee: "$trainee",
                            material: "$material"
                        },
                        count: { $sum: 1 }
                    }
                },
                {
                    $match: {
                        count: { $gt: 1 }
                    }
                },
                {
                    $count: "duplicatePairs"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.duplicatePairs ?? 0;
        }
    );

    /*
     * Both coverage calculations join on tenant and course. This prevents
     * materials belonging to another organization from inflating expected
     * enrollment-material pairs.
     */
    const expectedEligibleMaterialPairs = await runStage(
        "Expected eligible enrollment-material pairs",
        async () => {
            const rows = await Enrollment.aggregate([
                {
                    $match: {
                        status: { $in: ELIGIBLE_STATUSES }
                    }
                },
                {
                    $lookup: {
                        from: CourseMaterial.collection.name,
                        let: {
                            enrollmentOrg: "$org",
                            enrollmentCourse: "$course"
                        },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $and: [
                                            {
                                                $eq: ["$org", "$$enrollmentOrg"]
                                            },
                                            {
                                                $eq: [
                                                    "$course",
                                                    "$$enrollmentCourse"
                                                ]
                                            }
                                        ]
                                    }
                                }
                            },
                            {
                                $project: {
                                    _id: 1
                                }
                            }
                        ],
                        as: "courseMaterials"
                    }
                },
                {
                    $project: {
                        pairCount: {
                            $size: "$courseMaterials"
                        }
                    }
                },
                {
                    $group: {
                        _id: null,
                        count: { $sum: "$pairCount" }
                    }
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    const missingEligiblePairs = await runStage(
        "Missing eligible enrollment-material progress pairs",
        async () => {
            const rows = await Enrollment.aggregate([
                {
                    $match: {
                        status: { $in: ELIGIBLE_STATUSES }
                    }
                },
                {
                    $lookup: {
                        from: CourseMaterial.collection.name,
                        let: {
                            enrollmentOrg: "$org",
                            enrollmentCourse: "$course"
                        },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $and: [
                                            {
                                                $eq: ["$org", "$$enrollmentOrg"]
                                            },
                                            {
                                                $eq: [
                                                    "$course",
                                                    "$$enrollmentCourse"
                                                ]
                                            }
                                        ]
                                    }
                                }
                            },
                            {
                                $project: {
                                    _id: 1
                                }
                            }
                        ],
                        as: "courseMaterials"
                    }
                },
                {
                    $unwind: "$courseMaterials"
                },
                {
                    $lookup: {
                        from: LearningProgress.collection.name,
                        let: {
                            enrollmentId: "$_id",
                            enrollmentOrg: "$org",
                            enrollmentCourse: "$course",
                            enrollmentTrainee: "$trainee",
                            materialId: "$courseMaterials._id"
                        },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $and: [
                                            {
                                                $eq: ["$org", "$$enrollmentOrg"]
                                            },
                                            {
                                                $eq: [
                                                    "$course",
                                                    "$$enrollmentCourse"
                                                ]
                                            },
                                            {
                                                $eq: [
                                                    "$trainee",
                                                    "$$enrollmentTrainee"
                                                ]
                                            },
                                            {
                                                $eq: [
                                                    "$material",
                                                    "$$materialId"
                                                ]
                                            },
                                            {
                                                $eq: [
                                                    "$enrollment",
                                                    "$$enrollmentId"
                                                ]
                                            }
                                        ]
                                    }
                                }
                            },
                            {
                                $limit: 1
                            },
                            {
                                $project: {
                                    _id: 1
                                }
                            }
                        ],
                        as: "progressRow"
                    }
                },
                {
                    $match: {
                        progressRow: { $eq: [] }
                    }
                },
                {
                    $count: "count"
                }
            ]).option({ allowDiskUse: true });

            return rows[0]?.count ?? 0;
        }
    );

    return {
        totals,
        coverage: {
            coursesWithoutMaterials,
            materialsWithoutCourse,
            progressWithoutEnrollment,
            progressWithoutMaterial,
            duplicateEnrollmentMaterialPairs,
            expectedEligibleEnrollmentMaterialPairs:
                expectedEligibleMaterialPairs,
            missingEligibleEnrollmentMaterialProgressRows: missingEligiblePairs,
            professionalDocumentsWithoutUser: orphanDocuments
        },
        tenantIntegrity,
        curricula,
        note: "Progress coverage is evaluated per eligible enrollment-material pair within the same organization and course. Curriculum checks distinguish current and pinned seed coverage from legitimate historical versions."
    };
}

/** Parses read-only audit scope; no write/upload options are accepted. */
export function parseAuditArgs(argv) {
    const options = {
        dataset: "ascendra-demo-v1",
        maxCourses: 0,
        json: false
    };

    for (let index = 0; index < argv.length; index += 1) {
        const [name, ...inline] = argv[index].split("=");

        if (name === "--json" && !inline.length) options.json = true;
        else if ((name === "--help" || name === "-h") && !inline.length)
            options.help = true;
        else if (name === "--dataset" || name === "--max-courses") {
            const value = inline.length ? inline.join("=") : argv[++index];

            if (!value || value.startsWith("--"))
                throw new Error(`Missing value for ${name}.`);

            if (name === "--dataset") options.dataset = value;
            else options.maxCourses = Number(value);
        } else {
            throw new Error(
                `Unknown audit argument: ${argv[index]}. In PowerShell use npm.cmd run audit:demo -- --max-courses=5 --json.`
            );
        }
    }

    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset))
        throw new Error("Invalid --dataset namespace.");

    if (
        !Number.isInteger(options.maxCourses) ||
        options.maxCourses < 0 ||
        options.maxCourses > 10000
    )
        throw new Error(
            "--max-courses must be 0 (all) or an integer up to 10000."
        );

    return options;
}

/**
 * Audits real model counts and scoped curriculum relationships without writes.
 *
 * @param {object} [options] Dataset, course limit, output and optional connection URI.
 * @returns {Promise<object|void>} Audit report, or help output.
 */
export async function auditDemoDataset({
    dataset = "ascendra-demo-v1",
    maxCourses = 0,
    json = false,
    print = true,
    help = false,
    connectionUri = env.database.uri
} = {}) {
    if (help) {
        console.log(
            "Read-only dataset audit: npm.cmd run audit:demo -- --dataset=ascendra-demo-v1 --max-courses=5 --json\nOmit --max-courses to audit all eligible demo courses. Model totals remain database-wide."
        );
        return;
    }

    if (env.nodeEnv === "production")
        throw new Error(
            "Refusing to audit this demo dataset in production mode."
        );

    await runStage("MongoDB connection", async () => {
        await mongoose.connect(connectionUri, {
            autoCreate: false,
            autoIndex: false,
            serverSelectionTimeoutMS: 5000,
            connectTimeoutMS: 5000,
            socketTimeoutMS: 45000
        });
    });

    try {
        const databaseName = mongoose.connection.name;

        if (/prod|production|live/i.test(databaseName))
            throw new Error(
                `Refusing production-looking database '${databaseName}'.`
            );

        await runStage("Model registration", registerModels);

        const modelNames = Object.keys(mongoose.models).sort();
        const report = [];

        await runStage(
            `Model counts and status distributions (${modelNames.length} models)`,
            async () => {
                for (let index = 0; index < modelNames.length; index += 1) {
                    const name = modelNames[index];
                    const Model = mongoose.model(name);

                    const count = await Model.countDocuments();

                    const category = EPHEMERAL_MODELS.has(name)
                        ? "ephemeral - workflow generated"
                        : SINGLETON_MODELS.has(name)
                          ? "singleton - intentionally one"
                          : "durable / operational";

                    const statuses = await getStatusDistribution(Model);

                    report.push({
                        model: name,
                        collection: Model.collection.name,
                        count,
                        category,
                        statuses: statuses.counts,
                        statusCoverage: {
                            definedStates: statuses.definedStates,
                            missingStates: statuses.missingStates
                        }
                    });

                    console.log(
                        `[AUDIT] Model ${index + 1}/${modelNames.length}: ${name} (${count})`
                    );
                }
            }
        );

        const { auditCourseCurricula } =
            await import("./lib/course-curriculum-integrity.js");

        const curricula = await runStage(
            `Curriculum integrity (${dataset}, maxCourses=${maxCourses || "all"})`,
            () => auditCourseCurricula({ dataset, maxCourses })
        );

        const relationships = await relationshipAudit(curricula);

        const output = {
            generatedAt: new Date().toISOString(),
            database: databaseName,
            registeredModelCount: report.length,
            models: report,
            relationships
        };

        if (print) {
            console.log("\nASCENDRA DATABASE DATASET AUDIT");
            console.log(`Database: ${databaseName}`);
            console.log(`Registered models audited: ${report.length}`);

            console.log("\nMODEL COUNTS");

            console.table(
                report.map(({ model, count, category }) => ({
                    model,
                    count,
                    category
                }))
            );

            console.log("\nRELATIONSHIP CHECKS");

            console.log(
                JSON.stringify(
                    {
                        ...relationships,
                        curricula: {
                            ...curricula,
                            courses: undefined
                        }
                    },
                    null,
                    2
                )
            );

            console.log("\nCURRICULUM COVERAGE");

            console.table(
                curricula.courses.map((item) => ({
                    course: item.courseId,
                    status: item.status,
                    seededMaterials: item.seededMaterialCount,
                    publishedVersion: item.draft?.publishedVersion ?? null,
                    eligibleEnrollments: item.eligibleEnrollments,
                    versionGaps:
                        item.unassignedEnrollmentVersions +
                        item.missingPinnedSnapshots +
                        item.pinnedSnapshotsMissingSeededMaterials,
                    issues: item.issues.join(", ") || "none"
                }))
            );

            console.log("\nNo database records were modified.");

            if (json) console.log(`\nAUDIT_JSON=${JSON.stringify(output)}`);
        }

        return output;
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    Promise.resolve()
        .then(() => auditDemoDataset(parseAuditArgs(process.argv.slice(2))))
        .catch((error) => {
            console.error(
                "\nDataset audit failed:",
                error?.message || "Audit connection failed."
            );
            process.exitCode = 1;
        });
}
