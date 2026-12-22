/**
 * Compatibility exports for existing report consumers. Dashboard endpoints
 * and their request/response validation live in the dashboards feature.
 */
export {
  getOrganizationDashboardReport as getOrganizationReport,
  getPlatformDashboard
} from "@/features/dashboards/api/dashboards.api.js";
