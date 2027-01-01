/**
 * @file notificationDelivery.service.js
 * @module notifications/delivery/notificationDelivery.service.js
 * @description
 * Implements the notification outbox workflow.
 *
 * Business workflows create NotificationDelivery records. This module
 * processes those records asynchronously and coordinates:
 *
 * - Atomic worker claiming through expiring leases and lease tokens.
 * - Validation of source resources and calendar reminder revisions.
 * - Recipient eligibility and tenant membership checks.
 * - Notification category and delivery-channel preferences.
 * - Idempotent in-app notification creation.
 * - Transactional email delivery.
 * - Retry scheduling and terminal failure handling.
 *
 * Delivery is intentionally performed outside the originating business
 * transaction. The outbox record is the durable handoff between the business
 * workflow and asynchronous delivery.
 *
 * Important:
 * - Database writes use conditional filters to protect worker ownership.
 * - External email delivery cannot participate in a MongoDB transaction.
 * - Background workers must be safe to retry because a process may fail
 *   after an external side effect succeeds but before its database update.
 */

import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

import NotificationDelivery from "./notificationDelivery.model.js";
import { NotificationPreference } from "../account/notificationPreference.model.js";

import Notification from "../notification.model.js";
import User from "../../auth/user.model.js";
import CalendarEvent from "../../calendar/calendarEvent.model.js";

import { sendTransactionalEmail } from "../../../core/utils/email.service.js";

import { isPinnedAssessment } from "../../courses/enrollmentPolicy/pinnedAssessmentAccess.js";

/**
 * Queues a business notification for asynchronous delivery.
 *
 * The event is persisted using an event/recipient idempotency key. When a
 * matching delivery already exists, the existing record is retained rather
 * than overwritten.
 *
 * Only internal Ascendra workspace and learning destinations are accepted.
 * This prevents notification records from being used as arbitrary external
 * navigation links.
 *
 * @param {Object} event - Notification delivery payload.
 * @param {string} event.eventKey - Unique business event identifier.
 * @param {string} event.recipient - Recipient user ID.
 * @param {string} event.path - Internal application destination.
 * @param {Object} [options] - Persistence options.
 * @param {mongoose.ClientSession|null} [options.session=null] - Optional transaction session.
 * @returns {Promise<void>}
 * @throws {Error} When the destination is not an accepted internal path.
 */
export async function queueBusinessNotification(
    event,
    { session = null } = {}
) {
    // Reject external URLs, protocol-relative URLs, and backslash-based
    // path variations. Producers must supply an internal application route.
    if (
        !/^\/(?:workspace|learn)(?:\/|$)/.test(event.path) ||
        event.path.includes("\\") ||
        event.path.includes("//")
    ) {
        throw new Error(
            "Notification destination must be an internal application path."
        );
    }

    // $setOnInsert preserves the original payload if this event was already
    // queued. The unique eventKey/recipient index enforces this under races.
    await NotificationDelivery.updateOne(
        {
            eventKey: event.eventKey,
            recipient: event.recipient
        },
        {
            $setOnInsert: event
        },
        {
            upsert: true,
            runValidators: true,
            session
        }
    );
}

/**
 * Processes pending notification delivery records.
 *
 * Each iteration attempts to claim one eligible outbox record using a unique
 * lease token. Only the worker holding that token should be allowed to
 * complete or reschedule the record.
 *
 * Processing order:
 * 1. Claim an eligible delivery.
 * 2. Validate optional source-resource metadata.
 * 3. Validate optional calendar-event metadata.
 * 4. Load recipient and notification preferences.
 * 5. Verify recipient eligibility.
 * 6. Create the in-app notification when enabled.
 * 7. Send email when enabled.
 * 8. Mark the outbox record complete.
 *
 * Failed attempts are retried with exponential backoff, up to six attempts.
 *
 * @param {Object} [options] - Worker options.
 * @param {number} [options.limit=25] - Maximum records to process in one run.
 * @returns {Promise<{processed: number}>} Number of records claimed for processing.
 */
