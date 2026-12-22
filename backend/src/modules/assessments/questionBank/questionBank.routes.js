/**
 * @file questionBank.routes.js
 * @module assessments/questionBank/questionBank.routes.js
 * @description Composes routes and access middleware for reusable course question-bank entries.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import {
    listQuestionBankSchema,
    createQuestionBankSchema,
    updateQuestionBankSchema,
    questionBankIdParamsSchema
} from "./questionBank.validation.js";

import {
    listQuestionBankHandler,
    createQuestionBankHandler,
    updateQuestionBankHandler,
    archiveQuestionBankHandler,
    getQuestionBankHandler
} from "./questionBank.controller.js";

/**
 * Question Bank Routes
 *
 * Defines the HTTP endpoints for reusable assessment question management.
 *
 * Authentication, organization membership verification, role authorization,
 * and request validation are applied before controller execution.
 *
 * Business rules and persistence operations remain outside this module.
 *
 * @name questionBankRouter
 */
const router = Router();

/**
 * Shared authentication and authorization middleware.
 *
 * Only organization administrators and trainers can manage
 * reusable question bank entries.
 */
const protect = [
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer")
];

/**
 * Retrieves reusable questions belonging to a course.
 *
 * Supports pagination, subject filtering, difficulty filtering,
 * and text search.
 *
 * @route GET /courses/:courseId/question-bank
 * @access Organization Admin, Trainer
 */
router.get(
    "/courses/:courseId/question-bank",
    ...protect,
    validateRequest(listQuestionBankSchema, {
        params: true,
        query: true
    }),
    listQuestionBankHandler
);

/**
 * Creates a reusable question bank entry.
 *
 * Organization, course, and creator attribution are derived
 * from authenticated request context.
 *
 * @route POST /courses/:courseId/question-bank
 * @access Organization Admin, Trainer
 */
router.post(
    "/courses/:courseId/question-bank",
    ...protect,
    validateRequest(createQuestionBankSchema, {
        params: true,
        body: true
    }),
    createQuestionBankHandler
);

/**
 * Updates a reusable question bank entry.
 *
 * Requires the expected revision to prevent concurrent updates
 * from silently overwriting one another.
 *
 * @route PUT /courses/:courseId/question-bank/:id
 * @access Organization Admin, Trainer
 */
router.put(
    "/courses/:courseId/question-bank/:id",
    ...protect,
    validateRequest(updateQuestionBankSchema, {
        params: true,
        body: true
    }),
    updateQuestionBankHandler
);

/**
 * Archives a reusable question bank entry.
 *
 * The original record is retained for historical reference.
 *
 * @route POST /courses/:courseId/question-bank/:id/archive
 * @access Organization Admin, Trainer
 */
router.post(
    "/courses/:courseId/question-bank/:id/archive",
    ...protect,
    validateRequest(questionBankIdParamsSchema, {
        params: true
    }),
    archiveQuestionBankHandler
);

/**
 * Retrieves an active reusable question bank entry by ID.
 *
 * @route GET /courses/:courseId/question-bank/:id
 * @access Organization Admin, Trainer
 */
router.get(
    "/courses/:courseId/question-bank/:id",
    ...protect,
    validateRequest(questionBankIdParamsSchema, {
        params: true
    }),
    getQuestionBankHandler
);

/**
 * Provides router for this module.
 */
export default router;
