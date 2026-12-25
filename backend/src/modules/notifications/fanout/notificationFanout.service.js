/**
 * @file notificationFanout.service.js
 * @module notifications/fanout/notificationFanout.service.js
 * @description
 * Implements batched notification recipient expansion.
 *
 * Business workflows create a NotificationFanout job instead of generating
 * potentially large numbers of individual delivery records synchronously.
 *
 * The worker:
 * - Claims fanout jobs using expiring leases and unique lease tokens.
 * - Resolves eligible recipients in stable ObjectId order.
 * - Processes recipients in bounded batches.
 * - Persists individual NotificationDelivery records.
 * - Advances the pagination cursor transactionally with delivery creation.
 * - Retries failed jobs and marks repeatedly failing jobs as terminal.
 *
 * The fanout job and its individual delivery records have separate
 * responsibilities:
 * - NotificationFanout tracks recipient expansion.
 * - NotificationDelivery tracks delivery to one recipient.
 *
 * Recipient expansion is tenant-scoped for organization notifications.
 * Platform-wide notifications use platform user queries and have no
 * organization scope.
 */

import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { queueBusinessNotification } from "../delivery/notificationDelivery.service.js";

import { NotificationFanout } from "./notificationFanout.model.js";

/**
 * Queues a fanout job for asynchronous recipient expansion.
 *
 * The unique eventKey makes job creation idempotent. Repeated requests for
 * the same business event do not overwrite an existing job's progress.
 *
 * @param {Object} event - Fanout event payload.
 * @param {string} event.eventKey - Unique business event identifier.
 * @param {string} event.kind - Recipient expansion strategy.
 * @param {string} event.title - Notification title.
 * @param {string} event.message - Notification message.
 * @param {string} event.path - Internal application destination.
 * @param {mongoose.ClientSession|null} [session=null] - Optional transaction.
 * @returns {Promise<void>}
 */
export async function queueFanout(event, session = null) {
    await NotificationFanout.updateOne(
        {
            eventKey: event.eventKey
        },
        {
            $setOnInsert: event
        },
        {
            upsert: true,
            session,
            runValidators: true
        }
    );
}

/**
 * Builds the recipient query for a fanout job.
 *
 * Platform jobs query User documents. Organization jobs query
 * OrganizationMembership documents and subsequently resolve their users.
 *
 * @param {Object} job - Fanout job.
 * @returns {{Model: mongoose.Model, filter: Object, platform: boolean}}
 */
function buildRecipientQuery(job) {
    const platform = ["platform_admins", "platform_users"].includes(job.kind);

    const Model = mongoose.model(platform ? "User" : "OrganizationMembership");

    const cursorFilter = job.afterId ? { _id: { $gt: job.afterId } } : {};

    if (platform) {
        return {
            Model,
            platform,
            filter: {
                ...cursorFilter,
                ...(job.kind === "platform_admins"
                    ? { platformRole: "platform_admin" }
                    : {}),
                status: "active"
            }
        };
    }

    const membershipFilter = {
        ...cursorFilter,
        org: job.org,
        status: "approved",
        ...(job.excludeRecipient && {
            user: { $ne: job.excludeRecipient }
        })
    };

    if (job.kind === "organization_admins") {
        membershipFilter.role = "admin";
    } else if (job.audience === "trainers") {
        membershipFilter.role = "trainer";
    } else if (
        job.audience === "trainees" ||
        job.kind === "course_learners" ||
        job.kind === "course_discovery"
    ) {
        membershipFilter.role = "trainee";
    }

    return {
        Model,
        platform,
        filter: membershipFilter
    };
}

/**
 * Checks whether an organization recipient is eligible for a course event.
 *
 * Course learner fanout is restricted to users who currently have an
 * eligible enrollment in the specified course.
 *
 * @param {Object} job - Fanout job.
 * @param {string} recipient - Recipient user ID.
 * @param {mongoose.ClientSession} session - Active transaction session.
 * @returns {Promise<boolean>}
 */
async function isCourseRecipient(job, recipient, session) {
    if (job.kind !== "course_learners") {
        return true;
    }

    return Boolean(
        await mongoose
            .model("Enrollment")
            .exists({
                org: job.org,
                course: job.course,
                trainee: recipient,
                status: {
                    $in: ["enrolled", "in_progress", "completed"]
                }
            })
            .session(session)
    );
}

