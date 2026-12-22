/**
 * @file enrollmentDeadline.service.js
 * @module enrollments/deadlines/enrollmentDeadline.service.js
 * @description
 * Implements the business workflow for changing enrollment deadlines.
 *
 * The service enforces tenant isolation, verifies course-level access,
 * performs an optimistic concurrency update, and records the corresponding
 * audit event within the same database transaction.
 */

import mongoose from "mongoose";

import Enrollment from "../enrollment.model.js";
import { getCourse } from "../../courses/course.service.js";
import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";

import AppError from "../../../core/errors/AppError.js";

/**
 * Updates the deadline of an active enrollment.
 *
 * The operation:
 * 1. Resolves the enrollment within the authenticated organization.
 * 2. Verifies that the requesting administrator or trainer can access
 *    the associated course.
 * 3. Updates the deadline only if the previously observed deadline
 *    and enrollment status still match.
 * 4. Records the audit event in the same transaction.
 *
 * Only enrolled and in-progress enrollments can have their deadlines changed.
 *
 * @name updateEnrollmentDeadline
 * @param {Object} context - Authenticated organization context.
 * @param {string} context.orgId - Active organization ID.
 * @param {string} context.userId - Authenticated user ID.
 * @param {string} context.role - Organization membership role.
 * @param {Object} data - Deadline update data.
 * @param {string} data.enrollmentId - Enrollment ID.
 * @param {Date|string|null} data.deadlineAt - New deadline, or null to clear it.
 * @param {Date|string|null} data.expectedDeadlineAt - Previously observed deadline.
 * @param {string} data.reason - Reason for changing the deadline.
 * @returns {Promise<Object>} Updated enrollment.
 * @throws {AppError} If the enrollment does not exist.
 * @throws {AppError} If course access is denied.
 * @throws {AppError} If the enrollment changed or is no longer active.
 */
export const updateEnrollmentDeadline = async (
    context,
    { enrollmentId, deadlineAt, expectedDeadlineAt, reason }
) => {
    const { orgId, userId, role } = context;

    // Resolve the enrollment within the current tenant before checking
    // access to its associated course.
    const enrollment = await Enrollment.findOne({
        _id: enrollmentId,
        org: orgId
    }).lean();

    if (!enrollment) {
        throw new AppError("Enrollment not found.", 404, "NOT_FOUND");
    }

    /**
     * Course-level authorization ensures that the requesting organization
     * administrator or trainer is allowed to manage this enrollment's course.
     *
     * The course service remains the source of truth for course access rules.
     */
    await getCourse({
        orgId,
        courseId: String(enrollment.course),
        userId,
        role
    });

    const session = await mongoose.startSession();

    let result;

    try {
        await session.withTransaction(async () => {
            /**
             * Optimistic concurrency:
             * Match the previously observed deadline and an eligible status.
             * If another operation changed the deadline or enrollment status,
             * the update fails instead of overwriting that newer state.
             *
             * Matching null also supports enrollments whose deadlineAt field
             * is absent, depending on the stored document representation.
             */
            result = await Enrollment.findOneAndUpdate(
                {
                    _id: enrollment._id,
                    org: orgId,
                    deadlineAt: expectedDeadlineAt,
                    status: {
                        $in: ["enrolled", "in_progress"]
                    }
                },
                {
                    $set: {
                        deadlineAt
                    }
                },
                {
                    session,
                    returnDocument: "after",
                    runValidators: true
                }
            )
                .select("course trainee status deadlineAt")
                .lean();

            if (!result) {
                throw new AppError(
                    "Enrollment changed or is no longer active. Reload before updating.",
                    409,
                    "DEADLINE_CONFLICT"
                );
            }

            /**
             * Keep the audit record in the same transaction as the deadline
             * update. A failed audit write must roll back the enrollment change.
             */
            await recordAuditEvent({
                scope: "organization",
                organizationId: orgId,
                actor: {
                    id: userId,
                    type: "user",
                    role
                },
                action: "enrollment.deadline.updated",
                category: "courses",
                description: "Enrollment deadline updated.",
                resource: {
                    type: "enrollment",
                    id: String(enrollment._id)
                },
                status: "success",
                severity: "info",
                metadata: {
                    reason
                },
                session
            });
        });
    } finally {
        // Release the session whether the transaction succeeds or fails.
        await session.endSession();
    }

    return result;
};
