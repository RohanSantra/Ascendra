/**
 * @file calendarEvent.service.js
 * Calendar Event Service
 *
 * Implements the application workflows and business rules for calendar
 * event creation, retrieval, modification, cancellation, and reminders.
 *
 * Responsibilities:
 * - Enforce calendar event management rules.
 * - Validate course ownership through the course service.
 * - Maintain organization-scoped event operations.
 * - Coordinate event persistence and audit logging.
 * - Queue notifications when calendar events change.
 * - Process scheduled calendar reminders.
 *
 * Transaction boundaries:
 * Event creation, modification, and cancellation are coordinated with
 * audit logging and notification queue operations inside MongoDB
 * transactions. These operations must commit or roll back together.
 *
 * Concurrency:
 * Calendar events maintain an explicit revision field. Updates and
 * cancellations require the expected revision to prevent stale writes.
 *
 * Tenant isolation:
 * Organization identifiers are supplied through authenticated context.
 * Organization-owned resources are queried using their organization scope.
 *
 * This module contains application workflows. HTTP request handling,
 * response formatting, and request validation belong to other layers.
 *
 * @module calendar/calendarEvent.service.js
 * @description Calendar event application workflows and business rules.
 */

import mongoose from "mongoose";

import CalendarEvent from "./calendarEvent.model.js";

import Course from "../courses/course.model.js";
import Enrollment from "../enrollments/enrollment.model.js";
import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";

import { getCourse } from "../courses/course.service.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";

import { queueBusinessNotification } from "../notifications/delivery/notificationDelivery.service.js";
import { queueFanout } from "../notifications/fanout/notificationFanout.service.js";

import AppError from "../../core/errors/AppError.js";

import { listCalendarWithSources } from "./calendarSources.service.js";

/**
 * Queue notifications associated with a calendar event change.
 *
 * Notification delivery is coordinated with the event transaction so
 * notification work is not committed when the corresponding event change
 * fails.
 *
 * Course-associated events use targeted notification groups:
 * - Learners enrolled in the course.
 * - The course trainer.
 * - Organization administrators.
 *
 * Events without an associated course use announcement-style fanout
 * according to the event audience.
 *
 * Event keys include the event revision and action to distinguish
 * notification operations associated with different event changes.
 *
 * @param {Object} item - Calendar event document or lean event record.
 * @param {string} action - Event action such as created, updated, or cancelled.
 * @param {import("mongoose").ClientSession} session - Active transaction session.
 * @returns {Promise<void>}
 */
function formatEventSchedule(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata"
    }).format(date);
}

function buildCalendarDetails(item, courseTitle = "") {
    const startText = formatEventSchedule(item.startsAt);
    const endText = formatEventSchedule(item.endsAt);
    const lines = [];
    if (item.description) {
        const desc = String(item.description).trim().replace(/\s+/g, " ");
        lines.push(desc.length > 260 ? `${desc.slice(0, 259)}…` : desc);
    }
    if (item.title) lines.push(`Event: ${item.title}`);
    if (courseTitle) lines.push(`Course: ${courseTitle}`);
    if (item.type) {
        lines.push(
            `Type: ${String(item.type)
                .replaceAll("_", " ")
                .replace(/\b\w/g, (c) => c.toUpperCase())}`
        );
    }
    if (startText) lines.push(`Starts: ${startText} IST`);
    if (endText) lines.push(`Ends: ${endText} IST`);
    if (item.location) lines.push(`Location: ${item.location}`);
    if (item.audience) {
        lines.push(
            `Audience: ${String(item.audience)
                .replaceAll("_", " ")
                .replace(/\b\w/g, (c) => c.toUpperCase())}`
        );
    }
    const text = lines.join("\n");
    return text.length > 980 ? `${text.slice(0, 977).trimEnd()}…` : text;
}

