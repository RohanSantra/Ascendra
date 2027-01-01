import { Suspense, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";
import { isPlatformWorkspacePath } from "@/app/router/platformNavigation.js";

import { AppHeader } from "@/components/shared/AppHeader.jsx";
import { AppSidebar } from "@/components/shared/AppSidebar.jsx";
import { MobileNavigation } from "@/components/shared/MobileNavigation.jsx";
import { DemoWorkspaceBanner } from "@/features/demo/components/DemoWorkspaceBanner.jsx";

/** Chooses a content-shaped fallback while the destination page chunk loads. */
function WorkspaceRouteSkeleton({ pathname }) {
  let label = "Loading workspace section";
  let variant = "table";
  const rows = 5;
  const columns = 5;

  if (pathname.startsWith("/workspace/study/")) {
    label = "Loading course study";
    variant = "courseStudyOverview";
  } else if (pathname.startsWith("/workspace/videos/")) {
    label = "Loading video player";
    variant = "videoPlayer";
  } else if (pathname.startsWith("/workspace/documents/")) {
    label = "Loading document viewer";
    variant = "documentViewer";
  } else if (/\/audit-logs\/[^/]+$/.test(pathname)) {
    label = "Loading audit event";
    variant = "auditEventDetails";
  } else if (/\/members\/[^/]+$/.test(pathname)) {
    label = "Loading member details";
    variant = "memberDetails";
  } else if (/\/courses\/[^/]+\/curriculum$/.test(pathname)) {
    label = "Loading curriculum builder";
    variant = "curriculumWorkspace";
  } else if (/\/course-catalogue\/[^/]+$/.test(pathname)) {
    label = "Loading course preview";
    variant = "publishedCoursePreview";
  } else if (/\/assessments\/[^/]+\/take$/.test(pathname)) {
    label = "Loading assessment";
    variant = "assessment";
  } else if (/\/courses\/[^/]+$/.test(pathname)) {
    label = "Loading course details";
    variant = "courseDetails";
  } else if (pathname === "/workspace/course-management") {
    label = "Loading course management";
    variant = "courseManagementDashboard";
  } else if (pathname === "/workspace/courses") {
    label = "Loading courses";
    variant = "collectionDirectory";
  } else if (pathname === "/workspace/matching") {
    label = "Loading trainer matching";
    variant = "matchingWorkspace";
  } else if (pathname === "/workspace/matching-history") {
    label = "Loading matching history";
    variant = "matchingHistory";
  } else if (pathname === "/workspace/learning-progress") {
    label = "Loading learning progress";
    variant = "learningProgressPage";
  } else if (pathname === "/workspace/support") {
    label = "Loading support";
    variant = "supportWorkspace";
  } else if (pathname === "/workspace/notification-operations") {
    label = "Loading notification delivery";
    variant = "notificationOperations";
  } else if (pathname === "/workspace/account-settings") {
    label = "Loading account settings";
    variant = "accountSettingsWorkspace";
  } else if (pathname === "/workspace/platform-settings") {
    label = "Loading platform settings";
    variant = "form";
  } else if (pathname === "/workspace/organization-settings") {
    label = "Loading organization settings";
    variant = "organizationSettingsForm";
  } else if (pathname === "/workspace/notification-preferences") {
    label = "Loading notification preferences";
    variant = "notificationPreferencesForm";
  } else if (pathname === "/workspace/change-password") {
    label = "Loading password settings";
    variant = "form";
  } else if (pathname === "/workspace/organization-management") {
    label = "Loading your organization journey";
    variant = "timeline";
  } else if (pathname === "/workspace/journey") {
    label = "Loading your journey";
    variant = "timeline";
  } else if (pathname === "/workspace/apply") {
    label = "Loading application options";
    variant = "applicationReadiness";
  } else if (
    pathname === "/workspace/organizations" ||
    pathname === "/workspace/organization-application"
  ) {
    label = "Loading organization application";
    variant = "applicationReadiness";
  } else if (pathname === "/workspace/memberships") {
    label = "Loading membership journey";
    variant = "timeline";
  } else if (pathname === "/workspace/trainer-profiles") {
    label = "Loading trainer profile";
    variant = "trainerProfileDetails";
  } else if (pathname === "/workspace/my-learning") {
    label = "Loading your courses";
    variant = "myCourseCards";
  } else if (pathname === "/workspace/competency-evidence") {
    label = "Loading competency evidence";
    variant = "collectionDirectory";
  } else if (pathname === "/workspace/evidence-verification") {
    label = "Loading evidence review";
    variant = "directory";
  } else if (pathname === "/workspace/skills") {
    label = "Loading skills";
    variant = "skillsCatalog";
  } else if (pathname === "/workspace/competencies") {
    label = "Loading competencies";
    variant = "competencyCatalog";
  } else if (pathname === "/workspace/training-requirements") {
    label = "Loading training requirements";
    variant = "collectionDirectory";
  } else if (pathname === "/workspace/assignments") {
    label = "Loading trainer assignments";
    variant = "directory";
  } else if (pathname === "/workspace/my-assignments") {
    label = "Loading your assignments";
    variant = "directory";
  } else if (pathname === "/workspace/matching-configuration") {
    label = "Loading matching configuration";
    variant = "form";
  } else if (pathname === "/workspace/platform-users") {
    label = "Loading platform users";
    variant = "directory";
  } else if (pathname === "/workspace/platform-organizations") {
    label = "Loading organizations";
    variant = "directory";
  } else if (pathname === "/workspace/organization-applications") {
    label = "Loading organization applications";
    variant = "directory";
  } else if (
    pathname === "/workspace/platform-audit-logs" ||
    pathname === "/workspace/audit-logs"
  ) {
    label = "Loading audit log";
    variant = "directory";
  } else if (pathname === "/workspace/membership-requests") {
    label = "Loading membership requests";
    variant = "directory";
  } else if (pathname === "/workspace/members") {
    label = "Loading organization members";
    variant = "directory";
  } else if (pathname === "/workspace/invitations") {
    label = "Loading invitations";
    variant = "directory";
  } else if (pathname === "/workspace/trainer-approvals") {
    label = "Loading trainer approvals";
    variant = "directory";
  } else if (pathname === "/workspace/reports") {
    label = "Loading reports";
    variant = "learningInsightsPage";
  } else if (pathname === "/workspace/platform-dashboard") {
    label = "Loading platform overview";
    variant = "platformDashboard";
  } else if (pathname === "/workspace/learning-console") {
    label = "Loading learning overview";
    variant = "learning";
  } else if (pathname === "/workspace/learning-insights") {
    label = "Loading learning insights";
    variant = "learningInsightsPage";
  } else if (pathname === "/workspace/calendar") {
    label = "Loading calendar";
    variant = "calendar";
  } else if (pathname === "/workspace/course-materials") {
    label = "Loading course materials";
    variant = "materialCards";
  } else if (pathname === "/workspace/course-catalogue") {
    label = "Loading course catalogue";
    variant = "courseCatalogueCards";
  } else if (pathname === "/workspace/curriculum") {
    label = "Loading curriculum list";
    variant = "curriculumHubCards";
  } else if (pathname === "/workspace/assessments") {
    label = "Loading assessments";
    variant = "assessmentCards";
  } else if (pathname === "/workspace/assessment-attempts") {
    label = "Loading assessment attempts";
    variant = "attemptCards";
  } else if (pathname === "/workspace/enrollments") {
    label = "Loading enrollments";
    variant = "enrollmentCards";
  } else if (pathname === "/workspace/feedback") {
    label = "Loading feedback";
    variant = "feedbackCards";
  } else if (pathname === "/workspace/announcements") {
    label = "Loading announcements";
    variant = "announcementCards";
  } else if (pathname === "/workspace/notifications") {
    label = "Loading notifications";
    variant = "notificationCards";
  } else if (pathname === "/workspace/account-notifications") {
    label = "Loading account notifications";
    variant = "notificationCards";
  } else if (pathname === "/workspace/certificates") {
    label = "Loading certificates";
    variant = "certificate";
  } else if (pathname === "/workspace/profile") {
    label = "Loading profile";
    variant = "userProfile";
  } else if (pathname === "/workspace/professional-profile") {
    label = "Loading professional profile";
    variant = "professionalProfileForm";
  } else if (pathname === "/workspace/organization-profile") {
    label = "Loading organization profile";
    variant = "organizationProfile";
  } else if (pathname === "/workspace") {
    label = "Loading dashboard";
    variant = "workspaceDashboard";
  }

  return (
    <SectionSkeleton
      label={label}
      variant={variant}
      rows={rows}
      columns={columns}
      className="mx-auto w-full max-w-[1600px]"
    />
  );
}

/**
 * Responsive application shell shared by authenticated workspace routes.
 *
 * The shell owns application navigation and organization context.
 * Feature pages remain responsible for their own business workflows.
 */
export function WorkspaceLayout() {
  const { isPlatformWorkspace, isPlatformAdmin, isDemoPlatformAdmin } =
    useWorkspaceScope();
  const { pathname } = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [studyNavigationExpanded, setStudyNavigationExpanded] = useState(false);
  const isDocumentViewer = /^\/workspace\/documents\/[a-f0-9]{24}$/i.test(
    pathname
  );
  const isStudying = pathname.startsWith("/workspace/study/");
  const navigationCollapsed = isStudying
    ? !studyNavigationExpanded
    : sidebarCollapsed;

  if (
    isPlatformWorkspace &&
    !isDemoPlatformAdmin &&
    !isPlatformWorkspacePath(pathname) &&
    !/^\/workspace\/(?:documents|videos)\/[a-f0-9]{24}$/i.test(pathname)
  ) {
    return <Navigate to="/workspace/platform-dashboard" replace />;
  }
  if (
    isPlatformAdmin &&
    !isPlatformWorkspace &&
    isPlatformWorkspacePath(pathname) &&
    ![
      "/workspace/profile",
      "/workspace/account-settings",
      "/workspace/change-password"
    ].includes(pathname)
  ) {
    return <Navigate to="/workspace" replace />;
  }

  /**
   * Toggles the desktop sidebar between expanded and collapsed states.
   */
  function toggleSidebar() {
    if (isStudying) setStudyNavigationExpanded((current) => !current);
    else setSidebarCollapsed((current) => !current);
  }

  return (
    <div
      data-workspace-shell
      className={`bg-muted/20 lg:flex ${
        isDocumentViewer ? "h-dvh overflow-hidden" : "min-h-dvh"
      }`}
    >
      <a
        href="#main-content"
        className="focus:border-border focus:bg-popover focus:text-popover-foreground focus:ring-ring sr-only fixed top-3 left-3 z-[100] rounded-lg border px-4 py-3 text-sm font-medium shadow-lg focus:not-sr-only focus:ring-2 focus:outline-none"
      >
        Skip to main content
      </a>
      <AppSidebar collapsed={navigationCollapsed} />

      <div
        className={`flex min-w-0 flex-1 flex-col ${
          isDocumentViewer ? "h-dvh min-h-0 overflow-hidden" : "min-h-dvh"
        }`}
      >
        <AppHeader
          onMenuClick={() => setMobileNavigationOpen(true)}
          onSidebarToggle={toggleSidebar}
          sidebarCollapsed={navigationCollapsed}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className={`relative mx-auto w-full max-w-[1600px] min-w-0 flex-1 ${
            isDocumentViewer
              ? "flex h-full min-h-0 flex-col overflow-hidden px-4 pt-4 sm:px-6 sm:pt-6 xl:px-8 xl:pt-7"
              : "px-4 py-4 sm:p-6 xl:px-8 xl:py-7"
          }`}
        >
          <DemoWorkspaceBanner />
          <Suspense fallback={<WorkspaceRouteSkeleton pathname={pathname} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <MobileNavigation
        open={mobileNavigationOpen}
        onOpenChange={setMobileNavigationOpen}
      />
    </div>
  );
}
