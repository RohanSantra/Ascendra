import { useState } from "react";
import { CalendarDays, ArrowRight } from "@/components/ui/icons.jsx";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { Card } from "@/components/ui/Card.jsx";

/**
 * Formats an activity date into separate date and time labels.
 *
 * @param {string | Date} value - Activity start date.
 * @returns {{ day: string, month: string, weekday: string, time: string } | null}
 */
function formatActivityDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const options = { timeZone: undefined };

  return {
    day: new Intl.DateTimeFormat(undefined, {
      ...options,
      day: "2-digit"
    }).format(date),
    month: new Intl.DateTimeFormat(undefined, {
      ...options,
      month: "short"
    }).format(date),
    weekday: new Intl.DateTimeFormat(undefined, {
      ...options,
      weekday: "short"
    }).format(date),
    time: new Intl.DateTimeFormat(undefined, {
      ...options,
      hour: "numeric",
      minute: "2-digit"
    }).format(date)
  };
}

/**
 * Displays one activity in the upcoming schedule timeline.
 *
 * @param {{ item: object, isLast: boolean }} props - Activity and timeline position.
 * @returns {JSX.Element}
 */
function ActivityItem({ item, isLast }) {
  const date = formatActivityDate(item.startsAt);

  return (
    <div className="relative flex gap-3 sm:gap-4">
      <div className="relative flex w-12 shrink-0 flex-col items-center">
        <div className="border-primary/15 bg-primary/5 flex size-11 flex-col items-center justify-center rounded-xl border">
          {date ? (
            <>
              <span className="text-primary text-xs leading-none font-semibold uppercase">
                {date.month}
              </span>
              <span className="text-foreground mt-0.5 text-lg leading-tight font-semibold tabular-nums">
                {date.day}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          )}
        </div>

        {!isLast && <div className="bg-border absolute top-12 bottom-0 w-px" />}
      </div>

      <div className="flex min-w-0 flex-1 items-start justify-between gap-3 pb-5">
        <div className="min-w-0 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-xs font-medium">
              {date?.weekday ?? "Upcoming"}
            </span>
            <span className="bg-border size-1 rounded-full" />
            <span className="text-muted-foreground text-xs font-medium">
              {date?.time ?? "Time unavailable"}
            </span>
          </div>

          {item.path ? (
            <Link
              className="text-foreground hover:text-primary mt-1.5 block text-sm font-semibold transition-colors"
              to={item.path}
            >
              {item.title}
            </Link>
          ) : (
            <p className="text-foreground mt-1.5 text-sm font-semibold">
              {item.title}
            </p>
          )}
        </div>

        {item.path && (
          <Link
            aria-label={`View ${item.title}`}
            className="text-muted-foreground hover:bg-muted hover:text-primary focus-visible:ring-ring mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            to={item.path}
          >
            <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * Shows the current user's upcoming calendar activities.
 *
 * @returns {JSX.Element}
 */
export function UpcomingActivities({ compact = false }) {
  const { organizationId, role } = useCurrentOrganizationMembership();
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const [now] = useState(() => new Date());

  const query = useQuery({
    queryKey: ["upcoming-activities", organizationId, viewer, role],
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

  const activities = Array.isArray(query.data)
    ? query.data.filter((item) => item.status !== "cancelled")
    : [];

  return (
    <Card className="min-w-0 overflow-hidden rounded-xl p-0">
      <div className="border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`bg-primary/10 text-primary flex shrink-0 items-center justify-center ${compact ? "size-9 rounded-lg" : "size-10 rounded-xl"}`}
          >
            <CalendarDays size={18} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={`text-foreground font-semibold tracking-tight ${compact ? "text-sm" : ""}`}
              >
                {compact ? "Your schedule" : "Upcoming activities"}
              </h2>

              {!query.isPending && !query.isError && (
                <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium tabular-nums">
                  {activities.length}
                </span>
              )}
            </div>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {compact
                ? "Sessions and deadlines over the next 28 days."
                : "Important events and deadlines coming up"}
            </p>
          </div>
        </div>

        {!compact && (
          <Link
            className="text-primary hover:bg-primary/5 focus-visible:ring-ring inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            to="/workspace/calendar"
          >
            View calendar
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>

      <div className="px-4 py-4 sm:px-5">
        {query.isPending ? (
          <div className="space-y-5" role="status">
            {Array.from({ length: 3 }).map((_, index) => (
              <div className="flex animate-pulse gap-3" key={index}>
                <div className="bg-muted size-11 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="bg-muted h-3 w-24 rounded" />
                  <div className="bg-muted h-4 w-2/3 rounded" />
                </div>
              </div>
            ))}
            <span className="sr-only">Loading your schedule…</span>
          </div>
        ) : query.isError ? (
          <div className="flex flex-col items-center py-7 text-center">
            <p className="text-foreground text-sm font-medium">
              Couldn't load your schedule
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              Your upcoming activities are temporarily unavailable.
            </p>
            <button
              className="text-primary hover:bg-primary/5 mt-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
              onClick={() => query.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : activities.length > 0 ? (
          <div>
            {activities.map((item, index) => (
              <ActivityItem
                isLast={index === activities.length - 1}
                item={item}
                key={item._id}
              />
            ))}
          </div>
        ) : (
          <div
            className={`bg-muted/30 flex flex-col items-center rounded-xl px-4 text-center ${compact ? "py-5" : "py-8"}`}
          >
            <div className="bg-background text-muted-foreground mb-3 flex size-11 items-center justify-center rounded-full shadow-sm">
              <CalendarDays size={20} aria-hidden="true" />
            </div>
            <p className="text-foreground text-sm font-semibold">
              Your schedule is clear
            </p>
            <p className="text-muted-foreground mt-1 max-w-xs text-xs leading-relaxed">
              No upcoming activities or deadlines in the next 28 days.
            </p>
            {!compact && (
              <Link
                className="text-primary mt-3 text-sm font-medium hover:underline"
                to="/workspace/calendar"
              >
                Explore calendar{" "}
              </Link>
            )}
          </div>
        )}
      </div>

      {compact && (
        <div className="border-border border-t p-3">
          <Link
            to="/workspace/calendar"
            className="text-primary hover:bg-primary/5 focus-visible:ring-ring flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-2"
          >
            View calendar
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
      {!compact &&
        !query.isPending &&
        !query.isError &&
        activities.length > 0 && (
          <div className="border-border bg-muted/20 border-t px-4 py-3 sm:px-5">
            <p className="text-muted-foreground text-xs">
              Showing up to 5 upcoming activities
            </p>
          </div>
        )}
    </Card>
  );
}
