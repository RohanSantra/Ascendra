/**
 * @file courseCurriculum.model.js
 * @module courses/curriculum/courseCurriculum.model.js
 * @description Defines persistence schemas and indexes for curriculum drafts and immutable published snapshots.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Defines an individual lesson within a curriculum unit.
 *
 * Lessons use application-managed IDs rather than MongoDB-generated subdocument
 * IDs. Course materials are referenced separately so their lifecycle remains
 * managed by the CourseMaterial model.
 *
 * @type {mongoose.Schema}
 */
const lesson = new Schema(
    {
        id: {
            type: String,
            required: true
        },
        title: {
            type: String,
            required: true,
            maxlength: 200
        },
        description: {
            type: String,
            default: "",
            maxlength: 3000
        },
        required: {
            type: Boolean,
            default: true
        },
        materials: [
            {
                type: Schema.Types.ObjectId,
                ref: "CourseMaterial"
            }
        ]
    },
    { _id: false }
);

/**
 * Defines a curriculum unit containing an ordered collection of lessons.
 *
 * The unit's application-managed ID allows curriculum operations to identify
 * and update individual units without relying on MongoDB subdocument IDs.
 *
 * @type {mongoose.Schema}
 */
const unit = new Schema(
    {
        id: {
            type: String,
            required: true
        },
        title: {
            type: String,
            required: true,
            maxlength: 200
        },
        lessons: [lesson]
    },
    { _id: false }
);

/**
 * Defines a curriculum section containing an ordered collection of units.
 *
 * Sections form the top-level structural grouping of the curriculum.
 *
 * @type {mongoose.Schema}
 */
const section = new Schema(
    {
        id: {
            type: String,
            required: true
        },
        title: {
            type: String,
            required: true,
            maxlength: 200
        },
        modules: [unit]
    },
    { _id: false }
);

/**
 * Defines the mutable curriculum document for a course.
 *
 * Each organization-course pair has one curriculum document. Draft changes
 * update this document, while publishing creates a separate immutable snapshot.
 *
 * `revision` tracks draft changes, whereas `publishedVersion` identifies the
 * most recently published curriculum version.
 *
 * @type {mongoose.Schema}
 */
const curriculumSchema = new Schema(
    {
        org: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
            immutable: true
        },
        course: {
            type: Schema.Types.ObjectId,
            ref: "Course",
            required: true,
            immutable: true
        },
        revision: {
            type: Number,
            required: true,
            default: 1
        },
        publishedVersion: {
            type: Number,
            default: 0
        },
        sections: [section],
        requiredAssessments: [
            {
                type: Schema.Types.ObjectId,
                ref: "Assessment"
            }
        ],
        updatedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Enforces one curriculum draft per course within an organization.
 *
 * The organization field is included to maintain tenant-scoped uniqueness.
 */
curriculumSchema.index({ org: 1, course: 1 }, { unique: true });

/**
 * Defines an immutable, versioned snapshot of a published curriculum.
 *
 * Snapshots preserve the curriculum structure and required assessments that
 * applied when a version was published. This prevents later draft changes from
 * silently changing the learning requirements of already-enrolled learners.
 *
 * The snapshot intentionally has no timestamps or version key. Its publication
 * metadata is captured explicitly through `publishedBy` and `publishedAt`.
 *
 * @type {mongoose.Schema}
 */
const snapshotSchema = new Schema(
    {
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        course: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },
        version: {
            type: Number,
            required: true,
            immutable: true
        },
        sections: {
            type: [section],
            immutable: true
        },
        requiredAssessments: {
            type: [
                {
                    type: Schema.Types.ObjectId,
                    ref: "Assessment"
                }
            ],
            immutable: true
        },
        publishedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },
        publishedAt: {
            type: Date,
            default: Date.now,
            immutable: true
        }
    },
    {
        versionKey: false
    }
);

/**
 * Enforces one published snapshot for each curriculum version within a course
 * and organization.
 */
snapshotSchema.index({ org: 1, course: 1, version: 1 }, { unique: true });

/**
 * Prevents an existing snapshot document from being saved again.
 *
 * New snapshots can be created normally. Once persisted, document save
 * operations are rejected to preserve the published curriculum history.
 */
snapshotSchema.pre("save", function () {
    if (!this.isNew) {
        throw new Error("Published curriculum snapshots are immutable.");
    }
});

/**
 * Blocks query-based mutation and deletion operations on published snapshots.
 *
 * Mongoose's `immutable` field option protects individual fields during normal
 * updates, while these middleware hooks reject the listed document-level
 * mutation operations entirely.
 *
 * @param {string} action - Mongoose query operation to protect.
 */
for (const action of [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "replaceOne",
    "findOneAndReplace",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete"
]) {
    snapshotSchema.pre(action, function () {
        throw new Error("Published curriculum snapshots are immutable.");
    });
}

/**
 * Exports the published curriculum snapshot model.
 *
 * Reuses an already-registered model to avoid Mongoose model recompilation
 * errors during repeated imports or development reloads.
 *
 * @type {mongoose.Model}
 */
export const CurriculumSnapshot =
    models.CurriculumSnapshot || model("CurriculumSnapshot", snapshotSchema);

/**
 * Exports the mutable course curriculum model.
 *
 * Reuses an already-registered model when available.
 *
 * @type {mongoose.Model}
 */
export default models.CourseCurriculum ||
    model("CourseCurriculum", curriculumSchema);
