/**
 * @file professionalProfile.service.js
 * @description Manages professional profile persistence and concurrency.
 *
 * Responsibilities:
 * - Retrieve a user's professional profile.
 * - Create the initial profile.
 * - Update an existing profile using optimistic concurrency control.
 * - Return profiles through the safe API serializer.
 *
 * Consistency:
 * - A profile is uniquely associated with one user.
 * - Revision zero represents a profile that has not yet been created.
 * - The first successful save creates revision one.
 * - Every successful subsequent update increments the revision once.
 * - Stale revisions are rejected instead of overwriting newer changes.
 *
 * @module users/professionalProfile/professionalProfile.service.js
 */

import mongoose from "mongoose";

import ProfessionalProfile from "./professionalProfile.model.js";

import { serializeProfessionalProfile } from "./professionalProfile.serializer.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Validates the user identifier at the service boundary.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @returns {void}
 * @throws {AppError} When the identifier is invalid.
 */
const validateUserId = (userId) => {
    if (!mongoose.isValidObjectId(userId)) {
        throw new AppError(
            "A valid user identifier is required.",
            400,
            "INVALID_USER_ID"
        );
    }
};

/**
 * Creates the standard optimistic-concurrency conflict error.
 *
 * @returns {AppError} Profile revision conflict.
 */
const createProfileConflictError = () =>
    new AppError(
        "Profile changed. Reload before saving.",
        409,
        "PROFILE_CONFLICT"
    );

/**
 * Retrieves the authenticated user's professional profile.
 *
 * A user who has not saved a profile yet receives the default empty
 * profile representation with revision zero.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @returns {Promise<object>} Safe professional profile.
 * @throws {AppError} When the user identifier is invalid.
 */
export const getProfessionalProfile = async (userId) => {
    validateUserId(userId);

    const profile = await ProfessionalProfile.findOne({
        user: userId
    }).lean();

    return serializeProfessionalProfile(profile);
};

/**
 * Saves a complete professional profile using optimistic concurrency.
 *
 * Creation and updates are deliberately handled separately:
 *
 * - expectedRevision === 0: create the first profile at revision 1.
 * - expectedRevision > 0: update only if the stored revision matches.
 *
 * The unique user index prevents two concurrent first-time saves from
 * creating duplicate profiles. A duplicate-key error during creation is
 * translated into the same conflict response used for stale updates.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @param {object} input - Validated profile update payload.
 * @param {number} input.expectedRevision - Client's last known revision.
 * @param {string} input.headline - Professional headline.
 * @param {string} input.bio - Professional biography.
 * @param {Array<object>} input.qualifications - Qualification entries.
 * @param {Array<object>} input.experience - Professional experience.
 * @param {string[]} input.skills - Professional skills.
 * @param {string[]} input.interests - Professional interests.
 * @returns {Promise<object>} Saved safe profile.
 * @throws {AppError} When the revision is stale or the profile conflicts.
 */
export const saveProfessionalProfile = async (userId, input) => {
    validateUserId(userId);

    const { expectedRevision, ...profileData } = input;

    if (expectedRevision === 0) {
        let profile;

        try {
            [profile] = await ProfessionalProfile.create([
                {
                    user: userId,
                    revision: 1,
                    ...profileData
                }
            ]);
        } catch (error) {
            /*
             * The unique user index resolves concurrent first-time
             * creation attempts. Only that conflict is translated;
             * unrelated database errors must retain their original cause.
             */
            if (error?.code === 11000) {
                throw createProfileConflictError();
            }

            throw error;
        }

        return serializeProfessionalProfile(profile);
    }

    const profile = await ProfessionalProfile.findOneAndUpdate(
        {
            user: userId,
            revision: expectedRevision
        },
        {
            $set: profileData,
            $inc: {
                revision: 1
            }
        },
        {
            returnDocument: "after",
            runValidators: true
        }
    ).lean();

    if (!profile) {
        throw createProfileConflictError();
    }

    return serializeProfessionalProfile(profile);
};
