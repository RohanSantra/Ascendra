import {
  platformNavigationSections,
  isPlatformWorkspacePath
} from "./platformNavigation.js";

/**
 * Shared workspace navigation metadata.
 *
 * Role metadata controls frontend visibility only. Backend authorization
 * remains authoritative for every protected operation.
 */
const ALL_ORGANIZATION_ROLES = Object.freeze(["admin", "trainer", "trainee"]);

export const workspaceNavigation = Object.freeze([
  {
    label: "Change password",
    path: "/workspace/change-password",
    icon: "KeyRound"
  },
  {
    label: "Curriculum builder",
    path: "/workspace/curriculum",
    icon: "Workflow",
    roles: ["admin", "trainer"]
  },
  { label: "My journey", path: "/workspace/journey", icon: "Route" },
  {
    label: "Apply",
    path: "/workspace/apply",
    icon: "UserRoundPlus",
    beforeJoining: true
  },

  {
    label: "Course management",
    path: "/workspace/course-management",
    icon: "BookMarked",
    roles: ["admin", "trainer"]
  },
  {
    label: "Learning insights",
    path: "/workspace/learning-insights",
    icon: "ChartPie",
    roles: ["admin", "trainer"]
  },
  {
    label: "Notification delivery",
    path: "/workspace/notification-operations",
    icon: "BellRing",
    roles: ["admin"]
  },
  {
    label: "My assignments",
    path: "/workspace/my-assignments",
    icon: "CalendarCheck",
    roles: ["trainer"]
  },
  {
    label: "Professional profile",
    path: "/workspace/professional-profile",
    icon: "FileBadge"
  },
  {
    label: "Notification preferences",
    path: "/workspace/notification-preferences",
    icon: "BellRing"
  },
  {
    label: "Organization settings",
    path: "/workspace/organization-settings",
    icon: "Building",
    roles: ["admin"]
  },
  {
    label: "Calendar",
    path: "/workspace/calendar",
    icon: "CalendarDays",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Certificates",
    path: "/workspace/certificates",
    icon: "Award",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Support & reports",
    path: "/workspace/support",
    icon: "LifeBuoy"
  },
  {
    label: "Account notifications",
    path: "/workspace/account-notifications",
    icon: "Bell"
  },
  {
    label: "Overview",
    path: "/workspace",
    accountDashboard: true,
    icon: "LayoutDashboard",
    roles: ["admin", "trainer"],
    end: true
  },
  {
    label: "Platform dashboard",
    path: "/workspace/platform-dashboard",
    icon: "Globe2",
    platformAdminOnly: true
  },
  {
    label: "Organization profile",
    path: "/workspace/organization-profile",
    icon: "OrganizationCard",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Organization applications",
    path: "/workspace/organization-applications",
    icon: "ApplicationStack",
    platformAdminOnly: true
  },
  {
    label: "Membership requests",
    path: "/workspace/membership-requests",
    icon: "UserRoundPlus",
    roles: ["admin"]
  },
  {
    label: "Organization members",
    path: "/workspace/members",
    icon: "UsersRound",
    roles: ["admin"]
  },
  {
    label: "My profile",
    path: "/workspace/profile",
    icon: "UserRound"
  },
  {
    label: "Account settings",
    path: "/workspace/account-settings",
    icon: "Settings2"
  },
  {
    label: "Course catalogue",
    path: "/workspace/course-catalogue",
    icon: "LibraryBig",
    roles: ["trainee"]
  },
  {
    label: "My learning",
    path: "/workspace/my-learning",
    matchPaths: ["/workspace/study/"],
    icon: "LearningPath",
    roles: ["trainee"]
  },
  {
    label: "Learning overview",
    path: "/workspace/learning-console",
    icon: "LearningPath",
    roles: ["trainee"]
  },
  {
    label: "Invitations",
    path: "/workspace/invitations",
    icon: "MailPlus",
    roles: ["admin"]
  },
  {
    label: "Courses",
    path: "/workspace/courses",
    icon: "BookOpen",
    roles: ["admin", "trainer"]
  },
  {
    label: "Course materials",
    path: "/workspace/course-materials",
    icon: "FolderOpen",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Trainer matching",
    path: "/workspace/matching",
    icon: "GitCompareArrows",
    roles: ["admin"]
  },
  {
    label: "Matching history",
    path: "/workspace/matching-history",
    icon: "History",
    roles: ["admin"]
  },
  {
    label: "Matching configuration",
    path: "/workspace/matching-configuration",
    icon: "SlidersHorizontal",
    roles: ["admin"]
  },
  {
    label: "My trainer profile",
    path: "/workspace/trainer-profiles",
    icon: "GraduationCap",
    roles: ["trainer"]
  },
  {
    label: "Trainer approvals",
    path: "/workspace/trainer-approvals",
    icon: "UserCheck",
    roles: ["admin"]
  },
  {
    label: "Audit logs",
    path: "/workspace/audit-logs",
    icon: "ScrollText",
    roles: ["admin"]
  },
  {
    label: "Competencies",
    path: "/workspace/competencies",
    icon: "Target",
    roles: ["admin"]
  },
  {
    label: "Skills",
    path: "/workspace/skills",
    icon: "Lightbulb",
    roles: ["admin"]
  },
  {
    label: "My competency evidence",
    path: "/workspace/competency-evidence",
    icon: "FileCheck",
    roles: ["trainer"]
  },
  {
    label: "Evidence verification",
    path: "/workspace/evidence-verification",
    icon: "FileSearch",
    roles: ["admin"]
  },
  {
    label: "Training requirements",
    path: "/workspace/training-requirements",
    icon: "ClipboardList",
    roles: ["admin"]
  },
  {
    label: "Assignments",
    path: "/workspace/assignments",
    icon: "CalendarCheck",
    roles: ["admin"]
  },
  {
    label: "Enrollments",
    path: "/workspace/enrollments",
    icon: "UsersRound",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Assessment attempts",
    path: "/workspace/assessment-attempts",
    icon: "ListChecks",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Learning progress",
    path: "/workspace/learning-progress",
    icon: "TrendingUp",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Feedback",
    path: "/workspace/feedback",
    icon: "MessageSquareText",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Announcements",
    path: "/workspace/announcements",
    icon: "Megaphone",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Notifications",
    path: "/workspace/notifications",
    icon: "Bell",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Assessments",
    path: "/workspace/assessments",
    icon: "ClipboardCheck",
    roles: ALL_ORGANIZATION_ROLES
  },
  {
    label: "Reports",
    path: "/workspace/reports",
    icon: "ChartNoAxesCombined",
    roles: ["admin"]
  }
]);