export async function processNotificationOutbox({ limit = 25 } = {}) {
    let processed = 0;

    for (; processed < limit; processed++) {
        const now = new Date();
        const leaseToken = randomUUID();

        // Atomically claim one due record. An expired or absent lease makes
        // the record available to another worker.
        const delivery = await NotificationDelivery.findOneAndUpdate(
            {
                finished: false,
                nextAttemptAt: { $lte: now },
                $or: [{ leaseUntil: null }, { leaseUntil: { $lt: now } }]
            },
            {
                $set: {
                    leaseUntil: new Date(now.getTime() + 120000),
                    leaseToken
                }
            },
            {
                sort: { nextAttemptAt: 1 },
                returnDocument: "after"
            }
        ).lean();

        if (!delivery) break;

        // Every subsequent mutation must prove that this worker still owns
        // the claimed record.
        const filter = {
            _id: delivery._id,
            leaseToken
        };

        try {
            /*
             * Source-resource validation
             *
             * Reminder deliveries tied to a source resource are only valid
             * while the source remains in an allowed state, its scheduled
             * field still matches the captured value, and the related course
             * remains available.
             */
            if (delivery.sourceModel) {
                const active =
                    delivery.sourceModel === "Course"
                        ? ["published", "ongoing"]
                        : delivery.sourceModel === "Assessment"
                          ? ["published", "archived"]
                          : ["enrolled", "in_progress"];

                const source = await mongoose
                    .model(delivery.sourceModel)
                    .exists({
                        _id: delivery.sourceId,
                        org: delivery.org,
                        [delivery.sourceField]: delivery.sourceAt,
                        status: { $in: active }
                    });

                const course = await mongoose.model("Course").exists({
                    _id: delivery.sourceCourse,
                    org: delivery.org,
                    status: { $in: ["published", "ongoing"] }
                });

                // A changed source date, unavailable course, or elapsed
                // reminder target makes this queued reminder obsolete.
                if (!source || !course || new Date(delivery.sourceAt) <= now) {
                    await NotificationDelivery.updateOne(filter, {
                        $set: {
                            finished: true,
                            emailStatus: "skipped",
                            leaseUntil: null,
                            leaseToken: null
                        }
                    });

                    continue;
                }
            }

            /*
             * Calendar-event validation
             *
             * Calendar reminders are revision-aware. Editing or cancelling
             * the event invalidates reminders created for an older revision.
             */
            if (
                delivery.calendarEvent &&
                !(await CalendarEvent.exists({
                    _id: delivery.calendarEvent,
                    status: "scheduled",
                    revision: delivery.calendarRevision,
                    startsAt: { $gt: now }
                }))
            ) {
                await NotificationDelivery.updateOne(filter, {
                    $set: {
                        finished: true,
                        emailStatus: "skipped",
                        leaseUntil: null
                    }
                });

                continue;
            }

            // Preferences and recipient identity are loaded together because
            // neither query depends on the result of the other.
            const [preference, user] = await Promise.all([
                NotificationPreference.findOne({
                    user: delivery.recipient
                }).lean(),

                User.findById(delivery.recipient)
                    .select("email firstName status platformRole")
                    .lean()
            ]);

            /*
             * Recipient eligibility
             *
             * Critical notifications may be delivered to inactive accounts.
             * Non-critical notifications require an active account.
             */
            let recipientAllowed = Boolean(
                user && (delivery.critical || user.status === "active")
            );

            if (delivery.org) {
                // Organization notifications must never be delivered to
                // platform administrators through tenant membership.
                recipientAllowed =
                    recipientAllowed &&
                    user.platformRole !== "platform_admin" &&
                    Boolean(
                        await mongoose.model("Organization").exists({
                            _id: delivery.org,
                            status: "active"
                        })
                    ) &&
                    Boolean(
                        await mongoose.model("OrganizationMembership").exists({
                            org: delivery.org,
                            user: delivery.recipient,
                            status: "approved"
                        })
                    );

                if (delivery.sourceModel && recipientAllowed) {
                    const course = await mongoose
                        .model("Course")
                        .findById(delivery.sourceCourse)
                        .select("trainer")
                        .lean();

                    // Trainers can receive course-related notifications
                    // without having a trainee enrollment.
                    if (
                        String(course?.trainer) !== String(delivery.recipient)
                    ) {
                        recipientAllowed = Boolean(
                            await mongoose.model("Enrollment").exists({
                                org: delivery.org,
                                course: delivery.sourceCourse,
                                trainee: delivery.recipient,
                                status: {
                                    $in: ["enrolled", "in_progress"]
                                }
                            })
                        );

                        // Archived assessments remain accessible only when
                        // they belong to the trainee's pinned curriculum.
                        if (
                            recipientAllowed &&
                            delivery.sourceModel === "Assessment" &&
                            (await mongoose.model("Assessment").exists({
                                _id: delivery.sourceId,
                                status: "archived"
                            })) &&
                            !(await isPinnedAssessment({
                                orgId: delivery.org,
                                courseId: delivery.sourceCourse,
                                traineeId: delivery.recipient,
                                assessmentId: delivery.sourceId
                            }))
                        ) {
                            recipientAllowed = false;
                        }

                        // Do not notify trainees about an assessment they
                        // have already submitted or completed.
                        if (
                            recipientAllowed &&
                            delivery.sourceModel === "Assessment" &&
                            (await mongoose.model("AssessmentAttempt").exists({
                                org: delivery.org,
                                assessment: delivery.sourceId,
                                trainee: delivery.recipient,
                                status: {
                                    $in: ["submitted", "evaluated"]
                                }
                            }))
                        ) {
                            recipientAllowed = false;
                        }
                    }
                }
            }

            if (!recipientAllowed) {
                await NotificationDelivery.updateOne(filter, {
                    $set: {
                        finished: true,
                        emailStatus: "skipped",
                        leaseUntil: null,
                        leaseToken: null
                    }
                });

                continue;
            }

            // Critical notifications bypass user preferences. Other
            // notifications require the relevant category preference.
            const enabled =
                delivery.critical || preference?.[delivery.category] !== false;

            /*
             * In-app delivery
             *
             * The eventKey/recipient unique index on Notification makes this
             * creation idempotent if the worker retries after a partial
             * delivery failure.
             */
            if (
                !delivery.inAppDeliveredAt &&
                enabled &&
                (delivery.critical || preference?.inApp !== false)
            ) {
                await Notification.updateOne(
                    {
                        eventKey: delivery.eventKey,
                        recipient: delivery.recipient
                    },
                    {
                        $setOnInsert: {
                            org: delivery.org,
                            scope: delivery.org ? "organization" : "account",
                            eventKey: delivery.eventKey,
                            recipient: delivery.recipient,
                            actor: null,
                            type: "general",
                            title: delivery.title,
                            message: delivery.message,
                            metadata: {
                                path: delivery.path
                            },
                            channels: ["in_app"],
                            status: "unread",
                            readAt: null,
                            expiresAt: null
                        }
                    },
                    {
                        upsert: true,
                        runValidators: true
                    }
                );

                await NotificationDelivery.updateOne(filter, {
                    $set: {
                        inAppDeliveredAt: now
                    }
                });
            }

            /*
             * Email delivery
             *
             * Email is an external side effect and cannot be included in the
             * MongoDB transaction. The deterministic message ID helps the
             * email provider identify retries where supported.
             */
            let emailStatus = delivery.emailStatus;

            if (emailStatus === "pending") {
                if (
                    !delivery.sendEmail ||
                    !enabled ||
                    (!delivery.critical && preference?.email === false) ||
                    !user ||
                    (!delivery.critical && user.status !== "active")
                ) {
                    emailStatus = "skipped";
                } else {
                    const emailResult = await sendTransactionalEmail({
                        to: user.email,
                        title: delivery.title,
                        message: delivery.message,
                        path: delivery.path,
                        messageId: `${delivery._id}@ascendra`,
                        category: delivery.category,
                        critical: Boolean(delivery.critical),
                        recipientName: user.firstName
                    });

                    emailStatus = emailResult?.simulated ? "simulated" : "sent";
                }
            }

            // Complete the delivery and release its worker lease.
            await NotificationDelivery.updateOne(filter, {
                $set: {
                    emailStatus,
                    finished: true,
                    leaseUntil: null,
                    leaseToken: null
                }
            });
        } catch (error) {
            // Increment the retry count only after a processing failure.
            const attempts = delivery.attempts + 1;
            const exhausted = attempts >= 6;

            // Exponential backoff starts at 60 seconds for the first failure
            // and is capped at one hour.
            const nextAttemptAt = new Date(
                Date.now() + Math.min(3600000, 30000 * 2 ** attempts)
            );

            // Normalize provider/database error codes before persisting them.
            const lastFailureCode = String(error?.code ?? "DELIVERY_ERROR")
                .replace(/[^A-Z0-9_-]/gi, "")
                .slice(0, 50);

            await NotificationDelivery.updateOne(filter, {
                $set: {
                    attempts,
                    leaseUntil: null,
                    leaseToken: null,
                    finished: exhausted,
                    emailStatus: exhausted ? "failed" : "pending",
                    lastFailureCode,
                    lastFailedAt: new Date(),
                    nextAttemptAt
                }
            });
        }
    }

    return { processed };
}
