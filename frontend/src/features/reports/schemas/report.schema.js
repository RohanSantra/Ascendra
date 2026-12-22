import {
  dashboardPeriodQuerySchema,
  ORGANIZATION_DASHBOARD_REPORTS,
  organizationDashboardReportKeySchema
} from "@/features/dashboards/schemas/dashboard.schema.js";

/** Preset periods offered by the report UI; the API accepts any 1–24 months. */
export const REPORT_PERIODS = [3, 6, 12, 24];

/** Legacy report-feature name retained as a dashboard-schema alias. */
export const reportQuerySchema = dashboardPeriodQuerySchema;

/** Legacy export retained for existing report pages and integrations. */
export const ORGANIZATION_REPORTS = ORGANIZATION_DASHBOARD_REPORTS;

/** Validates report keys against registered organization dashboard routes. */
export const organizationReportKeySchema = organizationDashboardReportKeySchema;

/** Legacy platform filter schema alias. */
export const platformDashboardQuerySchema = dashboardPeriodQuerySchema;
