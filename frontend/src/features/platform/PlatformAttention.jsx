import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock3,
  History,
  ShieldAlert
} from "@/components/ui/icons.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { usePendingOrganizationApplications } from "@/features/organizations/hooks/useOrganizationApplications.js";
import { Card } from "@/components/ui/Card.jsx";
import { ListSkeleton } from "@/components/shared/ContentSkeleton.jsx";

/**
 * Platform administrator attention area.
 *
 * Displays:
 * - Pending organization applications.
 * - Recent platform administrative audit events.
 *
 * This component never fetches or displays tenant learning records.
 */

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function ApplicationItem({ application, index }) {
  return (
    <div className="group border-border/70 bg-background/50 hover:border-primary/30 hover:bg-muted/30 flex min-w-0 items-center gap-3 rounded-xl border px-3 py-3 transition-colors">
      <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tabular-nums">
        {String(index + 1).padStart(2, "0")}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-foreground truncate text-sm font-medium">
          {application.name}
        </p>

        <p className="text-muted-foreground mt-0.5 text-xs">
          Pending application
        </p>
      </div>

      <ArrowRight
        className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </div>
  );
}

function AuditEventItem({ event, isLast }) {
  return (
    <div className="relative flex gap-3">
      <div className="flex w-5 shrink-0 flex-col items-center">
        <span className="bg-primary/10 text-primary relative z-10 flex size-5 items-center justify-center rounded-full">
          <span className="bg-primary size-1.5 rounded-full" />
        </span>

        {!isLast && <span className="bg-border absolute top-5 bottom-0 w-px" />}
      </div>

      <div className="min-w-0 flex-1 pb-5">
        <p className="text-foreground text-sm leading-5 [overflow-wrap:anywhere]">
          {event.description}
        </p>

        <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <Clock3 className="size-3 shrink-0" aria-hidden="true" />
          <span>{formatDate(event.occurredAt)}</span>
        </div>
      </div>
    </div>
  );
}

function PanelHeader({ icon: Icon, title, description, count, countLabel }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Icon className="size-4" aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h2 className="text-foreground font-semibold tracking-tight">
            {title}
          </h2>

          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {description}
          </p>
        </div>
      </div>

      {count !== undefined && (
        <div className="shrink-0 text-right">
          <p className="text-foreground text-xl font-semibold tabular-nums">
            {count}
          </p>

          <p className="text-muted-foreground text-xs">{countLabel}</p>
        </div>
      )}
    </div>
  );
}

export function PlatformAttention() {
  const applications = usePendingOrganizationApplications({
    page: 1,
    limit: 5
  });

  const audit = useQuery({
    queryKey: ["platform-audit", "recent"],
    queryFn: async () => {
      const { data } = await apiClient.get("/audit-logs/platform", {
        params: {
          page: 1,
          limit: 5,
          sort: "occurredAt",
          order: "desc"
        }
      });

      if (!Array.isArray(data.data)) {
        throw new Error("Invalid audit response.");
      }

      return data.data;
    }
  });

  const applicationRows = applications.data?.applications ?? [];
  const pendingCount = applications.data?.pagination?.total;

  return (
    <section
      aria-label="Platform operational attention"
      className="grid min-w-0 gap-4 xl:grid-cols-2"
    >
      <Card className="flex min-w-0 flex-col p-4 sm:p-5">
        <PanelHeader
          icon={Building2}
          title="Organization application review"
          description="Review organizations waiting for platform approval."
          count={
            typeof pendingCount === "number"
              ? new Intl.NumberFormat().format(pendingCount)
              : undefined
          }
          countLabel="Pending"
        />

        <div className="border-border my-4 border-t" />

        {applications.isPending ? (
          <ListSkeleton label="Loading application queue" rows={3} />
        ) : applications.isError ? (
          <div
            className="bg-destructive/5 text-muted-foreground rounded-xl p-4 text-sm"
            role="alert"
          >
            The organization application queue is unavailable.
          </div>
        ) : applicationRows.length ? (
          <div className="space-y-2">
            {applicationRows.map((application, index) => (
              <ApplicationItem
                key={application.id}
                application={application}
                index={index}
              />
            ))}
          </div>
        ) : (
          <div className="bg-muted/40 flex min-h-40 flex-col items-center justify-center rounded-xl px-4 text-center">
            <ClipboardCheck
              className="text-muted-foreground size-6"
              aria-hidden="true"
            />

            <p className="text-foreground mt-3 text-sm font-medium">
              No pending applications
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              The application review queue is clear.
            </p>
          </div>
        )}

        <div className="mt-auto pt-5">
          <Link
            to="/workspace/organization-applications"
            className="border-border text-foreground hover:bg-muted/60 focus-visible:ring-ring flex min-h-10 items-center justify-between gap-3 rounded-lg border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
          >
            Review organization applications
            <ArrowUpRight
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
          </Link>
        </div>
      </Card>

      <Card className="flex min-w-0 flex-col p-4 sm:p-5">
        <PanelHeader
          icon={History}
          title="Recent administrative activity"
          description="A recent record of platform-level administrative events."
        />

        <div className="border-border my-4 border-t" />

        {audit.isPending ? (
          <ListSkeleton label="Loading administrative events" rows={3} />
        ) : audit.isError ? (
          <div
            className="bg-destructive/5 text-muted-foreground rounded-xl p-4 text-sm"
            role="alert"
          >
            Recent platform events are unavailable.
          </div>
        ) : audit.data.length ? (
          <div className="min-w-0 pl-0.5">
            {audit.data.map((event, index) => (
              <AuditEventItem
                key={event.id}
                event={event}
                isLast={index === audit.data.length - 1}
              />
            ))}
          </div>
        ) : (
          <div className="bg-muted/40 flex min-h-40 flex-col items-center justify-center rounded-xl px-4 text-center">
            <ShieldAlert
              className="text-muted-foreground size-6"
              aria-hidden="true"
            />

            <p className="text-foreground mt-3 text-sm font-medium">
              No recent administrative events
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              New platform activity will appear here.
            </p>
          </div>
        )}

        <div className="mt-auto pt-5">
          <Link
            to="/workspace/platform-audit-logs"
            className="border-border text-foreground hover:bg-muted/60 focus-visible:ring-ring flex min-h-10 items-center justify-between gap-3 rounded-lg border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
          >
            View platform audit logs
            <ArrowUpRight
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
          </Link>
        </div>
      </Card>
    </section>
  );
}
