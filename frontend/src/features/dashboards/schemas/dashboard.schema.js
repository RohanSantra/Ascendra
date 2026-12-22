import { z } from "zod";

/** Backend-supported dashboard access roles; authorization remains server-owned. */
export const DASHBOARD_ROLES = ["admin", "platform_admin"];

/** Organization-admin report routes currently registered by the backend. */
export const ORGANIZATION_DASHBOARD_REPORTS = {
  activity: {
    label: "Activity",
    endpoint: "/organization-admin/reports/activity"
  },
  assessmentPerformance: {
    label: "Assessment performance",
    endpoint: "/organization-admin/reports/assessment-performance"
  },
  announcements: {
    label: "Announcements",
    endpoint: "/organization-admin/reports/announcements"
  },
  feedback: {
    label: "Feedback",
    endpoint: "/organization-admin/reports/feedback"
  },
  coursePerformance: {
    label: "Course performance",
    endpoint: "/organization-admin/reports/course-performance"
  },
  matching: {
    label: "Matching",
    endpoint: "/organization-admin/reports/matching"
  },
  evidence: {
    label: "Competency evidence",
    endpoint: "/organization-admin/reports/evidence"
  },
  requirements: {
    label: "Training requirements",
    endpoint: "/organization-admin/reports/requirements"
  },
  trainerPerformance: {
    label: "Trainer performance",
    endpoint: "/organization-admin/reports/trainer-performance"
  },
  learningProgress: {
    label: "Learning progress",
    endpoint: "/organization-admin/reports/learning-progress"
  },
  memberships: {
    label: "Memberships",
    endpoint: "/organization-admin/reports/memberships"
  }
};

/** Validates organization-report selection and period before making requests. */
export const organizationDashboardReportKeySchema = z.enum(
  Object.keys(ORGANIZATION_DASHBOARD_REPORTS)
);

/** Matches the backend's integer period range (1–24 months, default 12). */
export const dashboardPeriodQuerySchema = z
  .object({
    periodMonths: z.coerce.number().int().min(1).max(24).default(12)
  })
  .strict();

/** Validates the role-aware organization report API input. */
export const organizationDashboardReportInputSchema = z
  .object({
    organizationId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "A valid organization ID is required."),
    reportKey: organizationDashboardReportKeySchema,
    periodMonths: dashboardPeriodQuerySchema.shape.periodMonths
  })
  .strict();

/** Validates platform-dashboard API input without organization context. */
export const platformDashboardInputSchema = z
  .object({
    periodMonths: dashboardPeriodQuerySchema.shape.periodMonths
  })
  .strict();

const dashboardDateSchema = z.union([z.string(), z.date()]);
const countMapSchema = z.record(z.string(), z.number().nonnegative());

/** Common metadata returned by aggregate dashboard/report endpoints. */
export const dashboardPeriodSchema = z
  .object({
    months: z.number().int().min(1).max(24).optional(),
    startDate: dashboardDateSchema.optional(),
    endDate: dashboardDateSchema.optional()
  })
  .passthrough();

/**
 * Report payload contract shared by the backend's distinct report DTOs.
 * Individual report fields are retained with passthrough because each
 * endpoint has its own aggregate shape and no report is paginated.
 */
export const organizationDashboardReportDataSchema = z
  .object({
    generatedAt: dashboardDateSchema,
    period: dashboardPeriodSchema
  })
  .passthrough();

/** Validates aggregate metrics returned by the organization dashboard service. */
export const organizationDashboardDataSchema = z
  .object({
    generatedAt: dashboardDateSchema,
    overview: z
      .object({
        totalMemberships: z.number().nonnegative(),
        totalTrainers: z.number().nonnegative(),
        totalTrainees: z.number().nonnegative(),
        approvedTrainers: z.number().nonnegative(),
        pendingTrainerApprovals: z.number().nonnegative(),
        activeCourses: z.number().nonnegative(),
        completedCourses: z.number().nonnegative(),
        activeEnrollments: z.number().nonnegative(),
        completedEnrollments: z.number().nonnegative()
      })
      .passthrough(),
    memberships: z.object({ total: z.number().nonnegative() }).passthrough(),
    trainers: z.object({ total: z.number().nonnegative() }).passthrough(),
    competencies: z.object({ total: z.number().nonnegative() }).passthrough(),
    skills: z.object({ total: z.number().nonnegative() }).passthrough(),
    competencyEvidence: z
      .object({ total: z.number().nonnegative() })
      .passthrough(),
    trainingRequirements: z
      .object({ total: z.number().nonnegative() })
      .passthrough(),
    matching: z.object({ totalRuns: z.number().nonnegative() }).passthrough(),
    trainerAssignments: z
      .object({ total: z.number().nonnegative() })
      .passthrough(),
    courses: z.object({ total: z.number().nonnegative() }).passthrough(),
    courseMaterials: z
      .object({ total: z.number().nonnegative() })
      .passthrough(),
    enrollments: z.object({ total: z.number().nonnegative() }).passthrough(),
    assessments: z
      .object({ totalVersions: z.number().nonnegative() })
      .passthrough(),
    assessmentAttempts: z
      .object({ total: z.number().nonnegative() })
      .passthrough(),
    learningProgress: z
      .object({ total: z.number().nonnegative() })
      .passthrough(),
    feedback: z.object({ total: z.number().nonnegative() }).passthrough(),
    announcements: z.object({ total: z.number().nonnegative() }).passthrough(),
    notifications: z.object({ total: z.number().nonnegative() }).passthrough()
  })
  .passthrough();

const monthlyCountSchema = z
  .object({
    period: z.string(),
    count: z.number().nonnegative()
  })
  .passthrough();

/** Validates the platform-only aggregate DTO and its registration trends. */
export const platformDashboardDataSchema = z
  .object({
    generatedAt: dashboardDateSchema,
    period: dashboardPeriodSchema,
    overview: z
      .object({
        totalOrganizations: z.number().nonnegative(),
        totalUsers: z.number().nonnegative(),
        totalMemberships: z.number().nonnegative(),
        totalPlatformAdmins: z.number().nonnegative()
      })
      .passthrough(),
    organizations: z.object({ lifecycle: countMapSchema }).passthrough(),
    users: z
      .object({
        status: countMapSchema,
        platformRoles: countMapSchema
      })
      .passthrough(),
    memberships: z
      .object({
        total: z.number().nonnegative(),
        roles: z.record(z.string(), countMapSchema)
      })
      .passthrough(),
    registrationTrends: z
      .object({
        organizations: z.array(monthlyCountSchema),
        users: z.array(monthlyCountSchema)
      })
      .passthrough()
  })
  .passthrough();
