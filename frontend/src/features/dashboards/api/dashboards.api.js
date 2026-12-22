import { apiClient } from "@/lib/api/apiClient.js";
import {
  dashboardPeriodQuerySchema,
  ORGANIZATION_DASHBOARD_REPORTS,
  organizationDashboardDataSchema,
  organizationDashboardReportDataSchema,
  organizationDashboardReportInputSchema,
  platformDashboardDataSchema,
  platformDashboardInputSchema
} from "@/features/dashboards/schemas/dashboard.schema.js";

/**
 * Retrieves the organization overview DTO from the registered,
 * organisation-scoped administrator endpoint.
 */
export async function getOrganizationDashboard({ organizationId }) {
  if (!organizationId) {
    throw new Error("An organization must be selected.");
  }

  const response = await apiClient.get("/organization-admin/dashboard", {
    organizationId
  });

  return organizationDashboardDataSchema.parse(response.data?.data);
}

/** Retrieves one of the registered organization-admin aggregate reports. */
export async function getOrganizationDashboardReport({
  organizationId,
  reportKey,
  periodMonths = 12,
  signal
}) {
  const input = organizationDashboardReportInputSchema.parse({
    organizationId,
    reportKey,
    periodMonths
  });
  const report = ORGANIZATION_DASHBOARD_REPORTS[input.reportKey];
  const query = dashboardPeriodQuerySchema.parse({
    periodMonths: input.periodMonths
  });
  const response = await apiClient.get(report.endpoint, {
    organizationId: input.organizationId,
    params: query,
    ...(signal && { signal })
  });

  return organizationDashboardReportDataSchema.parse(response.data?.data);
}

/**
 * Retrieves platform-wide aggregates. This endpoint is global, so it
 * deliberately omits organization context and its request header.
 */
export async function getPlatformDashboard({ periodMonths = 12 } = {}) {
  const query = platformDashboardInputSchema.parse({ periodMonths });
  const response = await apiClient.get("/platform-admin/dashboard", {
    params: query
  });

  return platformDashboardDataSchema.parse(response.data?.data);
}
