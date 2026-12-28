import { WorkspaceNavigationProvider } from "@/features/navigation/components/WorkspaceNavigationProvider.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useAuthStore } from "@/stores/auth.store.js";
import {
  getAccountJourney,
  validJourneyPath,
  applyUrl
} from "@/features/onboarding/utils/workspaceJourney.js";
import { JourneyRouteRedirect } from "@/features/onboarding/components/JourneyRouteRedirect.jsx";
import { CurriculumHubPage } from "@/features/courses/pages/CurriculumHubPage.jsx";
import { AuditLogDetailPage } from "@/features/auditLogs/pages/AuditLogDetailPage.jsx";
import { lazy, Suspense } from "react";
import { SessionLoading } from "@/app/guards/SessionLoading.jsx";
import { RouteErrorPage } from "@/app/guards/RouteErrorPage.jsx";
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  useSearchParams
} from "react-router";

import { GuestOnlyRoute } from "@/app/guards/GuestOnlyRoute.jsx";
import { ProtectedRoute } from "@/app/guards/ProtectedRoute.jsx";
import { RoleGuard } from "@/app/guards/RoleGuard.jsx";

import { PublicLayout } from "@/app/layouts/PublicLayout.jsx";
import { WorkspaceLayout } from "@/app/layouts/WorkspaceLayout.jsx";
import { WorkspaceTransitionLoader } from "@/components/shared/WorkspaceTransitionLoader.jsx";

import { NotFoundPage } from "@/app/pages/NotFoundPage.jsx";

const VideoViewerPage = lazy(async () => ({
  default: (await import("@/features/users/pages/VideoViewerPage.jsx"))
    .VideoViewerPage
}));
const DocumentViewerPage = lazy(async () => ({
  default: (await import("@/features/users/pages/DocumentViewerPage.jsx"))
    .DocumentViewerPage
}));
const ApplyPage = lazy(async () => ({
  default: (await import("@/features/onboarding/pages/ApplyPage.jsx")).ApplyPage
}));
const MyJourneyPage = lazy(async () => ({
  default: (await import("@/features/onboarding/pages/MyJourneyPage.jsx"))
    .MyJourneyPage
}));
const AccountDashboardPage = lazy(async () => ({
  default: (
    await import("@/features/onboarding/pages/AccountDashboardPage.jsx")
  ).AccountDashboardPage
}));
const ChangePasswordPage = lazy(async () => ({
  default: (await import("@/features/auth/pages/ChangePasswordPage.jsx"))
    .ChangePasswordPage
}));
const ForgotPasswordPage = lazy(async () => ({
  default: (await import("@/features/auth/pages/ForgotPasswordPage.jsx"))
    .ForgotPasswordPage
}));
const RegisterPage = lazy(async () => ({
  default: (await import("@/features/auth/pages/RegisterPage.jsx")).RegisterPage
}));
const ResetPasswordPage = lazy(async () => ({
  default: (await import("@/features/auth/pages/ResetPasswordPage.jsx"))
    .ResetPasswordPage
}));
const SignInPage = lazy(async () => ({
  default: (await import("@/features/auth/pages/SignInPage.jsx")).SignInPage
}));

const DashboardPage = lazy(async () => ({
  default: (await import("@/features/dashboards/index.js")).DashboardPage
}));
const PlatformDashboardPage = lazy(async () => ({
  default: (await import("@/features/dashboards/index.js"))
    .PlatformDashboardPage
}));
const CourseManagementDashboardPage = lazy(async () => ({
  default: (await import("@/features/dashboards/index.js"))
    .CourseManagementDashboardPage
}));

const MembershipRequestsPage = lazy(async () => ({
  default: (
    await import("@/features/memberships/pages/MembershipRequestsPage.jsx")
  ).MembershipRequestsPage
}));
const ApplicantReviewPage = lazy(async () => ({
  default: (
    await import("@/features/memberships/pages/ApplicantReviewPage.jsx")
  ).ApplicantReviewPage
}));
const OrganizationMembersPage = lazy(async () => ({
  default: (
    await import("@/features/memberships/pages/OrganizationMembersPage.jsx")
  ).OrganizationMembersPage
}));
const OrganizationMemberDetailPage = lazy(async () => ({
  default: (
    await import("@/features/memberships/pages/OrganizationMemberDetailPage.jsx")
  ).OrganizationMemberDetailPage
}));

