import platformOperationsAnalyticsRoutes from "../modules/dashboards/platformAdmin/operations/platformOperationsAnalytics.routes.js";
import express from "express";

/**
 * Core application routes.
 */
import healthRoutes from "../modules/health/health.routes.js";
import authRoutes from "../modules/auth/auth.routes.js";

/**
 * Organization management.
 */
import organizationRoutes from "../modules/organizations/organization.routes.js";
import organizationMembershipRoutes from "../modules/organizationMemberships/organizationMembership.routes.js";
import organizationInvitationRoutes from "../modules/organizationInvitations/organizationInvitation.routes.js";

/**
 * Trainer profile and approval management.
 */
import trainerProfileRoutes from "../modules/trainerProfiles/trainerProfile.routes.js";
import trainerApprovalRoutes from "../modules/trainerProfiles/approval/trainerApproval.routes.js";

/**
 * Competency management.
 */
import competencyRoutes from "../modules/competencies/competency.routes.js";
import skillRoutes from "../modules/skills/skill.routes.js";

/**
 * Competency evidence and verification.
 */
import competencyEvidenceRoutes from "../modules/competencyEvidence/submissions/competencyEvidence.routes.js";
import evidenceVerificationRoutes from "../modules/competencyEvidence/verification/evidenceVerification.routes.js";

/**
 * Training requirements.
 */
import trainingRequirementRoutes from "../modules/trainingRequirements/trainingRequirement.routes.js";

/**
 * Trainer matching and configuration.
 */
import matchingConfigRoutes from "../modules/matchingConfig/matchingConfig.routes.js";
import matchingRoutes from "../modules/matching/matching.routes.js";

/**
 * Trainer assignments.
 */
import trainerAssignmentRoutes from "../modules/trainerAssignments/trainerAssignment.routes.js";

/**
 * Course management.
 */
import courseRoutes from "../modules/courses/course.routes.js";
import courseCurriculumRoutes from "../modules/courses/curriculum/courseCurriculum.routes.js";
import courseEnrollmentPolicyRoutes from "../modules/courses/enrollmentPolicy/courseEnrollmentPolicy.routes.js";
import courseMaterialRoutes from "../modules/courseMaterials/courseMaterial.routes.js";
import enrollmentRoutes from "../modules/enrollments/enrollment.routes.js";
import enrollmentDeadlineRoutes from "../modules/enrollments/deadlines/enrollmentDeadline.routes.js";
import learningHomeRoutes from "../modules/enrollments/learningHome/learningHome.routes.js";

/**
 * Assessment management.
 */
import assessmentRoutes from "../modules/assessments/assessment/assessment.routes.js";
import questionBankRoutes from "../modules/assessments/questionBank/questionBank.routes.js";
import questionnaireRoutes from "../modules/assessments/questionnaire/questionnaire.routes.js";

/**
 * Learning progress tracking.
 */
import learningProgressRoutes from "../modules/learningProgress/learningProgress.routes.js";

/**
 * Dashboard and reporting.
 */
import platformDashboardRoutes from "../modules/dashboards/platformAdmin/platformDashboard.routes.js";
import organizationDashboardRoutes from "../modules/dashboards/organizationAdmin/organizationDashboard.routes.js";
import organizationDashboardReportingRoutes from "../modules/dashboards/organizationAdmin/organizationDashboard.reporting.routes.js";
import learningAnalyticsRoutes from "../modules/dashboards/learningAnalytics/learningAnalytics.routes.js";

/**
 * Platform communication and notifications.
 */
import feedbackRoutes from "../modules/feedback/feedback.routes.js";
import announcementRoutes from "../modules/announcements/announcement.routes.js";
import notificationRoutes from "../modules/notifications/notification.routes.js";
import accountNotificationRoutes from "../modules/notifications/account/accountNotification.routes.js";
import notificationOperationsRoutes from "../modules/notifications/operations/notificationOperations.routes.js";

/**
 * Audit, certification, and support management.
 */
import auditLogRoutes from "../modules/auditLogs/auditLog.routes.js";
import certificateRoutes from "../modules/certifications/certificate.routes.js";
import supportCaseRoutes from "../modules/support/supportCase.routes.js";

/**
 * Calendar management.
 */
import calendarEventRoutes from "../modules/calendar/calendarEvent.routes.js";

/**
 * User and account management.
 */
import userAdministrationRoutes from "../modules/users/administration/userAdministration.routes.js";
import professionalProfileRoutes from "../modules/users/professionalProfile/professionalProfile.routes.js";

/**
 * Application settings.
 */
import settingsRoutes from "../modules/settings/settings.routes.js";
import demoRoutes from "../modules/demo/demo.routes.js";

