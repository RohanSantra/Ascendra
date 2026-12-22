/**
 * @file supportCase.routes.js
 * @description Registers authenticated, scope-aware support-case routes.
 *
 * Responsibilities:
 * - Apply authentication to all support endpoints.
 * - Resolve the requested organization or platform support scope.
 * - Load organization membership for organization-scoped requests.
 * - Validate route parameters, query values and request bodies.
 * - Apply the raw binary parser to attachment uploads.
 * - Delegate HTTP handling to the support controller.
 *
 * Security boundaries:
 * - Authentication is required for every endpoint.
 * - Every request must explicitly select organization or platform scope.
 * - Organization-scoped requests pass through membership middleware.
 * - Controller handlers receive only middleware-validated request data.
 * - Service modules remain responsible for resource-level authorization.
 *
 * @module support/supportCase.routes.js
 */

import { Router, raw } from "express";
import { authenticate } from "../auth/auth.middleware.js";
import { resolveSupportScope } from "./shared/supportCase.middleware.js";

import validateRequest from "../../middleware/validate.middleware.js";
import asyncHandler from "../../core/utils/asyncHandler.js";

import {
    eligibleHandlersRequestSchema,
    confidentialRoutingRequestSchema,
    updateConfidentialHandlersRequestSchema,
    listCasesRequestSchema,
    submitCaseRequestSchema,
    detailSchema,
    createCaseMessageRequestSchema,
    updateCaseRequestSchema,
    escalateCaseRequestSchema,
    uploadCaseAttachmentRequestSchema,
    downloadCaseAttachmentRequestSchema
} from "./supportCase.validation.js";

import {
    getEligibleHandlers,
    getConfidentialRoutingQueue,
    updateConfidentialHandlers,
    getCases,
    createCase,
    getCaseDetail,
    createCaseMessage,
    patchCase,
    escalateOrganizationCase,
    uploadCaseAttachment,
    downloadCaseAttachment
} from "./supportCase.controller.js";

const router = Router();

/**
 * Authenticates all support endpoints.
 *
 * No support route is publicly accessible.
 */
router.use(authenticate);

router.use(resolveSupportScope);

/**
 * @route GET /handlers
 * @description Retrieves eligible support handlers.
 * @access Authenticated; further scope and case permissions are enforced
 *         by the administration service.
 */
router.get(
    "/handlers",
    validateRequest(eligibleHandlersRequestSchema, { query: true }),
    asyncHandler(getEligibleHandlers)
);

/**
 * @route GET /confidential-routing
 * @description Retrieves the confidential case-routing queue.
 * @access Authenticated; platform authorization is enforced by the
 *         administration service.
 */
router.get(
    "/confidential-routing",
    validateRequest(confidentialRoutingRequestSchema, { query: true }),
    asyncHandler(getConfidentialRoutingQueue)
);

/**
 * @route PUT /cases/:id/handlers
 * @description Reconfigures authorized handlers for a confidential case.
 * @access Authenticated; confidential routing authorization is enforced
 *         by the administration service.
 */
router.put(
    "/cases/:id/handlers",
    validateRequest(updateConfidentialHandlersRequestSchema, {
        params: true,
        body: true
    }),
    asyncHandler(updateConfidentialHandlers)
);

/**
 * @route GET /cases
 * @description Retrieves a paginated support-case inbox.
 * @access Authenticated; inbox permissions are enforced by the query service.
 */
router.get(
    "/cases",
    validateRequest(listCasesRequestSchema, { query: true }),
    asyncHandler(getCases)
);

/**
 * @route POST /cases
 * @description Submits a support case.
 * @access Authenticated.
 */
router.post(
    "/cases",
    validateRequest(submitCaseRequestSchema, { body: true }),
    asyncHandler(createCase)
);

/**
 * @route GET /cases/:id
 * @description Retrieves case details, permitted messages and attachments.
 * @access Authenticated; case-level access is enforced by the query service.
 */
router.get(
    "/cases/:id",
    validateRequest(detailSchema, {
        params: true,
        query: true
    }),
    asyncHandler(getCaseDetail)
);

/**
 * @route POST /cases/:id/messages
 * @description Adds a public reply or internal note.
 * @access Authenticated; message visibility permissions are enforced by
 *         the conversation service.
 */
router.post(
    "/cases/:id/messages",
    validateRequest(createCaseMessageRequestSchema, {
        params: true,
        body: true
    }),
    asyncHandler(createCaseMessage)
);

/**
 * @route PATCH /cases/:id
 * @description Updates support-case status, priority, assignment or resolution.
 * @access Authenticated; handler permissions are enforced by the workflow
 *         service.
 */
router.patch(
    "/cases/:id",
    validateRequest(updateCaseRequestSchema, {
        params: true,
        body: true
    }),
    asyncHandler(patchCase)
);

/**
 * @route POST /cases/:id/escalate
 * @description Escalates an organization case to Platform Support.
 * @access Authenticated; handler permissions are enforced by the workflow
 *         service.
 */
router.post(
    "/cases/:id/escalate",
    validateRequest(escalateCaseRequestSchema, {
        params: true,
        body: true
    }),
    asyncHandler(escalateOrganizationCase)
);

/**
 * @route POST /cases/:id/attachments
 * @description Uploads a PNG, JPEG or PDF attachment.
 * @access Authenticated; case-level access is enforced by the attachment
 *         service.
 *
 * The raw parser is intentionally route-specific. It does not affect JSON
 * request bodies used by the other support endpoints.
 */
router.post(
    "/cases/:id/attachments",
    raw({
        type: ["image/png", "image/jpeg", "application/pdf"],
        limit: "5mb"
    }),
    validateRequest(uploadCaseAttachmentRequestSchema, { params: true }),
    asyncHandler(uploadCaseAttachment)
);

/**
 * @route GET /cases/:id/attachments/:attachmentId
 * @description Downloads an attachment after authorizing access to its case.
 * @access Authenticated; case-level access is enforced by the controller
 *         and access service.
 */
router.get(
    "/cases/:id/attachments/:attachmentId",
    validateRequest(downloadCaseAttachmentRequestSchema, { params: true }),
    asyncHandler(downloadCaseAttachment)
);

export default router;
