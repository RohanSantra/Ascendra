/**
 * @file professionalDocument.service.js
 * @description Compatibility facade for professional document operations.
 *
 * This module preserves the established service exports while delegating
 * implementation to focused upload, query, deletion, and profile-image
 * services.
 *
 * Keeping this facade allows existing controllers and routes to continue
 * importing from professionalDocument.service.js without knowing the
 * internal service decomposition.
 *
 * @module users/professionalDocuments/professionalDocument.service.js
 */

export {
    initiateProfessionalDocumentUpload,
    confirmProfessionalDocumentUpload
} from "./professionalDocument.upload.service.js";

export {
    listProfessionalDocuments,
    listOrganizationMemberProfessionalDocuments,
    getProfessionalDocumentAccess
} from "./professionalDocument.query.service.js";

export { deleteProfessionalDocument } from "./professionalDocument.delete.service.js";

export {
    initiateProfileImageUpload,
    confirmProfileImageUpload,
    getProfileImageAccess,
    removeProfileImage
} from "./professionalDocument.profileImage.service.js";

export { createPrivateCloudinaryFileAccess as createPrivateFileAccess } from "./professionalDocument.storage.service.js";
