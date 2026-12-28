/**
 * @file user.model.js
 * @module auth/user.model.js
 * @description Defines persistence schemas and indexes for global user identities.
 */

import { installBusinessEventHooks } from "../notifications/events/businessEventHooks.js";
import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Stores metadata for a user's uploaded profile image.
 *
 * The actual file is stored outside MongoDB. This subdocument
 * stores only the information required to locate and validate it.
 *
 * @name profileImageSchema
 */
const profileImageSchema = new Schema(
    {
        originalName: {
            type: String,
            trim: true,
            maxlength: 255
        },

        storageProvider: {
            type: String,
            enum: ["local", "cloudinary", "s3"]
        },

        storageKey: {
            type: String,
            trim: true
        },

        mimeType: {
            type: String,
            trim: true
        },

        size: {
            type: Number,
            min: 1
        },

        checksum: {
            type: String,
            trim: true
        },

        uploadedAt: {
            type: Date
        }
    },
    {
        _id: false,
        versionKey: false
    }
);

const demoAccessSchema = new Schema(
    {
        enabled: { type: Boolean, default: false, required: true },
        role: {
            type: String,
            enum: [
                "platform_admin",
                "organization_admin",
                "trainer",
                "trainee"
            ],
            default: null
        },
        organization: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            default: null
        },
        recommended: { type: Boolean, default: false, required: true },
        recommendation: {
            type: String,
            trim: true,
            maxlength: 240,
            default: ""
        }
    },
    { _id: false, versionKey: false }
);

/**
 * Represents a registered Ascendra user.
 *
 * A user is a global identity and can belong to multiple
 * organisations through OrganizationMembership records.
 *
 * The platformRole field is reserved for platform-level
 * permissions. Organisation-specific roles and approval
 * statuses are managed through OrganizationMembership.
 *
 * @name userSchema
 */
const userSchema = new Schema(
    {
        firstName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 60
        },

        lastName: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 60
        },

        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            maxlength: 254
        },

        passwordHash: {
            type: String,
            select: false
        },

        /** Stable Google subject identifier; provider tokens themselves are never stored. */
        googleSubject: {
            type: String,
            trim: true,
            maxlength: 255,
            select: false
        },

        /** Set only after a single-use registration code or a verified Google claim. */
        emailVerifiedAt: {
            type: Date,
            default: null
        },

        phone: {
            type: String,
            trim: true,
            maxlength: 20
        },

        profileImage: {
            type: profileImageSchema,
            default: null
        },

        /**
         * Global platform-level role.
         *
         * Organisation-level roles must never be stored here.
         */
        platformRole: {
            type: String,
            enum: ["user", "platform_admin"],
            default: "user",
            required: true
        },
        platformPermissions: {
            type: [
                {
                    type: String,
                    enum: [
                        "manage_administrators",
                        "manage_settings",
                        "confidential_cases"
                    ]
                }
            ],
            default: []
        },
        /** Explicit allowlist metadata for the public demo explorer. */
        demoAccess: {
            type: demoAccessSchema,
            default: () => ({ enabled: false })
        },
        // Internal serialization point for platform-role and tenant-grant transactions.
        // Missing legacy values are initialized by $inc; never exposed by auth projections.
        authorizationRevision: {
            type: Number,
            default: 0,
            min: 0,
            select: false
        },

        status: {
            type: String,
            enum: ["active", "suspended", "deactivated"],
            default: "active",
            required: true
        },

        lastLoginAt: {
            type: Date,
            default: null
        },

        passwordChangedAt: {
            type: Date,
            default: null
        },

        /** Single-use code hash for confirming an authenticated password change. */
        passwordChangeCodeHash: {
            type: String,
            select: false
        },

        passwordChangeCodeAttempts: {
            type: Number,
            default: 0,
            min: 0,
            max: 5,
            select: false
        },

        passwordChangeCodeExpiresAt: {
            type: Date,
            select: false
        },

        /** Short window opened only after the password-change email code is accepted. */
        passwordChangeAuthorizedUntil: {
            type: Date,
            select: false
        }
    },
    {
        timestamps: true,
        versionKey: "__v",
        optimisticConcurrency: true
    }
);

/**
 * Ensures email uniqueness after normalization.
 *
 * Email is globally unique because one person must have
 * one account even when they belong to multiple organisations.
 */
userSchema.index(
    { email: 1 },
    {
        unique: true,
        name: "user_email_unique"
    }
);
userSchema.index(
    { googleSubject: 1 },
    {
        unique: true,
        sparse: true,
        name: "user_google_subject_unique"
    }
);
userSchema.index(
    { "demoAccess.enabled": 1, "demoAccess.role": 1, status: 1 },
    { name: "user_demo_access_role_status" }
);

installBusinessEventHooks(userSchema, {
    domain: "account",
    recipient: "_id",
    category: "security",
    title: "Account",
    path: "/workspace/account-settings",
    account: true,
    critical: true,
    watch: ["passwordChangedAt", "platformRole"]
});

const User = models.User || model("User", userSchema);

/**
 * Defines the exported user used by this module.
 */
export default User;