/**
 * Determines whether a navigation item is visible to the current user.
 *
 * Items without role restrictions are available to authenticated users.
 * Restricted items require an approved active membership in the selected
 * organization and a matching organization role.
 *
 * Platform-only items require the user's global platform administrator role.
 *
 * @param {Object} item Navigation metadata.
 * @param {string | null} role Current organization role.
 * @param {boolean} hasMembership Whether an approved active membership exists.
 * @param {boolean} isPlatformAdmin Whether the user has the global platform role.
 * @returns {boolean}
 */
export function canViewNavigationItem(
  item,
  role,
  hasMembership,
  isPlatformAdmin = false,
  hasApprovedMembership = hasMembership
) {
  if (isPlatformAdmin) return isPlatformWorkspacePath(item.path);
  if (item.beforeJoining && hasApprovedMembership) return false;
  if (item.accountDashboard && !hasMembership) return true;
  if (item.platformAdminOnly) {
    return Boolean(isPlatformAdmin);
  }

  if (!Array.isArray(item.roles) || item.roles.length === 0) {
    return true;
  }

  return Boolean(hasMembership && role && item.roles.includes(role));
}

/**
 * Ordered sections shared by desktop and mobile navigation.
 *
 * Each destination should appear in exactly one section.
 */
export const workspaceNavigationSections = Object.freeze([
  {
    id: "overview",
    label: "Workspace",
    paths: [""]
  },
  {
    id: "organization",
    label: "Organization",
    paths: ["organization-profile", "organization-settings"]
  },
  {
    id: "people",
    label: "People & access",
    paths: [
      "members",
      "membership-requests",
      "invitations",
      "trainer-approvals"
    ]
  },
  {
    id: "training",
    label: "Course studio",
    paths: [
      "course-management",
      "courses",
      "curriculum",
      "course-materials",
      "training-requirements",
      "assignments",
      "my-assignments"
    ]
  },
  {
    id: "learning",
    label: "Learning & achievement",
    paths: [
      "calendar",
      "course-catalogue",
      "my-learning",
      "learning-console",
      "enrollments",
      "learning-progress",
      "certificates"
    ]
  },
  {
    id: "evaluation",
    label: "Assessment & insights",
    paths: [
      "assessments",
      "assessment-attempts",
      "learning-insights",
      "feedback",
      "reports"
    ]
  },
  {
    id: "competencies",
    label: "Skills & matching",
    paths: [
      "trainer-profiles",
      "competency-evidence",
      "evidence-verification",
      "competencies",
      "skills",
      "matching",
      "matching-history",
      "matching-configuration"
    ]
  },
  {
    id: "communication",
    label: "Communication & governance",
    paths: [
      "announcements",
      "notifications",
      "notification-operations",
      "audit-logs"
    ]
  },
  {
    id: "joining",
    scope: "account",
    label: "My journey",
    paths: ["apply", "journey"]
  },
  {
    id: "account",
    scope: "account",
    label: "My account",
    paths: [
      "profile",
      "professional-profile",
      "account-settings",
      "change-password",
      "support",
      "account-notifications",
      "notification-preferences"
    ]
  },
  {
    id: "platform",
    scope: "platform",
    label: "Platform administration",
    paths: ["platform-dashboard", "organization-applications"]
  }
]);