const AcceptInvitationPage = lazy(async () => ({
  default: (
    await import("@/features/invitations/pages/AcceptInvitationPage.jsx")
  ).AcceptInvitationPage
}));
const InvitationsPage = lazy(async () => ({
  default: (await import("@/features/invitations/pages/InvitationsPage.jsx"))
    .InvitationsPage
}));

const OrganizationApplicationsPage = lazy(async () => ({
  default: (
    await import("@/features/organizations/pages/OrganizationApplicationsPage.jsx")
  ).OrganizationApplicationsPage
}));

const OrganizationProfilePage = lazy(async () => ({
  default: (
    await import("@/features/organizations/pages/OrganizationProfilePage.jsx")
  ).OrganizationProfilePage
}));

const TrainerProfilePage = lazy(async () => ({
  default: (
    await import("@/features/trainerProfiles/pages/TrainerProfilePage.jsx")
  ).TrainerProfilePage
}));
const TrainerApprovalsPage = lazy(async () => ({
  default: (
    await import("@/features/trainerApprovals/pages/TrainerApprovalsPage.jsx")
  ).TrainerApprovalsPage
}));

const CompetenciesPage = lazy(async () => ({
  default: (await import("@/features/competencies/pages/CompetenciesPage.jsx"))
    .CompetenciesPage
}));
const SkillsPage = lazy(async () => ({
  default: (await import("@/features/skills/pages/SkillsPage.jsx")).SkillsPage
}));

const MyEvidencePage = lazy(async () => ({
  default: (
    await import("@/features/competencyEvidence/pages/MyEvidencePage.jsx")
  ).MyEvidencePage
}));
const EvidenceVerificationPage = lazy(async () => ({
  default: (
    await import("@/features/competencyEvidence/pages/EvidenceVerificationPage.jsx")
  ).EvidenceVerificationPage
}));

const TrainingRequirementsPage = lazy(async () => ({
  default: (
    await import("@/features/trainingRequirements/pages/TrainingRequirementsPage.jsx")
  ).TrainingRequirementsPage
}));

const MatchingPage = lazy(async () => ({
  default: (await import("@/features/matching/pages/MatchingPage.jsx"))
    .MatchingPage
}));
const MatchingHistoryPage = lazy(async () => ({
  default: (await import("@/features/matching/pages/MatchingHistoryPage.jsx"))
    .MatchingHistoryPage
}));
const MatchingConfigurationPage = lazy(async () => ({
  default: (
    await import("@/features/matching/pages/MatchingConfigurationPage.jsx")
  ).MatchingConfigurationPage
}));

const CoursesPage = lazy(async () => ({
  default: (await import("@/features/courses/pages/CoursesPage.jsx"))
    .CoursesPage
}));
const CourseDetailsPage = lazy(async () => ({
  default: (await import("@/features/courses/pages/CourseDetailsPage.jsx"))
    .CourseDetailsPage
}));
const CourseMaterialsPage = lazy(async () => ({
  default: (
    await import("@/features/courseMaterials/pages/CourseMaterialsPage.jsx")
  ).CourseMaterialsPage
}));

const TrainerAssignmentsPage = lazy(async () => ({
  default: (await import("@/features/assignments/index.js"))
    .TrainerAssignmentsPage
}));
const EnrollmentsPage = lazy(async () => ({
  default: (await import("@/features/enrollments/index.js")).EnrollmentsPage
}));
const MyLearningPage = lazy(async () => ({
  default: (await import("@/features/enrollments/pages/MyLearningPage.jsx"))
    .MyLearningPage
}));
const LearningConsolePage = lazy(async () => ({
  default: (
    await import("@/features/enrollments/pages/LearningConsolePage.jsx")
  ).LearningConsolePage
}));
const CoursePreviewPage = lazy(async () => ({
  default: (await import("@/features/courses/pages/CoursePreviewPage.jsx"))
    .CoursePreviewPage
}));

const AssessmentAttemptsPage = lazy(async () => ({
  default: (await import("@/features/assessmentAttempts/index.js"))
    .AssessmentAttemptsPage
}));
const AssessmentAttemptPage = lazy(async () => ({
  default: (
    await import("@/features/assessmentAttempts/pages/AssessmentAttemptPage.jsx")
  ).AssessmentAttemptPage
}));

