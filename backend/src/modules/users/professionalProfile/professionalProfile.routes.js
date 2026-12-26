/**
 * @file professionalProfile.routes.js
 *
 * Registers authenticated routes for the user's global professional profile,
 * profile image, and private professional documents.
 *
 * Authentication is required for every route. Request validation is applied
 * before controller execution for all routes accepting user-controlled data.
 *
 * @module users/professionalProfile/professionalProfile.routes.js
 * @description Registers authenticated routes for the user's global professional profile, profile image, and private professional documents.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";
import validateRequest from "../../../middleware/validate.middleware.js";
import AppError from "../../../core/errors/AppError.js";

import {
    getProfile,
    saveProfile,
    getProfileImage,
    getProfessionalDocuments,
    getProfessionalDocument,
    initiateDocumentUpload,
    confirmDocumentUpload,
    removeProfessionalDocument,
    initiateImageUpload,
    confirmImageUpload,
    removeImage
} from "./professionalProfile.controller.js";

import {
    initiateProfessionalDocumentUploadSchema,
    confirmProfessionalDocumentUploadSchema,
    initiateProfileImageUploadSchema,
    confirmProfileImageUploadSchema,
    professionalDocumentIdParamsSchema
} from "../professionalDocuments/professionalDocument.validation.js";

import { professionalProfileUpdateSchema } from "./professionalProfile.validation.js";

const router = Router();

/**
 * All professional profile endpoints require an authenticated user.
 */
router.use(authenticate);

router.use((req, _res, next) => {
    if (req.user.platformRole === "platform_admin") {
        return next(
            new AppError(
                "Platform administrators do not maintain a professional profile.",
                403,
                "PROFESSIONAL_PROFILE_NOT_APPLICABLE"
            )
        );
    }
    return next();
});

/**
 * @route GET /
 * @description Retrieves the authenticated user's global professional profile.
 * @access Authenticated user
 */
router.get("/", getProfile);

/**
 * @route PUT /
 * @description Creates or updates the authenticated user's professional profile.
 * Uses optimistic revision validation to prevent overwriting concurrent changes.
 * @access Authenticated user
 */
router.put(
    "/",
    validateRequest(professionalProfileUpdateSchema, { body: true }),
    saveProfile
);

/**
 * @route GET /profile-image
 * @description Retrieves private access to the authenticated user's profile image.
 * @access Authenticated user
 */
router.get("/profile-image", getProfileImage);

/**
 * @route POST /profile-image/upload/initiate
 * @description Creates a short-lived signed upload intent for a profile image.
 * @access Authenticated user
 */
router.post(
    "/profile-image/upload/initiate",
    validateRequest(initiateProfileImageUploadSchema, { body: true }),
    initiateImageUpload
);

/**
 * @route POST /profile-image/upload/confirm
 * @description Verifies and confirms a completed profile image upload.
 * @access Authenticated user
 */
router.post(
    "/profile-image/upload/confirm",
    validateRequest(confirmProfileImageUploadSchema, { body: true }),
    confirmImageUpload
);

/** @route DELETE /profile-image @description Removes the authenticated user's profile image. */
router.delete("/profile-image", removeImage);

/**
 * @route GET /documents
 * @description Lists the authenticated user's professional documents.
 * @access Authenticated user
 */
router.get("/documents", getProfessionalDocuments);

/**
 * @route POST /documents/upload/initiate
 * @description Creates a short-lived signed upload intent for a professional document.
 * @access Authenticated user
 */
router.post(
    "/documents/upload/initiate",
    validateRequest(initiateProfessionalDocumentUploadSchema, { body: true }),
    initiateDocumentUpload
);

/**
 * @route POST /documents/upload/confirm
 * @description Verifies and confirms a completed professional document upload.
 * @access Authenticated user
 */
router.post(
    "/documents/upload/confirm",
    validateRequest(confirmProfessionalDocumentUploadSchema, { body: true }),
    confirmDocumentUpload
);

/**
 * @route DELETE /documents/:documentId
 * @description Deletes a professional document owned by the authenticated user.
 * @access Authenticated user
 */
router.delete(
    "/documents/:documentId",
    validateRequest(professionalDocumentIdParamsSchema, { params: true }),
    removeProfessionalDocument
);

/**
 * @route GET /documents/:documentId
 * @description Retrieves private access to a professional document.
 * @access Authenticated user
 */
router.get(
    "/documents/:documentId",
    validateRequest(professionalDocumentIdParamsSchema, { params: true }),
    getProfessionalDocument
);

export default router;
