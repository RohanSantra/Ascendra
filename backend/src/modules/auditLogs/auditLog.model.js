/**
 * @file auditLog.model.js
 * @module auditLogs/auditLog.model.js
 * @description Defines persistence schemas and indexes for append-only audit events and scoped audit browsing.
 */

/*
 * Audit Log Model
 *
 * Defines the immutable audit-event persistence structure for Ascendra.
 *
 * Audit records capture:
 * - Organization-level and platform-level activity.
 * - Actor identity and role information.
 * - The action and resource affected.
 * - Operation status and severity.
 * - Before/after change snapshots.
 * - Request tracing and source information.
 *
 * Audit logs are designed as append-only records. Existing records must
 * never be modified or deleted through normal Mongoose document or query
 * operations.
 *
 * Tenant isolation is represented through the scope and organizationId
 * fields. Services and repositories must enforce the appropriate scope
 * when retrieving audit records.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/*
 * Audit Log Change Subdocument
 *
 * Stores an individual field-level change associated with an audit event.
 *
 * _id is disabled because each change is descriptive snapshot data rather
 * than an independently managed database entity.
 */
const auditLogChangeSchema = new Schema(
    {
        // Machine-readable field name affected by the operation.
        field: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120
        },

        // Human-readable field label for audit-log presentation.
        label: {
            type: String,
            trim: true,
            maxlength: 200,
            default: null
        },

        // Previous value before the audited operation.
        before: {
            type: Schema.Types.Mixed,
            default: null
        },

        // New value after the audited operation.
        after: {
            type: Schema.Types.Mixed,
            default: null
        }
    },
    {
        _id: false,
        versionKey: false
    }
);

/*
 * Audit Log Schema
 *
 * Represents one recorded event within the platform.
 *
 * The schema supports two independent audit scopes:
 * - organization: activity belonging to a specific organization.
 * - platform: activity concerning platform-level operations.
 *
 * Actor information is stored as a snapshot so historical audit records
 * remain understandable even if the corresponding user profile changes.
 */
const auditLogSchema = new Schema(
    {
        /*
         * Defines the ownership boundary of the audit event.
         * Services must never treat platform and organization records
         * as interchangeable.
         */
        scope: {
            type: String,
            enum: ["organization", "platform"],
            required: true,
            index: true
        },

        // Organization associated with an organization-scoped event.
        // Platform events may leave this field null.
        organizationId: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            default: null,
            index: true
        },

        /*
         * Reference to the user who initiated the event.
         * Nullable because system-generated events may not have a user actor.
         */
        actorId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Identifies whether the event originated from a user or non-user actor.
        actorType: {
            type: String,
            enum: ["user", "system", "service", "platform_admin"],
            required: true
        },

        /*
         * Actor snapshot fields.
         *
         * These values preserve the actor's identity as it was known when
         * the event occurred, independently of future profile modifications.
         */
        actorName: {
            type: String,
            trim: true,
            maxlength: 200,
            default: null
        },

        actorEmail: {
            type: String,
            lowercase: true,
            trim: true,
            maxlength: 254,
            default: null
        },

        actorRole: {
            type: String,
            trim: true,
            maxlength: 80,
            default: null
        },

        // Machine-readable identifier describing the performed operation.
        action: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
            index: true
        },

        // Groups related audit events for filtering and reporting.
        category: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80,
            index: true
        },

        // Human-readable explanation of the recorded operation.
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000
        },

        // Identifies the type of entity affected by the operation.
        resourceType: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },

        // Identifier of the affected resource, stored as a string
        // to support different resource identifier formats.
        resourceId: {
            type: String,
            trim: true,
            default: null,
            maxlength: 120
        },

        // Human-readable name of the affected resource at event time.
        resourceName: {
            type: String,
            trim: true,
            maxlength: 200,
            default: null
        },

        /*
         * Outcome of the attempted operation.
         *
         * success: operation completed.
         * failure: operation was attempted but did not complete.
         * denied: operation was rejected by an authorization or policy check.
         */
        status: {
            type: String,
            enum: ["success", "failure", "denied"],
            required: true
        },

        // Indicates the operational importance of the recorded event.
        severity: {
            type: String,
            enum: ["info", "warning", "critical"],
            required: true
        },

        /*
         * Time at which the audited event occurred.
         *
         * This is distinct from createdAt, which represents when MongoDB
         * persisted the audit record.
         */
        occurredAt: {
            type: Date,
            required: true,
            default: Date.now,
            index: true
        },

        /*
         * Additional structured event context.
         *
         * Mixed allows different modules to attach relevant metadata without
         * requiring every module-specific field to be part of this schema.
         * Services must sanitize sensitive values before persistence.
         */
        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        },

        // Field-level before/after snapshots associated with the event.
        changes: {
            type: [auditLogChangeSchema],
            default: []
        },

        /*
         * Request tracing identifiers.
         *
         * requestId identifies the individual request.
         * correlationId connects related operations across multiple requests
         * or background processing steps.
         */
        requestId: {
            type: String,
            trim: true,
            maxlength: 120,
            default: null
        },

        correlationId: {
            type: String,
            trim: true,
            maxlength: 120,
            default: null
        },

        // Network context captured when available.
        ipAddress: {
            type: String,
            trim: true,
            maxlength: 45,
            default: null
        },

        userAgent: {
            type: String,
            trim: true,
            maxlength: 500,
            default: null
        },

        /*
         * Identifies the origin of the event.
         *
         * This distinguishes browser activity, direct API operations,
         * background processing, internal system operations and integrations.
         */
        source: {
            type: String,
            enum: ["web", "api", "background_job", "system", "integration"],
            required: true
        }
    },
    {
        // Maintains createdAt and updatedAt timestamps.
        timestamps: true,

        // Explicitly retains Mongoose's version key.
        versionKey: "__v",

        /*
         * Enables optimistic concurrency for document saves.
         * This does not replace the append-only protections below.
         */
        optimisticConcurrency: true
    }
);

