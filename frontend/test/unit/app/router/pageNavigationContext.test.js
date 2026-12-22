import { describe, expect, it } from "vitest";
import { getWorkspacePageNavigationContext } from "@/app/router/pageNavigationContext.js";

const organizationId = "bbbbbbbbbbbbbbbbbbbbbbbb";

describe("workspace page navigation context", () => {
  it.each([
    [
      "/workspace/members/111111111111111111111111",
      "/workspace/members",
      "organization members"
    ],
    [
      "/workspace/study/222222222222222222222222",
      "/workspace/my-learning",
      "my learning"
    ],
    [
      "/workspace/course-catalogue/222222222222222222222222",
      "/workspace/course-catalogue",
      "course catalogue"
    ],
    [
      "/workspace/audit-logs/333333333333333333333333",
      "/workspace/audit-logs",
      "audit logs"
    ]
  ])("maps %s to a stable parent", (pathname, backPath, backLabel) => {
    const context = getWorkspacePageNavigationContext({
      pathname,
      organizationId
    });

    expect(context).toMatchObject({ nested: true, backPath, backLabel });
  });

  it("returns from a curriculum editor to its course details page", () => {
    expect(
      getWorkspacePageNavigationContext({
        pathname: "/workspace/courses/222222222222222222222222/curriculum",
        organizationId
      })
    ).toMatchObject({
      title: "Curriculum builder",
      backPath: "/workspace/courses/222222222222222222222222",
      backLabel: "course details"
    });
  });

  it.each([
    [
      "/workspace/change-password",
      "/workspace/account-settings",
      "account settings"
    ],
    [
      "/workspace/assessments/222222222222222222222222/take",
      "/workspace/assessments",
      "assessments"
    ]
  ])("provides a stable parent for %s", (pathname, backPath, backLabel) => {
    expect(
      getWorkspacePageNavigationContext({ pathname, organizationId })
    ).toMatchObject({ nested: true, backPath, backLabel });
  });

  it("returns platform audit details to the platform audit list", () => {
    expect(
      getWorkspacePageNavigationContext({
        pathname: "/workspace/platform-audit-logs/333333333333333333333333",
        isPlatformWorkspace: true
      })
    ).toMatchObject({
      scope: "Platform",
      title: "Audit event details",
      backPath: "/workspace/platform-audit-logs",
      backLabel: "platform audit logs"
    });
  });

  it("preserves private viewer context in its back destination", () => {
    expect(
      getWorkspacePageNavigationContext({
        pathname: "/workspace/documents/444444444444444444444444",
        search: "?courseId=222222222222222222222222",
        organizationId
      })
    ).toMatchObject({
      title: "Document viewer",
      backPath: "/workspace/course-materials?courseId=222222222222222222222222"
    });
  });

  it("returns an existing application to the member journey", () => {
    expect(
      getWorkspacePageNavigationContext({
        pathname: "/workspace/apply",
        search: "?path=organization&applicationId=555555555555555555555555",
        organizationId
      })
    ).toMatchObject({
      nested: true,
      backPath: "/workspace/journey",
      backLabel: "your journey"
    });
  });

  it("does not show a parent destination on a top-level page", () => {
    expect(
      getWorkspacePageNavigationContext({
        pathname: "/workspace/courses",
        organizationId
      })
    ).toMatchObject({ nested: false, backPath: null, backLabel: null });
  });
});
