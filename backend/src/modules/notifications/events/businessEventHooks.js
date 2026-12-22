/**
 * @file businessEventHooks.js
 * @module notifications/events/businessEventHooks.js
 * @description
 * Shared Mongoose schema hooks for publishing business lifecycle events.
 *
 * This module connects model persistence with the platform's audit and
 * notification workflows. It supports both document saves and
 * findOneAndUpdate operations.
 *
 * Transaction ownership:
 * - If the write already has a MongoDB session, the calling service owns it.
 * - If an authenticated request context exists but the write has no session,
 *   the hook creates and manages an operation-level transaction.
 * - Writes without an active request context do not publish these hook events.
 *
 * Audit records and notification-delivery records are persisted alongside
 * the originating business write whenever the transaction is available.
 *
 * Background workflows should use explicit outbox operations instead of
 * relying on request-context hooks.
 */

import mongoose from "mongoose";

import NotificationDelivery from "../delivery/notificationDelivery.model.js";

import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";

import { requestContext } from "../../../core/runtime/requestContext.js";

import { queueFanout } from "../fanout/notificationFanout.service.js";
import { NotificationFanout } from "../fanout/notificationFanout.model.js";

/**
 * Resolves a potentially nested property path from a document-like object.
 *
 * Supports paths such as "trainer.user" without throwing when an intermediate
 * property is null or undefined.
 *
 * @param {Object} document - Source document or plain object.
 * @param {string} path - Dot-separated property path.
 * @returns {*} Resolved property value, or undefined.
 */
const valueAt = (document, path) =>
    path.split(".").reduce((value, key) => value?.[key], document);

/**
 * Installs audit and notification hooks on a Mongoose schema.
 *
 * The configured schema can publish business events after successful
 * persistence. Event publication is controlled by the active request context
 * and the configured lifecycle state/watch fields.
 *
 * Supported configuration properties used by this implementation:
 *
 * @param {Object} schema - Mongoose schema receiving the hooks.
 * @param {Object} config - Business-event integration configuration.
 * @param {string} config.domain - Business resource domain.
 * @param {string} config.title - Human-readable resource title.
 * @param {string} config.category - Audit category.
 * @param {string} config.recipient - Dot-separated recipient property path.
 * @param {string} [config.state="status"] - Lifecycle state property path.
 * @param {string[]} [config.watch=[]] - Additional fields that trigger events.
 * @param {string} [config.path] - Frontend destination for notifications.
 * @param {string} [config.notificationCategory="learning"] - Notification category.
 * @param {boolean} [config.account] - Whether the event is account-scoped.
 * @param {boolean} [config.auditOrganization] - Whether audit scope uses document.org.
 * @param {boolean} [config.courseTrainer] - Whether the course trainer is an additional recipient.
 * @param {boolean} [config.critical] - Whether the event is security-sensitive.
 * @param {Function} [config.beforeSave] - Optional pre-save integration callback.
 * @param {Function} [config.afterSave] - Optional post-save integration callback.
 * @returns {void}
 */
