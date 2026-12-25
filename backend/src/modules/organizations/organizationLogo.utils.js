/**
 * @file organizationLogo.utils.js
 * @module organizations/organizationLogo.utils.js
 * @description Serializes public organization-logo metadata for API responses.
 */

/**
 * Returns the public organization-logo fields safe for API responses.
 *
 * @param {object|null|undefined} logo Persisted organization logo metadata.
 * @returns {object|null}
 */
export const serializeOrganizationLogo = (logo) => {
    if (!logo?.url) {
        return null;
    }

    return {
        url: logo.url,
        originalName: logo.originalName,
        mimeType: logo.mimeType,
        size: logo.size,
        uploadedAt: logo.uploadedAt
    };
};
