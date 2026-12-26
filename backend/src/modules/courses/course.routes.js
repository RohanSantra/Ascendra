/**
 * @file course.routes.js
 * @module courses/course.routes.js
 * @description Composes routes and access middleware for course authoring, publication and lifecycle transitions.
 */

import { Router } from "express";

import validateRequest from "../../middleware/validate.middleware.js";

import { authenticate } from "../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../auth/authorization.middleware.js";

import {
    createCourseSchema,
    updateCourseSchema,
    courseIdParamsSchema,
    listCoursesQuerySchema,
    updateCourseStatusSchema
} from "./course.validation.js";

import {
    getCoursePreviewHandler,
    createCourseHandler,
    getCourseHandler,
    getCourseListHandler,
    updateCourseHandler,
    transitionCourseStatusHandler
} from "./course.controller.js";

import {
    courseAdmissionCourseParamsSchema,
    createCourseInvitationSchema,
    decideCourseEnrollmentRequestSchema,
    respondToCourseInvitationSchema,
    revokeCourseInvitationSchema
} from "../enrollments/courseAdmission.validation.js";
import {
    createCourseEnrollmentRequestController,
    getMyCourseEnrollmentRequestsController,
    getCourseEnrollmentRequestsController,
    decideCourseEnrollmentRequestController,
    createCourseInvitationController,
    getMyCourseInvitationsController,
    getCourseInvitationsController,
    respondToCourseInvitationController,
    revokeCourseInvitationController
} from "../enrollments/courseAdmission.controller.js";

const router = Router();

router.get(
    "/enrollment-requests/me",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainee"),
    getMyCourseEnrollmentRequestsController
);
router.get(
    "/enrollment-invitations/me",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainee"),
    getMyCourseInvitationsController
);
router.get(
    "/:id/enrollment-requests",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(courseAdmissionCourseParamsSchema, { params: true }),
    getCourseEnrollmentRequestsController
);
router.post(
    "/:id/enrollment-requests",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainee"),
    validateRequest(courseAdmissionCourseParamsSchema, { params: true }),
    createCourseEnrollmentRequestController
);
router.patch(
    "/enrollment-requests/:requestId/decision",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(decideCourseEnrollmentRequestSchema, {
        params: true,
        body: true
    }),
    decideCourseEnrollmentRequestController
);
router.get(
    "/:id/enrollment-invitations",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(courseAdmissionCourseParamsSchema, { params: true }),
    getCourseInvitationsController
);
router.post(
    "/:id/enrollment-invitations",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(createCourseInvitationSchema, {
        params: true,
        body: true
    }),
    createCourseInvitationController
);
router.patch(
    "/enrollment-invitations/:invitationId/respond",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainee"),
    validateRequest(respondToCourseInvitationSchema, {
        params: true,
        body: true
    }),
    respondToCourseInvitationController
);
router.patch(
    "/enrollment-invitations/:invitationId/revoke",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin", "trainer"),
    validateRequest(revokeCourseInvitationSchema, {
        params: true,
        body: true
    }),
    revokeCourseInvitationController
);
/**
 * @route GET /:id/preview
 * @description Retrieves the course preview available to an eligible learner.
 * @access Trainee
 */
router.get(
    "/:id/preview",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainee"),
    validateRequest(courseIdParamsSchema, { params: true }),
    getCoursePreviewHandler
);

/**
 * @route POST /courses
 * @description Creates a course from a trainer assignment.
 * @access Trainer, Organisation Admin (on behalf of the assigned trainer)
 */
router.post(
    "/",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainer", "admin"),
    validateRequest(createCourseSchema, { body: true }),
    createCourseHandler
);

/**
 * @route GET /courses
 * @description Retrieves courses for the active organisation.
 * @access Trainer, Organisation Admin
 */
router.get(
    "/",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainer", "admin", "trainee"),
    validateRequest(listCoursesQuerySchema, { query: true }),
    getCourseListHandler
);

/**
 * @route GET /courses/:id
 * @description Retrieves a course by ID.
 * @access Trainer, Organisation Admin
 */
router.get(
    "/:id",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainer", "admin", "trainee"),
    validateRequest(courseIdParamsSchema, { params: true }),
    getCourseHandler
);

/**
 * @route PATCH /courses/:id
 * @description Updates a draft course.
 * @access Trainer, Organisation Admin
 */
router.patch(
    "/:id",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainer", "admin"),
    validateRequest(updateCourseSchema, {
        body: true,
        params: true
    }),
    updateCourseHandler
);

/**
 * @route PATCH /courses/:id/status
 * @description Changes the lifecycle status of a course.
 * @access Trainer, Organisation Admin
 */
router.patch(
    "/:id/status",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("trainer", "admin"),
    validateRequest(
        courseIdParamsSchema.extend({
            body: updateCourseStatusSchema.shape.body
        }),
        { body: true, params: true }
    ),
    transitionCourseStatusHandler
);

/**
 * Provides router for this module.
 */
export default router;
