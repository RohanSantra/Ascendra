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

const truncateText = (value, maxLength = 320) => {
    const clean = String(value ?? "")
        .trim()
        .replace(/\s+/g, " ");
    if (!clean) return "";
    return clean.length > maxLength
        ? `${clean.slice(0, maxLength - 1).trimEnd()}…`
        : clean;
};

const humanizeState = (state) =>
    String(state ?? "")
        .replaceAll("_", " ")
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());

const formatUserLabel = (user) => {
    if (!user) return "";
    const fullName = [user.firstName, user.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
    if (fullName && user.email) return `${fullName} (${user.email})`;
    return fullName || user.email || "";
};

const clampMessage = (lines) => {
    const text = lines.filter(Boolean).join("\n").trim();
    return text.length > 980 ? `${text.slice(0, 977).trimEnd()}…` : text;
};

async function resolveEventDetails(domain, document, org, session) {
    const details = {
        organizationName: "",
        courseTitle: "",
        recipientLabel: "",
        actorLabel: "",
        itemTitle:
            document.title ||
            document.name ||
            document.subject ||
            document.reference ||
            ""
    };

    const safeLookup = async (fn) => {
        try {
            return await fn();
        } catch {
            return null;
        }
    };

    if (org) {
        const orgDoc = await safeLookup(() =>
            mongoose
                .model("Organization")
                .findById(org)
                .select("name")
                .session(session)
                .lean()
        );
        details.organizationName = orgDoc?.name ?? "";
    } else if (domain === "organization") {
        details.organizationName = document.name ?? "";
    }

    const courseId =
        domain === "course" ? document._id : document.course || null;
    if (courseId) {
        const courseDoc = await safeLookup(() =>
            mongoose
                .model("Course")
                .findById(courseId)
                .select("title code")
                .session(session)
                .lean()
        );
        if (courseDoc?.title) {
            details.courseTitle = courseDoc.code
                ? `${courseDoc.title} (${courseDoc.code})`
                : courseDoc.title;
        }
    }

    const targetUserId =
        document.trainee || document.user || document.trainer || null;
    if (targetUserId) {
        const userDoc = await safeLookup(() =>
            mongoose
                .model("User")
                .findById(targetUserId)
                .select("firstName lastName email")
                .session(session)
                .lean()
        );
        details.recipientLabel = formatUserLabel(userDoc);
    }

    return details;
}

function buildEventCopy({
    config,
    domain,
    document,
    state,
    details,
    isCourseTrainerCopy = false
}) {
    const readableState = humanizeState(state);
    const lines = [];
    let title;

    if (domain === "announcement") {
        const heading = details.itemTitle || "New announcement";
        title = heading;
        lines.push(
            document.body ||
                document.content ||
                document.summary ||
                `A new announcement has been ${readableState.toLowerCase()}.`
        );
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        if (details.courseTitle) {
            lines.push(`Course: ${details.courseTitle}`);
        }
        if (document.audience) {
            lines.push(`Audience: ${humanizeState(document.audience)}`);
        }
        if (document.priority) {
            lines.push(`Priority: ${humanizeState(document.priority)}`);
        }
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "enrollment") {
        const courseName = details.courseTitle || "a course";
        if (isCourseTrainerCopy) {
            title =
                state === "created" || state === "enrolled"
                    ? `New enrolment in ${courseName}`
                    : `Enrolment updated: ${courseName}`;
            lines.push(
                details.recipientLabel
                    ? `${details.recipientLabel} has an updated enrolment status for ${courseName}.`
                    : `A learner enrolment has been updated for ${courseName}.`
            );
        } else {
            title =
                state === "created" || state === "enrolled"
                    ? `Enrolled in ${courseName}`
                    : `Enrolment update: ${courseName}`;
            lines.push(
                `Your enrolment for ${courseName} is now ${readableState.toLowerCase()}.`
            );
        }
        if (details.recipientLabel) {
            lines.push(`Learner: ${details.recipientLabel}`);
        }
        lines.push(`Course: ${courseName}`);
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableState}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "organization") {
        const orgName = details.organizationName || "An organisation";
        title =
            state === "created"
                ? `New organisation application: ${orgName}`
                : `Organisation ${readableState.toLowerCase()}: ${orgName}`;
        lines.push(
            state === "created"
                ? `${orgName} has submitted an organisation application and is awaiting platform review.`
                : `The organisation status for ${orgName} has been updated to ${readableState.toLowerCase()}.`
        );
        lines.push(`Organisation: ${orgName}`);
        lines.push(`Status: ${readableState}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "membership" || domain === "trainer_eligibility") {
        const label =
            domain === "trainer_eligibility"
                ? "Trainer eligibility"
                : "Organisation membership";
        title = `${label} ${readableState.toLowerCase()}${details.organizationName ? ` — ${details.organizationName}` : ""}`;
        lines.push(
            details.recipientLabel
                ? `${label} for ${details.recipientLabel} is now ${readableState.toLowerCase()}.`
                : `${label} status has been updated to ${readableState.toLowerCase()}.`
        );
        if (details.recipientLabel) {
            lines.push(`Member: ${details.recipientLabel}`);
        }
        if (document.role) {
            lines.push(`Role: ${humanizeState(document.role)}`);
        }
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableState}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "course") {
        const courseName = details.courseTitle || details.itemTitle || "Course";
        title =
            state === "published"
                ? `New course available: ${courseName}`
                : `Course ${readableState.toLowerCase()}: ${courseName}`;
        lines.push(
            document.description
                ? truncateText(document.description, 260)
                : `${courseName} has been updated to ${readableState.toLowerCase()}.`
        );
        lines.push(`Course: ${courseName}`);
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableState}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "assessment" || domain === "course_material") {
        const itemLabel =
            domain === "assessment" ? "Assessment" : "Course material";
        const itemName = details.itemTitle || itemLabel;
        title = `${itemLabel} ${readableState.toLowerCase()}: ${itemName}`;
        lines.push(
            details.courseTitle
                ? `${itemName} in ${details.courseTitle} has been ${readableState.toLowerCase()}.`
                : `${itemName} has been ${readableState.toLowerCase()}.`
        );
        lines.push(`${itemLabel}: ${itemName}`);
        if (details.courseTitle) {
            lines.push(`Course: ${details.courseTitle}`);
        }
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableState}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    // Fallback with full context details instead of vague placeholder text.
    const subjectName = details.itemTitle || details.courseTitle || "";
    title = subjectName
        ? `${config.title}: ${subjectName}`
        : `${config.title} — ${readableState}`;
    lines.push(
        subjectName
            ? `${config.title} "${subjectName}" has moved to ${readableState.toLowerCase()}.`
            : `${config.title} status has changed to ${readableState.toLowerCase()}.`
    );
    if (details.organizationName) {
        lines.push(`Organisation: ${details.organizationName}`);
    }
    if (details.courseTitle) {
        lines.push(`Course: ${details.courseTitle}`);
    }
    if (details.recipientLabel) {
        lines.push(`Participant: ${details.recipientLabel}`);
    }
    lines.push(`Status: ${readableState}`);

    return { title: truncateText(title, 190), message: clampMessage(lines) };
}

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

        const details = await resolveEventDetails(
            config.domain,
            document,
            org,
            session
        );
        const primaryCopy = buildEventCopy({
            config,
            domain: config.domain,
            document,
            state,
            details
        });

        // Organization applications are routed to platform administrators.
        if (config.domain === "organization" && state === "created") {
            await queueFanout(
                {
                    eventKey,
                    kind: "platform_admins",
                    org: null,
                    title: primaryCopy.title,
                    message: primaryCopy.message,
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
                    title: primaryCopy.title,
                    message: primaryCopy.message,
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
                    title: primaryCopy.title,
                    message: primaryCopy.message,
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
            const isCourseTrainerRecipient =
                config.domain === "enrollment" &&
                String(recipient) !== String(primary);
            const deliveryCopy = isCourseTrainerRecipient
                ? buildEventCopy({
                      config,
                      domain: config.domain,
                      document,
                      state,
                      details,
                      isCourseTrainerCopy: true
                  })
                : primaryCopy;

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
                        title: deliveryCopy.title,
                        message: deliveryCopy.message,
                        path: isCourseTrainerRecipient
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
