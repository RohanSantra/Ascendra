/**
 * @file registrationChallenge.model.js
 * @module auth/registrationChallenge.model.js
 * @description Stores only short-lived keyed email-OTP challenges for signup.
 */

import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Short-lived email-ownership challenge for public account registration.
 *
 * Passwords and profile names are intentionally not persisted until the
 * claimant proves inbox access. Only a keyed OTP digest is stored.
 */
const registrationChallengeSchema = new Schema(
    {
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            maxlength: 254
        },
        challengeId: {
            type: String,
            required: true,
            minlength: 64,
            maxlength: 64
        },
        codeHash: {
            type: String,
            required: true,
            minlength: 64,
            maxlength: 64,
            select: false
        },
        googleIdentity: {
            type: new Schema(
                {
                    subject: { type: String, required: true, maxlength: 255 },
                    proofHash: { type: String, required: true },
                    firstName: { type: String, required: true, maxlength: 60 },
                    lastName: { type: String, required: true, maxlength: 60 }
                },
                { _id: false }
            ),
            default: null
        },
        isDecoy: {
            type: Boolean,
            default: false
        },
        attempts: {
            type: Number,
            default: 0,
            min: 0,
            max: 5,
            required: true
        },
        resendCount: {
            type: Number,
            default: 0,
            min: 0,
            max: 3,
            required: true
        },
        resendAllowedAt: {
            type: Date,
            required: true
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

registrationChallengeSchema.index(
    { email: 1 },
    { unique: true, name: "registration_challenge_email_unique" }
);
registrationChallengeSchema.index(
    { challengeId: 1 },
    { unique: true, name: "registration_challenge_id_unique" }
);
registrationChallengeSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0, name: "registration_challenge_expiry_ttl" }
);

const RegistrationChallenge =
    models.RegistrationChallenge ||
    model("RegistrationChallenge", registrationChallengeSchema);

export default RegistrationChallenge;
