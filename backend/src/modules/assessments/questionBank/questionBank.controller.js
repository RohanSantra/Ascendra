/**
 * @file questionBank.controller.js
 * @module assessments/questionBank/questionBank.controller.js
 * @description Handles HTTP requests for reusable course question-bank entries.
 */

import {
    listQuestionBank,
    createQuestionBankEntry,
    editQuestionBankEntry,
    archiveQuestionBankEntry,
    getQuestionBankEntry
} from "./questionBank.service.js";

import ApiResponse from "../../../core/responses/ApiResponse.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

/**
 * Question Bank Controller
 *
 * Handles HTTP request and response operations for the question bank.
 *
 * Controllers do not contain database queries or business rules.
 * Those responsibilities belong to the repository and service layers.
 */

/**
 * Builds authenticated organization request context.
 *
 * @param {import("express").Request} req - Express request.
 * @returns {Object} Authenticated user and membership context.
 */
const getRequestContext = (req) => ({
    orgId: req.user.orgId,
    userId: req.user.userId,
    role: req.organizationMembership.role
});

/**
 * Retrieves reusable questions belonging to a course.
 *
 * @route GET /courses/:courseId/question-bank
 * @access Organization Admin, Trainer
 */
export const listQuestionBankHandler = asyncHandler(async (req, res) => {
    const { page, limit, subject, difficulty, search } = req.validated.query;

    const result = await listQuestionBank({
        context: getRequestContext(req),
        courseId: req.validated.params.courseId,
        filters: {
            subject,
            difficulty,
            search
        },
        page,
        limit
    });

    return ApiResponse.ok(
        res,
        "Reusable questions retrieved.",
        result.items,
        result.meta
    );
});

/**
 * Creates a reusable question bank entry.
 *
 * @route POST /courses/:courseId/question-bank
 * @access Organization Admin, Trainer
 */
export const createQuestionBankHandler = asyncHandler(async (req, res) => {
    const item = await createQuestionBankEntry({
        context: getRequestContext(req),
        courseId: req.validated.params.courseId,
        questionData: req.validated.body
    });

    return ApiResponse.created(res, "Question saved to bank.", item);
});

/**
 * Updates a reusable question bank entry.
 *
 * Requires the expected revision to prevent lost updates.
 *
 * @route PUT /courses/:courseId/question-bank/:id
 * @access Organization Admin, Trainer
 */
export const updateQuestionBankHandler = asyncHandler(async (req, res) => {
    const { expectedRevision, ...updates } = req.validated.body;

    const item = await editQuestionBankEntry({
        context: getRequestContext(req),
        courseId: req.validated.params.courseId,
        questionId: req.validated.params.id,
        expectedRevision,
        updates
    });

    return ApiResponse.ok(res, "Reusable question updated.", item);
});

/**
 * Archives a reusable question bank entry.
 *
 * @route POST /courses/:courseId/question-bank/:id/archive
 * @access Organization Admin, Trainer
 */
export const archiveQuestionBankHandler = asyncHandler(async (req, res) => {
    const item = await archiveQuestionBankEntry({
        context: getRequestContext(req),
        courseId: req.validated.params.courseId,
        questionId: req.validated.params.id
    });

    return ApiResponse.ok(res, "Question archived.", item);
});

/**
 * Retrieves one reusable question bank entry.
 *
 * @route GET /courses/:courseId/question-bank/:id
 * @access Organization Admin, Trainer
 */
export const getQuestionBankHandler = asyncHandler(async (req, res) => {
    const item = await getQuestionBankEntry({
        context: getRequestContext(req),
        courseId: req.validated.params.courseId,
        questionId: req.validated.params.id
    });

    return ApiResponse.ok(res, "Reusable question retrieved.", item);
});