/*
 * Audit Log Indexes
 *
 * These indexes support the primary audit retrieval patterns:
 * - Organization timelines.
 * - Category and action filtering.
 * - Actor activity history.
 * - Resource history.
 * - Platform-wide timelines.
 * - Request-level tracing.
 *
 * Compound indexes are ordered to support organization/scope filtering
 * followed by chronological or resource-specific retrieval.
 */

// Organization audit timeline.
auditLogSchema.index({ organizationId: 1, occurredAt: -1 });

// Organization audit filtering by category.
auditLogSchema.index({ organizationId: 1, category: 1, occurredAt: -1 });

// Organization audit filtering by action.
auditLogSchema.index({ organizationId: 1, action: 1, occurredAt: -1 });

// Organization audit filtering by actor.
auditLogSchema.index({ organizationId: 1, actorId: 1, occurredAt: -1 });

// History of operations performed on a particular resource.
auditLogSchema.index({
    organizationId: 1,
    resourceType: 1,
    resourceId: 1
});

// Platform and organization scope timelines.
auditLogSchema.index({ scope: 1, occurredAt: -1 });

// Cross-scope actor activity lookup.
auditLogSchema.index({ actorId: 1, occurredAt: -1 });

// Request-level audit event lookup.
auditLogSchema.index({ requestId: 1 });

/*
 * Append-Only Document Protection
 *
 * New audit records may be saved.
 * Existing audit records cannot be saved again through document.save().
 *
 * This prevents ordinary document-level modifications from changing
 * previously persisted audit history.
 */
auditLogSchema.pre("save", function () {
    if (!this.isNew) {
        throw new Error("Audit records are append-only.");
    }
});

/*
 * Append-Only Query Protection
 *
 * Blocks standard Mongoose query operations that could modify or remove
 * existing audit records.
 *
 * These middleware guards are application-level protections. They do not
 * prevent direct MongoDB collection operations, native driver operations,
 * or every possible bulk-write path. Stronger immutability requires
 * additional database permissions and operational controls.
 */
const blockedAuditOperations = [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "replaceOne",
    "findOneAndReplace",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete"
];

for (const operation of blockedAuditOperations) {
    auditLogSchema.pre(operation, function () {
        throw new Error("Audit records are append-only.");
    });
}

/*
 * Reuse the registered model when this module is imported more than once.
 *
 * This avoids OverwriteModelError in environments where modules may be
 * evaluated repeatedly, such as tests or development reloads.
 */
const AuditLog = models.AuditLog || model("AuditLog", auditLogSchema);

/**
 * Defines the exported audit log used by this module.
 */
export default AuditLog;
