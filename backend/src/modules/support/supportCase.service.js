/**
 * @file supportCase.service.js
 * @description Public compatibility facade for support-case services.
 *
 * This module preserves the original supportCase.service.js import contract
 * while delegating implementation to focused service modules.
 *
 * Keep route and cross-module imports pointed at this facade unless a caller
 * has a deliberate reason to depend on a specific internal service module.
 *
 * @module support/supportCase.service.js
 */

// Access control, authorization and caller-safe case projections.
export {
    isCaseHandler,
    canAccessCase,
    projectCase,
    loadCase
} from "./shared/supportCase.access.service.js";

// Case creation and initial handler routing.
export { submitCase } from "./supportCase.submission.service.js";

// Inbox queries and case detail retrieval.
export { listCases, caseDetail } from "./supportCase.query.service.js";

// Public replies and handler-only internal notes.
export { replyToCase } from "./conversations/supportCase.conversation.service.js";

// Status transitions, assignment, resolution and escalation.
export {
    transitions,
    updateCase,
    escalateCase
} from "./supportCase.workflow.service.js";

// Attachment signature validation and upload handling.
export {
    sniffAttachment,
    attachToCase,
    getCaseAttachment
} from "./attachments/supportCase.attachment.service.js";
