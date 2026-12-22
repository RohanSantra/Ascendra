import { describe, expect, it } from "vitest";
import {
  getWorkspaceNavigationSections,
  workspaceNavigation,
  canViewNavigationItem
} from "@/app/router/routeConfig.js";
import { platformNavigation } from "@/app/router/platformNavigation.js";

describe("platform scope", () => {
  it.each([null, "admin", "trainer", "trainee"])(
    "never merges organization role %s into platform navigation",
    (role) => {
      const sections = getWorkspaceNavigationSections({
        role,
        hasMembership: true,
        isPlatformAdmin: true
      });
      expect(sections.flatMap((section) => section.items)).toEqual(
        platformNavigation
      );
      for (const item of workspaceNavigation.filter(
        (item) =>
          item.roles &&
          !platformNavigation.some(
            (platformItem) => platformItem.path === item.path
          )
      )) {
        expect(canViewNavigationItem(item, role, true, true)).toBe(false);
      }
    }
  );
  it("does not expose unsupported operations", () => {
    expect(platformNavigation.map((item) => item.path)).toEqual([
      "/workspace/platform-dashboard",
      "/workspace/organization-applications",
      "/workspace/platform-organizations",
      "/workspace/platform-users",
      "/workspace/platform-settings",
      "/workspace/notification-operations",
      "/workspace/support",
      "/workspace/account-notifications",
      "/workspace/platform-audit-logs",
      "/workspace/notification-preferences",
      "/workspace/profile",
      "/workspace/account-settings",
      "/workspace/change-password"
    ]);
  });
});
