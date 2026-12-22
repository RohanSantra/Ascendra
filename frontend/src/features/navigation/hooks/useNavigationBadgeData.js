import { useEffect } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { dashboardKeys } from "@/features/dashboards/hooks/useDashboards.js";
import {
  getOrganizationDashboard,
  getPlatformDashboard
} from "@/features/dashboards/api/dashboards.api.js";
import { getNavigationTotal } from "../api/workspaceSearch.api.js";
import {
  organizationBadges,
  platformBadges
} from "../utils/navigationSearch.js";
import { useUnreadNotificationCount } from "@/features/notifications/hooks/useNotifications.js";

/** One shared set of count observers serves desktop, mobile and the command menu. */
export function useNavigationBadgeData(access) {
  const client = useQueryClient();
  const {
    authenticated,
    organizationId,
    role,
    isPlatformWorkspace,
    userId,
    memberships = []
  } = access;
  const accountUnread = useUnreadNotificationCount(null, {
    enabled: authenticated
  });
  const organizationUnread = useUnreadNotificationCount(organizationId, {
    enabled: authenticated && !isPlatformWorkspace && Boolean(organizationId)
  });
  const descriptors = [];
  if (authenticated && isPlatformWorkspace)
    descriptors.push({
      key: dashboardKeys.platformDashboard(12),
      load: () => getPlatformDashboard(),
      map: platformBadges
    });
  if (
    authenticated &&
    !isPlatformWorkspace &&
    organizationId &&
    role === "admin"
  )
    descriptors.push({
      key: dashboardKeys.organizationOverview(organizationId),
      load: () => getOrganizationDashboard({ organizationId }),
      map: organizationBadges
    });
  const total = (key, endpoint, path, label, params = {}, attention = false) =>
    descriptors.push({
      key: ["navigation-badges", access.scope, key],
      load: (signal) =>
        getNavigationTotal({ endpoint, organizationId, params, signal }),
      map: (value) => ({ [path]: { value, label, attention } })
    });
  if (authenticated && !isPlatformWorkspace && organizationId) {
    if (role === "admin")
      total(
        "invitations",
        "/organization-invitations",
        "/workspace/invitations",
        "pending invitations",
        { status: "pending" },
        true
      );
    if (role === "trainer") {
      total("courses", "/courses", "/workspace/courses", "your courses");
      total(
        "evidence",
        "/evidence",
        "/workspace/competency-evidence",
        "your evidence items",
        { verificationStatus: "all" }
      );
    }
    if (role === "trainee") {
      total(
        "enrollments",
        "/enrollments",
        "/workspace/enrollments",
        "your enrollment records"
      );
      total(
        "certificates",
        "/certificates",
        "/workspace/certificates",
        "your issued certificates",
        { status: "issued" }
      );
    }
  }
  const queries = useQueries({
    queries: descriptors.map((descriptor) => ({
      queryKey: descriptor.key,
      queryFn: ({ signal }) => descriptor.load(signal),
      staleTime: 60_000,
      refetchInterval: 60_000,
      refetchIntervalInBackground: false,
      retry: 0
    }))
  });
  useEffect(() => {
    if (!authenticated) return;
    let timer;
    const unsubscribe = client.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action?.type !== "success") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        client.invalidateQueries({
          queryKey: ["navigation-badges", access.scope]
        });
        if (organizationId && role === "admin")
          client.invalidateQueries({
            queryKey: dashboardKeys.organizationOverview(organizationId)
          });
        if (isPlatformWorkspace)
          client.invalidateQueries({ queryKey: dashboardKeys.platform });
      }, 250);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [
    authenticated,
    userId,
    organizationId,
    role,
    isPlatformWorkspace,
    access.scope,
    client
  ]);
  let badges = {};
  if (
    accountUnread.isSuccess &&
    !accountUnread.isError &&
    Number.isInteger(accountUnread.data)
  )
    badges["/workspace/account-notifications"] = {
      value: accountUnread.data,
      label: "unread account notifications",
      attention: true
    };
  if (
    organizationUnread.isSuccess &&
    !organizationUnread.isError &&
    Number.isInteger(organizationUnread.data)
  )
    badges["/workspace/notifications"] = {
      value: organizationUnread.data,
      label: "unread organisation notifications",
      attention: true
    };
  queries.forEach((query, index) => {
    if (query.isSuccess && !query.isError)
      badges = { ...badges, ...descriptors[index].map(query.data) };
  });
  if (authenticated && !isPlatformWorkspace) {
    const pending = memberships.filter(
      (record) =>
        record.status === "pending" &&
        !record.endedAt &&
        record.organization?.status !== "rejected"
    ).length;
    badges["/workspace/journey"] = {
      value: pending,
      label: "applications awaiting review",
      attention: true
    };
  }
  return badges;
}
