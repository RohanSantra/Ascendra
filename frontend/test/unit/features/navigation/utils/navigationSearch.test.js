import { describe, expect, it } from "vitest";
import { getWorkspaceNavigationSections } from "@/app/router/routeConfig.js";
import {
  matchScore,
  normalizeSearch,
  organizationBadges,
  platformBadges,
  searchNavigation
} from "@/features/navigation/utils/navigationSearch.js";

describe("workspace navigation search", () => {
  it("finds multiword names, aliases, accents and a small typing mistake", () => {
    expect(normalizeSearch("  Résumé / FILES  ")).toBe("resume files");
    const sections = getWorkspaceNavigationSections({
      role: "admin",
      hasMembership: true
    });
    expect(searchNavigation(sections, "cirriculam")[0].path).toBe(
      "/workspace/curriculum"
    );
    expect(
      searchNavigation(sections, "course studio").some(
        (row) => row.path === "/workspace/courses"
      )
    ).toBe(true);
    expect(searchNavigation(sections, "curiculum")[0].path).toBe(
      "/workspace/curriculum"
    );
    expect(
      matchScore({ label: "Calendar", path: "/workspace/calendar" }, "calender")
    ).toBeGreaterThan(0);
    expect(matchScore({ label: "Calendar" }, "unrelated query")).toBe(0);
  });
  it.each(["trainer", "trainee"])(
    "does not turn aliases into admin destinations for %s",
    (role) => {
      const sections = getWorkspaceNavigationSections({
        role,
        hasMembership: true
      });
      expect(searchNavigation(sections, "membership requests")).toEqual([]);
      expect(searchNavigation(sections, "platform users")).toEqual([]);
    }
  );
  it("keeps pending accounts within their personal destinations", () => {
    const sections = getWorkspaceNavigationSections();
    expect(searchNavigation(sections, "resume")[0].path).toBe(
      "/workspace/professional-profile"
    );
    expect(searchNavigation(sections, "courses")).toEqual([]);
    expect(
      searchNavigation(sections, "applications").some(
        (row) => row.path === "/workspace/journey"
      )
    ).toBe(true);
  });
  it("ranks an exact page name ahead of a section or alias match", () => {
    const results = searchNavigation(
      getWorkspaceNavigationSections({ role: "admin", hasMembership: true }),
      "courses"
    );
    expect(results[0].path).toBe("/workspace/courses");
  });
});

describe("navigation count meaning", () => {
  it("distinguishes approved members, pending requests and unverified evidence", () => {
    const badges = organizationBadges({
      memberships: {
        total: 99,
        byRoleAndStatus: {
          admin: { approved: 1, pending: 0 },
          trainer: { approved: 3, pending: 2 },
          trainee: { approved: 5, pending: 4 }
        }
      },
      competencyEvidence: { byVerificationStatus: { self_reported: 7 } },
      overview: { pendingTrainerApprovals: 2 },
      courses: { total: 12 }
    });
    expect(badges["/workspace/members"]).toMatchObject({
      value: 9,
      attention: false
    });
    expect(badges["/workspace/membership-requests"]).toMatchObject({
      value: 6,
      attention: true
    });
    expect(badges["/workspace/evidence-verification"]).toMatchObject({
      value: 7,
      attention: true
    });
    expect(badges["/workspace/courses"]).toMatchObject({
      value: 12,
      attention: false
    });
  });
  it("does not invent zeroes from missing or malformed aggregates", () => {
    const badges = organizationBadges({
      memberships: { byRoleAndStatus: { trainer: { approved: 2 } } },
      courses: { total: "12" }
    });
    expect(badges["/workspace/membership-requests"]).toBeUndefined();
    expect(badges["/workspace/courses"]).toBeUndefined();
    expect(platformBadges({})["/workspace/platform-users"]).toBeUndefined();
  });
  it("uses platform totals and the actual pending organisation lifecycle", () => {
    expect(
      platformBadges({
        overview: { totalOrganizations: 40, totalUsers: 1200 },
        organizations: { lifecycle: { pending: 3, active: 37 } }
      })
    ).toMatchObject({
      "/workspace/organization-applications": { value: 3, attention: true },
      "/workspace/platform-organizations": { value: 40 },
      "/workspace/platform-users": { value: 1200 }
    });
  });
});