const LearningProgressPage = lazy(async () => ({
  default: (await import("@/features/learningProgress/index.js"))
    .LearningProgressPage
}));
const FeedbackPage = lazy(async () => ({
  default: (await import("@/features/feedback/index.js")).FeedbackPage
}));
const AnnouncementsPage = lazy(async () => ({
  default: (await import("@/features/announcements/index.js")).AnnouncementsPage
}));
const ReportsPage = lazy(async () => ({
  default: (await import("@/features/reports/index.js")).ReportsPage
}));
const AssessmentsPage = lazy(async () => ({
  default: (await import("@/features/assessments/index.js")).AssessmentsPage
}));
const NotificationsPage = lazy(async () => ({
  default: (await import("@/features/notifications/index.js")).NotificationsPage
}));

const UserProfilePage = lazy(async () => ({
  default: (await import("@/features/users/index.js")).UserProfilePage
}));
const AccountSettingsPage = lazy(async () => ({
  default: (await import("@/features/users/pages/AccountSettingsPage.jsx"))
    .AccountSettingsPage
}));

const LandingPage = lazy(async () => ({
  default: (await import("@/features/landing/index.js")).LandingPage
}));
const DemoExplorerPage = lazy(async () => ({
  default: (await import("@/features/demo/pages/DemoExplorerPage.jsx"))
    .DemoExplorerPage
}));
const DemoAdminWorkspacePage = lazy(async () => ({
  default: (await import("@/features/demo/pages/DemoAdminWorkspacePage.jsx"))
    .DemoAdminWorkspacePage
}));
const GetStartedPage = lazy(async () => ({
  default: (await import("@/features/onboarding/index.js")).GetStartedPage
}));

const AuditLogsPage = lazy(async () => ({
  default: (await import("@/features/auditLogs/index.js")).AuditLogsPage
}));
const PlatformAuditPage = lazy(async () => ({
  default: (await import("@/features/platform/PlatformAuditPage.jsx"))
    .PlatformAuditPage
}));
const PlatformOrganizationsPage = lazy(async () => ({
  default: (await import("@/features/platform/PlatformOrganizationsPage.jsx"))
    .PlatformOrganizationsPage
}));
import { LearningRouteRedirect } from "./LearningRouteRedirect.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
const CourseStudyPage = lazy(async () => ({
  default: (await import("@/features/enrollments/pages/CourseStudyPage.jsx"))
    .CourseStudyPage
}));
const CurriculumBuilderPage = lazy(async () => ({
  default: (await import("@/features/courses/pages/CurriculumBuilderPage.jsx"))
    .CurriculumBuilderPage
}));
const CourseDiscoveryPage = lazy(async () => ({
  default: (await import("@/features/courses/pages/CourseDiscoveryPage.jsx"))
    .CourseDiscoveryPage
}));
const CertificatesPage = lazy(async () => ({
  default: (await import("@/features/certifications/CertificatesPage.jsx"))
    .CertificatesPage
}));
const CertificateVerificationPage = lazy(async () => ({
  default: (await import("@/features/certifications/CertificatesPage.jsx"))
    .CertificateVerificationPage
}));
const CalendarPage = lazy(async () => ({
  default: (await import("@/features/calendar/CalendarPage.jsx")).CalendarPage
}));
const SupportPage = lazy(async () => ({
  default: (await import("@/features/support/SupportPage.jsx")).SupportPage
}));
const LearningInsightsPage = lazy(async () => ({
  default: (await import("@/features/reports/pages/LearningInsightsPage.jsx"))
    .LearningInsightsPage
}));
const NotificationOperationsPage = lazy(async () => ({
  default: (
    await import("@/features/notifications/NotificationOperationsPage.jsx")
  ).NotificationOperationsPage
}));
const PlatformUsersPage = lazy(async () => ({
  default: (await import("@/features/platform/PlatformUsersPage.jsx"))
    .PlatformUsersPage
}));
const SettingsPage = lazy(async () => ({
  default: (await import("@/features/settings/SettingsPages.jsx")).SettingsPage
}));
const NotificationPreferencesPage = lazy(async () => ({
  default: (await import("@/features/settings/SettingsPages.jsx"))
    .NotificationPreferencesPage
}));
const ProfessionalProfilePage = lazy(async () => ({
  default: (await import("@/features/users/pages/ProfessionalProfilePage.jsx"))
    .ProfessionalProfilePage
}));
const MyAssignmentsPage = lazy(async () => ({
  default: (await import("@/features/assignments/MyAssignmentsPage.jsx"))
    .MyAssignmentsPage
}));

