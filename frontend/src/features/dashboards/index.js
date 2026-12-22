export {
  getOrganizationDashboard,
  getOrganizationDashboardReport,
  getPlatformDashboard
} from "./api/dashboards.api.js";

export {
  dashboardKeys,
  useOrganizationDashboard,
  useOrganizationDashboardReport,
  useOrganizationDashboardReports,
  usePlatformDashboard
} from "./hooks/useDashboards.js";

export {
  DASHBOARD_ROLES,
  ORGANIZATION_DASHBOARD_REPORTS,
  dashboardPeriodQuerySchema,
  organizationDashboardReportKeySchema,
  organizationDashboardReportInputSchema,
  platformDashboardInputSchema,
  dashboardPeriodSchema,
  organizationDashboardReportDataSchema,
  organizationDashboardDataSchema,
  platformDashboardDataSchema
} from "./schemas/dashboard.schema.js";

export { DashboardPage } from "./pages/DashboardPage.jsx";
export { PlatformDashboardPage } from "./pages/PlatformDashboardPage.jsx";
export { CourseManagementDashboardPage } from "./pages/CourseManagementDashboardPage.jsx";
export { OrganizationManagementDashboardPage } from "./pages/OrganizationManagementDashboardPage.jsx";
export { DashboardCharts } from "./components/DashboardCharts.jsx";