async function queueCalendarChange(item, action, session) {
    /*
     * Revision and action form part of the idempotency key so separate
     * event revisions and lifecycle operations do not share the same key.
     */
    const eventKey = `calendar:${item._id}:${item.revision}:${action}`;
    let courseTitle = "";

    if (item.course) {
        const courseDoc = await Course.findOne({
            _id: item.course,
            org: item.org
        })
            .select("title")
            .session(session)
            .lean();
        courseTitle = courseDoc?.title ?? "";
    }

    const actionLabel =
        action === "cancelled"
            ? "cancelled"
            : action === "created"
              ? "scheduled"
              : "updated";

    const event = {
        org: item.org,
        course: item.course,
        title: item.title
            ? `Event ${actionLabel}: ${item.title}`.slice(0, 190)
            : action === "cancelled"
              ? "Learning event cancelled"
              : "Learning schedule updated",
        message:
            buildCalendarDetails(item, courseTitle) ||
            "A learning calendar event has changed. Open your calendar for the current schedule.",
        path: "/workspace/calendar",
        category: "learning"
    };

    if (item.course) {
        /*
         * Trainer-only events should not generate learner notifications.
         */
        if (item.audience !== "trainers") {
            await queueFanout(
                {
                    ...event,
                    eventKey: `${eventKey}:learners`,
                    kind: "course_learners"
                },
                session
            );
        }

        /*
         * Resolve the course trainer within the same organization.
         * The query participates in the current transaction.
         */
        const course = await Course.findOne({
            _id: item.course,
            org: item.org
        })
            .select("trainer")
            .session(session)
            .lean();

        if (course) {
            await queueBusinessNotification(
                {
                    ...event,
                    eventKey,
                    recipient: course.trainer,
                    sendEmail: true
                },
                { session }
            );
        }

        /*
         * Organization administrators receive a separate notification
         * regardless of the event's learner/trainer audience.
         */
        await queueFanout(
            {
                ...event,
                eventKey: `${eventKey}:admins`,
                kind: "organization_admins"
            },
            session
        );
    } else {
        /*
         * Events without a course use audience-based announcement fanout.
         */
        await queueFanout(
            {
                ...event,
                eventKey,
                kind: "announcement",
                audience: item.audience
            },
            session
        );
    }
}

/**
 * Authorize a user to manage a calendar event.
 *
 * Organization administrators may manage events in their organization.
 * When an event references a course, the course service is still used to
 * verify that the course belongs to the supplied organization context.
 *
 * Trainers may manage only course-associated events for courses they are
 * authorized to access through the course service.
 *
 * Trainers cannot create or manage organization-wide events without
 * an associated course.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {string|null} courseId - Associated course identifier.
 * @returns {Promise<void>}
 * @throws {AppError} When the user is not authorized to manage the event.
 */
async function authorizeEventManager(context, courseId) {
    if (context.role === "admin") {
        if (courseId) {
            await getCourse({ ...context, courseId });
        }

        return;
    }

    if (context.role !== "trainer" || !courseId) {
        throw new AppError(
            "Trainers can schedule only their own course events.",
            403,
            "FORBIDDEN"
        );
    }

    await getCourse({ ...context, courseId });
}

/**
 * Record a calendar event audit entry.
 *
 * Audit records are written using the same transaction session as the
 * calendar operation. This keeps the audit trail consistent with the
 * corresponding event change.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {Object} item - Calendar event being audited.
 * @param {string} action - Audit action identifier.
 * @param {import("mongoose").ClientSession} session - Active transaction session.
 * @returns {Promise<Object>} Result returned by the audit service.
 */
const audit = (context, item, action, session) =>
    recordAuditEvent({
        scope: "organization",
        organizationId: context.orgId,
        actor: {
            id: context.userId,
            type: "user",
            role: context.role
        },
        action,
        category: "calendar",
        description: "Learning calendar event updated.",
        resource: {
            type: "calendar_event",
            id: String(item._id)
        },
        status: "success",
        severity: "info",
        session
    });

/**
 * Create or update a calendar event.
 *
 * Creation:
 * - Determines the associated course, if provided.
 * - Authorizes the event manager.
 * - Stores the organization and creator references.
 * - Calculates the reminder timestamp.
 * - Records an audit event and queues change notifications.
 *
 * Update:
 * - Retrieves the existing event within the organization.
 * - Prevents changing the event's associated course.
 * - Rejects modifications to cancelled events.
 * - Requires the expected revision.
 * - Increments the event revision atomically.
 * - Records an audit event and queues change notifications.
 *
 * The event update, audit entry, and notification queue operations execute
 * inside a MongoDB transaction.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {Object} data - Validated calendar event data.
 * @param {Object} [options] - Update options.
 * @param {string} [options.id] - Existing event identifier.
 * @param {number} [options.expectedRevision] - Expected event revision.
 * @returns {Promise<Object>} Created or updated calendar event.
 * @throws {AppError} When the event does not exist, cannot be modified,
 * or its revision has changed.
 */
