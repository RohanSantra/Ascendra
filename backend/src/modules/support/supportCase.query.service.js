/**
 * @file supportCase.query.service.js
 * @description Provides support-case inbox, detail, message and attachment
 *              metadata queries.
 *
 * Responsibilities:
 * - Retrieve paginated support-case inbox results.
 * - Apply scope, organization, role and queue visibility filters.
 * - Search cases by subject without interpreting user input as regex syntax.
 * - Retrieve an individual case with its permitted conversation messages.
 * - Return attachment metadata without exposing stored attachment bytes.
 * - Record access to case details, including confidential case access.
 *
 * Security boundaries:
 * - Every query is restricted to the caller's support scope.
 * - Organization queries are additionally restricted to the active org.
 * - Platform administrators cannot use organization support inbox access.
 * - Confidential platform cases are visible in the handler inbox only to
 *   platform administrators with the explicit confidential_cases permission.
 * - Reporters see public messages only; internal notes are handler-only.
 * - Attachment binary data is never selected by these query operations.
 *
 * @module support/supportCase.query.service.js
 */

import SupportCase, {
    CaseMessage,
    CaseAttachment
} from "./supportCase.model.js";

import AppError from "../../core/errors/AppError.js";

import { audit } from "./shared/supportCase.notification.service.js";

import {
    isCaseHandler,
    loadCase,
    projectCase
} from "./shared/supportCase.access.service.js";

/**
 * Retrieves a paginated support-case list for the requested queue.
 *
 * Queue behavior:
 * - `mine`: returns cases reported by the authenticated user.
 * - Platform `inbox`: returns non-confidential cases and, when authorized,
 *   confidential cases explicitly assigned to the caller's handler access.
 * - Organization `inbox`: returns cases reported by other users, for
 *   organization administrators only.
 * - When omitted, platform administrators default to `inbox`; other users
 *   default to `mine`.
 *
 * Search input is escaped before being used in a regular expression so
 * special regex characters are treated as literal search text.
 *
 * @param {Object} context Authenticated support access context.
 * @param {Object} filters Validated query filters.
 * @param {number} filters.page One-based page number.
 * @param {number} filters.limit Maximum number of results per page.
 * @param {string} [filters.queue] Queue selector: mine or inbox.
 * @param {string} [filters.search] Optional subject search.
 * @param {string} [filters.status] Optional case status filter.
 * @param {string} [filters.priority] Optional priority filter.
 * @returns {Promise<{items: Object[], pagination: Object}>}
 *          Paginated case summaries.
 * @throws {AppError} If the caller does not have inbox permission.
 */
export async function listCases(context, filters) {
    const { page, limit, queue, search, status, priority } = filters;
    const selectedQueue =
        queue ??
        (context.scope === "platform" &&
        context.platformRole === "platform_admin"
            ? "inbox"
            : "mine");

    // Scope and organization filters are applied before role-specific
    // visibility rules so inbox queries cannot cross tenant boundaries.
    const filter = {
        scope: context.scope,
        ...(context.scope === "organization" && {
            org: context.orgId
        }),
        ...(status && { status }),
        ...(priority && { priority })
    };

    if (selectedQueue === "mine") {
        filter.reporter = context.userId;
    } else if (
        context.scope === "platform" &&
        context.platformRole === "platform_admin"
    ) {
        // Confidential cases are not globally visible to platform admins.
        // The explicit authorizedHandlers field grants per-case visibility.
        filter.$or = [
            { confidential: false },
            ...((context.platformPermissions ?? []).includes(
                "confidential_cases"
            )
                ? [{ authorizedHandlers: context.userId }]
                : [])
        ];

        // A reporter must use their own reports queue rather than the
        // handler inbox, even if they are also a platform administrator.
        filter.reporter = { $ne: context.userId };
    } else if (
        context.scope === "organization" &&
        context.role === "admin" &&
        context.platformRole !== "platform_admin"
    ) {
        filter.reporter = { $ne: context.userId };
    } else {
        throw new AppError(
            "Support inbox permission required.",
            403,
            "FORBIDDEN"
        );
    }

    if (search) {
        filter.subject = {
            $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            $options: "i"
        };
    }

    const [items, total] = await Promise.all([
        SupportCase.find(filter)
            .select("-description -history -authorizedHandlers")
            .sort({
                updatedAt: -1,
                _id: 1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        SupportCase.countDocuments(filter)
    ]);

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Retrieves a support case with its permitted conversation messages and
 * attachment metadata.
 *
 * Reporters receive public messages only. Case handlers can also retrieve
 * internal notes. The access service performs the case-level authorization
 * check before any related messages or attachment metadata are returned.
 *
 * Message queries are sorted newest-first in MongoDB and reversed before
 * returning so the selected page is presented in chronological order.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} id Support-case identifier.
 * @param {Object} [pagination] Message pagination options.
 * @param {number} [pagination.page=1] One-based message page.
 * @param {number} [pagination.limit=30] Maximum messages per page.
 * @returns {Promise<Object>} Case details, messages, attachments and
 *          pagination metadata.
 * @throws {AppError} If the case does not exist or the caller is not
 *         authorized to access it.
 */
export async function caseDetail(context, id, { page = 1, limit = 30 } = {}) {
    const item = await loadCase(context, id);
    const handler = isCaseHandler(context, item);

    // Internal notes are excluded from the query itself for non-handlers.
    // This avoids loading confidential conversation content into the
    // reporter-facing service result.
    const messageFilter = {
        case: id,
        ...(!handler && {
            visibility: "public"
        })
    };

    const [messages, total, attachments] = await Promise.all([
        CaseMessage.find(messageFilter)
            .sort({
                createdAt: -1,
                _id: -1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate("author", "firstName lastName")
            .lean(),

        CaseMessage.countDocuments(messageFilter),

        // The attachment schema stores binary data separately from the
        // metadata returned by this endpoint. Never select that data here.
        CaseAttachment.find({
            case: id
        })
            .select("-data")
            .lean()
    ]);

    // Record access after authorization succeeds. Confidential access is
    // recorded separately to support security review and audit reporting.
    await audit(
        context,
        item,
        item.confidential
            ? "support.confidential.accessed"
            : "support.case.accessed"
    );

    return {
        item: projectCase(context, item),
        canManage: handler,
        messages: messages.reverse(),
        attachments,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}
