/**
 * @file membershipHistory.model.js
 * @module organizationMemberships/history/membershipHistory.model.js
 * @description Defines the append-only Mongoose model for organization
 * membership lifecycle history.
 *
 * Each document represents an immutable historical event associated with
 * an organization membership, including its action, actor, timestamp, and
 * before-and-after lifecycle snapshots.
 *
 * Historical records preserve previous membership periods and transitions
 * for auditing and traceability, even when the current membership record
 * is reused for a subsequent membership lifecycle.
 *
 * The schema enforces immutable fields and uses Mongoose middleware to
 * reject ordinary application-level update and deletion operations.
 *
 * @security Historical membership records must never be modified or deleted
 * through application workflows. All lifecycle changes must create new
 * history records rather than overwrite existing snapshots.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * @name membershipHistoryStateSchema
 * @description Defines an immutable snapshot of the membership lifecycle
 * state at a particular point in time.
 *
 * This embedded schema captures role, approval status, lifecycle timestamps,
 * responsible actors, and reasons associated with membership transitions.
 *
 * It intentionally has no independent MongoDB document identifier because
 * snapshots are embedded directly inside MembershipHistory records.
 */
const state = new Schema(
    {
        role: {
            type: String,
            enum: ["admin", "trainer", "trainee"],
            required: true
        },
        status: {
            type: String,
            enum: ["pending", "approved", "rejected", "suspended"],
            required: true
        },
        requestedAt: Date,
        joinedAt: Date,
        approvedAt: Date,
        approvedBy: Schema.Types.ObjectId,
        rejectedAt: Date,
        rejectedBy: Schema.Types.ObjectId,
        rejectionReason: String,
        suspendedAt: Date,
        suspendedBy: Schema.Types.ObjectId,
        endedAt: Date,
        endedBy: Schema.Types.ObjectId,
        endReason: String
    },
    {
        _id: false
    }
);

/**
 * @name membershipHistorySchema
 * @description Defines immutable historical membership lifecycle events.
 *
 * Every record identifies the organization, user, membership, action,
 * and actor responsible for the transition. The before and after fields
 * preserve the membership state surrounding the recorded action.
 *
 * All lifecycle event fields are immutable to prevent historical records
 * from being rewritten after creation.
 */
const schema = new Schema(
    {
        /**
         * Organization associated with the historical membership event.
         */
        org: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * User whose organization membership lifecycle changed.
         */
        user: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Original membership document associated with this event.
         *
         * This reference remains stable across historical snapshots,
         * including when the current membership record is reused.
         */
        membership: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true
        },

        /**
         * Lifecycle action represented by this historical record.
         */
        action: {
            type: String,
            enum: [
                "created",
                "requested",
                "rejoined",
                "approved",
                "rejected",
                "correction_requested",
                "suspended",
                "ended",
                "role_changed"
            ],
            required: true,
            immutable: true
        },

        /**
         * User account responsible for performing the lifecycle action.
         */
        actor: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        /**
         * Actor display name captured at event creation.
         *
         * Storing the name preserves historical attribution even if the
         * actor later changes their profile or their account is removed.
         */
        actorName: {
            type: String,
            default: "Former account",
            immutable: true
        },

        /**
         * Actor's role at the time the lifecycle action occurred.
         */
        actorRole: {
            type: String,
            default: null,
            immutable: true
        },

        /**
         * Applicant-facing guidance recorded when an administrator requests
         * corrections to a pending application.
         */
        feedback: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null,
            immutable: true
        },

        /**
         * Membership state immediately before the recorded action.
         *
         * Null is permitted for lifecycle events that do not have a
         * meaningful previous membership state.
         */
        before: {
            type: state,
            default: null,
            immutable: true
        },

        /**
         * Membership state immediately after the recorded action.
         *
         * Required to ensure every historical event captures its resulting
         * lifecycle state.
         */
        after: {
            type: state,
            required: true,
            immutable: true
        },

        /**
         * Timestamp indicating when the historical event occurred.
         */
        occurredAt: {
            type: Date,
            required: true,
            default: Date.now,
            immutable: true
        }
    },
    {
        versionKey: false
    }
);

/**
 * @index Organization membership history timeline.
 * @description Supports retrieving historical events for a user within
 * an organization, ordered by occurrence time and document identifier.
 *
 * The descending timestamp and identifier ordering supports deterministic
 * pagination when multiple events share the same timestamp.
 */
schema.index({
    org: 1,
    user: 1,
    occurredAt: -1,
    _id: -1
});

/**
 * @index Membership lifecycle history.
 * @description Supports retrieving the complete chronological history
 * associated with a particular membership document.
 */
schema.index({
    membership: 1,
    occurredAt: 1
});

/**
 * @middleware save
 * @description Prevents saving changes to an existing historical document.
 *
 * New history records are allowed, but existing records cannot be
 * modified through document save operations.
 */
schema.pre("save", function () {
    if (!this.isNew) {
        throw new Error("Membership history is append-only.");
    }
});

/**
 * @middleware deleteOne
 * @description Prevents deletion through document-level deleteOne operations.
 */
schema.pre(
    "deleteOne",
    {
        document: true,
        query: false
    },
    function () {
        throw new Error("Membership history is append-only.");
    }
);

/**
 * @middleware query and bulk operations
 * @description Rejects ordinary Mongoose query-based updates, replacements,
 * deletions, and bulk writes against historical membership records.
 *
 * This prevents application workflows from rewriting or removing
 * previously recorded lifecycle events.
 *
 * These middleware protections apply to the registered Mongoose operations;
 * they do not replace database-level access controls.
 */
for (const operation of [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "findOneAndReplace",
    "replaceOne",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete",
    "bulkWrite"
]) {
    schema.pre(operation, function () {
        throw new Error("Membership history is append-only.");
    });
}

/**
 * @name MembershipHistory
 * @description Registers or reuses the MembershipHistory Mongoose model.
 *
 * Reusing an existing model prevents OverwriteModelError when this module
 * is imported multiple times during application initialization or
 * development reloads.
 *
 * @returns {import("mongoose").Model} MembershipHistory model.
 */
const MembershipHistory =
    models.MembershipHistory || model("MembershipHistory", schema);

export default MembershipHistory;
