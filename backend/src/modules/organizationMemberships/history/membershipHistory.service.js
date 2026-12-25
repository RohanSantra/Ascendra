/**
 * @file membershipHistory.service.js
 * @module organizationMemberships/history/membershipHistory.service.js
 * @description Implements organization membership lifecycle history
 * capture, persistence, and retrieval operations.
 *
 * This module preserves membership lifecycle transitions as immutable
 * historical snapshots. It captures the membership state before a
 * transactional save, determines the resulting lifecycle action after
 * the save, and appends the historical event within the same transaction.
 *
 * It also provides tenant-scoped, paginated retrieval of membership
 * history for authorized callers.
 *
 * @security History retrieval is restricted by both organization and user
 * identifiers. Callers must authorize access to the relevant membership
 * relationship before invoking the retrieval operation.
 *
 * @transaction Historical event creation must participate in the same
 * MongoDB transaction as the corresponding membership change, audit event,
 * and notification outbox operations.
 */

import mongoose from "mongoose";
import MembershipHistory from "./membershipHistory.model.js";
import { requestContext } from "../../../core/runtime/requestContext.js";

/**
 * @constant membershipHistoryFields
 * @description Defines the membership lifecycle fields captured in
 * before-and-after historical snapshots.
 *
 * Keeping this list centralized ensures that both snapshots use the
 * same lifecycle representation.
 */
const fields = [
    "role",
    "status",
    "requestedAt",
    "joinedAt",
    "approvedAt",
    "approvedBy",
    "rejectedAt",
    "rejectedBy",
    "rejectionReason",
    "suspendedAt",
    "suspendedBy",
    "endedAt",
    "endedBy",
    "endReason"
];

/**
 * @name createMembershipSnapshot
 * @description Converts a membership document or plain record into a
 * normalized lifecycle snapshot containing only the supported fields.
 *
 * The requestedAt field falls back to createdAt for older membership
 * records that predate explicit request timestamp tracking.
 *
 * Missing lifecycle values are normalized to null so that historical
 * snapshots have a consistent structure.
 *
 * @param {object|null} record - Membership document or plain record.
 * @returns {object|null} Normalized membership snapshot.
 */
const snapshot = (record) =>
    record
        ? Object.fromEntries(
              fields.map((field) => [
                  field,
                  field === "requestedAt"
                      ? record.requestedAt || record.createdAt || null
                      : (record[field] ?? null)
              ])
          )
        : null;

/**
 * @name captureMembershipBeforeSave
 * @description Captures the membership's previous lifecycle state before
 * a transactional membership save.
 *
 * The business-event hook is responsible for acquiring and attaching the
 * transaction session before this function executes.
 *
 * For existing memberships, the previous persisted state is read using
 * the same transaction session. New memberships have no previous state.
 *
 * A request timestamp is initialized when a membership is created or
 * transitions into the pending state.
 *
 * The captured snapshot is stored in document.$locals so that the
 * corresponding post-save hook can append the historical event.
 *
 * Writes outside an active transaction are intentionally ignored.
 *
 * @param {import("mongoose").Document} document - Membership document
 * being saved.
 * @returns {Promise<void>} Resolves after capturing the previous state.
 */
export async function captureMembershipBeforeSave(document) {
    const session = document.$session();

    /**
     * History capture requires an active transaction.
     *
     * Existing documents are only captured when at least one tracked
     * lifecycle field has changed, avoiding unnecessary history reads
     * for unrelated document updates.
     */
    if (
        !session?.inTransaction() ||
        (!document.isNew && !fields.some((field) => document.isModified(field)))
    ) {
        return;
    }

    /**
     * Retrieve the persisted membership state before the current save.
     *
     * Using the same transaction session ensures that the snapshot
     * corresponds to the transaction's view of the membership record.
     */
    const before = document.isNew
        ? null
        : await document.constructor
              .findById(document._id)
              .select(fields.join(" ") + " createdAt")
              .session(session)
              .lean();

    /**
     * Initialize requestedAt for newly created memberships and
     * memberships transitioning into the pending state.
     */
    if (
        document.isNew ||
        (before?.status !== "pending" && document.status === "pending")
    ) {
        document.requestedAt = new Date();
    }

    /**
     * Store the normalized previous state for the corresponding
     * post-save lifecycle history operation.
     */
    document.$locals.membershipHistory = {
        before: snapshot(before)
    };
}

/**
 * @name recordMembershipAfterSave
 * @description Determines and appends a membership lifecycle history event
 * after the membership document has been saved.
 *
 * The historical event includes the previous state, resulting state,
 * lifecycle action, responsible actor, actor display name, and occurrence
 * timestamp.
 *
 * The history record is created using the caller-provided MongoDB session,
 * ensuring that it commits or rolls back together with the membership
 * change and associated business events.
 *
 * Writes without a captured transactional before-state are intentionally
 * ignored. This prevents seed operations and legacy writes outside the
 * transactional application workflow from fabricating history records.
 *
 * @param {import("mongoose").Document} document - Saved membership document.
 * @param {import("mongoose").ClientSession} session - Active transaction
 * session.
 * @returns {Promise<void>} Resolves after appending the history event.
 */
