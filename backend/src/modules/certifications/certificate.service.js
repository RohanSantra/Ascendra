/**
 * @file certificate.service.js
 * Certificate Service
 *
 * Implements the application workflows and business rules for course
 * completion certificates.
 *
 * Responsibilities:
 * - Verify course completion and certification eligibility.
 * - Issue certificates to eligible trainees.
 * - Preserve recipient, course, and organization details at issuance.
 * - Queue certificate issuance and revocation notifications.
 * - Record certificate lifecycle audit events.
 * - Retrieve certificates using role-aware organization access.
 * - Revoke issued certificates.
 * - Provide public certificate verification.
 *
 * Certificate lifecycle:
 * - Issued certificates are immutable historical records.
 * - Revocation changes certificate validity without deleting the record.
 * - Verification references provide public lookup without exposing
 *   internal database identifiers.
 *
 * Tenant isolation:
 * Organization-scoped operations include the active organization
 * identifier in their database filters.
 *
 * Transaction boundaries:
 * Certificate creation, issuance notification, and issuance audit logging
 * participate in the same MongoDB transaction.
 *
 * Certificate revocation, revocation notification, and revocation audit
 * logging also participate in the same transaction.
 *
 * @module certifications/certificate.service.js
 * @description Implements certificate issuance, retrieval, revocation,
 * and verification workflows.
 */

import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import Certificate from "./certificate.model.js";

import User from "../auth/user.model.js";
import Organization from "../organizations/organization.model.js";
import Course from "../courses/course.model.js";
import Enrollment from "../enrollments/enrollment.model.js";

import {
    getCompletion,
    completeOwnCourse
} from "../courses/completion/courseCompletion.service.js";

import { getCourse } from "../courses/course.service.js";

import { queueBusinessNotification } from "../notifications/delivery/notificationDelivery.service.js";

import { recordAuditEvent } from "../auditLogs/auditLog.service.js";

import AppError from "../../core/errors/AppError.js";

/**
 * Issue a course-completion certificate.
 *
 * Only organization administrators and trainees can initiate certificate
 * issuance.
 *
 * Trainees can issue certificates only for themselves. Organization
 * administrators can initiate issuance for an eligible trainee.
 *
 * Issuance workflow:
 * 1. Validate the caller's role and trainee identity.
 * 2. Verify that the requested course is accessible.
 * 3. Evaluate the trainee's completion and certification eligibility.
 * 4. Complete the trainee's course workflow.
 * 5. Start a transaction and check whether a certificate already exists.
 * 6. Retrieve the recipient, organization, course, and completed enrollment.
 * 7. Create a certificate with an immutable issuance snapshot.
 * 8. Queue the issuance notification.
 * 9. Record the issuance audit event.
 *
 * A duplicate-key error is handled by retrieving the certificate that
 * another concurrent request may already have created.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {string} context.orgId - Active organization identifier.
 * @param {string} context.userId - Authenticated user identifier.
 * @param {string} context.role - Organization membership role.
 * @param {Object} options - Certificate issuance options.
 * @param {string} options.courseId - Course identifier.
 * @param {string} options.traineeId - Target trainee identifier.
 * @param {Object} [deliveryOptions] - Internal notification delivery options.
 * @param {boolean} [deliveryOptions.sendEmail=true] - Whether to queue email delivery.
 * @returns {Promise<Object>} Issued or previously existing certificate.
 * @throws {AppError} When the caller is unauthorized, the trainee is
 * invalid, or completion requirements have not been satisfied.
 */
