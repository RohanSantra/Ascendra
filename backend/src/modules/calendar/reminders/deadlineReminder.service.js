/**
 * @file deadlineReminder.service.js
 * Deadline Reminder Service
 *
 * Identifies upcoming learning deadlines and queues reminder notifications
 * for the relevant organization members.
 *
 * Supported deadline sources:
 * - Course: startDate and endDate.
 * - Assessment: opensAt and closesAt.
 * - Enrollment: deadlineAt.
 *
 * Responsibilities:
 * - Discover upcoming deadlines within the configured reminder window.
 * - Track reminder checks using DeadlineDispatch records.
 * - Prevent duplicate or concurrent dispatch processing.
 * - Revalidate source records before processing.
 * - Resolve the associated course and eligible recipients.
 * - Apply assessment-specific learner eligibility rules.
 * - Queue in-app and email notifications.
 *
 * Reminder processing:
 * - Only future deadlines within the next 24 hours are considered.
 * - A previously checked deadline becomes eligible for rechecking after
 *   the configured 15-minute interval.
 * - A dispatch record is claimed transactionally before notifications
 *   are queued.
 *
 * Important:
 * This module queues notifications; it does not directly send email.
 * Delivery is delegated to the notification delivery service.
 *
 * @module calendar/reminders/deadlineReminder.service.js
 * @description Discovers upcoming learning deadlines and queues reminders.
 */

import mongoose from "mongoose";

import Course from "../../courses/course.model.js";
import Assessment from "../../assessments/assessment/assessment.model.js";
import Enrollment from "../../enrollments/enrollment.model.js";

import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";

import { isPinnedAssessment } from "../../courses/enrollmentPolicy/pinnedAssessmentAccess.js";

import { DeadlineDispatch } from "./deadlineDispatch.model.js";

/**
 * Queue reminders for upcoming learning deadlines.
 *
 * The service processes each supported source model and its configured
 * date fields independently.
 *
 * For each deadline:
 * 1. Find source records with a future date within the next 24 hours.
 * 2. Exclude recently checked deadlines.
 * 3. Revalidate the source record inside a transaction.
 * 4. Claim the dispatch record to coordinate concurrent workers.
 * 5. Resolve the associated published or ongoing course.
 * 6. Determine eligible recipients.
 * 7. Queue notifications using the shared notification delivery service.
 *
 * Assessment-specific behavior:
 * - Published assessments can generate reminders for enrolled learners.
 * - Archived assessments are considered relevant only when pinned in the
 *   learner's curriculum.
 * - Learners who have already submitted or completed the assessment are
 *   excluded from assessment reminder delivery.
 *
 * Enrollment deadlines notify the associated trainee and course trainer.
 *
 * The dispatch claim and notification queue operations are intended to
 * participate in the same MongoDB transaction so that a failed processing
 * attempt does not leave a successfully claimed deadline without its
 * corresponding notification work.
 *
 * @param {Object} [options] - Reminder processing options.
 * @param {Date} [options.now=new Date()] - Reference time for processing.
 * @param {number} [options.limit=20] - Maximum source records processed
 * per source model and date field.
 * @returns {Promise<{queued: number}>} Number of successfully processed
 * deadline records.
 * @throws {Error} When database operations or notification queueing fail.
 */
