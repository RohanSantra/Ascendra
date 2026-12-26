/**
 * @file courseAdmission.service.js
 * @module enrollments/courseAdmission.service.js
 * @description Implements transactional course enrollment requests and invitations.
 */

import mongoose from "mongoose";

import AppError from "../../core/errors/AppError.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";
import { requireTenantIdentityForWrite } from "../auth/identityAuthorization.service.js";
import Course from "../courses/course.model.js";
import { createCourseEnrollmentInTransaction } from "./enrollment.service.js";
import Enrollment from "./enrollment.model.js";
import CourseEnrollmentRequest from "./courseEnrollmentRequest.model.js";
import CourseEnrollmentInvitation from "./courseEnrollmentInvitation.model.js";
import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";
import { queueBusinessNotification } from "../notifications/delivery/notificationDelivery.service.js";

const fail = (message, statusCode, code) =>
    new AppError(message, statusCode, code);

const normalizeId = (value) => String(value?._id ?? value);

const requireMembership = async ({ orgId, userId, role, session }) => {
    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: userId,
        role,
        status: "approved",
        endedAt: null
    })
        .session(session)
        .lean();

    if (!membership) {
        throw fail(
            `An active approved ${role} membership is required.`,
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    return membership;
};

const getManagedCourse = async ({ context, courseId, session }) => {
    const course = await Course.findOne({
        _id: courseId,
        org: context.orgId
    })
        .session(session)
        .lean();

    if (!course) {
        throw fail("Course not found.", 404, "RESOURCE_NOT_FOUND");
    }

    await requireMembership({
        orgId: context.orgId,
        userId: context.userId,
        role: context.role,
        session
    });

    if (
        context.role === "trainer" &&
        normalizeId(course.trainer) !== String(context.userId)
    ) {
        throw fail(
            "You cannot manage enrollment for this course.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    return course;
};

const requireCourseForAdmission = (course, mode) => {
    if (course.status !== "published") {
        throw fail(
            "Only published courses accept learners.",
            409,
            "COURSE_ENROLLMENT_UNAVAILABLE"
        );
    }
    if (course.enrollmentOpen === false) {
        throw fail(
            "Enrollment is closed for this course.",
            409,
            "COURSE_ENROLLMENT_CLOSED"
        );
    }
    if ((course.enrollmentMode ?? "open") !== mode) {
        throw fail(
            "The course enrollment policy does not allow this action.",
            409,
            "COURSE_ADMISSION_REQUIRED"
        );
    }
};

const writeAudit = (
    context,
    action,
    resourceType,
    resourceId,
    session,
    metadata = {}
) =>
    recordAuditEvent({
        scope: "organization",
        organizationId: context.orgId,
        actor: { id: context.userId, type: "user", role: context.role },
        action,
        category: "courses",
        description: action.replaceAll(".", " "),
        resource: { type: resourceType, id: resourceId },
        status: "success",
        severity: "info",
        metadata,
        session
    });

const notify = (notification, session) =>
    queueBusinessNotification(notification, { session });

const notifyPendingCourseRequests = async (course, context, session) => {
    const admins = await OrganizationMembership.find({
        org: context.orgId,
        role: "admin",
        status: "approved",
        endedAt: null
    })
        .select("user")
        .session(session)
        .lean();

    for (const admin of admins) {
        await notify(
            {
                eventKey: `course-enrollment-request:${course._id}:${context.userId}:created:${new mongoose.Types.ObjectId()}`,
                recipient: admin.user,
                org: context.orgId,
                category: "learning",
                title: "Course enrollment request",
                message: `A learner requested to join ${course.title}.`,
                path: `/workspace/enrollments?courseId=${course._id}&view=requests`,
                sendEmail: true
            },
            session
        );
    }
};

const requireTrainee = async (context, session) => {
    if (context.role !== "trainee") {
        throw fail(
            "Trainee access is required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }
    await requireTenantIdentityForWrite(context.userId, session);
    return requireMembership({
        orgId: context.orgId,
        userId: context.userId,
        role: "trainee",
        session
    });
};

/**
 * Submits a tenant-scoped learner request for an approval-required course.
 *
 * @param {Object} context - Authenticated organization and trainee context.
 * @param {string} courseId - Requested course identifier.
 * @returns {Promise<Object>} Created request record.
 */
export const createCourseEnrollmentRequest = async (context, courseId) => {
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(async () => {
            await requireTrainee(context, session);
            const course = await Course.findOneAndUpdate(
                { _id: courseId, org: context.orgId },
                { $inc: { enrollmentRevision: 1 } },
                { session, returnDocument: "after", timestamps: false }
            ).lean();

            if (!course) {
                throw fail("Course not found.", 404, "RESOURCE_NOT_FOUND");
            }
            requireCourseForAdmission(course, "approval_required");

            const existingEnrollment = await Enrollment.findOne({
                org: context.orgId,
                course: courseId,
                trainee: context.userId
            })
                .session(session)
                .lean();
            if (existingEnrollment) {
                throw fail(
                    "You already have an enrollment record for this course.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }

            const existingInvitation = await CourseEnrollmentInvitation.findOne(
                {
                    org: context.orgId,
                    course: courseId,
                    trainee: context.userId,
                    status: "pending"
                }
            )
                .session(session)
                .lean();
            if (existingInvitation) {
                throw fail(
                    "You already have a pending invitation for this course.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }

            const request = await CourseEnrollmentRequest.create(
                [
                    {
                        org: context.orgId,
                        course: courseId,
                        trainee: context.userId,
                        status: "pending"
                    }
                ],
                { session }
            );

            await notifyPendingCourseRequests(course, context, session);
            await writeAudit(
                context,
                "course.enrollment_request.created",
                "course_enrollment_request",
                request[0]._id,
                session,
                { courseId }
            );

            return request[0];
        });
    } catch (error) {
        if (error?.code === 11000) {
            throw fail(
                "A pending enrollment request already exists.",
                409,
                "RESOURCE_CONFLICT"
            );
        }
        throw error;
    } finally {
        await session.endSession();
    }
};

/**
 * Lists recent enrollment requests belonging to the current learner.
 *
 * @param {Object} context - Authenticated organization and trainee context.
 * @returns {Promise<Object[]>} Request history for the current learner.
 */
export const getMyCourseEnrollmentRequests = async (context) => {
    if (context.role !== "trainee") {
        throw fail(
            "Trainee access is required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }
    await requireMembership({
        orgId: context.orgId,
        userId: context.userId,
        role: "trainee",
        session: null
    });

    return CourseEnrollmentRequest.find({
        org: context.orgId,
        trainee: context.userId
    })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("course", "title status enrollmentMode")
        .lean();
};

/**
 * Lists pending requests for a course the manager may access.
 *
 * @param {Object} context - Authenticated manager context.
 * @param {string} courseId - Course identifier.
 * @returns {Promise<Object[]>} Pending requests with minimal trainee identity.
 */
export const getCourseEnrollmentRequests = async (context, courseId) => {
    await getManagedCourse({ context, courseId, session: null });
    return CourseEnrollmentRequest.find({
        org: context.orgId,
        course: courseId,
        status: "pending"
    })
        .sort({ createdAt: 1 })
        .limit(100)
        .populate("trainee", "firstName lastName")
        .lean();
};

/**
 * Approves or rejects a pending request and records its decision atomically.
 *
 * @param {Object} context - Authenticated course manager context.
 * @param {string} requestId - Enrollment request identifier.
 * @param {Object} decisionData - Decision and optional explanation.
 * @returns {Promise<Object>} Updated enrollment request.
 */
export const decideCourseEnrollmentRequest = async (
    context,
    requestId,
    { decision, reason }
) => {
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(async () => {
            const request = await CourseEnrollmentRequest.findOne({
                _id: requestId,
                org: context.orgId,
                status: "pending"
            })
                .session(session)
                .lean();
            if (!request) {
                throw fail(
                    "Pending enrollment request not found.",
                    404,
                    "RESOURCE_NOT_FOUND"
                );
            }

            const course = await getManagedCourse({
                context,
                courseId: request.course,
                session
            });
            requireCourseForAdmission(course, "approval_required");

            await requireTenantIdentityForWrite(request.trainee, session);
            await requireMembership({
                orgId: context.orgId,
                userId: request.trainee,
                role: "trainee",
                session
            });

            if (decision === "approve") {
                await createCourseEnrollmentInTransaction(
                    {
                        orgId: context.orgId,
                        courseId: request.course,
                        traineeId: request.trainee,
                        requestedBy: context.userId,
                        role: context.role,
                        admissionSource: "approval"
                    },
                    session
                );
            }

            const status = decision === "approve" ? "approved" : "rejected";
            const updated = await CourseEnrollmentRequest.findOneAndUpdate(
                { _id: request._id, status: "pending" },
                {
                    $set: {
                        status,
                        decidedBy: context.userId,
                        decidedAt: new Date(),
                        decisionReason: reason ?? null
                    }
                },
                { session, returnDocument: "after", runValidators: true }
            );
            if (!updated) {
                throw fail(
                    "The enrollment request has already been decided.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }

            await notify(
                {
                    eventKey: `course-enrollment-request:${request._id}:${status}`,
                    recipient: request.trainee,
                    org: context.orgId,
                    category: "learning",
                    title:
                        decision === "approve"
                            ? "Course enrollment approved"
                            : "Course enrollment request declined",
                    message:
                        decision === "approve"
                            ? `Your request to join ${course.title} was approved.`
                            : `Your request to join ${course.title} was declined.`,
                    path: `/workspace/courses/${course._id}`,
                    sendEmail: true
                },
                session
            );
            await writeAudit(
                context,
                `course.enrollment_request.${decision === "approve" ? "approved" : "rejected"}`,
                "course_enrollment_request",
                request._id,
                session,
                { courseId: course._id, reason }
            );
            return updated;
        });
    } finally {
        await session.endSession();
    }
};

/**
 * Issues an invitation to an approved trainee for an invitation-only course.
 *
 * @param {Object} context - Authenticated course manager context.
 * @param {string} courseId - Course identifier.
 * @param {string} traineeId - Invited trainee identifier.
 * @returns {Promise<Object>} Created invitation record.
 */
export const createCourseInvitation = async (context, courseId, traineeId) => {
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(async () => {
            const lockedCourse = await Course.findOneAndUpdate(
                { _id: courseId, org: context.orgId },
                { $inc: { enrollmentRevision: 1 } },
                { session, returnDocument: "after", timestamps: false }
            ).lean();
            if (!lockedCourse) {
                throw fail("Course not found.", 404, "RESOURCE_NOT_FOUND");
            }
            const course = await getManagedCourse({
                context,
                courseId,
                session
            });
            requireCourseForAdmission(course, "invitation_only");
            await requireTenantIdentityForWrite(traineeId, session);
            await requireMembership({
                orgId: context.orgId,
                userId: traineeId,
                role: "trainee",
                session
            });

            const existingEnrollment = await Enrollment.findOne({
                org: context.orgId,
                course: courseId,
                trainee: traineeId
            })
                .session(session)
                .lean();
            if (existingEnrollment) {
                throw fail(
                    "This trainee already has an enrollment record for the course.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }

            const invitation = await CourseEnrollmentInvitation.create(
                [
                    {
                        org: context.orgId,
                        course: courseId,
                        trainee: traineeId,
                        invitedBy: context.userId,
                        status: "pending"
                    }
                ],
                { session }
            );
            await notify(
                {
                    eventKey: `course-enrollment-invitation:${invitation[0]._id}:created`,
                    recipient: traineeId,
                    org: context.orgId,
                    category: "learning",
                    title: "Course invitation",
                    message: `You were invited to join ${course.title}.`,
                    path: `/workspace/courses/${course._id}`,
                    sendEmail: true
                },
                session
            );
            await writeAudit(
                context,
                "course.enrollment_invitation.created",
                "course_enrollment_invitation",
                invitation[0]._id,
                session,
                { courseId, traineeId }
            );
            return invitation[0];
        });
    } catch (error) {
        if (error?.code === 11000) {
            throw fail(
                "A pending invitation already exists.",
                409,
                "RESOURCE_CONFLICT"
            );
        }
        throw error;
    } finally {
        await session.endSession();
    }
};

/**
 * Lists invitation history belonging to the current learner.
 *
 * @param {Object} context - Authenticated organization and trainee context.
 * @returns {Promise<Object[]>} Invitation history for the current learner.
 */
export const getMyCourseInvitations = async (context) => {
    if (context.role !== "trainee") {
        throw fail(
            "Trainee access is required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }
    await requireMembership({
        orgId: context.orgId,
        userId: context.userId,
        role: "trainee",
        session: null
    });
    return CourseEnrollmentInvitation.find({
        org: context.orgId,
        trainee: context.userId
    })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("course", "title status enrollmentMode")
        .lean();
};

/**
 * Lists pending invitations for a course the manager may access.
 *
 * @param {Object} context - Authenticated manager context.
 * @param {string} courseId - Course identifier.
 * @returns {Promise<Object[]>} Pending invitations with minimal trainee identity.
 */
export const getCourseInvitations = async (context, courseId) => {
    await getManagedCourse({ context, courseId, session: null });
    return CourseEnrollmentInvitation.find({
        org: context.orgId,
        course: courseId,
        status: "pending"
    })
        .sort({ createdAt: 1 })
        .limit(100)
        .populate("trainee", "firstName lastName")
        .lean();
};

/**
 * Accepts or declines a learner's pending course invitation.
 *
 * @param {Object} context - Authenticated learner context.
 * @param {string} invitationId - Course invitation identifier.
 * @param {"accept"|"decline"} response - Learner's response.
 * @returns {Promise<Object>} Updated invitation record.
 */
export const respondToCourseInvitation = async (
    context,
    invitationId,
    response
) => {
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(async () => {
            await requireTrainee(context, session);
            const invitation = await CourseEnrollmentInvitation.findOne({
                _id: invitationId,
                org: context.orgId,
                trainee: context.userId,
                status: "pending"
            })
                .session(session)
                .lean();
            if (!invitation) {
                throw fail(
                    "Pending course invitation not found.",
                    404,
                    "RESOURCE_NOT_FOUND"
                );
            }

            if (response === "accept") {
                await createCourseEnrollmentInTransaction(
                    {
                        orgId: context.orgId,
                        courseId: invitation.course,
                        traineeId: context.userId,
                        requestedBy: context.userId,
                        role: context.role,
                        admissionSource: "invitation"
                    },
                    session
                );
            }

            const status = response === "accept" ? "accepted" : "declined";
            const updated = await CourseEnrollmentInvitation.findOneAndUpdate(
                { _id: invitation._id, status: "pending" },
                { $set: { status, respondedAt: new Date() } },
                { session, returnDocument: "after", runValidators: true }
            );
            if (!updated) {
                throw fail(
                    "The course invitation has already been answered.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }
            await writeAudit(
                context,
                `course.enrollment_invitation.${status}`,
                "course_enrollment_invitation",
                invitation._id,
                session
            );
            return updated;
        });
    } finally {
        await session.endSession();
    }
};

/**
 * Revokes a pending invitation by its authorized course manager.
 *
 * @param {Object} context - Authenticated course manager context.
 * @param {string} invitationId - Course invitation identifier.
 * @param {string} [reason] - Optional explanation for the revocation.
 * @returns {Promise<Object>} Updated invitation record.
 */
export const revokeCourseInvitation = async (context, invitationId, reason) => {
    const session = await mongoose.startSession();
    try {
        return await session.withTransaction(async () => {
            const invitation = await CourseEnrollmentInvitation.findOne({
                _id: invitationId,
                org: context.orgId,
                status: "pending"
            })
                .session(session)
                .lean();
            if (!invitation) {
                throw fail(
                    "Pending course invitation not found.",
                    404,
                    "RESOURCE_NOT_FOUND"
                );
            }
            const course = await getManagedCourse({
                context,
                courseId: invitation.course,
                session
            });
            const updated = await CourseEnrollmentInvitation.findOneAndUpdate(
                { _id: invitation._id, status: "pending" },
                {
                    $set: {
                        status: "revoked",
                        resolvedBy: context.userId,
                        resolutionReason: reason ?? null
                    }
                },
                { session, returnDocument: "after", runValidators: true }
            );
            if (!updated) {
                throw fail(
                    "The course invitation has already been answered.",
                    409,
                    "RESOURCE_CONFLICT"
                );
            }
            await notify(
                {
                    eventKey: `course-enrollment-invitation:${invitation._id}:revoked`,
                    recipient: invitation.trainee,
                    org: context.orgId,
                    category: "learning",
                    title: "Course invitation withdrawn",
                    message: `The invitation to join ${course.title} was withdrawn.`,
                    path: `/workspace/courses/${course._id}`,
                    sendEmail: true
                },
                session
            );
            await writeAudit(
                context,
                "course.enrollment_invitation.revoked",
                "course_enrollment_invitation",
                invitation._id,
                session,
                { reason }
            );
            return updated;
        });
    } finally {
        await session.endSession();
    }
};
