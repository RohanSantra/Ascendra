export const platformNavigationSections = [
  {
    id: "platform-overview",
    label: "Overview",
    items: [
      {
        label: "Platform dashboard",
        path: "/workspace/platform-dashboard",
        icon: "Globe2"
      }
    ]
  },
  {
    id: "platform-organizations",
    label: "Organizations",
    items: [
      {
        label: "Organization applications",
        path: "/workspace/organization-applications",
        icon: "ApplicationStack"
      },
      {
        label: "Organization directory",
        path: "/workspace/platform-organizations",
        icon: "Building"
      }
    ]
  },
  {
    id: "platform-operations",
    label: "Platform operations",
    items: [
      {
        label: "Platform users",
        path: "/workspace/platform-users",
        icon: "UsersRound",
        permission: "manage_administrators"
      },
      {
        label: "Platform settings",
        path: "/workspace/platform-settings",
        icon: "Settings2",
        permission: "manage_settings"
      },
      {
        label: "Notification delivery",
        path: "/workspace/notification-operations",
        icon: "Bell"
      },
      {
        label: "Support inbox",
        path: "/workspace/support",
        icon: "MessageSquareText"
      },
      {
        label: "Notifications",
        path: "/workspace/account-notifications",
        icon: "Bell"
      },
      {
        label: "Audit logs",
        path: "/workspace/platform-audit-logs",
        icon: "ScrollText"
      }
    ]
  },
  {
    id: "platform-account",
    label: "Account",
    items: [
      {
        label: "Notification preferences",
        path: "/workspace/notification-preferences",
        icon: "Bell"
      },
      { label: "My profile", path: "/workspace/profile", icon: "UserRound" },
      {
        label: "Account security",
        path: "/workspace/account-settings",
        icon: "Settings2"
      },
      {
        label: "Change password",
        path: "/workspace/change-password",
        icon: "KeyRound"
      }
    ]
  }
];

export const platformNavigation = platformNavigationSections.flatMap(
  (section) => section.items
);
export const isPlatformWorkspacePath = (pathname) =>
  pathname === "/workspace/demo-admin" ||
  pathname.startsWith("/workspace/demo-admin/") ||
  platformNavigation.some(
    (item) => item.path === pathname || pathname.startsWith(`${item.path}/`)
  );