export async function issueCertificate(
    context,
    { courseId, traineeId },
    { sendEmail = true } = {}
) {
    /*
     * Certificate issuance is restricted to organization administrators
     * and trainees.
     */
    if (!["admin", "trainee"].includes(context.role)) {
        throw new AppError(
            "Certificate issuance is restricted.",
            403,
            "FORBIDDEN"
        );
    }

    /*
     * Trainees cannot issue certificates on behalf of another user.
     * Their authenticated identity is always the certificate recipient.
     */
    if (context.role === "trainee") {
        traineeId = context.userId;
    }

    if (!mongoose.isValidObjectId(traineeId)) {
        throw new AppError(
            "A valid trainee is required.",
            422,
            "VALIDATION_ERROR"
        );
    }

    /*
     * Verify access to the requested course before evaluating completion.
     */
    await getCourse({
        ...context,
        courseId
    });

    /*
     * Construct a learner-specific context for completion checks.
     *
     * The learner identity is used even when an organization administrator
     * initiates issuance on the trainee's behalf.
     */
    const learnerContext = {
        orgId: context.orgId,
        courseId,
        userId: traineeId,
        role: "trainee"
    };

    const completion = await getCompletion(learnerContext);

    if (!completion.eligible || !completion.certificationEnabled) {
        throw new AppError(
            "Certificate requirements have not been met.",
            409,
            "CERTIFICATE_INELIGIBLE"
        );
    }

    /*
     * Complete the learner's course workflow before creating the
     * certificate. The certificate transaction below independently
     * verifies that a completed enrollment exists.
     */
    await completeOwnCourse(learnerContext, context);

    const session = await mongoose.startSession();

    let certificate;

    try {
        await session.withTransaction(async () => {
            /*
             * Prevent duplicate certificate issuance for the same
             * organization, course, and trainee.
             */
            certificate = await Certificate.findOne({
                org: context.orgId,
                course: courseId,
                trainee: traineeId
            })
                .session(session)
                .lean();

            if (certificate) {
                return;
            }

            /*
             * Retrieve the issuance snapshot data inside the transaction.
             *
             * These values are copied into the certificate so later
             * profile, course, or organization name changes do not alter
             * the historical certificate.
             */
            const user = await User.findById(traineeId)
                .select("firstName lastName")
                .session(session)
                .lean();

            const org = await Organization.findById(context.orgId)
                .select("name")
                .session(session)
                .lean();

            const course = await Course.findOne({
                _id: courseId,
                org: context.orgId
            })
                .session(session)
                .lean();

            /*
             * Verify the completed enrollment against the same
             * curriculum version used during eligibility evaluation.
             */
            const enrollment = await Enrollment.findOne({
                org: context.orgId,
                course: courseId,
                trainee: traineeId,
                status: "completed",
                curriculumVersion: completion.curriculumVersion
            })
                .session(session)
                .lean();

            if (!user || !org || !course || !enrollment) {
                throw new AppError(
                    "Certificate eligibility changed. Reload and try again.",
                    409,
                    "CERTIFICATE_INELIGIBLE"
                );
            }

            /*
             * Generate a cryptographically random public verification
             * reference.
             *
             * The reference is also used to derive the human-readable
             * certificate number.
             */
            const reference = randomBytes(20).toString("hex");

            /*
             * Create the certificate with an immutable issuance snapshot.
             *
             * The certificate stores both the recipient's full name and
             * public display name, along with the course and organization
             * names captured at issuance.
             */
            [certificate] = await Certificate.create(
                [
                    {
                        org: context.orgId,
                        course: courseId,
                        trainee: traineeId,
                        curriculumVersion: completion.curriculumVersion,

                        number: `ASC-${new Date().getUTCFullYear()}-${reference
                            .slice(0, 12)
                            .toUpperCase()}`,

                        verificationRef: reference,

                        recipientName: `${user.firstName} ${user.lastName}`,

                        recipientPublicName: `${user.firstName} ${user.lastName[0]}.`,

                        courseTitle: course.title,
                        organizationName: org.name,
                        issuedBy: context.userId
                    }
                ],
                {
                    session
                }
            );

            /*
             * Queue the issuance notification inside the same transaction.
             *
             * If notification persistence or audit recording fails,
             * the certificate creation should roll back as well.
             */
            await queueBusinessNotification(
                {
                    eventKey: `certificate:${certificate._id}:issued`,
                    recipient: traineeId,
                    org: context.orgId,
                    category: "learning",
                    title: certificate.courseTitle
                        ? `Certificate ready: ${certificate.courseTitle}`.slice(
                              0,
                              190
                          )
                        : "Your certificate is ready",
                    message: [
                        "Congratulations! Your certificate has been issued and is now ready to download and share.",
                        ...(certificate.courseTitle
                            ? [`Course: ${certificate.courseTitle}`]
                            : []),
                        ...(certificate.number || certificate.verificationRef
                            ? [
                                  `Reference: ${certificate.number || certificate.verificationRef}`
                              ]
                            : []),
                        `Status: Issued`
                    ]
                        .join("\n")
                        .slice(0, 980),
                    path: "/workspace/certificates",
                    sendEmail
                },
                {
                    session
                }
            );

            /*
             * Record the certificate issuance in the organization audit log.
             */
            await recordAuditEvent({
                scope: "organization",
                organizationId: context.orgId,

                actor: {
                    id: context.userId,
                    type: "user",
                    role: context.role
                },

                action: "certificate.issued",
                category: "certification",
                description:
                    "Course certificate issued after eligibility verification.",

                resource: {
                    type: "certificate",
                    id: String(certificate._id)
                },

                status: "success",
                severity: "info",
                session
            });

            /*
             * Convert the Mongoose document into a plain object before
             * returning it outside the transaction callback.
             */
            certificate = certificate.toObject();
        });
    } catch (error) {
        /*
         * Concurrent requests may race to create the same certificate.
         *
         * If a unique constraint rejects this transaction, retrieve the
         * certificate created by the competing request.
         *
         * Other duplicate-key errors, such as an unexpected collision
         * involving the certificate number or verification reference,
         * are not silently treated as successful issuance.
         */
        if (error.code !== 11000) {
            throw error;
        }

        certificate = await Certificate.findOne({
            org: context.orgId,
            course: courseId,
            trainee: traineeId
        }).lean();

        if (!certificate) {
            throw error;
        }
    } finally {
        await session.endSession();
    }

    return certificate;
}

