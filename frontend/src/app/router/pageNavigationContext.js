import {
  platformNavigation,
  platformNavigationSections
} from "./platformNavigation.js";
import {
  workspaceNavigation,
  workspaceNavigationSections
} from "./routeConfig.js";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function findNavigationItem(pathname, items) {
  return items
    .filter(
      (item) =>
        item.path === pathname ||
        (item.path !== "/workspace" && pathname.startsWith(`${item.path}/`)) ||
        item.matchPaths?.some((path) => pathname.startsWith(path))
    )
    .sort((left, right) => right.path.length - left.path.length)[0];
}

function privateViewerParent(pathname, params, isPlatformWorkspace) {
  if (
    !pathname.startsWith("/workspace/documents/") &&
    !pathname.startsWith("/workspace/videos/")
  )
    return null;

  const memberId = params.get("memberId");
  const applicationId = params.get("applicationId");
  const courseId = params.get("courseId");

  if (memberId && OBJECT_ID_PATTERN.test(memberId)) {
    return {
      path: `/workspace/members/${memberId}`,
      label: "member details"
    };
  }
  if (courseId && OBJECT_ID_PATTERN.test(courseId)) {
    return {
      path: `/workspace/course-materials?courseId=${encodeURIComponent(courseId)}`,
      label: "course materials"
    };
  }
  if (applicationId && OBJECT_ID_PATTERN.test(applicationId)) {
    return isPlatformWorkspace
      ? {
          path: `/workspace/organization-applications?applicationId=${encodeURIComponent(applicationId)}`,
          label: "organization applications"
        }
      : {
          path: `/workspace/apply?path=organization&applicationId=${encodeURIComponent(applicationId)}`,
          label: "your journey"
        };
  }

  return { path: "/workspace/professional-profile", label: "your profile" };
}

function parentPage(pathname, params, item, isPlatformWorkspace) {
  const viewerParent = privateViewerParent(
    pathname,
    params,
    isPlatformWorkspace
  );
  if (viewerParent) return viewerParent;

  const curriculum = pathname.match(
    /^\/workspace\/courses\/([^/]+)\/curriculum$/
  );
  if (curriculum) {
    return {
      path: `/workspace/courses/${curriculum[1]}`,
      label: "course details"
    };
  }

  if (/^\/workspace\/courses\/[^/]+$/.test(pathname)) {
    return { path: "/workspace/courses", label: "courses" };
  }
  if (/^\/workspace\/course-catalogue\/[^/]+$/.test(pathname)) {
    return { path: "/workspace/course-catalogue", label: "course catalogue" };
  }
  if (/^\/workspace\/study\/[^/]+$/.test(pathname)) {
    return { path: "/workspace/my-learning", label: "my learning" };
  }
  if (/^\/workspace\/members\/[^/]+$/.test(pathname)) {
    return { path: "/workspace/members", label: "organization members" };
  }
  if (/^\/workspace\/audit-logs\/[^/]+$/.test(pathname)) {
    return { path: "/workspace/audit-logs", label: "audit logs" };
  }
  if (/^\/workspace\/platform-audit-logs\/[^/]+$/.test(pathname)) {
    return {
      path: "/workspace/platform-audit-logs",
      label: "platform audit logs"
    };
  }
  if (pathname === "/workspace/apply" && params.has("applicationId")) {
    return { path: "/workspace/journey", label: "your journey" };
  }
  if (pathname === "/workspace/change-password") {
    return { path: "/workspace/account-settings", label: "account settings" };
  }
  if (item && item.path !== pathname) {
    return { path: item.path, label: item.label.toLowerCase() };
  }
  return null;
}

function pageTitle(pathname, item, parent, params) {
  if (pathname.startsWith("/workspace/documents/")) return "Document viewer";
  if (pathname.startsWith("/workspace/videos/")) return "Video player";
  if (pathname === "/workspace/apply" && params.has("applicationId"))
    return "Organization application";
  if (!parent) {
    if (pathname.endsWith("/change-password")) return "Change password";
    if (pathname.startsWith("/workspace/documents/")) return "Document viewer";
    if (pathname.startsWith("/workspace/videos/")) return "Video player";
    return item?.label ?? "Workspace";
  }

  if (pathname.startsWith("/workspace/study/")) return "Course study";
  if (pathname.endsWith("/take")) return "Take assessment";
  if (
    pathname.includes("/audit-logs/") ||
    pathname.includes("/platform-audit-logs/")
  )
    return "Audit event details";
  if (pathname.includes("/members/")) return "Member details";
  if (pathname.endsWith("/curriculum")) return "Curriculum builder";
  if (pathname.includes("/course-catalogue/")) return "Course preview";
  if (pathname.startsWith("/workspace/courses/")) return "Course details";
  return item?.label ?? "Workspace";
}

/** Resolve a page's stable parent destination for the workspace header. */
export function getWorkspacePageNavigationContext({
  pathname,
  search = "",
  organizationId = null,
  isPlatformWorkspace = false
}) {
  const params = new URLSearchParams(search);
  const navigation = isPlatformWorkspace
    ? platformNavigation
    : workspaceNavigation;
  const sections = isPlatformWorkspace
    ? platformNavigationSections
    : workspaceNavigationSections;
  const item = findNavigationItem(pathname, navigation);

  if (pathname === "/workspace" && !organizationId) {
    return {
      scope: "My account",
      home: "/workspace",
      item,
      nested: false,
      title: "My dashboard",
      backPath: null,
      backLabel: null
    };
  }

  const parent = parentPage(pathname, params, item, isPlatformWorkspace);
  const section = sections.find((group) =>
    group.paths?.some(
      (path) => `/workspace${path ? `/${path}` : ""}` === item?.path
    )
  );

  const accountScope =
    !isPlatformWorkspace &&
    (section?.scope === "account" || pathname === "/workspace/change-password");
  const scope = isPlatformWorkspace
    ? "Platform"
    : accountScope
      ? "My account"
      : "Workspace";
  const home = isPlatformWorkspace
    ? "/workspace/platform-dashboard"
    : accountScope
      ? "/workspace"
      : "/workspace";

  return {
    scope,
    home,
    item,
    nested: Boolean(parent),
    title: pageTitle(pathname, item, parent, params),
    backPath: parent?.path ?? null,
    backLabel: parent?.label ?? null
  };
}
