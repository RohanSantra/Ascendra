/**
 * @file supportCase.conversation.service.js
 * @description Handles public replies and private internal notes on support
 *              cases.
 *
 * Responsibilities:
 * - Authorize the caller before accepting a conversation message.
 * - Restrict internal notes to authorized case handlers.
 * - Prevent replies and notes on closed cases.
 * - Use optimistic concurrency to prevent lost updates.
 * - Record conversation activity in the audit log.
 * - Notify the reporter or relevant handlers after public replies.
 *
 * Security boundaries:
 * - Case access is checked before a message can be created.
 * - Internal notes are handler-only.
 * - The atomic case update repeats the scope and organization constraints.
 * - The caller cannot change the message author, case ID or visibility
 *   outside the validated message payload contract.
 *
 * Transaction behavior:
 * - The case revision update, message creation, audit event and notification
 *   enqueue are committed together.
 *
 * @module support/conversations/supportCase.conversation.service.js
 */

import mongoose from "mongoose";

import SupportCase, { CaseMessage } from "../supportCase.model.js";

import AppError from "../../../core/errors/AppError.js";

import {
    audit,
    notify,
    notifyHandlers
} from "../shared/supportCase.notification.service.js";

import {
    isCaseHandler,
    loadCase
} from "../shared/supportCase.access.service.js";

/**
 * Adds a public reply or an internal note to a support case.
 *
 * Public replies:
 * - A reporter's reply notifies the assigned handler or eligible handlers.
 * - A handler's reply notifies the reporter.
 *
 * Internal notes:
 * - Can only be added by a case handler.
 * - Are not sent to the reporter.
 *
 * The case revision is incremented atomically before the message is created.
 * If another operation changes the case after it was loaded, the revision
 * comparison fails and the transaction is aborted.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} id Support-case identifier.
 * @param {Object} data Validated message data.
 * @param {string} data.visibility Message visibility: public or internal.
 * @param {string} data.body Message body.
 * @returns {Promise<Object>} Newly created message document as a plain object.
 * @throws {AppError} If access is denied, the case is closed, an internal
 *         note is attempted by a non-handler, or the case revision changed.
 */
export async function replyToCase(context, id, data) {
    const item = await loadCase(context, id);
    const handler = isCaseHandler(context, item);

    if (data.visibility === "internal" && !handler) {
        throw new AppError(
            "Internal notes require case handler permission.",
            403,
            "FORBIDDEN"
        );
    }

    if (item.status === "closed") {
        throw new AppError(
            "Reopen the case before replying.",
            409,
            "CASE_CLOSED"
        );
    }

    const session = await mongoose.startSession();
    let message;

    try {
        await session.withTransaction(async () => {
            // Repeat the authorization scope in the atomic write filter.
            // This prevents a stale or mismatched request context from
            // updating a case outside the caller's current tenant boundary.
            const caseFilter = {
                _id: id,
                scope: context.scope,
                revision: item.revision,
                status: { $ne: "closed" },
                ...(context.scope === "organization" && {
                    org: context.orgId
                })
            };

            const lock = await SupportCase.updateOne(
                caseFilter,
                {
                    $inc: {
                        revision: 1
                    },
                    $set: {
                        updatedAt: new Date()
                    }
                },
                { session }
            );

            if (!lock.modifiedCount) {
                throw new AppError(
                    "Case changed. Reload before replying.",
                    409,
                    "CASE_CONFLICT"
                );
            }

            // The validated route payload supplies only visibility and body.
            // Author and case identifiers are always assigned from trusted
            // server-side context.
            [message] = await CaseMessage.create(
                [
                    {
                        case: id,
                        author: context.userId,
                        visibility: data.visibility,
                        body: data.body
                    }
                ],
                { session }
            );

            await audit(
                context,
                item,
                data.visibility === "internal"
                    ? "support.note.added"
                    : "support.reply.added",
                session
            );

            // Internal notes never trigger reporter-facing notifications.
            if (data.visibility === "public") {
                if (handler) {
                    await notify(
                        item,
                        item.reporter,
                        `case:${id}:reply:${message._id}`,
                        session
                    );
                } else {
                    await notifyHandlers(
                        item,
                        `case:${id}:reply:${message._id}`,
                        session,
                        context.userId
                    );
                }
            }
        });
    } finally {
        await session.endSession();
    }

    return message.toObject();
}
