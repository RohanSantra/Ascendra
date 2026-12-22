/**
 * @file questionnaire.routes.js
 * @module assessments/questionnaire/questionnaire.routes.js
 * @description Composes routes and access middleware for questionnaires and private learner responses.
 *
 * Questionnaire API route definitions.
 *
 * Routes are responsible for authentication, organization membership,
 * role authorization and request validation. Controllers handle HTTP
 * responses; services enforce business rules.
 */

import { Router } from "express";
import { authenticate } from "../../auth/auth.middleware.js";
import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import {
    listQuestionnairesRequestSchema,
    createQuestionnaireRequestSchema,
    getQuestionnaireRequestSchema,
    updateQuestionnaireRequestSchema,
    publishQuestionnaireRequestSchema,
    archiveQuestionnaireRequestSchema,
    getOwnQuestionnaireResponseRequestSchema,
    saveQuestionnaireResponseRequestSchema,
    submitQuestionnaireResponseRequestSchema,
    listQuestionnaireResponsesRequestSchema
} from "./questionnaire.validation.js";

import {
    listQuestionnairesHandler,
    createQuestionnaireHandler,
    getQuestionnaireHandler,
    updateQuestionnaireHandler,
    publishQuestionnaireHandler,
    archiveQuestionnaireHandler,
    getOwnQuestionnaireResponseHandler,
    saveQuestionnaireResponseHandler,
    submitQuestionnaireResponseHandler,
    listQuestionnaireResponsesHandler
} from "./questionnaire.controller.js";

const router = Router();

/**
 * Builds the common authentication and organization-role middleware chain.
 *
 * @param {string[]} roles - Allowed organization roles.
 * @returns {import("express").RequestHandler[]}
 */
function protect(roles) {
    return [authenticate, loadOrganizationMembership, authorizeRoles(...roles)];
}

const collectionRoute = "/courses/:courseId/questionnaires";
const detailRoute = `${collectionRoute}/:questionnaireId`;

/**
 * @route GET /courses/:courseId/questionnaires
 * @description Lists questionnaires visible to the current organization member.
 * @access Admin, Trainer, Trainee
 */
router.get(
    collectionRoute,
    ...protect(["admin", "trainer", "trainee"]),
    validateRequest(listQuestionnairesRequestSchema, {
        params: true,
        query: true
    }),
    listQuestionnairesHandler
);

/**
 * @route POST /courses/:courseId/questionnaires
 * @description Creates a questionnaire draft for a course.
 * @access Admin, Trainer
 */
router.post(
    collectionRoute,
    ...protect(["admin", "trainer"]),
    validateRequest(createQuestionnaireRequestSchema, {
        params: true,
        body: true
    }),
    createQuestionnaireHandler
);

/**
 * @route GET /courses/:courseId/questionnaires/:questionnaireId
 * @description Retrieves a questionnaire visible to the current member.
 * @access Admin, Trainer, Trainee
 */
router.get(
    detailRoute,
    ...protect(["admin", "trainer", "trainee"]),
    validateRequest(getQuestionnaireRequestSchema, {
        params: true
    }),
    getQuestionnaireHandler
);

/**
 * @route PUT /courses/:courseId/questionnaires/:questionnaireId
 * @description Updates a draft using optimistic revision control.
 * @access Admin, Trainer
 */
router.put(
    detailRoute,
    ...protect(["admin", "trainer"]),
    validateRequest(updateQuestionnaireRequestSchema, {
        params: true,
        body: true
    }),
    updateQuestionnaireHandler
);

/**
 * @route POST /courses/:courseId/questionnaires/:questionnaireId/publish
 * @description Publishes a questionnaire and notifies assigned trainees.
 * @access Admin, Trainer
 */
router.post(
    `${detailRoute}/publish`,
    ...protect(["admin", "trainer"]),
    validateRequest(publishQuestionnaireRequestSchema, {
        params: true,
        body: true
    }),
    publishQuestionnaireHandler
);

/**
 * @route POST /courses/:courseId/questionnaires/:questionnaireId/archive
 * @description Archives a draft or published questionnaire.
 * @access Admin, Trainer
 */
router.post(
    `${detailRoute}/archive`,
    ...protect(["admin", "trainer"]),
    validateRequest(archiveQuestionnaireRequestSchema, {
        params: true,
        body: true
    }),
    archiveQuestionnaireHandler
);

/**
 * @route GET /courses/:courseId/questionnaires/:questionnaireId/my-response
 * @description Retrieves the authenticated trainee's own response.
 * @access Trainee
 */
router.get(
    `${detailRoute}/my-response`,
    ...protect(["trainee"]),
    validateRequest(getOwnQuestionnaireResponseRequestSchema, {
        params: true
    }),
    getOwnQuestionnaireResponseHandler
);

/**
 * @route PUT /courses/:courseId/questionnaires/:questionnaireId/my-response
 * @description Saves the trainee's response as a draft.
 * @access Trainee
 */
router.put(
    `${detailRoute}/my-response`,
    ...protect(["trainee"]),
    validateRequest(saveQuestionnaireResponseRequestSchema, {
        params: true,
        body: true
    }),
    saveQuestionnaireResponseHandler
);

/**
 * @route POST /courses/:courseId/questionnaires/:questionnaireId/my-response/submit
 * @description Submits the trainee's response.
 * @access Trainee
 */
router.post(
    `${detailRoute}/my-response/submit`,
    ...protect(["trainee"]),
    validateRequest(submitQuestionnaireResponseRequestSchema, {
        params: true,
        body: true
    }),
    submitQuestionnaireResponseHandler
);

/**
 * @route GET /courses/:courseId/questionnaires/:questionnaireId/responses
 * @description Lists submitted responses for manager review.
 * @access Admin, Trainer
 */
router.get(
    `${detailRoute}/responses`,
    ...protect(["admin", "trainer"]),
    validateRequest(listQuestionnaireResponsesRequestSchema, {
        params: true,
        query: true
    }),
    listQuestionnaireResponsesHandler
);

/**
 * Provides router for this module.
 */
export default router;
