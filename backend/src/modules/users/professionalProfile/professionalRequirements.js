/**
 * @file professionalRequirements.js
 * @description Enforces professional-document prerequisites for organization
 * membership workflows.
 *
 * Responsibilities:
 * - Define the professional-document types required for supported roles.
 * - Verify that the user has uploaded every required document type.
 * - Return the document identifiers for use by the calling workflow.
 *
 * Integration:
 * This module is intended to be called from an existing membership workflow
 * using the caller's MongoDB session. It does not create, update, or delete
 * documents and does not manage membership authorization.
 *
 * @module users/professionalProfile/professionalRequirements.js
 */

import mongoose from "mongoose";

import ProfessionalDocument from "../professionalDocuments/professionalDocument.model.js";
import AppError from "../../../core/errors/AppError.js";

/**
 * Professional-document types required before joining an organization.
 *
 * A user must have at least one document of each listed type. Multiple
 * documents of the same type do not replace a missing required type.
 *
 * Keep these values aligned with ProfessionalDocument.type.
 *
 * @type {ReadonlyArray<string>}
 */
export const REQUIRED_PROFESSIONAL_DOCUMENTS = Object.freeze([
    "resume",
    "certificate"
]);

/**
 * Validates that a user has uploaded the required professional documents
 * for the requested organization role.
 *
 * Supported roles:
 * - trainer
 * - trainee
 *
 * Other roles do not have this professional-document prerequisite and
 * receive an empty document list.
 *
 * The supplied MongoDB session is used for the query so the document check
 * participates in the caller's transaction.
 *
 * @param {string|mongoose.Types.ObjectId} userId - User identifier.
 * @param {string} role - Requested organization role.
 * @param {mongoose.ClientSession} session - Active MongoDB session.
 * @returns {Promise<Array<mongoose.Types.ObjectId>>}
 *          Identifiers of the user's professional documents.
 * @throws {AppError} When the user identifier or session is invalid.
 * @throws {AppError} When a required professional document is missing.
 */
export async function requireProfessionalDocuments(userId, role, session) {
    if (!["trainer", "trainee"].includes(role)) {
        return [];
    }

    if (!mongoose.isValidObjectId(userId)) {
        throw new AppError(
            "A valid user identifier is required.",
            400,
            "INVALID_USER_ID"
        );
    }

    if (!session || session.hasEnded) {
        throw new AppError(
            "An active database session is required.",
            500,
            "DATABASE_SESSION_REQUIRED"
        );
    }

    /*
     * Only the fields needed for prerequisite validation and the caller's
     * document-reference list are retrieved.
     */
    const documents = await ProfessionalDocument.find({
        user: userId,
        type: {
            $in: REQUIRED_PROFESSIONAL_DOCUMENTS
        }
    })
        .select("_id type")
        .session(session)
        .lean();

    const presentTypes = new Set(documents.map((document) => document.type));

    const missingTypes = REQUIRED_PROFESSIONAL_DOCUMENTS.filter(
        (type) => !presentTypes.has(type)
    );

    if (missingTypes.length > 0) {
        throw new AppError(
            "Upload a resume and at least one qualification certificate in your professional profile before joining an organization.",
            400,
            "PROFESSIONAL_DOCUMENTS_REQUIRED"
        );
    }

    return documents.map((document) => document._id);
}