/**
 * Organization-level role identifiers.
 *
 * These values control frontend route visibility only.
 * Backend authorization remains authoritative.
 */
const ORGANIZATION_ROLES = Object.freeze({
  ADMIN: "admin",
  TRAINER: "trainer",
  TRAINEE: "trainee"
});

const ADMIN_ONLY = Object.freeze([ORGANIZATION_ROLES.ADMIN]);

const ADMIN_AND_TRAINER = Object.freeze([
  ORGANIZATION_ROLES.ADMIN,
  ORGANIZATION_ROLES.TRAINER
]);

const ALL_ORGANIZATION_ROLES = Object.freeze([
  ORGANIZATION_ROLES.ADMIN,
  ORGANIZATION_ROLES.TRAINER,
  ORGANIZATION_ROLES.TRAINEE
]);

/** Opens the learning overview for learners and the role dashboard for staff. */
function WorkspaceHome() {
  const { role } = useCurrentOrganizationMembership();
  const query = useMyMemberships();
  const platform = useAuthStore(
    (state) => state.user?.platformRole === "platform_admin"
  );
  const platformDemo = useAuthStore(
    (state) =>
      state.user?.isDemoSession && state.user?.demoRole === "platform_admin"
  );
  const [params] = useSearchParams();
  if (platform)
    return (
      <Navigate
        replace
        to={
          platformDemo
            ? "/workspace/demo-admin"
            : "/workspace/platform-dashboard"
        }
      />
    );
  if (query.isPending) return <SessionLoading />;
  if (query.isError)
    return (
      <div className="mx-auto max-w-2xl space-y-5 py-8">
        <h1 className="text-2xl font-semibold">
          Your workspace status is unavailable
        </h1>
        <p className="text-muted-foreground text-sm leading-7">
          We could not check your organisation access. Retry the status check to
          continue to your dashboard. Your account settings and profile remain
          available.
        </p>
        <QueryState query={query} />
      </div>
    );
  const state = getAccountJourney(query.data);
  if (!state.active.length) {
    const start = validJourneyPath(params.get("start"));
    if (start && state.canApply && !state.pending.length && !query.data.length)
      return (
        <Navigate replace to={applyUrl(start, params.get("organizationId"))} />
      );
    return <AccountDashboardPage />;
  }
  if (!role) return <SessionLoading />;
  return role === "trainee" ? (
    <Navigate replace to="/workspace/learning-console" />
  ) : (
    <DashboardPage />
  );
}

/**
 * Application route configuration.
 *
 * Authentication and organization membership are enforced by route guards.
 * Platform administration is deliberately separate from organization
 * administration. The backend remains the authoritative security boundary.
 *
 * The public onboarding route is independent of the guest-only and protected
 * route groups because visitors may register or sign in during onboarding.
 *
 * @returns {JSX.Element}
 */