/**
 * Expands one recipient batch into individual delivery records.
 *
 * The cursor update and delivery creation share a transaction. This ensures
 * that a committed cursor cannot move past recipients whose delivery records
 * were not committed.
 *
 * @param {Object} job - Claimed fanout job.
 * @param {Array<Object>} rows - Recipient records for this batch.
 * @param {string} leaseToken - Current worker's ownership token.
 * @param {boolean} platform - Whether the recipients are platform users.
 * @returns {Promise<void>}
 */
async function processRecipientBatch(job, rows, leaseToken, platform) {
    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            // The lease token prevents a worker whose lease was replaced
            // from advancing the cursor or creating delivery records.
            const claim = await NotificationFanout.updateOne(
                {
                    _id: job._id,
                    leaseToken,
                    finished: false
                },
                {
                    $set: {
                        afterId: rows.at(-1)?._id ?? job.afterId,
                        finished: rows.length < job.batchSize,
                        leaseUntil: null,
                        leaseToken: null
                    }
                },
                {
                    session
                }
            );

            if (!claim.modifiedCount) {
                return;
            }

            for (const row of rows) {
                const recipient = platform ? row._id : row.user;

                if (!recipient) continue;

                if (!platform) {
                    // Organization membership records are historical.
                    // Resolve the account separately and exclude inactive
                    // accounts and platform operators from tenant delivery.
                    const activeUser = await mongoose
                        .model("User")
                        .exists({
                            _id: recipient,
                            status: "active",
                            platformRole: {
                                $ne: "platform_admin"
                            }
                        })
                        .session(session);

                    if (!activeUser) continue;
                }

                if (!(await isCourseRecipient(job, recipient, session))) {
                    continue;
                }

                await queueBusinessNotification(
                    {
                        eventKey: job.eventKey,
                        recipient,
                        org: platform ? null : job.org,
                        category: job.category,
                        title: job.title,
                        message: job.message,
                        path: job.path,
                        sendEmail: true,
                        critical: Boolean(job.critical)
                    },
                    {
                        session
                    }
                );
            }
        });
    } finally {
        await session.endSession();
    }
}

/**
 * Processes pending notification fanout jobs.
 *
 * Each job is claimed using a unique lease token. Recipient expansion uses
 * bounded batches and stable ObjectId ordering.
 *
 * @param {Object} [options] - Worker options.
 * @param {number} [options.limit=10] - Maximum fanout jobs to claim.
 * @param {number} [options.batchSize=100] - Maximum recipients per batch.
 * @returns {Promise<{processed: number}>} Number of jobs claimed.
 * @throws {Error} When a batch cannot be processed and retry state is saved.
 */
export async function processNotificationFanout({
    limit = 10,
    batchSize = 100
} = {}) {
    let processed = 0;

    for (; processed < limit; processed++) {
        const now = new Date();
        const leaseToken = randomUUID();

        // Claim a job that is unfinished and either unleased or expired.
        const job = await NotificationFanout.findOneAndUpdate(
            {
                finished: false,
                failed: false,
                $or: [{ leaseUntil: null }, { leaseUntil: { $lt: now } }]
            },
            {
                $set: {
                    leaseToken,
                    leaseUntil: new Date(now.getTime() + 120000)
                }
            },
            {
                sort: {
                    createdAt: 1,
                    _id: 1
                },
                returnDocument: "after"
            }
        ).lean();

        if (!job) break;

        try {
            const { Model, filter, platform } = buildRecipientQuery(job);

            const rows = await Model.find(filter)
                .sort({ _id: 1 })
                .limit(batchSize)
                .lean();

            // Keep the configured batch size with the claimed job for the
            // transactional cursor update.
            const jobWithBatchSize = {
                ...job,
                batchSize
            };

            await processRecipientBatch(
                jobWithBatchSize,
                rows,
                leaseToken,
                platform
            );
        } catch (error) {
            const attempts = (job.attempts ?? 0) + 1;
            const exhausted = attempts >= 6;

            const failureCode = String(error?.code ?? "FANOUT_ERROR")
                .replace(/[^A-Z0-9_-]/gi, "")
                .slice(0, 50);

            // Only the current lease owner may update retry state. A worker
            // whose lease was replaced must not overwrite the new owner's job.
            await NotificationFanout.updateOne(
                {
                    _id: job._id,
                    leaseToken
                },
                {
                    $set: {
                        attempts,
                        failed: exhausted,
                        finished: exhausted,
                        failureCode,
                        leaseUntil: exhausted
                            ? null
                            : new Date(Date.now() + 60000),
                        leaseToken: null
                    }
                }
            );

            throw error;
        }
    }

    return { processed };
}