export async function queueDeadlineReminders({
    now = new Date(),
    limit = 20
} = {}) {
    let queued = 0;

    /*
     * A deadline can be checked again after 15 minutes.
     *
     * This allows previously processed deadlines to be reconsidered
     * without continuously reprocessing the same source records.
     */
    const recheckBefore = new Date(now.getTime() - 15 * 60000);

    /*
     * Each source model defines:
     * - The date fields that can generate reminders.
     * - The lifecycle statuses eligible for reminder processing.
     */
    for (const [Model, fields, states] of [
        [Course, ["startDate", "endDate"], ["published", "ongoing"]],
        [Assessment, ["opensAt", "closesAt"], ["published", "archived"]],
        [Enrollment, ["deadlineAt"], ["enrolled", "in_progress"]]
    ]) {
        for (const field of fields) {
            /*
             * Discover upcoming source dates.
             *
             * The lookup checks whether a dispatch record exists and
             * whether its last processing attempt is old enough to be
             * reconsidered.
             *
             * The notice key includes the source model, document ID,
             * date field, and date value. A changed source date therefore
             * receives a distinct dispatch identity.
             */
            const rows = await Model.aggregate([
                {
                    $match: {
                        status: {
                            $in: states
                        },
                        [field]: {
                            $gt: now,
                            $lte: new Date(now.getTime() + 86400000)
                        }
                    }
                },
                {
                    $set: {
                        noticeKey: {
                            $concat: [
                                Model.modelName + ":",
                                { $toString: "$_id" },
                                ":" + field + ":",
                                { $toString: "$" + field }
                            ]
                        }
                    }
                },
                {
                    $lookup: {
                        from: DeadlineDispatch.collection.name,
                        localField: "noticeKey",
                        foreignField: "key",
                        as: "dispatch"
                    }
                },
                {
                    $match: {
                        $or: [
                            {
                                "dispatch.0": {
                                    $exists: false
                                }
                            },
                            {
                                "dispatch.0.lastCheckedAt": {
                                    $exists: false
                                }
                            },
                            {
                                "dispatch.0.lastCheckedAt": {
                                    $lte: recheckBefore
                                }
                            }
                        ]
                    }
                },
                {
                    $sort: {
                        "dispatch.0.lastCheckedAt": 1,
                        [field]: 1
                    }
                },
                {
                    $limit: limit
                },
                {
                    $project: {
                        org: 1,
                        course: 1,
                        trainer: 1,
                        trainee: 1,
                        status: 1,
                        noticeKey: 1,
                        [field]: 1
                    }
                }
            ]);

            for (const source of rows) {
                /*
                 * Process each source record in its own transaction.
                 *
                 * This keeps dispatch claiming and notification queueing
                 * isolated from unrelated deadlines.
                 */
                const session = await mongoose.startSession();

                try {
                    await session.withTransaction(async () => {
                        /*
                         * Revalidate the source record.
                         *
                         * The original aggregation result may be stale
                         * because another operation could have changed
                         * the source date or lifecycle status after
                         * discovery.
                         */
                        if (
                            !(await Model.exists({
                                _id: source._id,
                                [field]: source[field],
                                status: {
                                    $in: states
                                }
                            }).session(session))
                        ) {
                            return;
                        }

                        /*
                         * Claim this deadline for processing.
                         *
                         * The conditional update prevents a worker from
                         * reclaiming a recently checked dispatch record.
                         * Upsert creates the tracking record for a new
                         * deadline identity.
                         */
                        const claim = await DeadlineDispatch.updateOne(
                            {
                                key: source.noticeKey,
                                $or: [
                                    {
                                        lastCheckedAt: {
                                            $exists: false
                                        }
                                    },
                                    {
                                        lastCheckedAt: {
                                            $lte: recheckBefore
                                        }
                                    }
                                ]
                            },
                            {
                                $setOnInsert: {
                                    source: source._id,
                                    at: source[field]
                                },
                                $set: {
                                    lastCheckedAt: now
                                }
                            },
                            {
                                session,
                                upsert: true
                            }
                        );

                        /*
                         * No modification means another worker already
                         * claimed this deadline or it is not eligible
                         * for another processing attempt.
                         */
                        if (!claim.upsertedCount && !claim.modifiedCount) {
                            return;
                        }

                        /*
                         * Course records are their own course source.
                         * Assessments and enrollments reference a course
                         * through their `course` field.
                         */
                        const courseId =
                            Model === Course ? source._id : source.course;

                        /*
                         * Confirm that the associated course still exists
                         * and is in a learner-visible operational state.
                         */
                        const course = await Course.findOne({
                            _id: courseId,
                            org: source.org,
                            status: {
                                $in: ["published", "ongoing"]
                            }
                        })
                            .session(session)
                            .lean();

                        if (!course) {
                            return;
                        }

                        /**
                         * Queue a notification for one recipient.
                         *
                         * The event key identifies the source deadline.
                         * The notification service is responsible for
                         * applying its own delivery and idempotency rules.
                         *
                         * @param {string|mongoose.Types.ObjectId} recipient
                         * Recipient user identifier.
                         * @returns {Promise<void>}
                         */
                        const formattedWhen = new Intl.DateTimeFormat("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Asia/Kolkata"
                        }).format(new Date(source[field]));
                        const itemName =
                            source.title || course.title || "Learning activity";
                        const deadlineLabel =
                            field === "opensAt"
                                ? "Opens"
                                : field === "startDate"
                                  ? "Starts"
                                  : field === "closesAt"
                                    ? "Closes"
                                    : field === "endDate"
                                      ? "Ends"
                                      : "Due";
                        const reminderTitle =
                            field === "opensAt"
                                ? `Assessment opens soon: ${itemName}`
                                : field === "startDate"
                                  ? `Course starts soon: ${itemName}`
                                  : `Deadline reminder: ${itemName}`;
                        const reminderLines = [
                            `This is a reminder for your upcoming scheduled ${Model.modelName.toLowerCase()} in Ascendra.`,
                            `Activity: ${itemName}`,
                            ...(course.title && course.title !== itemName
                                ? [`Course: ${course.title}`]
                                : []),
                            `Milestone: ${deadlineLabel}`,
                            `Scheduled Time: ${formattedWhen} IST`
                        ];

                        const notify = async (recipient) =>
                            queueBusinessNotification(
                                {
                                    eventKey: `deadline:${source.noticeKey}`,
                                    recipient,
                                    org: source.org,
                                    category: "learning",
                                    title: reminderTitle.slice(0, 190),
                                    message: reminderLines
                                        .join("\n")
                                        .slice(0, 980),
                                    path: "/workspace/calendar",
                                    sendEmail: true,
                                    sourceModel: Model.modelName,
                                    sourceId: source._id,
                                    sourceField: field,
                                    sourceAt: source[field],
                                    sourceCourse: courseId
                                },
                                {
                                    session
                                }
                            );

                        /*
                         * The course trainer is included in the recipient
                         * set. A Set prevents duplicate learner recipients
                         * when multiple enrollment records refer to the
                         * same user.
                         */
                        const recipients = new Set([String(course.trainer)]);

                        /*
                         * Published assessments are relevant by default.
                         * Archived assessments become relevant only if
                         * at least one enrolled learner has the assessment
                         * pinned in their curriculum.
                         */
                        let relevant =
                            Model !== Assessment ||
                            source.status === "published";

                        if (Model === Enrollment) {
                            /*
                             * Enrollment-specific deadlines belong to the
                             * enrollment's trainee.
                             */
                            recipients.add(String(source.trainee));
                        } else {
                            /*
                             * Course and assessment reminders are evaluated
                             * against the course's eligible enrollments.
                             */
                            const cursor = Enrollment.find({
                                org: source.org,
                                course: courseId,
                                status: {
                                    $in: ["enrolled", "in_progress"]
                                }
                            })
                                .select("trainee")
                                .session(session)
                                .cursor();

                            for await (const enrollment of cursor) {
                                /*
                                 * Archived assessments are relevant only
                                 * to learners whose curriculum snapshot
                                 * still pins the assessment.
                                 */
                                if (
                                    Model === Assessment &&
                                    source.status === "archived" &&
                                    !(await isPinnedAssessment({
                                        orgId: source.org,
                                        courseId,
                                        traineeId: enrollment.trainee,
                                        assessmentId: source._id
                                    }))
                                ) {
                                    continue;
                                }

                                relevant = true;

                                /*
                                 * Do not remind learners who have already
                                 * submitted or completed the assessment.
                                 */
                                if (
                                    Model === Assessment &&
                                    (await mongoose
                                        .model("AssessmentAttempt")
                                        .exists({
                                            org: source.org,
                                            assessment: source._id,
                                            trainee: enrollment.trainee,
                                            status: {
                                                $in: ["submitted", "evaluated"]
                                            }
                                        })
                                        .session(session))
                                ) {
                                    continue;
                                }

                                /*
                                 * Queue each eligible learner once.
                                 * The trainer is queued separately below.
                                 */
                                if (
                                    !recipients.has(String(enrollment.trainee))
                                ) {
                                    await notify(enrollment.trainee);

                                    recipients.add(String(enrollment.trainee));
                                }
                            }
                        }

                        /*
                         * Queue the trainer notification and, for
                         * enrollment deadlines, the trainee notification.
                         *
                         * The relevant flag prevents archived assessment
                         * reminders from being dispatched when no learner
                         * has the assessment pinned.
                         */
                        if (relevant) {
                            for (const recipient of [
                                course.trainer,
                                ...(Model === Enrollment
                                    ? [source.trainee]
                                    : [])
                            ]) {
                                await notify(recipient);
                            }
                        }

                        queued++;
                    });
                } catch (error) {
                    /*
                     * A duplicate-key race can occur when multiple workers
                     * attempt to create the same unique dispatch record.
                     * The losing worker skips this deadline.
                     *
                     * Other failures must propagate so the worker can
                     * report or retry the failed processing operation.
                     */
                    if (error.code !== 11000) {
                        throw error;
                    }
                } finally {
                    await session.endSession();
                }
            }
        }
    }

    return { queued };
}
