/**
 * @file courseAdmission.controller.js
 * @module enrollments/courseAdmission.controller.js
 * @description Maps course admission HTTP requests to transactional services.
 */

import asyncHandler from "../../core/utils/asyncHandler.js";
import ApiResponse from "../../core/responses/ApiResponse.js";
import {
    createCourseEnrollmentRequest,
    getMyCourseEnrollmentRequests,
    getCourseEnrollmentRequests,
    decideCourseEnrollmentRequest,
    createCourseInvitation,
    getMyCourseInvitations,
    getCourseInvitations,
    respondToCourseInvitation,
    revokeCourseInvitation
} from "./courseAdmission.service.js";

const buildContext = (req) => ({
    orgId: req.user.orgId,
    userId: req.user.userId,
    role: req.user.role
});

/** Returns the authenticated learner's recent request history. */
export const getMyCourseEnrollmentRequestsController = asyncHandler(
    async (req, res) => {
        const result = await getMyCourseEnrollmentRequests(buildContext(req));
        return ApiResponse.ok(res, "Enrollment requests retrieved.", result);
    }
);

/** Submits an enrollment request for the selected course. */
export const createCourseEnrollmentRequestController = asyncHandler(
    async (req, res) => {
        const result = await createCourseEnrollmentRequest(
            buildContext(req),
            req.validated.params.id
        );
        return ApiResponse.created(
            res,
            "Enrollment request submitted.",
            result
        );
    }
);

/** Returns pending learner requests for a managed course. */
export const getCourseEnrollmentRequestsController = asyncHandler(
    async (req, res) => {
        const result = await getCourseEnrollmentRequests(
            buildContext(req),
            req.validated.params.id
        );
        return ApiResponse.ok(res, "Enrollment requests retrieved.", result);
    }
);

/** Records an authorized manager's request decision. */
export const decideCourseEnrollmentRequestController = asyncHandler(
    async (req, res) => {
        const result = await decideCourseEnrollmentRequest(
            buildContext(req),
            req.validated.params.requestId,
            req.validated.body
        );
        return ApiResponse.ok(
            res,
            "Enrollment request decision recorded.",
            result
        );
    }
);

/** Returns the authenticated learner's invitation history. */
export const getMyCourseInvitationsController = asyncHandler(
    async (req, res) => {
        const result = await getMyCourseInvitations(buildContext(req));
        return ApiResponse.ok(res, "Course invitations retrieved.", result);
    }
);

/** Sends a course invitation to an approved organization trainee. */
export const createCourseInvitationController = asyncHandler(
    async (req, res) => {
        const result = await createCourseInvitation(
            buildContext(req),
            req.validated.params.id,
            req.validated.body.traineeId
        );
        return ApiResponse.created(res, "Course invitation sent.", result);
    }
);

/** Returns pending invitations for a managed course. */
export const getCourseInvitationsController = asyncHandler(async (req, res) => {
    const result = await getCourseInvitations(
        buildContext(req),
        req.validated.params.id
    );
    return ApiResponse.ok(res, "Course invitations retrieved.", result);
});

/** Records the learner's acceptance or decline of an invitation. */
export const respondToCourseInvitationController = asyncHandler(
    async (req, res) => {
        const result = await respondToCourseInvitation(
            buildContext(req),
            req.validated.params.invitationId,
            req.validated.body.response
        );
        return ApiResponse.ok(
            res,
            "Course invitation response recorded.",
            result
        );
    }
);

/** Revokes a pending invitation through an authorized manager action. */
export const revokeCourseInvitationController = asyncHandler(
    async (req, res) => {
        const result = await revokeCourseInvitation(
            buildContext(req),
            req.validated.params.invitationId,
            req.validated.body.reason
        );
        return ApiResponse.ok(res, "Course invitation revoked.", result);
    }
);
