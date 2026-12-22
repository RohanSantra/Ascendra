/**
 * @file questionnaire.controller.js
 * @module assessments/questionnaire/questionnaire.controller.js
 * @description Handles HTTP requests for questionnaires and private learner responses.
 *
 * HTTP controllers for trainer questionnaires.
 *
 * Controllers do not contain business rules or database queries. They pass
 * authenticated organization context and validated request data to services.
 */

import {
    listQuestionnaires,
    getQuestionnaire,
    createQuestionnaire,
    updateQuestionnaire,
    publishQuestionnaire,
    archiveQuestionnaire,
    getOwnQuestionnaireResponse,
    writeQuestionnaireResponse,
    listQuestionnaireResponses
} from "./questionnaire.service.js";
import ApiResponse from "../../../core/responses/ApiResponse.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";

/**
 * Builds the trusted service context from authenticated middleware data and
 * validated route parameters.
 *
 * @param {import("express").Request} req
 * @returns {object}
 */
function getContext(req) {
    return {
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.organizationMembership.role,
        ...req.validated.params
    };
}

/**
 * Lists questionnaires for a course.
 *
 * @route GET /courses/:courseId/questionnaires
 * @access Admin, Trainer, Trainee
 */
export const listQuestionnairesHandler = asyncHandler(async (req, res) => {
    const result = await listQuestionnaires(
        getContext(req),
        req.validated.query
    );

    return ApiResponse.ok(
        res,
        "Questionnaires retrieved.",
        result.items,
        result.pagination
    );
});

/**
 * Creates a questionnaire draft.
 *
 * @route POST /courses/:courseId/questionnaires
 * @access Admin, Trainer
 */
export const createQuestionnaireHandler = asyncHandler(async (req, res) => {
    const item = await createQuestionnaire(getContext(req), req.validated.body);

    return ApiResponse.created(res, "Questionnaire draft created.", item);
});

/**
 * Retrieves a questionnaire visible to the current user.
 *
 * @route GET /courses/:courseId/questionnaires/:questionnaireId
 * @access Admin, Trainer, Trainee
 */
export const getQuestionnaireHandler = asyncHandler(async (req, res) => {
    const item = await getQuestionnaire(getContext(req));

    return ApiResponse.ok(res, "Questionnaire retrieved.", item);
});

/**
 * Updates a questionnaire draft.
 *
 * @route PUT /courses/:courseId/questionnaires/:questionnaireId
 * @access Admin, Trainer
 */
export const updateQuestionnaireHandler = asyncHandler(async (req, res) => {
    const item = await updateQuestionnaire(getContext(req), req.validated.body);

    return ApiResponse.ok(res, "Questionnaire draft updated.", item);
});

/**
 * Publishes a questionnaire.
 *
 * @route POST /courses/:courseId/questionnaires/:questionnaireId/publish
 * @access Admin, Trainer
 */
export const publishQuestionnaireHandler = asyncHandler(async (req, res) => {
    const item = await publishQuestionnaire(
        getContext(req),
        req.validated.body
    );

    return ApiResponse.ok(res, "Questionnaire publish completed.", item);
});

/**
 * Archives a questionnaire.
 *
 * @route POST /courses/:courseId/questionnaires/:questionnaireId/archive
 * @access Admin, Trainer
 */
export const archiveQuestionnaireHandler = asyncHandler(async (req, res) => {
    const item = await archiveQuestionnaire(
        getContext(req),
        req.validated.body
    );

    return ApiResponse.ok(res, "Questionnaire archive completed.", item);
});

/**
 * Retrieves the authenticated trainee's own response.
 *
 * @route GET /courses/:courseId/questionnaires/:questionnaireId/my-response
 * @access Trainee
 */
export const getOwnQuestionnaireResponseHandler = asyncHandler(
    async (req, res) => {
        const response = await getOwnQuestionnaireResponse(getContext(req));

        return ApiResponse.ok(res, "Personal response retrieved.", response);
    }
);

/**
 * Saves or submits the authenticated trainee's response.
 *
 * @param {object} req - Express request.
 * @param {object} res - Express response.
 * @param {{submit: boolean}} options - Save or submit operation.
 * @returns {Promise<object>}
 */
function writeResponseHandler({ submit }) {
    return asyncHandler(async (req, res) => {
        const response = await writeQuestionnaireResponse(
            getContext(req),
            req.validated.body,
            { submit }
        );

        return ApiResponse.ok(
            res,
            submit
                ? "Questionnaire response submitted."
                : "Questionnaire response saved.",
            response
        );
    });
}

/**
 * Saves a trainee's questionnaire response as a draft.
 *
 * @route PUT /courses/:courseId/questionnaires/:questionnaireId/my-response
 * @access Trainee
 */
export const saveQuestionnaireResponseHandler = writeResponseHandler({
    submit: false
});

/**
 * Submits a trainee's questionnaire response.
 *
 * @route POST /courses/:courseId/questionnaires/:questionnaireId/my-response/submit
 * @access Trainee
 */
export const submitQuestionnaireResponseHandler = writeResponseHandler({
    submit: true
});

/**
 * Lists submitted questionnaire responses for managers.
 *
 * @route GET /courses/:courseId/questionnaires/:questionnaireId/responses
 * @access Admin, Trainer
 */
export const listQuestionnaireResponsesHandler = asyncHandler(
    async (req, res) => {
        const result = await listQuestionnaireResponses(
            getContext(req),
            req.validated.query
        );

        return ApiResponse.ok(
            res,
            "Submitted questionnaire responses retrieved.",
            result.items,
            {
                ...result.pagination,
                summary: result.summary
            }
        );
    }
);
