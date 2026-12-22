/**
 * @file supportCase.workflow.service.js
 * @description Implements support-case lifecycle transitions, assignment,
 *              resolution and organization-to-platform escalation.
 *
 * Responsibilities:
 * - Validate and apply allowed status transitions.
 * - Enforce handler-only case management operations.
 * - Allow reporters to reopen their own cases without changing other fields.
 * - Validate assignee eligibility for the case's support scope.
 * - Require a resolution summary before resolving or closing a case.
 * - Escalate an organization case into a separate platform case.
 * - Record workflow history, audit events and notifications transactionally.
 *
 * Security boundaries:
 * - Case access is checked before workflow operations.
 * - Atomic writes repeat scope and organization constraints.
 * - Organization cases cannot be assigned to platform administrators.
 * - Platform cases require active platform administrators as assignees.
 * - Confidential cases require explicitly authorized handlers.
 * - Escalation copies only the subject, supplied escalation reason, category,
 *   and priority. It does not copy tenant messages, notes or attachments.
 *
 * Transaction behavior:
 * - Each workflow mutation uses a MongoDB transaction.
 * - Optimistic revision checks prevent stale updates from overwriting newer
 *   case state.
 *
 * @module support/supportCase.workflow.service.js
 */

import mongoose from "mongoose";

import SupportCase from "./supportCase.model.js";
import User from "../auth/user.model.js";
import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";

import AppError from "../../core/errors/AppError.js";

import {
    audit,
    notify,
    notifyHandlers
} from "./shared/supportCase.notification.service.js";

import {
    isCaseHandler,
    loadCase,
    projectCase
} from "./shared/supportCase.access.service.js";

import { submitCase } from "./supportCase.submission.service.js";

/**
 * Allowed support-case status transitions.
 *
 * Transitions are deliberately explicit. A caller cannot move a case to an
 * arbitrary status merely because the target status exists in the schema.
 */
export const transitions = Object.freeze({
    submitted: ["acknowledged", "under_review"],
    acknowledged: ["under_review", "waiting_for_reporter", "resolved"],
    under_review: ["waiting_for_reporter", "resolved"],
    waiting_for_reporter: ["under_review", "resolved"],
    escalated: ["under_review", "resolved"],
    resolved: ["closed", "reopened"],
    closed: ["reopened"],
    reopened: ["under_review", "waiting_for_reporter", "resolved"]
});

/**
 * Checks whether a user is authorized to become the assignee of a case.
 *
 * Organization cases can only be assigned to active, approved organization
 * administrators. Platform cases can only be assigned to active platform
 * administrators. Confidential platform cases additionally require the
 * explicit confidential_cases permission and per-case authorization.
 *
 * @param {Object} item Existing support case.
 * @param {string} assigneeId Proposed assignee identifier.
 * @returns {Promise<boolean>} Whether the proposed assignee is eligible.
 */
async function isEligibleAssignee(item, assigneeId) {
    const assignee = await User.findOne({
        _id: assigneeId,
        status: "active"
    })
        .select("_id platformRole platformPermissions")
        .lean();

    if (!assignee || String(assigneeId) === String(item.reporter)) {
        return false;
    }

    if (item.scope === "organization") {
        if (assignee.platformRole === "platform_admin") {
            return false;
        }

        const membership = await OrganizationMembership.findOne({
            org: item.org,
            user: assigneeId,
            role: "admin",
            status: "approved"
        })
            .select("_id")
            .lean();

        return Boolean(membership);
    }

    if (assignee.platformRole !== "platform_admin") {
        return false;
    }

    if (!item.confidential) {
        return true;
    }

    return (
        item.authorizedHandlers.some(
            (id) => String(id) === String(assigneeId)
        ) && (assignee.platformPermissions ?? []).includes("confidential_cases")
    );
}

/**
 * Updates a support case's status, priority, assignee or resolution.
 *
 * Reporters may only reopen their own cases. All other updates require
 * handler access. The update uses the expected revision supplied by the
 * client and repeats scope/organization restrictions in the atomic query.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} id Support-case identifier.
 * @param {Object} data Validated transition payload.
 * @param {number} data.expectedRevision Expected current case revision.
 * @param {string} [data.status] Requested next status.
 * @param {string} [data.priority] Requested priority.
 * @param {string|null} [data.assignedTo] Proposed assignee.
 * @param {string} [data.resolution] Resolution summary.
 * @param {string} data.reason Reason for the workflow change.
 * @returns {Promise<Object>} Updated caller-safe support case.
 * @throws {AppError} If authorization, transition, assignment or revision
 *         validation fails.
 */