export async function saveEvent(context, data, { id, expectedRevision } = {}) {
    /*
     * An existing event must belong to the authenticated organization.
     * Lean retrieval is sufficient because this record is used for
     * authorization and immutable-course checks.
     */
    const existing = id
        ? await CalendarEvent.findOne({
              _id: id,
              org: context.orgId
          }).lean()
        : null;

    if (id && !existing) {
        throw new AppError("Event not found.", 404, "NOT_FOUND");
    }

    /*
     * An existing event retains its original course association.
     * New events use the course identifier supplied in validated data.
     */
    const courseId = existing?.course?.toString() ?? data.courseId ?? null;

    if (
        existing &&
        data.courseId !== undefined &&
        String(data.courseId) !== String(existing.course)
    ) {
        throw new AppError(
            "An event cannot be moved to a different course.",
            422,
            "COURSE_IMMUTABLE"
        );
    }

    await authorizeEventManager(context, courseId);

    if (existing?.status === "cancelled") {
        throw new AppError(
            "Cancelled events cannot be edited.",
            409,
            "EVENT_CANCELLED"
        );
    }

    /*
     * courseId is used for association and authorization, not persisted
     * as an ordinary mutable field. The actual course reference is assigned
     * explicitly during event creation.
     */
    const { courseId: _courseId, ...fields } = data;

    /*
     * Calculate the reminder timestamp from the event's start time.
     * A zero reminder interval disables the scheduled reminder timestamp.
     */
    fields.reminderAt = data.reminderMinutes
        ? new Date(
              new Date(data.startsAt).getTime() - data.reminderMinutes * 60000
          )
        : null;

    const session = await mongoose.startSession();

    let item;

    try {
        await session.withTransaction(async () => {
            if (id) {
                /*
                 * Atomic revision-aware update.
                 *
                 * The organization, expected revision, and scheduled status
                 * must all match. A failed match indicates a stale update
                 * or an event that is no longer editable.
                 */
                item = await CalendarEvent.findOneAndUpdate(
                    {
                        _id: id,
                        org: context.orgId,
                        revision: expectedRevision,
                        status: "scheduled"
                    },
                    {
                        $set: fields,
                        $inc: { revision: 1 }
                    },
                    {
                        returnDocument: "after",
                        runValidators: true,
                        session
                    }
                ).lean();

                if (!item) {
                    throw new AppError(
                        "Event changed. Reload before updating.",
                        409,
                        "EVENT_CONFLICT"
                    );
                }
            } else {
                /*
                 * Assign organization ownership, course association, and
                 * creator identity from trusted server-side context.
                 */
                [item] = await CalendarEvent.create(
                    [
                        {
                            ...fields,
                            org: context.orgId,
                            course: courseId,
                            createdBy: context.userId
                        }
                    ],
                    { session }
                );
            }

            /*
             * Keep audit history and notification queue changes within
             * the same transaction as the event persistence operation.
             */
            await audit(
                context,
                item,
                id ? "calendar.event.updated" : "calendar.event.created",
                session
            );

            await queueCalendarChange(
                item,
                id ? "updated" : "created",
                session
            );
        });
    } finally {
        await session.endSession();
    }

    /*
     * Mongoose create returns a document, while the update path above
     * returns a lean object. Normalize the result for the caller.
     */
    return item.toObject ? item.toObject() : item;
}

/**
 * Retrieve calendar events for the supplied organization context.
 *
 * Delegates calendar event and source aggregation to the calendar sources
 * service, which handles the requested date range, pagination, and
 * optional course filter.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {Object} options - Calendar listing filters.
 * @param {Date|string} options.from - Requested range start.
 * @param {Date|string} options.to - Requested range end.
 * @param {number} options.page - Page number.
 * @param {number} options.limit - Page size.
 * @param {string} [options.courseId] - Optional course filter.
 * @returns {Promise<Object>} Calendar items and pagination information.
 */
export async function listEvents(context, { from, to, page, limit, courseId }) {
    return listCalendarWithSources(context, {
        from,
        to,
        page,
        limit,
        courseId
    });
}

/**
 * Cancel an existing calendar event.
 *
 * Cancellation:
 * - Retrieves the event within the authenticated organization.
 * - Verifies that the user can manage the associated event.
 * - Requires the expected event revision.
 * - Changes the event status to cancelled.
 * - Increments the event revision.
 * - Records an audit entry and queues cancellation notifications.
 *
 * The event update, audit entry, and notification queue operations execute
 * inside a MongoDB transaction.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {string} id - Calendar event identifier.
 * @param {number} expectedRevision - Expected event revision.
 * @returns {Promise<Object>} Updated calendar event.
 * @throws {AppError} When the event does not exist, the user is unauthorized,
 * or the event revision has changed.
 */
export async function cancelEvent(context, id, expectedRevision) {
    /*
     * Retrieve the event within the active organization before performing
     * authorization and the revision-aware update.
     */
    const item = await CalendarEvent.findOne({
        _id: id,
        org: context.orgId
    }).lean();

    if (!item) {
        throw new AppError("Event not found.", 404, "NOT_FOUND");
    }

    await authorizeEventManager(context, item.course?.toString());

    const session = await mongoose.startSession();

    let result;

    try {
        await session.withTransaction(async () => {
            /*
             * Atomically cancel only if the expected revision still matches
             * and the event has not already been cancelled.
             */
            result = await CalendarEvent.findOneAndUpdate(
                {
                    _id: id,
                    org: context.orgId,
                    revision: expectedRevision,
                    status: "scheduled"
                },
                {
                    $set: { status: "cancelled" },
                    $inc: { revision: 1 }
                },
                {
                    returnDocument: "after",
                    session
                }
            ).lean();

            if (!result) {
                throw new AppError(
                    "Event changed. Reload before cancelling.",
                    409,
                    "EVENT_CONFLICT"
                );
            }

            await audit(context, result, "calendar.event.cancelled", session);

            await queueCalendarChange(result, "cancelled", session);
        });
    } finally {
        await session.endSession();
    }

    return result;
}

