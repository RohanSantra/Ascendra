import {
  dashboardKeys,
  useOrganizationDashboardReport,
  usePlatformDashboard
} from "@/features/dashboards/hooks/useDashboards.js";

/** Compatibility key helpers backed by dashboard query-cache identities. */
export const reportKeys = {
  all: dashboardKeys.all,
  organization: dashboardKeys.organization,
  organizationReport: dashboardKeys.organizationReport,
  platform: () => dashboardKeys.platform,
  platformDashboard: dashboardKeys.platformDashboard
};

/** Existing report-page hook alias for one organization aggregate report. */
export const useOrganizationReport = useOrganizationDashboardReport;

/** Existing platform-page hook alias for platform-wide aggregates. */
export { usePlatformDashboard };
