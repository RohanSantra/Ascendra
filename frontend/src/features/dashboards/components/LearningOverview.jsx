import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient.js";
import { getLearningAnalytics } from "@/features/reports/api/learningInsights.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { Card } from "@/components/ui/Card.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
export function LearningOverview() {
  const { organizationId, role } = useCurrentOrganizationMembership();
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const [now] = useState(() => new Date());
  const query = useQuery({
    queryKey: ["learning-overview", organizationId, viewer, role],
    enabled: Boolean(organizationId) && ["admin", "trainer"].includes(role),
    queryFn: () =>
      getLearningAnalytics({
        organizationId,
        params: {
          from: new Date(now.getTime() - 90 * 86400000).toISOString(),
          to: now.toISOString(),
          limit: 1
        }
      })
  });
  const calendar = useQuery({
    queryKey: ["upcoming-learning", organizationId, viewer, role],
    enabled: Boolean(organizationId),
    queryFn: async () =>
      (
        await apiClient.get("/calendar/events", {
          organizationId,
          params: {
            from: now.toISOString(),
            to: new Date(now.getTime() + 28 * 86400000).toISOString(),
            page: 1,
            limit: 5
          }
        })
      ).data.data
  });
  return (
    <section
      aria-label="Learning outcomes and upcoming activities"
      className="grid min-w-0 gap-5 xl:grid-cols-2"
    >
      <Card className="min-w-0 space-y-4 p-4 sm:p-5">
        <h2 className="font-semibold">Learning outcomes</h2>
        {query.isPending ? (
          <SectionSkeleton
            label="Loading learning outcomes"
            variant="learningOutcomeMetrics"
          />
        ) : query.isError ? (
          <p role="alert">Learning outcomes are unavailable.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <p className="bg-muted/30 rounded-xl p-3 text-xs leading-5">
              <strong className="text-foreground mr-1 text-lg font-semibold tabular-nums">
                {query.data.summary.completionRate}%
              </strong>
              <span className="text-muted-foreground">
                Enrollment completion
              </span>
            </p>
            <p className="bg-muted/30 rounded-xl p-3 text-xs leading-5">
              <strong className="text-foreground mr-1 text-lg font-semibold tabular-nums">
                {query.data.summary.activeLearners}
              </strong>
              <span className="text-muted-foreground">
                Active learners in 90 days
              </span>
            </p>
            <p className="bg-muted/30 rounded-xl p-3 text-xs leading-5">
              <strong className="text-foreground mr-1 text-lg font-semibold tabular-nums">
                {query.data.summary.certificatesIssued}
              </strong>
              <span className="text-muted-foreground">Valid certificates</span>
            </p>
            <p className="bg-muted/30 rounded-xl p-3 text-xs leading-5">
              <strong className="text-foreground mr-1 text-lg font-semibold tabular-nums">
                {query.data.summary.passRate}%
              </strong>
              <span className="text-muted-foreground">
                Evaluated-attempt pass rate
              </span>
            </p>
          </div>
        )}
        <Link
          className="text-primary inline-flex min-h-10 items-center text-sm font-medium underline-offset-4 hover:underline"
          to="/workspace/learning-insights"
        >
          View participation and learner activity
        </Link>
      </Card>
      <Card className="min-w-0 space-y-4 p-4 sm:p-5">
        <h2 className="font-semibold">Upcoming learning activities</h2>
        {calendar.isPending ? (
          <SectionSkeleton
            label="Loading upcoming activities"
            variant="upcomingActivityRows"
          />
        ) : calendar.isError ? (
          <p role="alert">The schedule is unavailable.</p>
        ) : calendar.data.length ? (
          calendar.data
            .filter((item) => item.status !== "cancelled")
            .map((item) => (
              <p
                className="border-border min-w-0 border-b pb-3 text-sm last:border-0 last:pb-0"
                key={item._id}
              >
                <span className="block font-medium break-words">
                  {item.title}
                </span>
                <span className="text-muted-foreground mt-1 block text-xs">
                  {new Date(item.startsAt).toLocaleString()}
                </span>
              </p>
            ))
        ) : (
          <p className="text-muted-foreground text-sm">
            No activities in the next 28 days.
          </p>
        )}
        <Link
          className="text-primary inline-flex min-h-10 items-center text-sm font-medium underline-offset-4 hover:underline"
          to="/workspace/calendar"
        >
          Open calendar
        </Link>
      </Card>
    </section>
  );
}
