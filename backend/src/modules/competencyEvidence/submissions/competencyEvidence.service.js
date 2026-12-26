/**
 * @file competencyEvidence.service.js
 * @module competencyEvidence/submissions/competencyEvidence.service.js
 * @description Coordinates business workflows for trainer evidence submissions.
 */

import mongoose from "mongoose";

import { recomputeTrainerEvidenceSummary } from "../domain/evidenceRecomputation.service.js";

import CompetencyEvidence from "./competencyEvidence.model.js";

import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";
import TrainerProfile from "../../trainerProfiles/trainerProfile.model.js";

import Competency from "../../competencies/competency.model.js";
import Skill from "../../skills/skill.model.js";

import { HTTP_STATUS, ERROR_CODES } from "../../../core/constants/index.js";

import AppError from "../../../core/errors/AppError.js";

import assertOrganizationReferences from "../../../core/utils/organizationReferences.js";
import {
    evidenceDetailFields,
    evidenceSubmissionBodySchema
} from "./competencyEvidence.validation.js";

/**
 * @name createEvidenceError
 * @description Creates a standardized application error.
 *
 * @param {string} message - Error message.
 * @param {number} statusCode - HTTP status code.
 * @param {string} code - Application error code.
 * @returns {AppError} Application error instance.
 */
const createEvidenceError = (message, statusCode, code) => {
    return new AppError(message, statusCode, code);
};

/**
 * @name escapeRegex
 * @description Escapes special regex characters in search input.
 *
 * @param {string} value - Search input.
 * @returns {string} Escaped search value.
 */
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * @name serializeEvidence
 * @description Converts an evidence document into a safe response.
 *
 * Internal storage keys and other private storage metadata are
 * deliberately excluded from the response.
 *
 * @param {Object} evidence - Evidence document or plain object.
 * @returns {Object} Serialized evidence.
 */
const serializeEvidence = (evidence) => {
    const verification = evidence.verification || {};
    const file = evidence.file || null;

    return {
        id: evidence._id.toString(),
        org: evidence.org.toString(),
        user: evidence.user.toString(),
        trainerProfile: evidence.trainerProfile.toString(),

        type: evidence.type,

        competencies: (evidence.competencies || []).map((id) =>
            (id._id || id).toString()
        ),

        skills: (evidence.skills || []).map((id) => (id._id || id).toString()),

        competencyNames: (evidence.competencies || [])
            .map((item) => item.name)
            .filter(Boolean),
        skillNames: (evidence.skills || [])
            .map((item) => item.name)
            .filter(Boolean),
        title: evidence.title,
        description: evidence.description,
        details: evidence.details || {},
        submissionStatus: evidence.submissionStatus || "submitted",
        submittedAt: evidence.submittedAt || evidence.createdAt || null,

        file: file
            ? {
                  originalName: file.originalName,
                  available: file.verifiedUpload === true,
                  storageProvider: file.storageProvider,
                  mimeType: file.mimeType,
                  size: file.size,
                  uploadedAt: file.uploadedAt
              }
            : null,

        verification: {
            status: verification.status,
            verifiedBy: verification.verifiedBy
                ? verification.verifiedBy.toString()
                : null,
            verifiedAt: verification.verifiedAt,
            rejectedBy: verification.rejectedBy?.toString() ?? null,
            rejectedAt: verification.rejectedAt ?? null,
            rejectionReason: verification.rejectionReason
        },

        isDeleted: evidence.isDeleted,
        deletedAt: evidence.deletedAt,
        supersededBy: evidence.supersededBy
            ? evidence.supersededBy.toString()
            : null,
        supersededAt: evidence.supersededAt,

        createdAt: evidence.createdAt,
        updatedAt: evidence.updatedAt
    };
};

/**
 * @name executeEvidenceTransaction
 * @description Executes an evidence lifecycle operation and its
 * derived summary recomputation within one MongoDB transaction.
 *
 * @param {Function} operation - Transaction operation.
 * @returns {Promise<*>} Transaction operation result.
 */