const roleNavigationSections = Object.freeze({
  admin: [
    { id: "overview", label: "Home", paths: [""] },
    {
      id: "people",
      label: "People",
      paths: [
        "members",
        "membership-requests",
        "invitations",
        "trainer-approvals"
      ]
    },
    {
      id: "training",
      label: "Training",
      searchTerms: ["course studio", "course management"],
      paths: [
        "course-management",
        "courses",
        "curriculum",
        "course-materials",
        "training-requirements",
        "assessments"
      ]
    },
    {
      id: "competencies",
      label: "Competency framework",
      paths: ["competencies", "skills"]
    },
    {
      id: "trainer-allocation",
      label: "Trainer allocation",
      paths: [
        "matching",
        "matching-history",
        "matching-configuration",
        "assignments"
      ]
    },
    {
      id: "learning-results",
      label: "Learning & results",
      paths: [
        "enrollments",
        "learning-progress",
        "assessment-attempts",
        "evidence-verification",
        "feedback",
        "certificates"
      ]
    },
    {
      id: "reports",
      label: "Reports",
      paths: ["learning-insights", "reports"]
    },
    {
      id: "organization",
      label: "Organization settings",
      paths: ["organization-profile", "organization-settings"]
    },
    {
      id: "communication",
      label: "Communication & governance",
      paths: [
        "calendar",
        "announcements",
        "notifications",
        "notification-operations",
        "audit-logs"
      ]
    },
    {
      id: "joining",
      scope: "account",
      label: "My journey",
      paths: ["apply", "journey"]
    },
    {
      id: "account",
      scope: "account",
      label: "My account",
      paths: [
        "profile",
        "professional-profile",
        "account-settings",
        "change-password",
        "support",
        "account-notifications",
        "notification-preferences"
      ]
    }
  ],
  trainer: [
    { id: "overview", label: "Home", paths: [""] },
    {
      id: "professional-profile",
      label: "My professional profile",
      paths: ["professional-profile", "profile", "trainer-profiles"]
    },
    {
      id: "my-courses",
      label: "My courses",
      searchTerms: ["course studio", "training"],
      paths: ["course-management", "courses", "curriculum", "course-materials"]
    },
    {
      id: "assignments",
      label: "Assignments",
      paths: ["my-assignments", "calendar"]
    },
    {
      id: "learners-results",
      label: "Learners & results",
      paths: [
        "enrollments",
        "learning-progress",
        "assessment-attempts",
        "assessments",
        "feedback",
        "learning-insights",
        "certificates"
      ]
    },
    {
      id: "competency-evidence",
      label: "Competency evidence",
      paths: ["competency-evidence"]
    },
    {
      id: "organization",
      label: "Organization",
      paths: ["organization-profile"]
    },
    {
      id: "communication",
      label: "Updates",
      paths: ["announcements", "notifications"]
    },
    {
      id: "joining",
      scope: "account",
      label: "My journey",
      paths: ["apply", "journey"]
    },
    {
      id: "account",
      scope: "account",
      label: "My account",
      paths: [
        "account-settings",
        "change-password",
        "support",
        "account-notifications",
        "notification-preferences"
      ]
    }
  ],
  trainee: [
    {
      id: "my-learning",
      label: "My learning",
      paths: [
        "learning-console",
        "my-learning",
        "course-materials",
        "enrollments",
        "learning-progress"
      ]
    },
    {
      id: "course-catalogue",
      label: "Course catalogue",
      paths: ["course-catalogue"]
    },
    { id: "schedule", label: "My schedule", paths: ["calendar"] },
    {
      id: "assessments",
      label: "Assessments",
      paths: ["assessments", "assessment-attempts"]
    },
    {
      id: "achievements",
      label: "Achievements",
      paths: ["certificates", "feedback"]
    },
    {
      id: "organization",
      label: "Organization",
      paths: ["organization-profile"]
    },
    {
      id: "communication",
      label: "Updates",
      paths: ["announcements", "notifications"]
    },
    {
      id: "joining",
      scope: "account",
      label: "My journey",
      paths: ["apply", "journey"]
    },
    {
      id: "account",
      scope: "account",
      label: "My account",
      paths: [
        "profile",
        "professional-profile",
        "account-settings",
        "change-password",
        "support",
        "account-notifications",
        "notification-preferences"
      ]
    }
  ]
});

