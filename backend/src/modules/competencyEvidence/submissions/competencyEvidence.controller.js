/**
 * @file competencyEvidence.controller.js
 * @module competencyEvidence/submissions/competencyEvidence.controller.js
 * @description Handles HTTP requests for trainer evidence submissions.
 */

import ApiResponse from "../../../core/responses/ApiResponse.js";

import asyncHandler from "../../../core/utils/asyncHandler.js";

import {
    createEvidence,
    listMyEvidence,
    getMyEvidenceById,
    deleteMyEvidence,
    updateMyEvidenceDraft,
    submitMyEvidenceDraft
} from "./competencyEvidence.service.js";

/**
 * @name createEvidenceHandler
 * @description Submits new competency evidence for the authenticated trainer.
 * @access Trainer
 */
export const createEvidenceHandler = asyncHandler(async (req, res) => {
    const evidence = await createEvidence({
        orgId: req.user.orgId,
        userId: req.user.userId,
        data: req.validated.body
    });

    return ApiResponse.created(
        res,
        "Evidence submitted successfully.",
        evidence
    );
});

/**
 * @name listMyEvidenceHandler
 * @description Retrieves evidence submitted by the authenticated trainer.
 * @access Trainer
 */
export const listMyEvidenceHandler = asyncHandler(async (req, res) => {
    const result = await listMyEvidence({
        orgId: req.user.orgId,
        userId: req.user.userId,
        ...req.validated.query
    });

    return ApiResponse.ok(
        res,
        "Evidence retrieved successfully.",
        result.items,
        {
            pagination: result.pagination
        }
    );
});

/**
 * @name getMyEvidenceHandler
 * @description Retrieves an individual evidence record belonging to the trainer.
 * @access Trainer
 */
export const getMyEvidenceHandler = asyncHandler(async (req, res) => {
    const evidence = await getMyEvidenceById({
        evidenceId: req.validated.params.id,
        orgId: req.user.orgId,
        userId: req.user.userId
    });

    return ApiResponse.ok(res, "Evidence retrieved successfully.", evidence);
});

/**
 * @name deleteMyEvidenceHandler
 * @description Soft-deletes an evidence record belonging to the trainer.
 * @access Trainer
 */
export const deleteMyEvidenceHandler = asyncHandler(async (req, res) => {
    const evidence = await deleteMyEvidence({
        evidenceId: req.validated.params.id,
        orgId: req.user.orgId,
        userId: req.user.userId
    });

    return ApiResponse.ok(res, "Evidence deleted successfully.", evidence);
});

/** Save edits to an evidence draft owned by the authenticated trainer. */
export const updateMyEvidenceDraftHandler = asyncHandler(async (req, res) => {
    const evidence = await updateMyEvidenceDraft({
        evidenceId: req.validated.params.id,
        orgId: req.user.orgId,
        userId: req.user.userId,
        data: req.validated.body
    });
    return ApiResponse.ok(res, "Evidence draft saved.", evidence);
});

/** Validate and submit an owned evidence draft for administrator review. */
export const submitMyEvidenceDraftHandler = asyncHandler(async (req, res) => {
    const evidence = await submitMyEvidenceDraft({
        evidenceId: req.validated.params.id,
        orgId: req.user.orgId,
        userId: req.user.userId
    });
    return ApiResponse.ok(
        res,
        "Evidence submitted for verification.",
        evidence
    );
});