export async function recordMembershipAfterSave(document, session) {
    const captured = document.$locals.membershipHistory;

    /**
     * Only membership changes captured by the corresponding pre-save
     * transaction hook are eligible for historical recording.
     */
    if (!captured) {
        return;
    }

    const before = captured.before;
    const after = snapshot(document);

    /**
     * Determine the lifecycle action represented by the state transition.
     *
     * End and rejoin transitions take precedence over status changes because
     * they represent distinct membership lifecycle periods.
     *
     * A role change is used as the fallback for other tracked changes.
     */
    const action = !before
        ? "created"
        : after.endedAt && !before.endedAt
          ? "ended"
          : before.endedAt && !after.endedAt
            ? "rejoined"
            : before.status !== after.status
              ? {
                    pending: "requested",
                    approved: "approved",
                    rejected: "rejected",
                    suspended: "suspended"
                }[after.status]
              : "role_changed";

    /**
     * Retrieve the current asynchronous request actor context.
     *
     * The context provides the authenticated actor identity and role
     * when the membership transition originates from an application
     * request.
     */
    const context = requestContext.getStore()?.actor;

    /**
     * Resolve the actor responsible for the transition.
     *
     * The authenticated request actor takes precedence. Lifecycle-specific
     * actor fields provide a fallback for transitions where request
     * context is unavailable.
     */
    const actor =
        context?.userId ||
        (action === "ended"
            ? after.endedBy
            : action === "approved"
              ? after.approvedBy
              : action === "rejected"
                ? after.rejectedBy
                : action === "suspended"
                  ? after.suspendedBy
                  : document.user) ||
        document.user;

    /**
     * Load the actor's display name within the same transaction.
     *
     * The historical name is stored as a snapshot so that future profile
     * changes do not rewrite the identity displayed in historical records.
     */
    const actorRecord = await mongoose
        .model("User")
        .findById(actor)
        .select("firstName lastName")
        .session(session)
        .lean();

    const actorName =
        [actorRecord?.firstName, actorRecord?.lastName]
            .filter(Boolean)
            .join(" ") || "Former account";

    /**
     * Determine the actor's role at the time of the transition.
     *
     * Explicit platform administrator identity is preserved separately
     * from organization membership roles.
     *
     * For lifecycle actions traditionally performed by an administrator,
     * the organization administrator role is used when request context
     * does not provide a role.
     */
    const actorRole =
        (context?.platformRole === "platform_admin"
            ? "platform_admin"
            : null) ||
        context?.role ||
        (["approved", "rejected", "suspended", "ended"].includes(action)
            ? "admin"
            : null);

    /**
     * Append the immutable historical event.
     *
     * Using create() with an array and the transaction session ensures
     * that the event participates in the same transaction as the
     * corresponding membership change.
     */
    await MembershipHistory.create(
        [
            {
                org: document.org,
                user: document.user,
                membership: document._id,
                action,
                actor,
                actorName,
                actorRole,
                before,
                after,
                occurredAt: document.updatedAt || new Date()
            }
        ],
        {
            session
        }
    );

    /**
     * Clear the temporary snapshot after successful history creation.
     *
     * If creation fails, the transaction should abort and the error
     * should propagate through the surrounding business-event hook.
     */
    delete document.$locals.membershipHistory;
}

/**
 * Appends immutable feedback to the membership timeline without changing the
 * applicant's pending status.
 *
 * The caller must authorize the organization administrator and provide an
 * active transaction session.
 */
export async function recordMembershipReviewFeedback({
    membership,
    actorId,
    feedback,
    session
}) {
    const actorRecord = await mongoose
        .model("User")
        .findById(actorId)
        .select("firstName lastName")
        .session(session)
        .lean();

    const actorName =
        [actorRecord?.firstName, actorRecord?.lastName]
            .filter(Boolean)
            .join(" ") || "Former account";
    const state = snapshot(membership);

    const [record] = await MembershipHistory.create(
        [
            {
                org: membership.org,
                user: membership.user,
                membership: membership._id,
                action: "correction_requested",
                actor: actorId,
                actorName,
                actorRole: requestContext.getStore()?.actor?.role || "admin",
                feedback,
                before: state,
                after: state,
                occurredAt: new Date()
            }
        ],
        { session }
    );

    return record;
}

/**
 * @name listMembershipHistory
 * @description Retrieves a user's membership lifecycle history within
 * a specific organization using bounded pagination.
 *
 * Records are returned in reverse chronological order. The descending
 * document identifier provides deterministic ordering when multiple
 * events share the same occurrence timestamp.
 *
 * The result exposes a tenant-scoped historical representation without
 * loading current actor profiles or exposing unrelated membership data.
 *
 * Authorization of the requesting user's relationship to the target
 * membership must be performed by the calling controller or service.
 *
 * @param {object} options - Membership history query options.
 * @param {string|import("mongoose").Types.ObjectId} options.orgId
 * - Organization identifier.
 * @param {string|import("mongoose").Types.ObjectId} options.userId
 * - User whose membership history is requested.
 * @param {number} [options.page=1] - One-based page number.
 * @param {number} [options.limit=10] - Maximum records per page.
 *
 * @returns {Promise<object>} Historical records and pagination metadata.
 */
export async function listMembershipHistory({
    orgId,
    userId,
    page = 1,
    limit = 10
}) {
    /**
     * Both organization and user identifiers are required in the query
     * to prevent history from another tenant from being returned.
     */
    const filter = {
        org: orgId,
        user: userId
    };

    /**
     * Retrieve the requested history page and total record count.
     *
     * The list and count queries use the same tenant-scoped filter.
     */
    const [records, total] = await Promise.all([
        MembershipHistory.find(filter)
            .sort({
                occurredAt: -1,
                _id: -1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        MembershipHistory.countDocuments(filter)
    ]);

    /**
     * Serialize historical records into a stable API representation.
     *
     * Actor display information comes from the immutable historical
     * snapshot rather than the current User document.
     */
    return {
        items: records.map((record) => ({
            id: String(record._id),
            action: record.action,
            occurredAt: record.occurredAt,
            actor: {
                id: record.actor ? String(record.actor) : null,
                name: record.actorName || "Former account",
                role: record.actorRole
            },
            feedback: record.feedback ?? null,
            before: record.before,
            after: record.after
        })),

        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}
