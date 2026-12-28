/**
 * @file platformSettings.model.js
 * @description Defines the Mongoose schema and model for global platform
 * configuration managed by authorized platform administrators.
 *
 * Platform settings control application-wide behavior, including:
 * - Platform support contact information.
 * - Whether new organization applications are accepted.
 * - Categories available when creating support issues or reports.
 * - Revision tracking for settings updates.
 *
 * This is a platform-level configuration model, not an organization
 * tenant-settings model. Its records must not be exposed through
 * organization-level settings APIs.
 *
 * @module settings/platformSettings.model.js
 */

import mongoose from "mongoose";

const demoAccessSchema = new mongoose.Schema(
    {
        enabled: { type: Boolean, default: false },
        roles: {
            platform_admin: { type: Boolean, default: false },
            organization_admin: { type: Boolean, default: false },
            trainer: { type: Boolean, default: false },
            trainee: { type: Boolean, default: false }
        },
        entryPoints: {
            landing: { type: Boolean, default: false },
            login: { type: Boolean, default: false },
            registration: { type: Boolean, default: false },
            workspace: { type: Boolean, default: false }
        }
    },
    { _id: false, versionKey: false }
);

/**
 * Defines the persisted structure and validation rules for platform
 * configuration.
 *
 * The unique immutable key identifies the singleton platform settings
 * record. The application should retrieve or initialize this record
 * consistently rather than creating separate records for different
 * organizations.
 */
const platformSettingsSchema = new mongoose.Schema(
    {
        /**
         * Identifies the global platform settings record.
         *
         * Defaults to "platform" and cannot be modified after creation.
         * The unique index prevents multiple records with the same key.
         */
        key: {
            type: String,
            default: "platform",
            unique: true,
            immutable: true
        },

        /**
         * Monotonically increasing settings revision.
         *
         * Allows the application to track configuration changes and
         * identify which revision of the platform settings is current.
         */
        revision: {
            type: Number,
            default: 1
        },

        /**
         * Platform-wide support contact email address.
         *
         * An empty string indicates that no support email has been
         * configured.
         */
        supportEmail: {
            type: String,
            default: ""
        },

        /**
         * Controls whether organization applications can be submitted.
         *
         * This is a global application-level switch. When disabled,
         * organization application submission should be rejected by
         * the appropriate authorization/business-rule middleware.
         */
        allowOrganizationApplications: {
            type: Boolean,
            default: true
        },

        demoAccess: {
            type: demoAccessSchema,
            default: () => ({})
        },

        /**
         * Supported platform issue categories.
         *
         * Used to provide a consistent set of categories across platform
         * support and reporting workflows.
         */
        issueCategories: {
            type: [String],
            default: [
                "technical",
                "authentication",
                "upload_download",
                "video",
                "course",
                "assessment",
                "enrollment",
                "organization_access",
                "permissions",
                "security",
                "privacy",
                "data_exposure",
                "misconduct",
                "complaint",
                "suggestion",
                "other"
            ]
        },

        /**
         * Platform administrator responsible for the latest settings update.
         *
         * References the User model to preserve an audit-related association.
         * Authorization must be enforced by the service/controller layer;
         * this reference alone does not establish administrator privileges.
         */
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        }
    },
    {
        // Automatically maintains createdAt and updatedAt timestamps.
        timestamps: true,

        // The application uses the explicit revision field instead of
        // Mongoose's default __v version key.
        versionKey: false
    }
);

/**
 * Registers the PlatformSettings model.
 *
 * Reuses an existing model registration during development reloads to
 * prevent Mongoose OverwriteModelError exceptions.
 */
const PlatformSettings =
    mongoose.models.PlatformSettings ||
    mongoose.model("PlatformSettings", platformSettingsSchema);

export default PlatformSettings;