/**
 * Queue reminders for upcoming calendar events.
 *
 * Finds scheduled events whose reminder timestamps are due but whose
 * current revisions have not yet been marked as queued.
 *
 * For course-associated events, recipients are determined using:
 * - Approved organization administrators.
 * - The course trainer.
 * - Learners with an enrolled or in-progress enrollment.
 *
 * For events without a course, recipients are determined by the event's
 * configured audience.
 *
 * Reminder queueing is revision-aware. Before creating notifications,
 * the worker atomically marks the reminder as queued only if the event
 * still has the revision originally retrieved.
 *
 * Each event's reminder processing is wrapped in a transaction so that
 * the reminder revision marker and its notification queue operations
 * commit or roll back together.
 *
 * @param {Object} [options] - Reminder processing options.
 * @param {number} [options.limit=10] - Maximum number of events to process.
 * @returns {Promise<{events: number}>} Number of candidate events retrieved.
 */
export async function queueCalendarReminders({ limit = 10 } = {}) {
    const now = new Date();

    /*
     * Select upcoming scheduled events whose reminder timestamp has passed.
     *
     * The expression excludes events whose reminderQueuedRevision already
     * matches their current revision, preventing repeated queueing of the
     * same reminder revision.
     */
    const events = await CalendarEvent.find({
        status: "scheduled",
        startsAt: { $gt: now },
        reminderAt: { $lte: now, $ne: null },
        $expr: {
            $ne: ["$reminderQueuedRevision", "$revision"]
        }
    })
        .sort({ startsAt: 1 })
        .limit(limit)
        .lean();

    for (const event of events) {
        /*
         * Determine eligible organization roles from the event audience.
         * Administrators are included for every audience.
         */
        const roles =
            event.audience === "trainers"
                ? ["trainer", "admin"]
                : event.audience === "trainees"
                  ? ["trainee", "admin"]
                  : ["trainer", "trainee", "admin"];

        let enrolledIds = null;
        let trainerId = null;

        if (event.course) {
            /*
             * Resolve active course learners and the course trainer.
             * Both lookups are restricted to the event's organization.
             */
            enrolledIds = await Enrollment.distinct("trainee", {
                org: event.org,
                course: event.course,
                status: {
                    $in: ["enrolled", "in_progress"]
                }
            });

            trainerId = (
                await Course.findOne({
                    _id: event.course,
                    org: event.org
                })
                    .select("trainer")
                    .lean()
            )?.trainer;
        }

        const session = await mongoose.startSession();

        try {
            await session.withTransaction(async () => {
                /*
                 * Claim this reminder revision atomically.
                 *
                 * If another worker has already processed this revision,
                 * or the event has changed since it was retrieved, this
                 * update does not match and notification processing stops.
                 */
                const changed = await CalendarEvent.updateOne(
                    {
                        _id: event._id,
                        revision: event.revision,
                        status: "scheduled"
                    },
                    {
                        $set: {
                            reminderQueuedRevision: event.revision
                        }
                    },
                    { session }
                );

                if (!changed.modifiedCount) return;

                /*
                 * Stream eligible memberships instead of loading every
                 * organization member into memory at once.
                 *
                 * The query runs inside the current transaction.
                 */
                const cursor = OrganizationMembership.find({
                    org: event.org,
                    status: "approved",
                    role: { $in: roles }
                })
                    .session(session)
                    .cursor();

                for await (const membership of cursor) {
                    /*
                     * For course events, restrict non-admin recipients to
                     * the course trainer and currently enrolled learners.
                     */
                    if (
                        event.course &&
                        membership.role !== "admin" &&
                        String(membership.user) !== String(trainerId) &&
                        !enrolledIds.some(
                            (id) => String(id) === String(membership.user)
                        )
                    ) {
                        continue;
                    }

                    await queueBusinessNotification(
                        {
                            eventKey: `event:${event._id}:${event.revision}:reminder`,
                            recipient: membership.user,
                            org: event.org,
                            category: "learning",
                            title: event.title
                                ? `Reminder: ${event.title}`.slice(0, 190)
                                : "Upcoming learning activity",
                            message: buildCalendarDetails(event),
                            path: "/workspace/calendar",
                            sendEmail: true,
                            calendarEvent: event._id,
                            calendarRevision: event.revision
                        },
                        { session }
                    );
                }
            });
        } finally {
            await session.endSession();
        }
    }

    return { events: events.length };
}
