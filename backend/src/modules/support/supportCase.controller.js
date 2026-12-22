/**
 * @file supportCase.controller.js
 * @description Implements HTTP request handlers for support-case endpoints.
 *
 * Responsibilities:
 * - Build the authenticated support context from middleware-populated data.
 * - Delegate support operations to their respective service modules.
 * - Convert service results into the standard API response format.
 * - Handle attachment upload and authorized attachment downloads.
 *
 * Architecture boundaries:
 * - Controllers do not implement support-case business rules.
 * - Services remain responsible for authorization and business invariants.
 * - Request validation is performed by route middleware before handlers run.
 * - Attachment downloads authorize the parent case before loading file bytes.
 *
 * @module support/supportCase.controller.js
 */

import { attachmentNameSchema } from "./attachments/supportCaseAttachment.validation.js";

import ApiResponse from "../../core/responses/ApiResponse.js";

import {
    submitCase,
    listCases,
    caseDetail,
    replyToCase,
    updateCase,
    escalateCase,
    getCaseAttachment,
    attachToCase
} from "./supportCase.service.js";

import {
    eligibleHandlers,
    confidentialRoutingQueue,
    configureConfidentialHandlers
} from "./administration/caseAdministration.service.js";

/**
 * Builds the support access context from authenticated request data.
 *
 * Organization membership middleware is responsible for loading the active
 * organization context on organization-scoped requests. Platform requests
 * use the authenticated platform role and permission information.
 *
 * @param {Object} req Express request populated by authentication and
 *        organization middleware.
 * @returns {Object} Support service access context.
 */
function getSupportContext(req) {
    return {
        scope: req.supportScope,
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.organizationMembership?.role,
        platformRole: req.user.platformRole,
        platformPermissions: req.user.platformPermissions ?? []
    };
}

/**
 * Retrieves eligible support handlers.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function getEligibleHandlers(req, res) {
    const result = await eligibleHandlers(
        getSupportContext(req),
        req.validated.query
    );

    return ApiResponse.ok(
        res,
        "Eligible handlers retrieved.",
        result.items,
        result.pagination
    );
}

/**
 * Retrieves the confidential case-routing queue.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function getConfidentialRoutingQueue(req, res) {
    const result = await confidentialRoutingQueue(
        getSupportContext(req),
        req.validated.query
    );

    return ApiResponse.ok(
        res,
        "Confidential routing retrieved.",
        result.items,
        result.pagination
    );
}

/**
 * Updates the authorized handlers for a confidential support case.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function updateConfidentialHandlers(req, res) {
    const { id } = req.validated.params;

    const result = await configureConfidentialHandlers(
        getSupportContext(req),
        id,
        req.validated.body
    );

    return ApiResponse.ok(res, "Confidential routing updated.", result);
}

/**
 * Retrieves a paginated support-case inbox.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function getCases(req, res) {
    const result = await listCases(getSupportContext(req), req.validated.query);

    return ApiResponse.ok(
        res,
        "Support cases retrieved.",
        result.items,
        result.pagination
    );
}

/**
 * Submits a new support case.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Created API response.
 */
export async function createCase(req, res) {
    const result = await submitCase(getSupportContext(req), req.validated.body);

    return ApiResponse.created(res, "Report submitted.", result);
}

/**
 * Retrieves a support case with its messages and attachment metadata.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function getCaseDetail(req, res) {
    const result = await caseDetail(
        getSupportContext(req),
        req.validated.params.id,
        req.validated.query
    );

    return ApiResponse.ok(res, "Support case retrieved.", result);
}

/**
 * Adds a public reply or internal note to a support case.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Created API response.
 */
export async function createCaseMessage(req, res) {
    const result = await replyToCase(
        getSupportContext(req),
        req.validated.params.id,
        req.validated.body
    );

    return ApiResponse.created(res, "Message saved.", result);
}

/**
 * Applies a support-case status, priority, assignment or resolution update.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function patchCase(req, res) {
    const result = await updateCase(
        getSupportContext(req),
        req.validated.params.id,
        req.validated.body
    );

    return ApiResponse.ok(res, "Support case updated.", result);
}

/**
 * Escalates an organization support case to Platform Support.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Standard API response.
 */
export async function escalateOrganizationCase(req, res) {
    const result = await escalateCase(
        getSupportContext(req),
        req.validated.params.id,
        req.validated.body
    );

    return ApiResponse.ok(res, "Case escalated.", result);
}

/**
 * Uploads an attachment to a support case.
 *
 * The raw body parser runs in the route before this handler. The filename
 * header is validated here because it is not part of the JSON request body.
 *
 * @param {Object} req Express request containing the raw file buffer.
 * @param {Object} res Express response.
 * @returns {Promise<Object>} Created attachment metadata response.
 */
export async function uploadCaseAttachment(req, res) {
    const name = attachmentNameSchema.parse(req.get("X-File-Name"));

    const mimeType = req.get("Content-Type")?.split(";")[0];

    const result = await attachToCase(
        getSupportContext(req),
        req.validated.params.id,
        {
            buffer: req.body,
            name,
            mimeType
        }
    );

    return ApiResponse.created(res, "Attachment uploaded.", result);
}

/**
 * Downloads an attachment after verifying access to its parent case.
 *
 * The parent case authorization check happens before querying the attachment.
 * Binary data is explicitly selected because the attachment model excludes it
 * from ordinary queries.
 *
 * @param {Object} req Express request.
 * @param {Object} res Express response.
 * @returns {Promise<Object|void>} Sends the attachment bytes.
 * @throws {AppError} If the attachment does not exist.
 */
export async function downloadCaseAttachment(req, res) {
    const { id, attachmentId } = req.validated.params;

    const file = await getCaseAttachment(
        getSupportContext(req),
        id,
        attachmentId
    );

    res.set({
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${file.name}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
    });

    return res.send(file.data);
}