export async function updateCase(context, id, data) {
    const item = await loadCase(context, id);
    const handler = isCaseHandler(context, item);

    if (!handler) {
        // A reporter's reopen operation must not become a way to modify
        // priority, assignment, resolution or any other handler-controlled
        // field.
        const onlyReopen =
            data.status === "reopened" &&
            data.priority === undefined &&
            data.assignedTo === undefined &&
            data.resolution === undefined;

        if (!onlyReopen) {
            throw new AppError(
                "Case handler permission required.",
                403,
                "FORBIDDEN"
            );
        }
    }

    if (data.status && !transitions[item.status]?.includes(data.status)) {
        throw new AppError(
            "This status transition is not allowed.",
            409,
            "CASE_TRANSITION_INVALID"
        );
    }

    if (
        ["resolved", "closed"].includes(data.status) &&
        !(data.resolution || item.resolution).trim()
    ) {
        throw new AppError(
            "Provide a resolution summary.",
            422,
            "RESOLUTION_REQUIRED"
        );
    }

    if (data.assignedTo !== undefined && data.assignedTo !== null) {
        const eligible = await isEligibleAssignee(item, data.assignedTo);

        if (!eligible) {
            throw new AppError(
                "Assignee is not authorized for this case.",
                422,
                "ASSIGNEE_INVALID"
            );
        }
    }

    const { expectedRevision, reason, ...updates } = data;

    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            const filter = {
                _id: id,
                revision: expectedRevision,
                scope: context.scope,
                ...(context.scope === "organization" && {
                    org: context.orgId
                })
            };

            result = await SupportCase.findOneAndUpdate(
                filter,
                {
                    $set: updates,
                    $inc: {
                        revision: 1
                    },
                    $push: {
                        history: {
                            action: data.status ?? "updated",
                            actor: context.userId,
                            reason
                        }
                    }
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                    session
                }
            ).lean();

            if (!result) {
                throw new AppError(
                    "Case changed. Reload before updating.",
                    409,
                    "CASE_CONFLICT"
                );
            }

            await audit(context, item, "support.case.updated", session, reason);

            await notify(
                result,
                item.reporter,
                `case:${id}:revision:${result.revision}`,
                session
            );

            if (data.status === "reopened") {
                await notifyHandlers(
                    result,
                    `case:${id}:reopened:${result.revision}`,
                    session,
                    context.userId
                );
            }

            if (
                data.assignedTo &&
                String(data.assignedTo) !== String(item.assignedTo)
            ) {
                await notify(
                    result,
                    data.assignedTo,
                    `case:${id}:assigned:${result.revision}`,
                    session
                );
            }
        });
    } finally {
        await session.endSession();
    }

    return projectCase(context, result);
}

/**
 * Escalates an open organization support case to Platform Support.
 *
 * A separate platform case is created inside the same transaction as the
 * organization case transition. The platform case receives only the
 * information explicitly supplied for escalation; tenant conversation
 * history, internal notes, attachments and other organization records are
 * not copied.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} id Organization support-case identifier.
 * @param {Object} data Escalation payload.
 * @param {number} data.expectedRevision Expected current case revision.
 * @param {string} data.reason Escalation information for Platform Support.
 * @param {"platform"|"platform_confidential"} [data.destination="platform"]
 *        Platform destination and confidentiality selection.
 * @returns {Promise<Object>} Updated organization case.
 * @throws {AppError} If the case is not an open organization case managed by
 *         the caller, or if the revision has changed.
 */
export async function escalateCase(
    context,
    id,
    { expectedRevision, reason, destination = "platform" }
) {
    const item = await loadCase(context, id);

    if (
        !isCaseHandler(context, item) ||
        item.scope !== "organization" ||
        ["resolved", "closed"].includes(item.status)
    ) {
        throw new AppError(
            "Only an open organization case can be escalated by its handler.",
            403,
            "FORBIDDEN"
        );
    }

    if (!["platform", "platform_confidential"].includes(destination)) {
        throw new AppError(
            "Invalid escalation destination.",
            422,
            "ESCALATION_DESTINATION_INVALID"
        );
    }

    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            // Create the platform case within the same transaction. The
            // submission service assigns its own platform handlers and
            // applies the confidential-category policy.
            const platformCase = await submitCase(
                {
                    ...context,
                    scope: "platform",
                    role: "admin"
                },
                {
                    subject: `Escalation: ${item.subject}`.slice(0, 200),
                    description: reason,
                    category:
                        destination === "platform_confidential"
                            ? "security"
                            : "technical",
                    priority: item.priority,
                    confidential: destination === "platform_confidential"
                },
                { session }
            );

            // The source case update is scoped to the exact organization
            // and expected revision, preventing a stale escalation from
            // linking a platform case to an already changed source case.
            result = await SupportCase.findOneAndUpdate(
                {
                    _id: id,
                    scope: "organization",
                    org: context.orgId,
                    revision: expectedRevision,
                    escalatedCase: null
                },
                {
                    $set: {
                        status: "escalated",
                        escalatedCase: platformCase._id
                    },
                    $inc: {
                        revision: 1
                    },
                    $push: {
                        history: {
                            action: "escalated",
                            actor: context.userId,
                            reason
                        }
                    }
                },
                {
                    returnDocument: "after",
                    session
                }
            ).lean();

            if (!result) {
                throw new AppError(
                    "Case changed. Reload before escalating.",
                    409,
                    "CASE_CONFLICT"
                );
            }

            await audit(
                context,
                result,
                "support.case.escalated",
                session,
                reason
            );

            await notify(
                result,
                item.reporter,
                `case:${id}:escalated:${result.revision}`,
                session
            );
        });
    } finally {
        await session.endSession();
    }

    return result;
}
