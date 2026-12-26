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

/**
 * Formats a public notification label without exposing the user's email.
 *
 * @param {Object|null|undefined} user User identity details.
 * @returns {string} Display name, or an empty string when unavailable.
 */
export const formatBusinessEventUserLabel = (user) => {
    if (!user) return "";
    return [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
};

const clampMessage = (lines) => {
    const text = lines.filter(Boolean).join("\n").trim();
    return text.length > 980 ? `${text.slice(0, 977).trimEnd()}…` : text;
};

const formatBusinessDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata"
    }).format(date);
};

/**
 * Determines whether a lifecycle state should create notification deliveries.
 *
 * @param {Object} config Business-event integration configuration.
 * @param {string} state Resolved lifecycle state.
 * @returns {boolean} Whether the event is eligible for notification.
 */
export const shouldNotifyBusinessEvent = (config, state) =>
    !config.notificationStates || config.notificationStates.includes(state);

/**
 * Determines whether the configured primary recipient should receive the event.
 *
 * @param {Object} config Business-event integration configuration.
 * @param {string} state Resolved lifecycle state.
 * @returns {boolean} Whether to notify the primary recipient.
 */
export const shouldNotifyPrimaryRecipient = (config, state) =>
    !config.recipientNotificationStates ||
    config.recipientNotificationStates.includes(state);

/**
 * Determines whether a lifecycle state also notifies the course trainer.
 *
 * @param {Object} config Business-event integration configuration.
 * @param {string} state Resolved lifecycle state.
 * @returns {boolean} Whether to include the course trainer.
 */
export const shouldNotifyCourseTrainer = (config, state) =>
    config.courseTrainer === true ||
    (Array.isArray(config.courseTrainer) &&
        config.courseTrainer.includes(state));

/**
 * Resolves the application destination for the event recipient.
 *
 * @param {Object} config Business-event integration configuration.
 * @param {boolean} [isCourseTrainerRecipient=false] Whether the recipient is the course trainer.
 * @returns {string|undefined} Internal application path.
 */
export function resolveBusinessEventPath(
    config,
    isCourseTrainerRecipient = false
) {
    return isCourseTrainerRecipient
        ? (config.courseTrainerPath ?? config.path)
        : config.path;
}