/**
 * Central application router.
 *
 * All feature-specific routers are registered through this instance.
 *
 * @type {import("express").Router}
 */
const router = express.Router();

/**
 * Registers application feature routes.
 *
 * Centralizes route composition so the main Express application
 * does not need direct knowledge of individual feature modules.
 *
 * The API version prefix is applied globally by app.js.
 *
 * Route-specific authorization and validation remain the responsibility
 * of their respective feature modules.
 *
 * @param {import("express").Router} router - Express router.
 * @returns {import("express").Router} Configured application router.
 */
const registerRoutes = (router) => {
    /**
     * Application health and authentication.
     */
    router.use("/health", healthRoutes);
    router.use("/auth", authRoutes);
    router.use("/demo", demoRoutes);

    /**
     * Organization management and membership lifecycle.
     */
    router.use("/memberships", organizationMembershipRoutes);
    router.use("/organizations", organizationRoutes);
    router.use("/organization-invitations", organizationInvitationRoutes);

    /**
     * Trainer profiles and eligibility approval.
     */
    router.use("/trainer-profiles", trainerProfileRoutes);
    router.use("/trainer-approvals", trainerApprovalRoutes);

    /**
     * Competency and skill management.
     */
    router.use("/competencies", competencyRoutes);
    router.use("/skills", skillRoutes);

    /**
     * Competency evidence submission and verification.
     *
     * Verification routes are registered before the general evidence
     * routes to preserve the intended route composition.
     */
    router.use("/evidence/verification", evidenceVerificationRoutes);
    router.use("/evidence", competencyEvidenceRoutes);

    /**
     * Training requirement management.
     */
    router.use("/training-requirements", trainingRequirementRoutes);

    /**
     * Trainer matching configuration and execution.
     */
    router.use("/matching-config", matchingConfigRoutes);
    router.use("/matching", matchingRoutes);

    /**
     * Trainer assignment management.
     */
    router.use("/trainer-assignments", trainerAssignmentRoutes);

    /**
     * Course management.
     *
     * Course-related routers share the /courses prefix while
     * maintaining separate feature responsibilities.
     */
    router.use("/courses", courseRoutes);
    router.use("/courses", courseEnrollmentPolicyRoutes);
    router.use("/courses", courseCurriculumRoutes);
    router.use("/courses", courseMaterialRoutes);

    /**
     * Course enrollment and learner-facing workflows.
     *
     * These routers define their own route paths and are therefore
     * mounted at the root application router.
     */
    router.use("/", enrollmentRoutes);
    router.use("/", enrollmentDeadlineRoutes);
    router.use("/", learningHomeRoutes);

    /**
     * Assessment management.
     *
     * Assessment, question bank, and questionnaire routers
     * define their own resource paths.
     */
    router.use("/", assessmentRoutes);
    router.use("/", questionBankRoutes);
    router.use("/", questionnaireRoutes);

    /**
     * Learning progress tracking.
     */
    router.use("/", learningProgressRoutes);

    /**
     * Platform administration dashboards and reporting.
     */
    router.use("/platform-admin", platformDashboardRoutes);

    /**
     * Organization administration dashboards and reporting.
     */
    router.use("/organization-admin", organizationDashboardRoutes);
    router.use("/organization-admin", organizationDashboardReportingRoutes);

    /**
     * Feedback and announcements.
     */
    router.use("/", feedbackRoutes);
    router.use("/", announcementRoutes);

    /**
     * Audit log access.
     */
    router.use("/audit-logs", auditLogRoutes);

    /**
     * Notification delivery and account notification management.
     */
    router.use("/", notificationRoutes);
    router.use("/account", accountNotificationRoutes);
    router.use("/notification-operations", notificationOperationsRoutes);

    /**
     * Certificate management and verification.
     */
    router.use("/certificates", certificateRoutes);

    /**
     * Support case management.
     */
    router.use("/support", supportCaseRoutes);

    /**
     * Calendar event management.
     */
    router.use("/calendar/events", calendarEventRoutes);

    /**
     * Platform user administration.
     */
    router.use("/platform-admin/users", userAdministrationRoutes);

    /**
     * Authenticated user's professional profile management.
     */
    router.use("/users/me/professional-profile", professionalProfileRoutes);

    /**
     * Application and organization settings.
     */
    router.use("/settings", settingsRoutes);

    /**
     * Learning analytics and reporting.
     */
    router.use("/", learningAnalyticsRoutes);

    router.use("/", platformOperationsAnalyticsRoutes);

    return router;
};

/**
 * Registers all application feature routes.
 */
registerRoutes(router);

export default router;
