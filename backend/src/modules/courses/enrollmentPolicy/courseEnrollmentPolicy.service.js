/**
 * @file courseEnrollmentPolicy.service.js
 * @module courses/enrollmentPolicy/courseEnrollmentPolicy.service.js
 * @description
 * Implements the course enrollment policy application workflow.
 *
 * This service coordinates course access, occupied-seat calculations,
 * optimistic concurrency, capacity validation, transactional updates,
 * and audit logging.
 *
 * Enrollment policy changes are restricted to draft and published courses.
 * All database operations that participate in an update are executed within
 * a MongoDB transaction to keep the policy and its audit event consistent.
 */

import mongoose from "mongoose";

import Course from "../course.model.js";
import Enrollment from "../../enrollments/enrollment.model.js";
import { getCourse } from "../course.service.js";
import {
    describeEnrollmentAvailability,
    OCCUPIED_ENROLLMENT_STATUSES
} from "./enrollmentAvailability.js";

import AppError from "../../../core/errors/AppError.js";
import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";

/**
 * Retrieves the enrollment policy and current seat availability for a course.
 *
 * The occupied-seat count is calculated from enrollment records rather than
 * relying on a stored counter. This keeps the returned availability based
 * on the current enrollment statuses.
 *
 * @name getEnrollmentPolicy
 * @param {Object} context - Authenticated organization-scoped request context.
 * @param {string} context.orgId - Active organization ID.
 * @param {string} context.courseId - Course ID.
 * @param {string} context.role - Active organization membership role.
 * @returns {Promise<Object>} Enrollment policy and availability information.
 * @throws {AppError} If the caller lacks course management permission.
 * @throws {AppError} If the course cannot be accessed.
 */
export async function getEnrollmentPolicy(context) {
    // Only organization administrators and trainers can view management policy.
    if (!["admin", "trainer"].includes(context.role)) {
        throw new AppError(
            "Course management permission required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    // Reuse the course service to enforce its existing tenant and access rules.
    const course = await getCourse(context);

    // Only enrollment statuses defined as occupying a seat contribute to usage.
    const occupied = await Enrollment.countDocuments({
        org: context.orgId,
        course: context.courseId,
        status: { $in: OCCUPIED_ENROLLMENT_STATUSES }
    });

    return {
        ...describeEnrollmentAvailability(course, occupied),
        revision: course.enrollmentPolicyRevision ?? 0
    };
}

/**
 * Updates a course's enrollment capacity and enrollment-open setting.
 *
 * The operation uses a transaction and a revision check to prevent stale
 * policy updates from silently overwriting a newer policy.
 *
 * The enrollment revision increment also obtains a write lock on the course
 * document before the occupied-seat count is checked. This helps serialize
 * concurrent policy updates against the same course.
 *
 * @name updateEnrollmentPolicy
 * @param {Object} context - Authenticated organization-scoped request context.
 * @param {string} context.orgId - Active organization ID.
 * @param {string} context.courseId - Course ID.
 * @param {string} context.userId - Authenticated user ID.
 * @param {string} context.role - Active organization membership role.
 * @param {Object} policy - Requested enrollment policy changes.
 * @param {number|null} policy.capacity - Maximum seats, or null for unlimited.
 * @param {boolean} policy.enrollmentOpen - Whether enrollment is open.
 * @param {number} policy.expectedRevision - Revision observed by the client.
 * @param {string} policy.reason - Administrative reason for the change.
 * @returns {Promise<Object>} Updated enrollment availability and revision.
 * @throws {AppError} If the caller lacks permission or the course is unavailable.
 * @throws {AppError} If the course is not editable.
 * @throws {AppError} If the supplied revision is stale.
 * @throws {AppError} If the requested capacity is below occupied seats.
 */
export async function updateEnrollmentPolicy(
    context,
    { capacity, enrollmentOpen, expectedRevision, reason }
) {
    // Validate course access before beginning the write transaction.
    await getCourse(context);

    if (!["admin", "trainer"].includes(context.role)) {
        throw new AppError(
            "Course management permission required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    const session = await mongoose.startSession();

    try {
        return await session.withTransaction(async () => {
            /*
             * Perform a write against the course document before reading
             * occupied seats. The increment forces concurrent policy updates
             * to contend on the same document inside their transactions.
             *
             * timestamps:false prevents this internal concurrency operation
             * from changing the course's ordinary updatedAt timestamp.
             */
            const course = await Course.findOneAndUpdate(
                {
                    _id: context.courseId,
                    org: context.orgId
                },
                {
                    $inc: { enrollmentRevision: 1 }
                },
                {
                    session,
                    returnDocument: "after",
                    timestamps: false
                }
            ).lean();

            if (!course) {
                throw new AppError(
                    "Course not found.",
                    404,
                    "RESOURCE_NOT_FOUND"
                );
            }

            // Enrollment policy is editable only before a course becomes ongoing.
            if (!["draft", "published"].includes(course.status)) {
                throw new AppError(
                    "Enrollment policy can only change for draft or published courses.",
                    409,
                    "COURSE_NOT_EDITABLE"
                );
            }

            /*
             * Reject stale client state instead of silently overwriting
             * a policy update made by another administrator or trainer.
             */
            if ((course.enrollmentPolicyRevision ?? 0) !== expectedRevision) {
                throw new AppError(
                    "Enrollment policy changed. Reload before saving.",
                    409,
                    "ENROLLMENT_POLICY_CONFLICT"
                );
            }

            // Recalculate occupied seats within the same transaction.
            const occupiedSeats = await Enrollment.countDocuments({
                org: context.orgId,
                course: context.courseId,
                status: { $in: OCCUPIED_ENROLLMENT_STATUSES }
            }).session(session);

            // Never reduce capacity below the number of seats already occupied.
            if (capacity !== null && capacity < occupiedSeats) {
                throw new AppError(
                    "Capacity cannot be lower than existing occupied seats.",
                    409,
                    "COURSE_CAPACITY_IN_USE"
                );
            }

            // Persist the requested policy and advance its public revision.
            await Course.updateOne(
                {
                    _id: course._id,
                    org: context.orgId
                },
                {
                    $set: {
                        capacity,
                        enrollmentOpen,
                        enrollmentPolicyRevision: expectedRevision + 1
                    }
                },
                {
                    session,
                    runValidators: true
                }
            );

            /*
             * Record the policy change in the same transaction.
             * If the audit operation fails, the policy update is rolled back
             * along with the other transactional writes.
             */
            await recordAuditEvent({
                scope: "organization",
                organizationId: context.orgId,
                actor: {
                    id: context.userId,
                    type: "user",
                    role: context.role
                },
                action: "course.enrollment_policy.updated",
                category: "courses",
                description: "Course enrollment policy updated.",
                resource: {
                    type: "course",
                    id: context.courseId
                },
                status: "success",
                severity: "info",
                metadata: {
                    reason,
                    capacity,
                    enrollmentOpen
                },
                session
            });

            return {
                ...describeEnrollmentAvailability(
                    {
                        ...course,
                        capacity,
                        enrollmentOpen
                    },
                    occupiedSeats
                ),
                revision: expectedRevision + 1
            };
        });
    } finally {
        // Always release the session, whether the transaction succeeds or fails.
        await session.endSession();
    }
}
