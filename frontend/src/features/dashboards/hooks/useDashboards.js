import { useQueries, useQuery } from "@tanstack/react-query";
import {
  getOrganizationDashboard,
  getOrganizationDashboardReport,
  getPlatformDashboard
} from "@/features/dashboards/api/dashboards.api.js";
import {
  ORGANIZATION_DASHBOARD_REPORTS,
  organizationDashboardReportKeySchema
} from "@/features/dashboards/schemas/dashboard.schema.js";

export const dashboardKeys = {
  all: ["dashboards"],
  organization: (organizationId) => [
    "dashboards",
    "organization",
    organizationId
  ],
  organizationOverview: (organizationId) => [
    ...dashboardKeys.organization(organizationId),
    "overview"
  ],
  organizationReports: (organizationId) => [
    ...dashboardKeys.organization(organizationId),
    "reports"
  ],
  organizationReport: (organizationId, reportKey, periodMonths) => [
    ...dashboardKeys.organizationReports(organizationId),
    reportKey,
    periodMonths
  ],
  platform: ["dashboards", "platform"],
  platformDashboard: (periodMonths) => [...dashboardKeys.platform, periodMonths]
};

/** Retrieves the backend's organization overview DTO. */
export function useOrganizationDashboard({ organizationId, enabled = true }) {
  return useQuery({
    queryKey: dashboardKeys.organizationOverview(organizationId),
    queryFn: () => getOrganizationDashboard({ organizationId }),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 60_000
  });
}

/** Retrieves one organization-admin report without fetching unrelated data. */
export function useOrganizationDashboardReport({
  organizationId,
  reportKey,
  periodMonths = 12,
  refetchInterval = false,
  enabled = true
}) {
  const parsedReportKey = organizationDashboardReportKeySchema.parse(reportKey);

  return useQuery({
    queryKey: dashboardKeys.organizationReport(
      organizationId,
      parsedReportKey,
      periodMonths
    ),
    queryFn: ({ signal }) =>
      getOrganizationDashboardReport({
        organizationId,
        reportKey: parsedReportKey,
        periodMonths,
        signal
      }),
    enabled: Boolean(organizationId && enabled),
    staleTime: 60_000,
    refetchInterval,
    refetchIntervalInBackground: false
  });
}

/**
 * Fetches the complete set of registered organization-admin reports in
 * parallel. Each report remains an independent cache entry and error state.
 */
export function useOrganizationDashboardReports({
  organizationId,
  periodMonths = 12,
  reportKeys = Object.keys(ORGANIZATION_DASHBOARD_REPORTS),
  enabled = true
}) {
  const parsedReportKeys = reportKeys.map((key) =>
    organizationDashboardReportKeySchema.parse(key)
  );
  const queries = useQueries({
    queries: parsedReportKeys.map((reportKey) => ({
      queryKey: dashboardKeys.organizationReport(
        organizationId,
        reportKey,
        periodMonths
      ),
      queryFn: () =>
        getOrganizationDashboardReport({
          organizationId,
          reportKey,
          periodMonths
        }),
      enabled: Boolean(organizationId && enabled),
      staleTime: 60_000
    }))
  });

  return {
    reportKeys: parsedReportKeys,
    queries,
    reports: Object.fromEntries(
      parsedReportKeys.map((reportKey, index) => [reportKey, queries[index]])
    ),
    isPending: queries.some((query) => query.isPending),
    isError: queries.some((query) => query.isError),
    isFetching: queries.some((query) => query.isFetching)
  };
}

/** Retrieves global platform aggregates without organization headers. */
export function usePlatformDashboard({
  periodMonths = 12,
  enabled = true
} = {}) {
  return useQuery({
    queryKey: dashboardKeys.platformDashboard(periodMonths),
    queryFn: () => getPlatformDashboard({ periodMonths }),
    enabled,
    staleTime: 60_000
  });
}