const executeEvidenceTransaction = async (operation) => {
    const session = await mongoose.startSession();

    try {
        let result;

        await session.withTransaction(async () => {
            result = await operation(session);
        });

        return result;
    } finally {
        await session.endSession();
    }
};

/**
 * @name getEvidenceIntakeProfile
 * @description Ensures the user has an approved trainer membership
 * and a pending or approved trainer profile in the organization.
 *
 * @param {Object} params - Trainer lookup parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.userId - User ID.
 * @param {Object} params.session - MongoDB transaction session.
 * @returns {Promise<Object>} Evidence intake profile.
 */
const getEvidenceIntakeProfile = async ({ orgId, userId, session }) => {
    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: userId,
        role: "trainer",
        status: "approved"
    })
        .session(session)
        .lean();

    if (!membership) {
        throw createEvidenceError(
            "An approved trainer membership is required.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    const trainerProfile = await TrainerProfile.findOne({
        org: orgId,
        user: userId,
        "approval.status": { $in: ["pending", "approved"] }
    })
        .session(session)
        .lean();

    if (!trainerProfile) {
        throw createEvidenceError(
            "A pending or approved trainer profile is required for evidence intake.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.RESOURCE_ACCESS_DENIED
        );
    }

    return trainerProfile;
};

/**
 * @name validateEvidenceReferences
 * @description Validates competency and skill references against
 * the organization's active records.
 *
 * @param {Object} params - Reference validation parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string[]} params.competencyIds - Competency IDs.
 * @param {string[]} params.skillIds - Skill IDs.
 * @param {Object} params.session - MongoDB transaction session.
 * @returns {Promise<Object>} Validated reference IDs.
 */
