/**
 * @file organizationDashboard.reporting.routes.js
 * @module dashboards/organizationAdmin/organizationDashboard.reporting.routes.js
 * @description Composes routes and access middleware for organization report filters and composition.
 */

import { Router } from "express";

import { authenticate } from "../../auth/auth.middleware.js";

import {
    loadOrganizationMembership,
    authorizeRoles
} from "../../auth/authorization.middleware.js";

import validateRequest from "../../../middleware/validate.middleware.js";

import { getOrganizationFeedbackReportController } from "./feedback/organizationDashboard.feedback.controller.js";

import { organizationFeedbackReportQuerySchema } from "./feedback/organizationDashboard.feedback.validation.js";

import { getOrganizationAnnouncementReportController } from "./announcements/organizationDashboard.announcement.controller.js";

import { organizationAnnouncementReportQuerySchema } from "./announcements/organizationDashboard.announcement.validation.js";

const router = Router();

/**
 * @route GET /organization-admin/reports/announcements
 * @description Retrieves announcement lifecycle, audience and publication trends.
 * @access Organisation Admin
 */
router.get(
    "/reports/announcements",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin"),
    validateRequest(organizationAnnouncementReportQuerySchema, {
        query: true
    }),
    getOrganizationAnnouncementReportController
);

/**
 * @route GET /organization-admin/reports/feedback
 * @description Retrieves feedback trends and summaries.
 * @access Organisation Admin
 */
router.get(
    "/reports/feedback",
    authenticate,
    loadOrganizationMembership,
    authorizeRoles("admin"),
    validateRequest(organizationFeedbackReportQuerySchema, {
        query: true
    }),
    getOrganizationFeedbackReportController
);

/**
 * Provides router for this module.
 */
export default router;
