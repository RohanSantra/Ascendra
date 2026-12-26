/**
 * @file professionalProfile.controller.js
 * @description Handles HTTP requests for professional profiles,
 * professional documents, and profile images.
 *
 * Responsibilities:
 * - Retrieve and update the authenticated user's professional profile.
 * - Delegate professional-document operations to the document service.
 * - Delegate profile-image operations to the profile-image service.
 * - Format successful HTTP responses.
 *
 * Security:
 * User identity always comes from the authenticated request context.
 * Request bodies cannot select another user's identity.
 *
 * @module users/professionalProfile/professionalProfile.controller.js
 */

import ApiResponse from "../../../core/responses/ApiResponse.js";

import {
    getProfessionalProfile,
    saveProfessionalProfile
} from "./professionalProfile.service.js";

import {
    initiateProfessionalDocumentUpload,
    confirmProfessionalDocumentUpload,
    listProfessionalDocuments,
    deleteProfessionalDocument,
    initiateProfileImageUpload,
    confirmProfileImageUpload,
    getProfileImageAccess,
    removeProfileImage,
    getProfessionalDocumentAccess
} from "../professionalDocuments/professionalDocument.service.js";

/**
 * Retrieves the authenticated user's professional profile.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const getProfile = async (req, res) => {
    const profile = await getProfessionalProfile(req.user.userId);

    return ApiResponse.ok(res, "Professional profile retrieved.", profile);
};

/**
 * Creates or updates the authenticated user's professional profile.
 *
 * The validated request body includes expectedRevision, which is used
 * by the service to reject stale concurrent updates.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const saveProfile = async (req, res) => {
    const profile = await saveProfessionalProfile(
        req.user.userId,
        req.validated.body
    );

    return ApiResponse.ok(res, "Professional profile saved.", profile);
};

/**
 * Retrieves private access to the authenticated user's profile image.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const getProfileImage = async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    const access = await getProfileImageAccess(req.user.userId);

    return ApiResponse.ok(res, "Profile image access retrieved.", access);
};

/**
 * Retrieves the authenticated user's professional documents.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const getProfessionalDocuments = async (req, res) => {
    const documents = await listProfessionalDocuments(req.user.userId);

    return ApiResponse.ok(res, "Professional documents retrieved.", {
        documents
    });
};

/**
 * Retrieves private access to a professional document owned by the
 * authenticated user.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const getProfessionalDocument = async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    const access = await getProfessionalDocumentAccess({
        userId: req.user.userId,
        documentId: req.validated.params.documentId
    });

    return ApiResponse.ok(res, "Document access retrieved.", access);
};

/**
 * Initiates a professional-document upload.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const initiateDocumentUpload = async (req, res) => {
    const result = await initiateProfessionalDocumentUpload({
        userId: req.user.userId,
        ...req.validated.body
    });

    return ApiResponse.ok(
        res,
        "Professional document upload initialized.",
        result
    );
};

/**
 * Confirms a professional-document upload.
 *
 * The document service resolves and authorizes the persisted upload intent.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const confirmDocumentUpload = async (req, res) => {
    const result = await confirmProfessionalDocumentUpload({
        userId: req.user.userId,
        ...req.validated.body
    });

    return ApiResponse.created(res, "Professional document uploaded.", result);
};

/**
 * Deletes a professional document owned by the authenticated user.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const removeProfessionalDocument = async (req, res) => {
    const result = await deleteProfessionalDocument({
        userId: req.user.userId,
        documentId: req.validated.params.documentId
    });

    return ApiResponse.ok(res, "Professional document deleted.", result);
};

/**
 * Initiates a profile-image upload.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const initiateImageUpload = async (req, res) => {
    const result = await initiateProfileImageUpload({
        userId: req.user.userId,
        ...req.validated.body
    });

    return ApiResponse.ok(res, "Profile image upload initialized.", result);
};

/**
 * Confirms a profile-image upload.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @returns {Promise<object>} API response.
 */
export const confirmImageUpload = async (req, res) => {
    const result = await confirmProfileImageUpload({
        userId: req.user.userId,
        ...req.validated.body
    });

    return ApiResponse.ok(res, "Profile image updated.", result);
};

/** Removes the authenticated user's profile image. */
export const removeImage = async (req, res) => {
    const result = await removeProfileImage(req.user.userId);
    return ApiResponse.ok(res, "Profile image removed.", result);
};
