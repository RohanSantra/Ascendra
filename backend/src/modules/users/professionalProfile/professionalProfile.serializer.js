/**
 * @file professionalProfile.serializer.js
 * @module users/professionalProfile/professionalProfile.serializer.js
 * @description Projects professional profiles without ownership, database or internal fields.
 *
 * Serializes a professional profile into the stable API response shape.
 *
 * This function intentionally does not expose:
 * - MongoDB document identifiers.
 * - User ownership references.
 * - Internal timestamps.
 * - Mongoose document metadata.
 *
 * Missing profiles return an empty profile with revision zero.
 *
 * @param {object|null} profile - Mongoose document or lean profile object.
 * @returns {object} Safe professional profile response.
 */
export const serializeProfessionalProfile = (profile) => {
    if (!profile) {
        return {
            revision: 0,
            headline: "",
            bio: "",
            qualifications: [],
            experience: [],
            skills: [],
            interests: []
        };
    }

    return {
        revision: profile.revision ?? 1,
        headline: profile.headline ?? "",
        bio: profile.bio ?? "",

        qualifications: (profile.qualifications ?? []).map(
            ({ title, institution, year }) => ({
                title,
                institution,
                year
            })
        ),

        experience: (profile.experience ?? []).map(
            ({ organization, title, startDate, endDate }) => ({
                organization,
                title,
                startDate,
                endDate: endDate ?? null
            })
        ),

        skills: [...(profile.skills ?? [])],
        interests: [...(profile.interests ?? [])]
    };
};