async function resolveEventDetails(domain, document, org, session) {
    const details = {
        organizationName: "",
        courseTitle: "",
        assessmentTitle: "",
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

    const detailOrganizationId = org ?? document.org ?? null;
    if (detailOrganizationId) {
        const orgDoc = await safeLookup(() =>
            mongoose
                .model("Organization")
                .findById(detailOrganizationId)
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
        const resourceOrganizationId = document.org ?? org ?? null;
        const courseDoc = await safeLookup(() =>
            mongoose
                .model("Course")
                .findOne({
                    _id: courseId,
                    org: resourceOrganizationId
                })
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

    if (domain === "assessment_attempt" && document.assessment) {
        const resourceOrganizationId = document.org ?? org ?? null;
        const assessmentDoc = await safeLookup(() =>
            mongoose
                .model("Assessment")
                .findOne({
                    _id: document.assessment,
                    org: resourceOrganizationId
                })
                .select("title")
                .session(session)
                .lean()
        );
        details.assessmentTitle =
            assessmentDoc?.title ?? document.assessmentSnapshot?.title ?? "";
    }

    const targetUserId =
        document.trainee || document.user || document.trainer || null;
    if (targetUserId) {
        const userDoc = await safeLookup(() =>
            mongoose
                .model("User")
                .findById(targetUserId)
                .select("firstName lastName")
                .session(session)
                .lean()
        );
        details.recipientLabel = formatBusinessEventUserLabel(userDoc);
    }

    return details;
}

/**
 * Builds the shared title and message used by in-app and email delivery.
 *
 * @param {Object} options Business-event copy parameters.
 * @param {boolean} [options.isCourseTrainerCopy] Whether the message targets a course trainer.
 * @param {boolean} [options.isAdminReviewCopy] Whether the message targets organization reviewers.
 * @returns {{title: string, message: string}} Notification copy.
 */
export function buildBusinessEventCopy({
    config,
    domain,
    document,
    state,
    details,
    isCourseTrainerCopy = false,
    isAdminReviewCopy = false
}) {
    const readableState = humanizeState(state);
    const actualState = valueAt(document, config.state ?? "status") ?? state;
    const readableStatus = humanizeState(actualState);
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
                state === "created" && actualState === "enrolled"
                    ? `New enrolment in ${courseName}`
                    : `Enrolment updated: ${courseName}`;
            lines.push(
                state === "created" && actualState === "enrolled"
                    ? `${details.recipientLabel || "A learner"} has enrolled in ${courseName}.`
                    : state === "updated"
                      ? `${details.recipientLabel || "A learner"}'s enrolment details for ${courseName} have been updated.`
                      : `${details.recipientLabel || "A learner"}'s enrolment for ${courseName} is now ${readableStatus.toLowerCase()}.`
            );
        } else {
            title =
                state === "created" && actualState === "enrolled"
                    ? `Enrolled in ${courseName}`
                    : state === "updated"
                      ? `Enrolment details updated: ${courseName}`
                      : `Enrolment update: ${courseName}`;
            lines.push(
                state === "created" && actualState === "enrolled"
                    ? `You are now enrolled in ${courseName}.`
                    : state === "updated"
                      ? `Your enrolment details for ${courseName} have been updated.`
                      : `Your enrolment for ${courseName} is now ${readableStatus.toLowerCase()}.`
            );
        }
        if (isCourseTrainerCopy && details.recipientLabel) {
            lines.push(`Learner: ${details.recipientLabel}`);
        }
        lines.push(`Course: ${courseName}`);
        if (document.deadlineAt) {
            lines.push(
                `Deadline: ${formatBusinessDate(document.deadlineAt)} IST`
            );
        } else if (state === "updated") {
            lines.push("Deadline: No deadline set");
        }
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableStatus}`);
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
                : state === "updated"
                  ? `The organisation application details for ${orgName} have been updated. Its current status is ${readableStatus.toLowerCase()}.`
                  : `The organisation status for ${orgName} has been updated to ${readableStatus.toLowerCase()}.`
        );
        lines.push(`Organisation: ${orgName}`);
        lines.push(`Status: ${readableStatus}`);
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
        if (isAdminReviewCopy) {
            const memberName = details.recipientLabel || "A member";
            title =
                domain === "trainer_eligibility"
                    ? `Trainer eligibility review: ${memberName}`
                    : `Membership request: ${memberName}`;
            lines.push(
                domain === "trainer_eligibility"
                    ? `${memberName}'s trainer eligibility is awaiting review.`
                    : `${memberName} has requested membership${document.role ? ` as a ${document.role}` : ""} and is awaiting review.`
            );
            if (details.organizationName) {
                lines.push(`Organisation: ${details.organizationName}`);
            }
            if (document.role) {
                lines.push(`Role: ${humanizeState(document.role)}`);
            }
            lines.push(`Status: ${readableStatus}`);
            return {
                title: truncateText(title, 190),
                message: clampMessage(lines)
            };
        }

        title =
            state === "created" && actualState === "pending"
                ? `${label} request submitted`
                : state === "updated"
                  ? `${label} details updated`
                  : `${label} ${readableStatus.toLowerCase()}`;
        if (details.organizationName) {
            title += ` — ${details.organizationName}`;
        }
        lines.push(
            state === "created" && actualState === "pending"
                ? `${label} request submitted and is awaiting review.`
                : state === "updated"
                  ? `Your ${label.toLowerCase()} details have been updated. The current status is ${readableStatus.toLowerCase()}.`
                  : `Your ${label.toLowerCase()} status is now ${readableStatus.toLowerCase()}.`
        );
        if (details.recipientLabel) {
            lines.push(`Name: ${details.recipientLabel}`);
        }
        if (document.role) {
            lines.push(`Role: ${humanizeState(document.role)}`);
        }
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableStatus}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "feedback") {
        const courseName = details.courseTitle || "your course";
        if (isCourseTrainerCopy) {
            title = `New feedback received: ${courseName}`;
            lines.push(
                `${details.recipientLabel || "A learner"} submitted feedback for ${courseName}.`
            );
            if (Number.isFinite(document.rating)) {
                lines.push(`Rating: ${document.rating} / 5`);
            }
        } else {
            title = `Feedback ${readableStatus.toLowerCase()}: ${courseName}`;
            lines.push(
                actualState === "hidden"
                    ? `Your feedback for ${courseName} has been hidden.`
                    : `Your feedback for ${courseName} has been received.`
            );
        }
        lines.push(`Course: ${courseName}`);
        lines.push(`Status: ${readableStatus}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "course") {
        const courseName = details.courseTitle || details.itemTitle || "Course";
        title =
            actualState === "published" &&
            (state === "published" || state === "created")
                ? `New course available: ${courseName}`
                : state === "created"
                  ? `Course draft created: ${courseName}`
                  : state === "updated"
                    ? `Course details updated: ${courseName}`
                    : `Course ${readableStatus.toLowerCase()}: ${courseName}`;
        lines.push(
            state === "created" && actualState === "published"
                ? `${courseName} is now available.`
                : state === "updated"
                  ? `${courseName} details have been updated.`
                  : document.description
                    ? truncateText(document.description, 260)
                    : `${courseName} has been updated to ${readableStatus.toLowerCase()}.`
        );
        lines.push(`Course: ${courseName}`);
        const startDate = formatBusinessDate(document.startDate);
        const endDate = formatBusinessDate(document.endDate);
        if (startDate) lines.push(`Starts: ${startDate} IST`);
        if (endDate) lines.push(`Ends: ${endDate} IST`);
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableStatus}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "assessment" || domain === "course_material") {
        const itemLabel =
            domain === "assessment" ? "Assessment" : "Course material";
        const itemName = details.itemTitle || itemLabel;
        const isPublished = actualState === "published";
        title =
            isPublished && (state === "published" || state === "created")
                ? `${itemLabel} available: ${itemName}`
                : state === "created"
                  ? `${itemLabel} created: ${itemName}`
                  : state === "updated"
                    ? `${itemLabel} updated: ${itemName}`
                    : `${itemLabel} ${readableStatus.toLowerCase()}: ${itemName}`;
        lines.push(
            state === "updated"
                ? `${itemName} details have been updated.`
                : isPublished
                  ? `${itemName} is now available.`
                  : state === "created"
                    ? `${itemName} was created.`
                    : `${itemName} status is now ${readableStatus.toLowerCase()}.`
        );
        lines.push(`${itemLabel}: ${itemName}`);
        if (details.courseTitle) {
            lines.push(`Course: ${details.courseTitle}`);
        }
        const opensAt = formatBusinessDate(document.opensAt);
        const closesAt = formatBusinessDate(document.closesAt);
        if (opensAt) lines.push(`Opens: ${opensAt} IST`);
        if (closesAt) lines.push(`Closes: ${closesAt} IST`);
        if (details.organizationName) {
            lines.push(`Organisation: ${details.organizationName}`);
        }
        lines.push(`Status: ${readableStatus}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    if (domain === "assessment_attempt") {
        const assessmentName =
            details.assessmentTitle ||
            document.assessmentSnapshot?.title ||
            "Assessment";
        const attemptNumber = document.attemptNumber;

        if (isCourseTrainerCopy) {
            title = `Assessment submitted: ${assessmentName}`;
            lines.push(
                `${details.recipientLabel || "A learner"} submitted an attempt for ${assessmentName}.`
            );
        } else if (state === "evaluated") {
            title = `Assessment results ready: ${assessmentName}`;
            lines.push(
                `Your attempt for ${assessmentName} has been evaluated.`
            );
            if (document.score !== null && document.score !== undefined) {
                lines.push(`Score: ${document.score} / ${document.totalMarks}`);
            }
            if (
                document.percentage !== null &&
                document.percentage !== undefined
            ) {
                lines.push(`Result: ${document.percentage}%`);
            }
        } else if (state === "expired") {
            title = `Assessment expired: ${assessmentName}`;
            lines.push(
                `Your attempt for ${assessmentName} expired before it was submitted.`
            );
        } else {
            title = `Assessment submitted: ${assessmentName}`;
            lines.push(`Your attempt for ${assessmentName} was submitted.`);
        }

        lines.push(`Assessment: ${assessmentName}`);
        if (details.courseTitle) lines.push(`Course: ${details.courseTitle}`);
        if (attemptNumber) lines.push(`Attempt: ${attemptNumber}`);
        lines.push(`Status: ${readableStatus}`);
        return {
            title: truncateText(title, 190),
            message: clampMessage(lines)
        };
    }

    // Fallback with full context details instead of vague placeholder text.
    const subjectName = details.itemTitle || details.courseTitle || "";
    title =
        state === "created"
            ? `${config.title} created${subjectName ? `: ${subjectName}` : ""}`
            : state === "updated"
              ? `${config.title} details updated${subjectName ? `: ${subjectName}` : ""}`
              : subjectName
                ? `${config.title}: ${subjectName}`
                : `${config.title} — ${readableStatus}`;
    lines.push(
        state === "created"
            ? `${config.title}${subjectName ? ` "${subjectName}"` : ""} was created.`
            : state === "updated"
              ? `${config.title}${subjectName ? ` "${subjectName}"` : ""} details have been updated.`
              : subjectName
                ? `${config.title} "${subjectName}" has moved to ${readableStatus.toLowerCase()}.`
                : `${config.title} status has changed to ${readableStatus.toLowerCase()}.`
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
    lines.push(`Status: ${readableStatus}`);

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
 * @param {boolean|string[]} [config.courseTrainer] - Whether, or for which states, to notify the course trainer.
 * @param {string[]} [config.notificationStates] - Lifecycle states that emit notifications.
 * @param {string[]} [config.recipientNotificationStates] - Lifecycle states that notify the primary recipient.
 * @param {string} [config.courseTrainerPath] - Course trainer destination when it differs from config.path.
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

        const notificationEnabled = shouldNotifyBusinessEvent(config, state);
        const recipients =
            notificationEnabled &&
            shouldNotifyPrimaryRecipient(config, state) &&
            primary
                ? [primary._id ?? primary]
                : [];

        const details = await resolveEventDetails(
            config.domain,
            document,
            org,
            session
        );
        const primaryCopy = buildBusinessEventCopy({
            config,
            domain: config.domain,
            document,
            state,
            details
        });

        // Organization applications are routed to platform administrators.
        if (
            notificationEnabled &&
            config.domain === "organization" &&
            state === "created"
        ) {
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
            notificationEnabled &&
            ["membership", "trainer_eligibility"].includes(config.domain) &&
            ["created", "pending"].includes(state)
        ) {
            const reviewCopy = buildBusinessEventCopy({
                config,
                domain: config.domain,
                document,
                state,
                details,
                isAdminReviewCopy: true
            });
            await queueFanout(
                {
                    eventKey,
                    kind: "organization_admins",
                    org: document.org,
                    title: reviewCopy.title,
                    message: reviewCopy.message,
                    path:
                        config.domain === "trainer_eligibility"
                            ? "/workspace/trainer-approvals"
                            : "/workspace/membership-requests"
                },
                session
            );
        }

        if (
            notificationEnabled &&
            config.domain === "competency_evidence" &&
            ["created", "self_reported", "updated"].includes(state) &&
            document.verification?.status === "self_reported" &&
            document.submissionStatus !== "draft" &&
            !document.isDeleted
        ) {
            const evidenceTitle = truncateText(
                document.title || "Competency evidence",
                160
            );

            await queueFanout(
                {
                    eventKey,
                    kind: "organization_admins",
                    org: document.org,
                    excludeRecipient: document.user,
                    title: `Evidence review required: ${evidenceTitle}`,
                    message: `A trainer submitted "${evidenceTitle}" for verification. Open Evidence verification to review it.`,
                    path: "/workspace/evidence-verification"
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
        if (notificationEnabled && kind) {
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
                    excludeRecipient:
                        config.domain === "announcement"
                            ? document.createdBy
                            : null,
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
        if (
            notificationEnabled &&
            shouldNotifyCourseTrainer(config, state) &&
            document.course
        ) {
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
                String(recipient) !== String(primary) &&
                shouldNotifyCourseTrainer(config, state);
            const deliveryCopy = isCourseTrainerRecipient
                ? buildBusinessEventCopy({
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
                        path: resolveBusinessEventPath(
                            config,
                            isCourseTrainerRecipient
                        ),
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