const validateEvidenceReferences = async ({
    orgId,
    competencyIds = [],
    skillIds = [],
    session
}) => {
    const [competencies, skills] = await Promise.all([
        assertOrganizationReferences({
            model: Competency,
            ids: competencyIds,
            organizationId: orgId,
            resourceName: "Competency",
            session
        }),

        assertOrganizationReferences({
            model: Skill,
            ids: skillIds,
            organizationId: orgId,
            resourceName: "Skill",
            session
        })
    ]);

    const [activeCompetencyCount, activeSkillCount] = await Promise.all([
        competencies.length
            ? Competency.countDocuments({
                  _id: { $in: competencies },
                  org: orgId,
                  status: "active"
              }).session(session)
            : 0,

        skills.length
            ? Skill.countDocuments({
                  _id: { $in: skills },
                  org: orgId,
                  status: "active"
              }).session(session)
            : 0
    ]);

    if (activeCompetencyCount !== competencies.length) {
        throw createEvidenceError(
            "One or more competencies are archived or unavailable.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    if (activeSkillCount !== skills.length) {
        throw createEvidenceError(
            "One or more skills are archived or unavailable.",
            HTTP_STATUS.CONFLICT,
            ERROR_CODES.RESOURCE_CONFLICT
        );
    }

    return {
        competencies,
        skills
    };
};

/**
 * @name createEvidence
 * @description Submits competency evidence after trainer membership approval
 * and recomputes the trainer's competency summary atomically.
 *
 * @param {Object} params - Evidence submission parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.userId - Authenticated trainer ID.
 * @param {Object} params.data - Validated evidence data.
 * @returns {Promise<Object>} Created evidence.
 */
export const createEvidence = async ({ orgId, userId, data }) => {
    const submissionStatus = data.submissionStatus ?? "submitted";
    return executeEvidenceTransaction(async (session) => {
        // Step 1: Verify trainer membership and profile approval
        // using the transaction session.
        const trainerProfile = await getEvidenceIntakeProfile({
            orgId,
            userId,
            session
        });

        // Step 2: Validate that all referenced competencies and
        // skills belong to this organization and are active.
        const references = await validateEvidenceReferences({
            orgId,
            competencyIds: data.competencies,
            skillIds: data.skills,
            session
        });

        // Step 3: Create the evidence record.
        const [evidence] = await CompetencyEvidence.create(
            [
                {
                    org: orgId,
                    user: userId,
                    trainerProfile: trainerProfile._id,

                    type: data.type,

                    competencies: references.competencies,
                    skills: references.skills,

                    title: data.title || undefined,
                    description: data.description,
                    details: data.details,
                    submissionStatus,
                    submittedAt:
                        submissionStatus === "submitted" ? new Date() : null,

                    verification: {
                        status: "self_reported",
                        verifiedBy: null,
                        verifiedAt: null,
                        rejectionReason: null
                    },

                    isDeleted: false
                }
            ],
            { session }
        );

        // Step 4: Recompute and persist the trainer's derived
        // competency and skill summaries in the same transaction.
        if (submissionStatus === "submitted") {
            await recomputeTrainerEvidenceSummary({
                orgId,
                trainerProfileId: trainerProfile._id,
                session
            });
        }

        return serializeEvidence(evidence);
    });
};

/** Save changes to an owned evidence draft without affecting matching. */
export const updateMyEvidenceDraft = async ({
    evidenceId,
    orgId,
    userId,
    data
}) => {
    return executeEvidenceTransaction(async (session) => {
        const evidence = await CompetencyEvidence.findOne({
            _id: evidenceId,
            org: orgId,
            user: userId,
            isDeleted: false,
            supersededBy: null,
            submissionStatus: "draft"
        }).session(session);

        if (!evidence) {
            throw createEvidenceError(
                "Draft not found.",
                HTTP_STATUS.NOT_FOUND,
                ERROR_CODES.RESOURCE_NOT_FOUND
            );
        }

        await getEvidenceIntakeProfile({ orgId, userId, session });
        const references = await validateEvidenceReferences({
            orgId,
            competencyIds: data.competencies,
            skillIds: data.skills,
            session
        });

        evidence.type = data.type;
        evidence.title = data.title || undefined;
        evidence.description = data.description;
        evidence.details = data.details;
        evidence.competencies = references.competencies;
        evidence.skills = references.skills;
        await evidence.save({ session });

        return serializeEvidence(evidence);
    });
};

/** Validate and submit a saved draft for administrator verification. */
export const submitMyEvidenceDraft = async ({ evidenceId, orgId, userId }) => {
    return executeEvidenceTransaction(async (session) => {
        const evidence = await CompetencyEvidence.findOne({
            _id: evidenceId,
            org: orgId,
            user: userId,
            isDeleted: false,
            supersededBy: null,
            submissionStatus: "draft"
        }).session(session);

        if (!evidence) {
            throw createEvidenceError(
                "Draft not found.",
                HTTP_STATUS.NOT_FOUND,
                ERROR_CODES.RESOURCE_NOT_FOUND
            );
        }

        const rawDetails =
            evidence.details?.toObject?.() ?? evidence.details ?? {};
        const allowedDetails = new Set(evidenceDetailFields[evidence.type]);
        const details = Object.fromEntries(
            Object.entries(rawDetails).filter(([field]) =>
                allowedDetails.has(field)
            )
        );
        const parsed = evidenceSubmissionBodySchema.safeParse({
            type: evidence.type,
            title: evidence.title,
            description: evidence.description,
            details,
            competencies: evidence.competencies.map(String),
            skills: evidence.skills.map(String),
            submissionStatus: "submitted"
        });
        if (!parsed.success) {
            throw createEvidenceError(
                "Complete the required evidence details before submitting.",
                HTTP_STATUS.BAD_REQUEST,
                ERROR_CODES.VALIDATION_ERROR
            );
        }

        const trainerProfile = await getEvidenceIntakeProfile({
            orgId,
            userId,
            session
        });
        evidence.submissionStatus = "submitted";
        evidence.submittedAt = new Date();
        evidence.verification = {
            status: "self_reported",
            verifiedBy: null,
            verifiedAt: null,
            rejectedBy: null,
            rejectedAt: null,
            rejectionReason: null
        };
        await evidence.save({ session });
        await recomputeTrainerEvidenceSummary({
            orgId,
            trainerProfileId: trainerProfile._id,
            session
        });
        return serializeEvidence(evidence);
    });
};

/**
 * @name listMyEvidence
 * @description Retrieves evidence submitted by the authenticated
 * trainer with pagination and optional filters.
 *
 * @param {Object} params - List parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.userId - Trainer user ID.
 * @param {number} params.page - Page number.
 * @param {number} params.limit - Records per page.
 * @param {string} [params.type] - Evidence type filter.
 * @param {string} [params.verificationStatus="all"] - Review filter.
 * @param {string} [params.search] - Search term.
 * @returns {Promise<Object>} Evidence and pagination information.
 */
export const listMyEvidence = async ({
    orgId,
    userId,
    page,
    limit,
    type,
    verificationStatus = "all",
    search
}) => {
    const filter = {
        org: orgId,
        user: userId,
        isDeleted: false,
        supersededBy: null
    };

    if (type) {
        filter.type = type;
    }

    if (verificationStatus === "draft") {
        filter.submissionStatus = "draft";
    } else if (verificationStatus !== "all") {
        filter["verification.status"] = verificationStatus;
    }

    if (search) {
        const searchRegex = new RegExp(escapeRegex(search), "i");

        filter.$or = [{ title: searchRegex }, { description: searchRegex }];
    }

    const skip = (page - 1) * limit;

    const [evidenceRecords, total] = await Promise.all([
        CompetencyEvidence.find(filter)
            .populate({
                path: "competencies",
                select: "name",
                match: { org: orgId }
            })
            .populate({ path: "skills", select: "name", match: { org: orgId } })
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        CompetencyEvidence.countDocuments(filter)
    ]);

    return {
        items: evidenceRecords.map(serializeEvidence),

        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * @name getMyEvidenceById
 * @description Retrieves an evidence record belonging to
 * the authenticated trainer.
 *
 * @param {Object} params - Retrieval parameters.
 * @param {string} params.evidenceId - Evidence ID.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.userId - Trainer user ID.
 * @returns {Promise<Object>} Retrieved evidence.
 */
export const getMyEvidenceById = async ({ evidenceId, orgId, userId }) => {
    const evidence = await CompetencyEvidence.findOne({
        _id: evidenceId,
        org: orgId,
        user: userId,
        isDeleted: false
    })
        .populate({
            path: "competencies",
            select: "name",
            match: { org: orgId }
        })
        .populate({ path: "skills", select: "name", match: { org: orgId } })
        .lean();

    if (!evidence) {
        throw createEvidenceError(
            "Evidence not found.",
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.RESOURCE_NOT_FOUND
        );
    }

    return serializeEvidence(evidence);
};

/**
 * @name deleteMyEvidence
 * @description Soft-deletes an evidence record and recomputes the
 * trainer's competency summary atomically.
 *
 * Verified evidence cannot be deleted.
 *
 * @param {Object} params - Deletion parameters.
 * @param {string} params.evidenceId - Evidence ID.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.userId - Trainer user ID.
 * @returns {Promise<Object>} Soft-deleted evidence.
 */
export const deleteMyEvidence = async ({ evidenceId, orgId, userId }) => {
    return executeEvidenceTransaction(async (session) => {
        const evidence = await CompetencyEvidence.findOne({
            _id: evidenceId,
            org: orgId,
            user: userId,
            isDeleted: false,
            supersededBy: null
        }).session(session);

        if (!evidence) {
            throw createEvidenceError(
                "Evidence not found.",
                HTTP_STATUS.NOT_FOUND,
                ERROR_CODES.RESOURCE_NOT_FOUND
            );
        }

        if (
            evidence.verification.status === "verified" ||
            (evidence.submissionStatus !== "draft" &&
                evidence.verification.status !== "rejected")
        ) {
            throw createEvidenceError(
                "Submitted evidence cannot be removed while it is awaiting review.",
                HTTP_STATUS.CONFLICT,
                ERROR_CODES.RESOURCE_CONFLICT
            );
        }

        evidence.isDeleted = true;
        evidence.deletedAt = new Date();
        evidence.deletedBy = userId;

        await evidence.save({ session });

        await recomputeTrainerEvidenceSummary({
            orgId,
            trainerProfileId: evidence.trainerProfile,
            session
        });

        return serializeEvidence(evidence);
    });
};