export function installBusinessEventHooks(schema, config) {
    /**
     * Publishes the audit and notification side effects for a persisted event.
     *
     * The caller supplies the session so that audit records, notification
     * fanout, and delivery records can participate in the originating
     * transaction.
     *
     * @param {Object} document - Persisted business document.
     * @param {string|undefined} state - Resolved lifecycle event state.
     * @param {mongoose.ClientSession|null} session - Active write session.
     * @returns {Promise<void>}
     */
    const publish = async (document, state, session) => {
        const context = requestContext.getStore();

        // Do not emit implicit business events outside an authenticated request
        // context or before the originating document has an identity.
        if (!context || !document?._id || state === undefined) return;

        const actor = context.actor;

        // Some lifecycle events are initiated by the recipient themselves.
        const actorId = actor?.userId ?? valueAt(document, config.recipient);

        // Account events deliberately remain outside organization scope.
        const org = config.account
            ? null
            : (document.org ?? actor?.orgId ?? null);

        const action = `${config.domain}.${state}`;

        const stamp = document.updatedAt ?? document.createdAt ?? new Date();

        // Include the lifecycle timestamp so separate updates to the same
        // resource can generate distinct idempotency keys.
        const eventKey = `${config.domain}:${document._id}:${state}:${new Date(stamp).getTime()}`;

        const primary = valueAt(document, config.recipient);

        const recipients = primary ? [primary._id ?? primary] : [];

        // Organization applications are routed to platform administrators.
        if (config.domain === "organization" && state === "created") {
            await queueFanout(
                {
                    eventKey,
                    kind: "platform_admins",
                    org: null,
                    title: "Organization application received",
                    message: "An organization application is awaiting review.",
                    path: "/workspace/organization-applications"
                },
                session
            );
        }

        // Membership and trainer eligibility requests require organization
        // administrator review.
        if (
            ["membership", "trainer_eligibility"].includes(config.domain) &&
            ["created", "pending"].includes(state)
        ) {
            await queueFanout(
                {
                    eventKey,
                    kind: "organization_admins",
                    org: document.org,
                    title: "Approval request received",
                    message: "A new request is awaiting organization review.",
                    path:
                        config.domain === "trainer_eligibility"
                            ? "/workspace/trainer-approvals"
                            : "/workspace/membership-requests"
                },
                session
            );
        }

        let kind;

        // Published courses are discoverable by eligible trainees.
        if (config.domain === "course" && state === "published") {
            kind = "course_discovery";
        } else if (
            config.domain === "course" &&
            state !== "created" &&
            document.status !== "draft"
        ) {
            kind = "course_learners";
        } else if (
            ["assessment", "course_material"].includes(config.domain) &&
            (document.status === "published" ||
                (config.domain === "course_material" && state === "created"))
        ) {
            kind = "course_learners";
        } else if (
            config.domain === "announcement" &&
            document.status === "published"
        ) {
            kind = "announcement";
        }

        // Fanout records describe the changed resource; recipient expansion
        // is delegated to the notification fanout workflow.
        if (kind) {
            await queueFanout(
                {
                    eventKey,
                    kind,
                    org: document.org,
                    course:
                        config.domain === "course"
                            ? document._id
                            : document.course,
                    audience: document.audience,
                    title: `${config.title} update`,
                    message: `${config.title} information has changed. Open Ascendra for the current details.`,
                    path:
                        kind === "course_discovery"
                            ? "/workspace/course-catalogue"
                            : config.domain === "course"
                              ? `/workspace/study/${document._id}`
                              : config.path,
                    category: config.notificationCategory ?? "learning"
                },
                session
            );
        }

        // Certain resource events also notify the course trainer. The course
        // lookup is tenant-scoped to avoid resolving a cross-organization course.
        if (config.courseTrainer && document.course) {
            const course = await mongoose
                .model("Course")
                .findOne({
                    _id: document.course,
                    org
                })
                .select("trainer")
                .session(session)
                .lean();

            if (
                course?.trainer &&
                !recipients.some((id) => String(id) === String(course.trainer))
            ) {
                recipients.push(course.trainer);
            }
        }

        const auditOrg = config.auditOrganization ? document.org : org;

        // Audit actor metadata is derived from the request context rather
        // than accepting actor identity from the modified document payload.
        await recordAuditEvent({
            scope: auditOrg ? "organization" : "platform",
            organizationId: auditOrg,
            actor: actorId
                ? {
                      id: String(actorId),
                      type:
                          actor?.platformRole === "platform_admin"
                              ? "platform_admin"
                              : "user",
                      role: actor?.role
                  }
                : null,
            action,
            category: config.category,
            description: `${config.title} workflow changed to ${String(state).replaceAll("_", " ")}.`,
            resource: {
                type: config.domain,
                id: String(document._id)
            },
            status: "success",
            severity: config.critical ? "warning" : "info",
            requestId: context.requestId ?? null,
            session
        });

        // The unique eventKey/recipient pair makes delivery creation
        // idempotent when the same lifecycle event is encountered again.
        for (const recipient of recipients) {
            await NotificationDelivery.updateOne(
                {
                    eventKey,
                    recipient
                },
                {
                    $setOnInsert: {
                        eventKey,
                        recipient,
                        org,
                        category: config.critical
                            ? "security"
                            : (config.notificationCategory ?? "learning"),
                        title: `${config.title} update`,
                        message: `${config.title} status: ${String(state).replaceAll("_", " ")}. Open Ascendra for details.`,
                        path:
                            config.domain === "enrollment" &&
                            String(recipient) !== String(primary)
                                ? "/workspace/enrollments"
                                : config.path,
                        sendEmail: true,
                        critical: Boolean(config.critical)
                    }
                },
                {
                    upsert: true,
                    runValidators: true,
                    session
                }
            );
        }
    };

    /**
     * Starts an operation-level transaction when the write is part of an
     * authenticated request and does not already have a session.
     *
     * Existing service-owned sessions are deliberately left untouched.
     *
     * @this {mongoose.Document|mongoose.Query}
     * @returns {Promise<void>}
     */
    const start = async function () {
        if (!requestContext.getStore() || this.businessEventsHandled) return;

        const state = config.state ?? "status";
        const fields = [state, ...(config.watch ?? [])];

        // Ignore writes that do not affect a configured lifecycle field.
        // Document saves use isModified(); query updates inspect their update
        // document because query middleware does not expose document state.
        if (
            this.isModified
                ? !this.isNew && !fields.some((field) => this.isModified(field))
                : !fields.some(
                      (field) =>
                          this.getUpdate()?.$set?.[field] !== undefined ||
                          this.getUpdate()?.[field] !== undefined
                  )
        ) {
            return;
        }

        // Ensure indexes are initialized before relying on unique event keys
        // and transactional outbox records.
        await Promise.all([
            mongoose.model("AuditLog").init(),
            NotificationDelivery.init(),
            NotificationFanout.init()
        ]);

        const current = this.$session
            ? this.$session()
            : this.getOptions().session;

        // A calling service that supplied a session remains responsible for
        // commit/abort. The hook only manages sessions it creates itself.
        if (current) return;

        const session = await mongoose.startSession();

        session.startTransaction();

        this.businessEventSession = session;

        if (this.$session) {
            this.$session(session);
        } else {
            this.session(session);
        }
    };

    /**
     * Commits and closes an operation-level transaction created by start().
     *
     * @this {mongoose.Document|mongoose.Query}
     * @returns {Promise<void>}
     */
    const finish = async function () {
        const session = this.businessEventSession;

        if (session) {
            try {
                await session.commitTransaction();
            } finally {
                await session.endSession();

                if (this.$session) {
                    this.$session(null);
                }
            }
        }
    };

    /**
     * Aborts and closes an operation-level transaction after a hook failure.
     *
     * The original error is rethrown so the request error middleware receives
     * the failure from the persistence operation.
     *
     * @this {mongoose.Document|mongoose.Query}
     * @param {Error} error - Original persistence or post-hook error.
     * @throws {Error} The original error.
     */
    const fail = async function (error) {
        const session = this.businessEventSession;

        if (session) {
            try {
                if (session.inTransaction()) {
                    await session.abortTransaction();
                }
            } finally {
                await session.endSession();

                if (this.$session) {
                    this.$session(null);
                }
            }
        }

        throw error;
    };

    /**
     * Before persistence, create a transaction if this request needs
     * automatic business-event handling.
     */
    schema.pre("save", start);
    schema.pre("findOneAndUpdate", start);

    /**
     * Resolve the lifecycle state before the document is persisted.
     *
     * The state is stored in $locals because it must survive until the
     * post-save hook, where the persisted document is available.
     */
    schema.pre("save", async function () {
        this.$locals.businessEventState = this.isNew
            ? "created"
            : this.isModified(config.state ?? "status")
              ? valueAt(this, config.state ?? "status")
              : (config.watch ?? []).some((field) => this.isModified(field))
                ? "updated"
                : undefined;

        await config.beforeSave?.(this);
    });

    /**
     * After document persistence, run configured integration behavior and
     * publish the corresponding audit and notification events.
     */
    schema.post("save", async function (document) {
        await config.afterSave?.(document, this.$session());

        await publish(
            document,
            this.$locals.businessEventState,
            this.$session()
        );
    });

    /**
     * After a findOneAndUpdate operation, derive the changed state from the
     * update document and reload the persisted resource before publishing.
     *
     * Reloading ensures notification and audit payloads use the resulting
     * document rather than a potentially stale pre-update representation.
     */
    schema.post("findOneAndUpdate", async function (document) {
        if (this.businessEventsHandled) return;

        const update = this.getUpdate();
        const state = config.state ?? "status";

        const changed =
            update?.$set?.[state] ??
            update?.[state] ??
            ((config.watch ?? []).some(
                (field) =>
                    update?.$set?.[field] !== undefined ||
                    update?.[field] !== undefined
            )
                ? "updated"
                : undefined);

        if (changed !== undefined && document) {
            const fresh = await this.model
                .findById(document._id)
                .session(this.getOptions().session ?? null)
                .lean();

            await publish(fresh, changed, this.getOptions().session ?? null);
        }
    });

    /**
     * Commit only after the post-persistence integration hooks succeed.
     */
    schema.post("save", finish);
    schema.post("findOneAndUpdate", finish);

    /**
     * Abort an automatically-created transaction if persistence or a
     * post-persistence hook fails.
     */
    schema.post("save", { errorHandler: true }, fail);
    schema.post("findOneAndUpdate", { errorHandler: true }, fail);
}
