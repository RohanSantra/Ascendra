/**
 * @file professionalProfile.model.js
 * @description Defines the user's professional profile document.
 *
 * A professional profile stores career information independently of the
 * global User identity. It is not an organization-specific profile.
 *
 * The revision field supports optimistic concurrency for profile updates.
 *
 * @module users/professionalProfile/professionalProfile.model.js
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Represents an academic or professional qualification.
 *
 * @name qualificationSchema
 */
const qualificationSchema = new Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 200
        },
        institution: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 200
        },
        year: {
            type: Number,
            required: true,
            min: 1900,
            max: new Date().getUTCFullYear() + 10
        }
    },
    {
        _id: false,
        versionKey: false
    }
);

/**
 * Represents a professional experience entry.
 *
 * Dates are stored as YYYY-MM-DD strings to preserve date-only values
 * without introducing timezone shifts.
 *
 * @name experienceSchema
 */
const experienceSchema = new Schema(
    {
        organization: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 200
        },
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 200
        },
        startDate: {
            type: String,
            required: true,
            match: /^\d{4}-\d{2}-\d{2}$/
        },
        endDate: {
            type: String,
            default: null,
            match: /^\d{4}-\d{2}-\d{2}$/
        }
    },
    {
        _id: false,
        versionKey: false
    }
);

/**
 * Stores a user's professional profile and career information.
 *
 * The unique user index enforces one professional profile per global
 * user identity. The user reference is immutable after creation.
 *
 * @name professionalProfileSchema
 */
const professionalProfileSchema = new Schema(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true
        },

        revision: {
            type: Number,
            required: true,
            default: 1,
            min: 1
        },

        headline: {
            type: String,
            trim: true,
            maxlength: 200,
            default: ""
        },

        bio: {
            type: String,
            trim: true,
            maxlength: 3000,
            default: ""
        },

        qualifications: {
            type: [qualificationSchema],
            default: []
        },

        experience: {
            type: [experienceSchema],
            default: []
        },

        skills: {
            type: [
                {
                    type: String,
                    trim: true,
                    minlength: 1,
                    maxlength: 200
                }
            ],
            default: []
        },

        interests: {
            type: [
                {
                    type: String,
                    trim: true,
                    minlength: 1,
                    maxlength: 200
                }
            ],
            default: []
        }
    },
    {
        timestamps: true,
        versionKey: false,
        strict: "throw"
    }
);

/**
 * Enforces one professional profile per user and supports direct
 * profile retrieval by the authenticated user.
 */
professionalProfileSchema.index(
    { user: 1 },
    {
        unique: true,
        name: "professional_profile_user_unique"
    }
);

const ProfessionalProfile =
    models.ProfessionalProfile ||
    model("ProfessionalProfile", professionalProfileSchema);

export default ProfessionalProfile;
