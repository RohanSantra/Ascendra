import { describe, expect, it } from "vitest";

import {
  canViewNavigationItem,
  getWorkspaceNavigationSections,
  workspaceNavigationSections,
  workspaceNavigation
} from "@/app/router/routeConfig.js";

const navigationByPath = new Map(
  workspaceNavigation.map((item) => [item.path, item])
);

describe("workspace navigation access", () => {
  it("assigns every destination to exactly one section", () => {
    const paths = workspaceNavigationSections.flatMap((section) =>
      section.paths.map((path) => `/workspace${path ? `/${path}` : ""}`)
    );
    expect(new Set(paths).size).toBe(paths.length);
    expect([...paths].sort()).toEqual(
      workspaceNavigation.map((item) => item.path).sort()
    );
  });

  it("keeps account pages available without exposing organization or platform sections", () => {
    const sections = getWorkspaceNavigationSections();
    expect(sections.map((section) => section.id)).toEqual([
      "overview",
      "joining",
      "account"
    ]);
    expect(
      sections.flatMap((section) => section.items.map((item) => item.path))
    ).toContain("/workspace/journey");
  });

  it("keeps platform administration separate from organization roles", () => {
    const sections = getWorkspaceNavigationSections({ isPlatformAdmin: true });
    expect(sections.map((section) => section.id)).toEqual([
      "platform-overview",
      "platform-organizations",
      "platform-operations",
      "platform-account"
    ]);
    expect(
      getWorkspaceNavigationSections().flatMap((section) => section.items)
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "/workspace", label: "My dashboard" })
      ])
    );
    expect(
      getWorkspaceNavigationSections({
        role: "admin",
        hasMembership: true
      }).some((section) => section.id === "platform")
    ).toBe(false);
  });

  it.each(["admin", "trainer", "trainee"])(
    "preserves every allowed destination for %s and hides empty sections",
    (role) => {
      const sections = getWorkspaceNavigationSections({
        role,
        hasMembership: true
      });
      expect(sections.every((section) => section.items.length > 0)).toBe(true);
      expect(
        sections
          .flatMap((section) => section.items.map((item) => item.path))
          .sort()
      ).toEqual(
        workspaceNavigation
          .filter((item) => canViewNavigationItem(item, role, true))
          .map((item) => item.path)
          .sort()
      );
    }
  );

  it.each([
    [
      "admin",
      [
        "Home",
        "People",
        "Training",
        "Competency framework",
        "Trainer allocation",
        "Learning & results",
        "Reports"
      ]
    ],
    [
      "trainer",
      [
        "Home",
        "My professional profile",
        "My courses",
        "Assignments",
        "Learners & results",
        "Competency evidence"
      ]
    ],
    [
      "trainee",
      [
        "My learning",
        "Course catalogue",
        "My schedule",
        "Assessments",
        "Achievements"
      ]
    ]
  ])("uses task-oriented, role-specific sections for %s", (role, expected) => {
    const labels = getWorkspaceNavigationSections({
      role,
      hasMembership: true
    }).map((section) => section.label);

    for (const label of expected) expect(labels).toContain(label);
  });
  it("keeps account and public workspace links visible without organization membership", () => {
    for (const path of [
      "/workspace",
      "/workspace/apply",
      "/workspace/journey",
      "/workspace/profile"
    ]) {
      expect(
        canViewNavigationItem(navigationByPath.get(path), null, false)
      ).toBe(true);
    }
  });

  it("shows learning read experiences to each approved organization role", () => {
    const readPaths = [
      "/workspace/enrollments",
      "/workspace/assessment-attempts",
      "/workspace/learning-progress",
      "/workspace/feedback",
      "/workspace/announcements",
      "/workspace/assessments",
      "/workspace/notifications"
    ];

    for (const role of ["admin", "trainer", "trainee"]) {
      for (const path of readPaths) {
        expect(
          canViewNavigationItem(navigationByPath.get(path), role, true)
        ).toBe(true);
      }
    }

    for (const path of readPaths) {
      expect(
        canViewNavigationItem(navigationByPath.get(path), "trainee", false)
      ).toBe(false);
    }
  });

  it("keeps platform dashboard visibility separate from organization roles", () => {
    const item = navigationByPath.get("/workspace/platform-dashboard");

    expect(canViewNavigationItem(item, "admin", true)).toBe(false);
    expect(canViewNavigationItem(item, null, false, true)).toBe(true);
  });

  it("gives pending accounts a personal dashboard and staff their role overview", () => {
    for (const context of [
      { role: "trainee", hasMembership: true },
      { isPlatformAdmin: true }
    ]) {
      expect(
        getWorkspaceNavigationSections(context).some(
          (section) => section.id === "overview"
        )
      ).toBe(false);
    }
    expect(
      getWorkspaceNavigationSections({
        role: "admin",
        hasMembership: true
      }).some((section) => section.id === "overview")
    ).toBe(true);
    expect(
      getWorkspaceNavigationSections({ role: "trainer", hasMembership: true })
        .flatMap((section) => section.items)
        .some((item) => item.label === "Home" && item.path === "/workspace")
    ).toBe(true);
    expect(
      getWorkspaceNavigationSections({ role: "trainee", hasMembership: true })
        .flatMap((section) => section.items)
        .some((item) => item.path === "/workspace/course-catalogue")
    ).toBe(true);
  });

  it("does not expose unavailable administration as navigation", () => {
    for (const path of [
      "/workspace/users",
      "/workspace/certifications",
      "/workspace/settings"
    ]) {
      expect(navigationByPath.has(path)).toBe(false);
    }
  });

  it("shows audit logs in governance only for active admins", () => {
    const item = navigationByPath.get("/workspace/audit-logs");
    expect(
      getWorkspaceNavigationSections({
        role: "admin",
        hasMembership: true
      }).find((section) => section.id === "communication").items
    ).toContain(item);
    for (const [role, hasMembership, isPlatformAdmin] of [
      ["trainer", true, false],
      ["trainee", true, false],
      ["admin", false, false],
      [null, false, true]
    ]) {
      expect(
        canViewNavigationItem(item, role, hasMembership, isPlatformAdmin)
      ).toBe(false);
    }
  });
});

it("hides application discovery after approval while preserving personal journey history", () => {
  for (const context of [
    { role: "trainee", hasMembership: true },
    { hasMembership: false, hasApprovedMembership: true }
  ]) {
    const paths = getWorkspaceNavigationSections(context).flatMap((section) =>
      section.items.map((item) => item.path)
    );
    expect(paths).not.toContain("/workspace/apply");
    expect(paths).toContain("/workspace/journey");
    for (const oldPath of [
      "organizations",
      "organization-application",
      "organization-management",
      "memberships"
    ])
      expect(paths).not.toContain(`/workspace/${oldPath}`);
  }
});