/**
 * Retrieve certificates visible to the current organization role.
 *
 * Role-based listing:
 * - Trainee: Can retrieve only their own certificates.
 * - Trainer: Must select one of their accessible courses.
 * - Admin: Can retrieve certificates belonging to the organization.
 *
 * Optional filters restrict results by course and certificate status.
 *
 * Results are ordered by issuance date, with the certificate identifier
 * providing a deterministic secondary sort.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {Object} [options={}] - Certificate listing options.
 * @param {number} [options.page=1] - Requested page number.
 * @param {number} [options.limit=20] - Maximum records per page.
 * @param {string} [options.courseId] - Optional course filter.
 * @param {string} [options.status] - Optional certificate status filter.
 * @returns {Promise<Object>} Certificate records and pagination metadata.
 * @throws {AppError} When the caller lacks access or a trainer does not
 * provide a course identifier.
 */
export async function listCertificates(
    context,
    { page = 1, limit = 20, courseId, status } = {}
) {
    /*
     * Organization scoping is applied to every certificate listing.
     */
    const filter = {
        org: context.orgId,
        ...(status && { status })
    };

    if (context.role === "trainee") {
        /*
         * Trainees can only retrieve their own certificates.
         */
        filter.trainee = context.userId;
    } else if (context.role === "trainer") {
        /*
         * Trainers must select a course.
         * getCourse enforces access to that course using the supplied
         * organization context.
         */
        if (!courseId) {
            throw new AppError(
                "Select one of your courses.",
                422,
                "COURSE_REQUIRED"
            );
        }

        await getCourse({
            ...context,
            courseId
        });
    } else if (context.role !== "admin") {
        throw new AppError("Not authorized.", 403, "FORBIDDEN");
    }

    if (courseId) {
        filter.course = courseId;
    }

    /*
     * Retrieve the requested page and total count concurrently.
     *
     * lean() avoids unnecessary Mongoose document hydration for
     * read-only certificate listing operations.
     */
    const [items, total] = await Promise.all([
        Certificate.find(filter)
            .sort({
                issuedAt: -1,
                _id: 1
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        Certificate.countDocuments(filter)
    ]);

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Revoke an issued certificate.
 *
 * Only organization administrators can revoke certificates.
 *
 * Revocation workflow:
 * 1. Verify the caller's organization administrator role.
 * 2. Find and update an issued certificate within the active organization.
 * 3. Record revocation metadata.
 * 4. Record the revocation audit event.
 * 5. Queue a notification for the certificate recipient.
 *
 * The transaction ensures that the certificate status change,
 * audit event, and notification persistence succeed or fail together.
 *
 * Only certificates currently in the issued state can be revoked.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {string} id - Certificate identifier.
 * @param {string} reason - Explanation for revocation.
 * @returns {Promise<Object>} Updated revoked certificate.
 * @throws {AppError} When the caller is not an administrator or the
 * issued certificate cannot be found.
 */
export async function revokeCertificate(context, id, reason) {
    if (context.role !== "admin") {
        throw new AppError(
            "Organization administrator required.",
            403,
            "FORBIDDEN"
        );
    }

    const session = await mongoose.startSession();

    let certificate;

    try {
        await session.withTransaction(async () => {
            /*
             * Update only an issued certificate belonging to the
             * active organization.
             *
             * The status condition prevents repeated revocation.
             */
            certificate = await Certificate.findOneAndUpdate(
                {
                    _id: id,
                    org: context.orgId,
                    status: "issued"
                },
                {
                    $set: {
                        status: "revoked",
                        revokedAt: new Date(),
                        revokedBy: context.userId,
                        revocationReason: reason
                    }
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                    session
                }
            ).lean();

            if (!certificate) {
                throw new AppError(
                    "Issued certificate not found.",
                    404,
                    "NOT_FOUND"
                );
            }

            /*
             * Record the revocation audit event.
             *
             * The reason is included in audit metadata for traceability.
             */
            await recordAuditEvent({
                scope: "organization",
                organizationId: context.orgId,

                actor: {
                    id: context.userId,
                    type: "user",
                    role: context.role
                },

                action: "certificate.revoked",
                category: "certification",
                description: "Certificate revoked.",

                resource: {
                    type: "certificate",
                    id
                },

                status: "success",
                severity: "warning",

                metadata: {
                    reason
                },

                session
            });

            /*
             * Notify the original certificate recipient.
             */
            await queueBusinessNotification(
                {
                    eventKey: `certificate:${id}:revoked`,
                    recipient: certificate.trainee,
                    org: context.orgId,
                    category: "learning",
                    title: certificate.courseTitle
                        ? `Certificate revoked: ${certificate.courseTitle}`.slice(
                              0,
                              190
                          )
                        : "Certificate status updated",
                    message: [
                        "An issued certificate associated with your account has been revoked. Open Certificates for full details or contact your organisation administrator.",
                        ...(certificate.courseTitle
                            ? [`Course: ${certificate.courseTitle}`]
                            : []),
                        ...(certificate.number || certificate.verificationRef
                            ? [
                                  `Reference: ${certificate.number || certificate.verificationRef}`
                              ]
                            : []),
                        ...(reason ? [`Reason: ${reason}`] : []),
                        `Status: Revoked`
                    ]
                        .join("\n")
                        .slice(0, 980),
                    path: "/workspace/certificates",
                    sendEmail: true
                },
                {
                    session
                }
            );
        });
    } finally {
        await session.endSession();
    }

    return certificate;
}

/**
 * Verify a certificate using its public verification reference.
 *
 * This function intentionally does not require an authenticated
 * organization context. A verification reference acts as the lookup
 * identifier for the public verification workflow.
 *
 * Only public verification fields are selected:
 * - Certificate number.
 * - Recipient public name.
 * - Course title.
 * - Organization name.
 * - Issuance date.
 * - Current certificate status.
 * - Revocation date.
 *
 * Internal identifiers, recipient account information, and organization
 * ownership identifiers are not returned.
 *
 * @param {string} reference - Public certificate verification reference.
 * @returns {Promise<Object>} Public certificate verification information.
 * @throws {AppError} When no certificate matches the supplied reference.
 */
export async function verifyCertificate(reference) {
    /*
     * Restrict the response to information needed for public verification.
     */
    const item = await Certificate.findOne({
        verificationRef: reference
    })
        .select(
            "number recipientPublicName courseTitle organizationName issuedAt status revokedAt -_id"
        )
        .lean();

    if (!item) {
        throw new AppError("Certificate not found.", 404, "NOT_FOUND");
    }

    return item;
}