/**
 * Builds the visible navigation sections for the current user.
 *
 * Resolves section paths against the canonical navigation metadata,
 * applies role and membership visibility rules, and removes empty sections.
 *
 * @param {Object} options Navigation visibility context.
 * @param {string | null} [options.role=null] Current organization role.
 * @param {boolean} [options.hasMembership=false] Active membership status.
 * @param {boolean} [options.isPlatformAdmin=false] Global platform admin status.
 * @returns {Array<Object>} Visible navigation sections and their items.
 */
export function getWorkspaceNavigationSections({
  role = null,
  hasMembership = false,
  isPlatformAdmin = false,
  hasApprovedMembership = hasMembership
} = {}) {
  if (isPlatformAdmin) return platformNavigationSections;
  const byPath = new Map(workspaceNavigation.map((item) => [item.path, item]));

  const definitions =
    hasMembership && roleNavigationSections[role]
      ? roleNavigationSections[role]
      : workspaceNavigationSections;

  return definitions
    .map((section) => ({
      ...section,
      items: section.paths
        .map((path) => {
          const fullPath = `/workspace${path ? `/${path}` : ""}`;
          const item = byPath.get(fullPath);
          if (item?.accountDashboard)
            return {
              ...item,
              label: hasMembership ? "Home" : "My dashboard"
            };
          const learnerLabels = {
            "course-materials": "Learning resources",
            "learning-progress": "My learning progress",
            enrollments: "Enrollment records"
          };
          return role === "trainee" && item && learnerLabels[path]
            ? { ...item, label: learnerLabels[path] }
            : item;
        })
        .filter(
          (item) =>
            item &&
            canViewNavigationItem(
              item,
              role,
              hasMembership,
              isPlatformAdmin,
              hasApprovedMembership
            )
        )
    }))
    .filter((section) => section.items.length > 0);
}