export function AppRouter() {
  return <RouterProvider router={router} />;
}
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      errorElement={<RouteErrorPage />}
      element={
        <Suspense fallback={<WorkspaceTransitionLoader label="Loading page" />}>
          <WorkspaceNavigationProvider>
            <Outlet />
          </WorkspaceNavigationProvider>
        </Suspense>
      }
    >
      {/* Public onboarding entry point */}
      <Route path="get-started" element={<GetStartedPage />} />

      {/* Public pages */}
      <Route element={<PublicLayout />}>
        <Route
          path="verify-certificate/:reference"
          element={<CertificateVerificationPage />}
        />
        <Route path="demo" element={<DemoExplorerPage />} />
        <Route element={<GuestOnlyRoute />}>
          <Route index element={<LandingPage />} />

          <Route path="sign-in" element={<SignInPage />} />

          <Route path="register" element={<RegisterPage />} />
        </Route>

        <Route path="forgot-password" element={<ForgotPasswordPage />} />

        <Route path="reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Invitation acceptance requires authentication */}
      <Route element={<ProtectedRoute />}>
        <Route element={<PublicLayout />}>
          <Route path="accept-invitation" element={<AcceptInvitationPage />} />
        </Route>
      </Route>

      {/* Authenticated workspace */}
      <Route element={<ProtectedRoute />}>
        <Route
          element={<RoleGuard allowedRoles={[ORGANIZATION_ROLES.TRAINEE]} />}
        >
          <Route path="learn">
            <Route
              index
              element={
                <LearningRouteRedirect to="/workspace/learning-console" />
              }
            />
            <Route
              path="my-courses"
              element={<LearningRouteRedirect to="/workspace/my-learning" />}
            />
            <Route
              path="discover"
              element={
                <LearningRouteRedirect to="/workspace/course-catalogue" />
              }
            />
            <Route
              path="discover/:courseId"
              element={
                <LearningRouteRedirect to="/workspace/course-catalogue/:courseId" />
              }
            />
            <Route
              path="courses/:courseId"
              element={
                <LearningRouteRedirect to="/workspace/study/:courseId" />
              }
            />
            <Route
              path="assessments"
              element={<LearningRouteRedirect to="/workspace/assessments" />}
            />
            <Route
              path="assessments/:assessmentId/take"
              element={
                <LearningRouteRedirect to="/workspace/assessments/:assessmentId/take" />
              }
            />
            <Route
              path="calendar"
              element={<LearningRouteRedirect to="/workspace/calendar" />}
            />
            <Route
              path="achievements"
              element={<LearningRouteRedirect to="/workspace/certificates" />}
            />
            <Route
              path="feedback"
              element={<LearningRouteRedirect to="/workspace/feedback" />}
            />
          </Route>
        </Route>
        <Route path="workspace" element={<WorkspaceLayout />}>
          <Route element={<RoleGuard allowedRoles={["admin", "trainer"]} />}>
            <Route
              path="course-management"
              element={<CourseManagementDashboardPage />}
            />
          </Route>
          <Route
            path="organization-management"
            element={<JourneyRouteRedirect />}
          />
          <Route path="journey" element={<MyJourneyPage />} />
          <Route path="apply" element={<ApplyPage />} />
          <Route
            path="documents/:documentId"
            element={<DocumentViewerPage />}
          />
          <Route path="videos/:videoId" element={<VideoViewerPage />} />
          <Route path="support" element={<SupportPage />} />
          <Route
            path="professional-profile"
            element={<ProfessionalProfilePage />}
          />
          <Route
            path="notification-preferences"
            element={<NotificationPreferencesPage />}
          />
          <Route
            path="account-notifications"
            element={<NotificationsPage accountScope />}
          />
          <Route index element={<WorkspaceHome />} />

          {/* Account-level functionality */}
          <Route path="change-password" element={<ChangePasswordPage />} />

          <Route
            path="organizations"
            element={<JourneyRouteRedirect applicationPath="individual" />}
          />

          <Route
            path="organization-application"
            element={<JourneyRouteRedirect applicationPath="organization" />}
          />

          <Route path="memberships" element={<JourneyRouteRedirect />} />

          <Route path="profile" element={<UserProfilePage />} />

          <Route path="account-settings" element={<AccountSettingsPage />} />

          {/* Platform administrator */}
          <Route element={<RoleGuard platformAdminOnly />}>
            <Route path="demo-admin" element={<DemoAdminWorkspacePage />} />
            <Route path="platform-users" element={<PlatformUsersPage />} />
            <Route
              path="platform-settings"
              element={<SettingsPage platform />}
            />
            <Route path="platform-audit-logs" element={<PlatformAuditPage />} />
            <Route
              path="platform-audit-logs/:auditLogId"
              element={<AuditLogDetailPage platform />}
            />
            <Route
              path="platform-organizations"
              element={<PlatformOrganizationsPage />}
            />
            <Route
              path="organization-applications"
              element={<OrganizationApplicationsPage />}
            />

            <Route
              path="platform-dashboard"
              element={<PlatformDashboardPage />}
            />
          </Route>

          {/* Organization administrator */}
          <Route
            element={<RoleGuard allowedRoles={ADMIN_ONLY} allowPlatformAdmin />}
          >
            <Route
              path="notification-operations"
              element={<NotificationOperationsPage />}
            />
            <Route path="organization-settings" element={<SettingsPage />} />
            <Route
              path="membership-requests"
              element={<MembershipRequestsPage />}
            />
            <Route
              path="membership-requests/:membershipId"
              element={<ApplicantReviewPage />}
            />
            <Route path="members" element={<OrganizationMembersPage />} />
            <Route
              path="members/:memberId"
              element={<OrganizationMemberDetailPage />}
            />

            <Route path="invitations" element={<InvitationsPage />} />

            <Route
              path="trainer-approvals"
              element={<TrainerApprovalsPage />}
            />

            <Route path="audit-logs" element={<AuditLogsPage />} />
            <Route
              path="audit-logs/:auditLogId"
              element={<AuditLogDetailPage />}
            />

            <Route path="competencies" element={<CompetenciesPage />} />

            <Route path="skills" element={<SkillsPage />} />

            <Route
              path="evidence-verification"
              element={<EvidenceVerificationPage />}
            />

            <Route
              path="training-requirements"
              element={<TrainingRequirementsPage />}
            />

            <Route path="matching" element={<MatchingPage />} />

            <Route path="matching-history" element={<MatchingHistoryPage />} />

            <Route
              path="matching-configuration"
              element={<MatchingConfigurationPage />}
            />

            <Route path="assignments" element={<TrainerAssignmentsPage />} />

            <Route path="reports" element={<ReportsPage />} />
          </Route>

          {/* Organization administrators and trainers */}
          <Route element={<RoleGuard allowedRoles={ADMIN_AND_TRAINER} />}>
            <Route
              path="learning-insights"
              element={<LearningInsightsPage />}
            />
            <Route path="curriculum" element={<CurriculumHubPage />} />
            <Route
              path="courses/:courseId/curriculum"
              element={<CurriculumBuilderPage />}
            />
            <Route path="courses" element={<CoursesPage />} />

            <Route path="courses/:courseId" element={<CourseDetailsPage />} />
          </Route>

          {/* Trainer self-service functionality */}
          <Route
            element={<RoleGuard allowedRoles={[ORGANIZATION_ROLES.TRAINER]} />}
          >
            <Route path="trainer-profiles" element={<TrainerProfilePage />} />
            <Route path="my-assignments" element={<MyAssignmentsPage />} />

            <Route path="competency-evidence" element={<MyEvidencePage />} />
          </Route>

          {/* Trainee-specific functionality */}
          <Route
            element={<RoleGuard allowedRoles={[ORGANIZATION_ROLES.TRAINEE]} />}
          >
            <Route path="my-learning" element={<MyLearningPage />} />
            <Route path="course-catalogue" element={<CourseDiscoveryPage />} />
            <Route
              path="course-catalogue/:courseId"
              element={<CoursePreviewPage />}
            />

            <Route path="learning-console" element={<LearningConsolePage />} />
            <Route path="study/:courseId" element={<CourseStudyPage />} />

            <Route
              path="assessments/:assessmentId/take"
              element={<AssessmentAttemptPage />}
            />
          </Route>

          {/* Features accessible to all approved organization members */}
          <Route element={<RoleGuard allowedRoles={ALL_ORGANIZATION_ROLES} />}>
            <Route
              path="organization-profile"
              element={<OrganizationProfilePage />}
            />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="certificates" element={<CertificatesPage />} />
            <Route path="course-materials" element={<CourseMaterialsPage />} />

            <Route path="assessments" element={<AssessmentsPage />} />

            <Route path="enrollments" element={<EnrollmentsPage />} />

            <Route
              path="assessment-attempts"
              element={<AssessmentAttemptsPage />}
            />

            <Route
              path="learning-progress"
              element={<LearningProgressPage />}
            />

            <Route path="feedback" element={<FeedbackPage />} />

            <Route path="announcements" element={<AnnouncementsPage />} />

            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage embedded />} />
        </Route>
      </Route>

      {/* Legacy home redirect */}
      <Route path="home" element={<Navigate to="/" replace />} />

      {/* Unknown routes */}
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  )
);
