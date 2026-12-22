import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  MapPin,
  MonitorPlay,
  RefreshCw,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourses } from "@/features/courses/hooks/useCourses.js";

/* -------------------------------------------------------------------------- */
/* Constants and date utilities                                                */
/* -------------------------------------------------------------------------- */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const COMPACT_WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const CALENDAR_VIEWS = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
  { value: "agenda", label: "Agenda" }
];

const field =
  "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric"
});

const monthFormatter = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric"
});

const weekdayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long"
});

/**
 * Converts a date into a datetime-local input value using the browser timezone.
 * The returned value intentionally has no timezone suffix because datetime-local
 * represents local wall-clock time.
 */
function localInput(date) {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) return "";

  return new Date(value.getTime() - value.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function sameDay(left, right) {
  const first = new Date(left);
  const second = new Date(right);

  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function startOfDay(date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function startOfMonth(date) {
  const result = startOfDay(date);
  result.setDate(1);
  return result;
}

function startOfWeek(date) {
  const result = startOfDay(date);
  result.setDate(result.getDate() - result.getDay());
  return result;
}

/**
 * Calculates the visible calendar range.
 *
 * Month view includes all 42 cells in its six-week grid. Fetching this complete
 * range ensures that events displayed in adjacent-month cells are not missing.
 */
function getCalendarRange(focus, view) {
  if (view === "month") {
    const from = startOfWeek(startOfMonth(focus));
    const to = new Date(from);
    to.setDate(to.getDate() + 42);

    return { from, to };
  }

  if (view === "agenda") {
    const from = startOfMonth(focus);
    const to = new Date(from);
    to.setMonth(to.getMonth() + 1);

    return { from, to };
  }

  if (view === "week") {
    const from = startOfWeek(focus);
    const to = new Date(from);
    to.setDate(to.getDate() + 7);

    return { from, to };
  }

  const from = startOfDay(focus);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);

  return { from, to };
}

function getPeriodLabel(focus, view) {
  if (view === "month" || view === "agenda") {
    return monthFormatter.format(focus);
  }

  if (view === "day") {
    return dateFormatter.format(focus);
  }

  const from = startOfWeek(focus);
  const to = new Date(from);
  to.setDate(to.getDate() + 6);

  const sameMonth = from.getMonth() === to.getMonth();
  const sameYear = from.getFullYear() === to.getFullYear();

  if (sameMonth) {
    return `${from.getDate()} â€“ ${to.getDate()} ${monthFormatter.format(from)}`;
  }

  if (sameYear) {
    return `${new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short"
    }).format(from)} â€“ ${new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(to)}`;
  }

  return `${dateFormatter.format(from)} â€“ ${dateFormatter.format(to)}`;
}

function getEventTime(item) {
  const options = {
    hour: "numeric",
    minute: "2-digit"
  };

  return {
    start: new Intl.DateTimeFormat(undefined, {
      ...options,
      timeZone: item.timeZone
    }).format(new Date(item.startsAt)),
    end: new Intl.DateTimeFormat(undefined, {
      ...options,
      timeZone: item.timeZone
    }).format(new Date(item.endsAt))
  };
}

function getEventDate(item) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: item.timeZone
  }).format(new Date(item.startsAt));
}

function getErrorMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

function getStatusTone(status) {
  if (status === "cancelled") return "danger";
  if (status === "completed") return "success";
  return "neutral";
}

/* -------------------------------------------------------------------------- */
/* Reusable calendar components                                                */
/* -------------------------------------------------------------------------- */

function CalendarViewSelector({ view, onChange }) {
  return (
    <div
      role="group"
      aria-label="Calendar view"
      className="border-border bg-muted/50 inline-flex w-full items-center gap-1 overflow-x-auto rounded-xl border p-1 sm:w-auto"
    >
      {CALENDAR_VIEWS.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={view === item.value}
          onClick={() => onChange(item.value)}
          className={`min-w-0 flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:flex-none ${
            view === item.value
              ? "bg-background text-foreground ring-border shadow-sm ring-1"
              : "text-muted-foreground hover:bg-background/70 hover:text-foreground"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function CalendarToolbar({ focus, view, onShift, onToday, onViewChange }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-3 sm:flex">
          <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Previous period"
              onClick={() => onShift(-1)}
            >
              <ChevronLeft className="size-4" />
            </Button>

            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Next period"
              onClick={() => onShift(1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div className="col-start-1 row-start-1 min-w-0 sm:order-none">
            <h2 className="text-lg font-semibold tracking-tight break-words sm:text-xl">
              {getPeriodLabel(focus, view)}
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {view === "month"
                ? "Monthly overview"
                : view === "week"
                  ? "Weekly schedule"
                  : view === "day"
                    ? weekdayFormatter.format(focus)
                    : "Upcoming activities"}
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="col-span-2 row-start-2 shrink-0 sm:ml-auto lg:ml-2"
            onClick={onToday}
          >
            Today
          </Button>
        </div>

        <CalendarViewSelector view={view} onChange={onViewChange} />
      </div>
    </Card>
  );
}

function CalendarSummary({ items = [] }) {
  const activeCount = items.filter(
    (item) => item.status !== "cancelled"
  ).length;

  const cancelledCount = items.filter(
    (item) => item.status === "cancelled"
  ).length;

  const readOnlyCount = items.filter((item) => item.readOnly).length;

  const stats = [
    {
      label: "Total activities",
      value: items.length,
      icon: CalendarDays
    },
    {
      label: "Scheduled",
      value: activeCount,
      icon: CheckCircle2
    },
    {
      label: "Cancelled",
      value: cancelledCount,
      icon: XCircle
    },
    {
      label: "Automatic dates",
      value: readOnlyCount,
      icon: RefreshCw
    }
  ];

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {stats.map((stat) => {
        const Icon = stat.icon;

        return (
          <div
            key={stat.label}
            className="border-border bg-card flex min-w-0 items-center gap-3 rounded-xl border px-3 py-3 sm:px-4"
          >
            <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
              <Icon className="size-4" />
            </div>

            <div className="min-w-0">
              <p className="text-xl leading-none font-semibold tabular-nums">
                {stat.value}
              </p>
              <p className="text-muted-foreground mt-1 truncate text-[11px] sm:text-xs">
                {stat.label}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CalendarLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="text-muted-foreground text-xs font-medium">Legend</span>

      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
        <span className="bg-primary size-2 rounded-full" />
        Scheduled
      </span>

      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
        <span className="bg-muted-foreground size-2 rounded-full" />
        Automatic
      </span>

      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
        <span className="bg-destructive size-2 rounded-full" />
        Cancelled
      </span>
    </div>
  );
}

function EventStatus({ status }) {
  return <Badge tone={getStatusTone(status)}>{status || "scheduled"}</Badge>;
}

/* -------------------------------------------------------------------------- */
/* Month calendar                                                              */
/* -------------------------------------------------------------------------- */

function MonthCalendar({ focus, events, onSelectDay, onSelectEvent }) {
  const days = useMemo(() => {
    const first = startOfWeek(startOfMonth(focus));

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(first);
      date.setDate(first.getDate() + index);
      return date;
    });
  }, [focus]);

  const today = new Date();

  return (
    <div className="border-border bg-card overflow-hidden rounded-xl border">
      <div className="border-border bg-muted/40 grid grid-cols-7 border-b">
        {WEEKDAYS.map((day, index) => (
          <div
            key={day}
            className="text-muted-foreground px-1 py-3 text-center text-[11px] font-semibold tracking-wide uppercase sm:text-xs"
          >
            <span className="sm:hidden">{COMPACT_WEEKDAYS[index]}</span>
            <span className="hidden sm:inline">{day}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((date, index) => {
          const dayEvents = events
            .filter((event) => sameDay(event.startsAt, date))
            .sort(
              (a, b) =>
                new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
            );

          const isCurrentMonth = date.getMonth() === focus.getMonth();
          const isToday = sameDay(date, today);
          const visibleEvents = dayEvents.slice(0, 3);
          const overflow = dayEvents.length - visibleEvents.length;

          return (
            <div
              key={date.toISOString()}
              className={`group border-border relative flex min-h-24 min-w-0 flex-col border-r border-b p-1 transition-colors sm:min-h-32 sm:p-2 ${
                isCurrentMonth ? "bg-card" : "bg-muted/20"
              } ${index % 7 === 6 ? "border-r-0" : ""}`}
            >
              <button
                type="button"
                aria-label={`Show activities for ${dateFormatter.format(date)}`}
                onClick={() => onSelectDay(date)}
                className={`focus-visible:outline-ring mb-1 flex size-7 shrink-0 items-center justify-center self-start rounded-full text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isToday
                    ? "bg-primary text-primary-foreground font-semibold"
                    : isCurrentMonth
                      ? "text-foreground hover:bg-muted"
                      : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {date.getDate()}
              </button>

              <div className="min-w-0 space-y-1">
                {visibleEvents.map((event) => (
                  <button
                    key={event._id}
                    type="button"
                    onClick={() => onSelectEvent(event, date)}
                    title={`${event.title} Â· ${getEventTime(event).start}`}
                    className={`focus-visible:outline-ring block w-full min-w-0 truncate rounded-md border px-1.5 py-1 text-left text-[11px] leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 sm:text-xs ${
                      event.status === "cancelled"
                        ? "border-destructive/20 bg-destructive/5 text-muted-foreground line-through"
                        : event.readOnly
                          ? "border-border bg-muted/60 text-muted-foreground hover:bg-muted"
                          : "border-primary/15 bg-primary/10 text-primary hover:bg-primary/15"
                    }`}
                  >
                    <span className="hidden sm:inline">
                      {getEventTime(event).start}{" "}
                    </span>
                    {event.title}
                  </button>
                ))}

                {overflow > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectDay(date)}
                    className="text-muted-foreground hover:bg-muted hover:text-foreground block w-full rounded px-1.5 py-0.5 text-left text-[11px] font-semibold transition-colors sm:text-xs"
                  >
                    +{overflow} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Event details                                                               */
/* -------------------------------------------------------------------------- */

function canManageEvent(item, role) {
  return Boolean(
    item &&
    !item.readOnly &&
    item.status !== "cancelled" &&
    (role === "admin" || (role === "trainer" && item.canManage === true))
  );
}

function EventCard({ item, role, onEdit, onCancel }) {
  const times = getEventTime(item);

  return (
    <article className="group border-border bg-card hover:border-primary/30 min-w-0 rounded-xl border p-4 transition-colors sm:p-5">
      <div className="flex items-start gap-3">
        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
            item.status === "cancelled"
              ? "bg-destructive/10 text-destructive"
              : item.readOnly
                ? "bg-muted text-muted-foreground"
                : "bg-primary/10 text-primary"
          }`}
        >
          {item.readOnly ? (
            <RefreshCw className="size-4" />
          ) : (
            <CalendarDays className="size-4" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 text-sm leading-5 font-semibold break-words">
              {item.title}
            </h3>

            <EventStatus status={item.status} />
          </div>

          {item.course?.title && (
            <p className="text-primary mt-1 text-xs font-medium">
              {item.course.title}
            </p>
          )}

          <p className="text-muted-foreground mt-2 text-xs">
            {getEventDate(item)}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="text-muted-foreground flex min-w-0 items-start gap-2 text-xs">
              <Clock3 className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 break-words">
                {times.start} â€“ {times.end}
                <span className="mt-0.5 block text-[11px]">
                  {item.timeZone}
                </span>
              </span>
            </div>

            {item.location && (
              <div className="text-muted-foreground flex min-w-0 items-start gap-2 text-xs">
                <MapPin className="mt-0.5 size-3.5 shrink-0" />
                <span className="min-w-0 break-words">{item.location}</span>
              </div>
            )}
          </div>

          {item.description && (
            <p className="text-muted-foreground mt-3 text-xs leading-5 break-words whitespace-pre-wrap">
              {item.description}
            </p>
          )}

          <div className="border-border/70 mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
            {item.meetingUrl && item.status !== "cancelled" && (
              <a
                href={item.meetingUrl}
                rel="noreferrer"
                target="_blank"
                className="text-primary hover:bg-primary/10 focus-visible:outline-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <MonitorPlay className="size-3.5" />
                Join meeting
                <ExternalLink className="size-3" />
              </a>
            )}

            {item.readOnly && (
              <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                <span>Automatic {item.source?.type || "system"} date</span>
                {item.path && (
                  <>
                    <span aria-hidden="true">Â·</span>
                    <Link
                      className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
                      to={item.path}
                    >
                      Open source
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </>
                )}
              </div>
            )}

            {canManageEvent(item, role) && (
              <div className="ml-auto flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => onEdit(item)}
                >
                  Edit
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  className="w-full sm:w-auto"
                  onClick={() => onCancel(item)}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Agenda view                                                                 */
/* -------------------------------------------------------------------------- */

function AgendaView({ events, role, onEdit, onCancel }) {
  const groups = useMemo(() => {
    const sorted = [...events].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
    );

    return sorted.reduce((result, event) => {
      const key = new Date(event.startsAt).toDateString();

      if (!result[key]) {
        result[key] = {
          date: new Date(event.startsAt),
          items: []
        };
      }

      result[key].items.push(event);
      return result;
    }, {});
  }, [events]);

  const days = Object.values(groups);

  if (!days.length) {
    return <CalendarEmptyState view="agenda" />;
  }

  return (
    <div className="space-y-6">
      {days.map((group) => (
        <section key={group.date.toDateString()} className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="border-border bg-muted/40 flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border">
              <span className="text-muted-foreground text-[11px] font-semibold uppercase">
                {new Intl.DateTimeFormat(undefined, {
                  month: "short"
                }).format(group.date)}
              </span>
              <span className="text-base leading-none font-semibold">
                {group.date.getDate()}
              </span>
            </div>

            <div className="min-w-0">
              <h3 className="text-sm font-semibold">
                {weekdayFormatter.format(group.date)}
              </h3>
              <p className="text-muted-foreground text-xs">
                {group.items.length}{" "}
                {group.items.length === 1 ? "activity" : "activities"}
              </p>
            </div>

            <div className="bg-border ml-auto h-px min-w-4 flex-1" />
          </div>

          <div className="space-y-3 pl-0 sm:pl-14">
            {group.items.map((event) => (
              <EventCard
                key={event._id}
                item={event}
                role={role}
                onEdit={onEdit}
                onCancel={onCancel}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function CalendarEmptyState({ view }) {
  return (
    <div className="border-border bg-muted/10 rounded-xl border border-dashed px-5 py-14 text-center">
      <div className="border-border bg-background mx-auto flex size-12 items-center justify-center rounded-2xl border shadow-sm">
        <CalendarDays className="text-muted-foreground size-5" />
      </div>

      <h3 className="mt-4 text-sm font-semibold">Nothing scheduled here</h3>

      <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-xs leading-5">
        {view === "agenda"
          ? "There are no activities recorded in this period. Your upcoming training sessions and organization events will appear here."
          : "There are no scheduled activities for this period. Try another date or switch to a different calendar view."}
      </p>
    </div>
  );
}

function CalendarLoadingState() {
  return (
    <div className="space-y-4" aria-label="Loading calendar" role="status">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="border-border bg-muted/40 h-16 animate-pulse rounded-xl border"
          />
        ))}
      </div>

      <div className="border-border overflow-hidden rounded-xl border">
        <div className="bg-muted/50 h-11 animate-pulse" />
        <div className="grid grid-cols-7">
          {Array.from({ length: 42 }, (_, index) => (
            <div
              key={index}
              className="border-border bg-muted/20 h-24 animate-pulse border-r border-b sm:h-28"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main calendar page                                                          */
/* -------------------------------------------------------------------------- */

export function CalendarPage() {
  const { organizationId, role } = useCurrentOrganizationMembership();

  return (
    <Calendar
      key={`${organizationId}:${role}`}
      organizationId={organizationId}
      role={role}
    />
  );
}

function Calendar({ organizationId, role }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const [focus, setFocus] = useState(() => new Date());
  const [view, setView] = useState("month");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [cancel, setCancel] = useState(null);
  const canSchedule = Boolean(
    organizationId && (role === "admin" || role === "trainer")
  );

  const client = useQueryClient();

  const range = useMemo(() => getCalendarRange(focus, view), [focus, view]);

  const query = useQuery({
    queryKey: [
      "calendar",
      organizationId,
      viewer,
      role,
      range.from.toISOString(),
      range.to.toISOString(),
      page
    ],
    queryFn: async () => {
      const result = await apiClient.get("/calendar/events", {
        organizationId,
        params: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          page,
          limit: 100
        }
      });

      return {
        items: result.data.data,
        pagination: result.data.meta
      };
    },
    enabled: Boolean(organizationId)
  });

  const cancellation = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/calendar/events/${cancel._id}/cancel`,
        { expectedRevision: cancel.revision },
        { organizationId }
      ),
    onSuccess: () => {
      setCancel(null);
      client.invalidateQueries({
        queryKey: ["calendar", organizationId]
      });
      toast.success("Event cancelled.");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Unable to cancel this event."));
    }
  });

  const shift = (direction) => {
    const date = new Date(focus);

    if (view === "month" || view === "agenda") {
      date.setDate(1);
      date.setMonth(date.getMonth() + direction);
    } else {
      date.setDate(date.getDate() + direction * (view === "week" ? 7 : 1));
    }

    setFocus(date);
    setPage(1);
  };

  const goToToday = () => {
    setFocus(new Date());
    setPage(1);
  };

  const changeView = (nextView) => {
    setView(nextView);
    setPage(1);
  };

  const selectDay = (date) => {
    setFocus(date);
    setView("day");
    setPage(1);
  };

  const openEvent = (event) => setViewing(event);
  const editEvent = (event) => {
    if (!canManageEvent(event, role)) return;
    setViewing(null);
    setEditing(event);
  };
  const cancelEvent = (event) => {
    if (canManageEvent(event, role)) setCancel(event);
  };

  const items = query.data?.items ?? [];

  return (
    <div className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
      <PageHeader
        eyebrow="Learning calendar"
        title={
          role === "admin"
            ? "Organisation calendar"
            : role === "trainer"
              ? "Training calendar"
              : "Your learning schedule"
        }
        description={
          role === "trainee"
            ? "View your training sessions and deadlines. Your organisation and trainers manage these events."
            : role === "trainer"
              ? "Plan sessions for your own courses and view the organisation's learning schedule."
              : "Manage organisation events and scheduled training activities."
        }
        actions={
          canSchedule && (
            <Button
              type="button"
              onClick={() => setEditing({})}
              className="w-full sm:w-auto"
            >
              <CalendarPlus className="mr-2 size-4" />
              Schedule event
            </Button>
          )
        }
      />

      <CalendarToolbar
        focus={focus}
        view={view}
        onShift={shift}
        onToday={goToToday}
        onViewChange={changeView}
      />

      <QueryState
        query={query}
        label="Loading your calendar"
        variant="calendar"
      >
        {query.isFetching && query.data && (
          <div
            role="status"
            className="text-muted-foreground flex items-center gap-2 text-xs"
          >
            <RefreshCw className="size-3.5 animate-spin" />
            Updating calendarâ€¦
          </div>
        )}

        <CalendarSummary items={items} />

        {view === "month" ? (
          <div className="space-y-3">
            <MonthCalendar
              focus={focus}
              events={items}
              onSelectDay={selectDay}
              onSelectEvent={openEvent}
            />
            <CalendarLegend />
          </div>
        ) : view === "agenda" ? (
          <AgendaView
            events={items}
            role={role}
            onEdit={editEvent}
            onCancel={cancelEvent}
          />
        ) : items.length ? (
          <div className="space-y-3">
            {items
              .slice()
              .sort(
                (a, b) =>
                  new Date(a.startsAt).getTime() -
                  new Date(b.startsAt).getTime()
              )
              .map((event) => (
                <EventCard
                  key={event._id}
                  item={event}
                  role={role}
                  onEdit={editEvent}
                  onCancel={cancelEvent}
                />
              ))}
          </div>
        ) : (
          <CalendarEmptyState view={view} />
        )}

        {query.data?.pagination && (
          <div className="border-border border-t pt-4">
            <Pagination
              page={page}
              {...query.data.pagination}
              onChange={setPage}
              busy={query.isFetching}
            />
          </div>
        )}
      </QueryState>

      <div className="border-border/70 bg-muted/20 flex flex-col gap-2 rounded-xl border px-4 py-3 sm:flex-row sm:items-start">
        <AlertCircle className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        <p className="text-muted-foreground text-xs leading-5">
          Calendar grid dates use your browser timezone. Event details display
          the scheduled timezone. Reminders follow your notification
          preferences.
        </p>
      </div>

      <ResponsivePanel
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
        title="Calendar event details"
        description="View the scheduled activity and its related learning information."
      >
        {viewing && (
          <>
            <EventCard
              item={viewing}
              role={role}
              onEdit={editEvent}
              onCancel={cancelEvent}
            />
            {viewing.course?._id && (
              <Button asChild variant="outline" className="mt-4">
                <Link
                  to={
                    role === "trainee"
                      ? `/workspace/study/${viewing.course._id}`
                      : `/workspace/courses/${viewing.course._id}`
                  }
                >
                  Open course
                </Link>
              </Button>
            )}
          </>
        )}
      </ResponsivePanel>

      {editing &&
        canSchedule &&
        (!editing._id || canManageEvent(editing, role)) && (
          <ResponsivePanel
            open
            onOpenChange={(value) => {
              if (!value) setEditing(null);
            }}
            title={
              editing?._id
                ? "Edit calendar activity"
                : "Schedule a calendar activity"
            }
            busy={false}
            protectChanges
            size="lg"
          >
            <EventForm
              key={editing._id ?? "new"}
              organizationId={organizationId}
              role={role}
              initial={editing}
              onClose={() => setEditing(null)}
            />
          </ResponsivePanel>
        )}

      <ConfirmDialog
        open={Boolean(cancel)}
        onOpenChange={(open) => {
          if (!open) setCancel(null);
        }}
        title="Cancel this event?"
        description="The event will remain in the calendar as cancelled and pending reminders will be suppressed."
        confirmLabel="Cancel event"
        destructive
        pending={cancellation.isPending}
        onConfirm={() => cancellation.mutate()}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Event form                                                                  */
/* -------------------------------------------------------------------------- */

function EventForm({ organizationId, role, initial, onClose }) {
  const [coursePage, setCoursePage] = useState(1);

  const courses = useCourses({
    organizationId,
    page: coursePage,
    limit: 10
  });

  const [data, setData] = useState(() => ({
    title: initial.title ?? "",
    description: initial.description ?? "",
    courseId: initial.course?._id ?? initial.course?.id ?? initial.course ?? "",
    category: initial.category ?? "session",
    startsAt: initial.startsAt ? localInput(initial.startsAt) : "",
    endsAt: initial.endsAt ? localInput(initial.endsAt) : "",
    timeZone:
      initial.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    location: initial.location ?? "",
    meetingUrl: initial.meetingUrl ?? "",
    audience: initial.audience ?? "everyone",
    reminderMinutes: initial.reminderMinutes ?? 30
  }));

  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const startsAt = new Date(data.startsAt);
      const endsAt = new Date(data.endsAt);

      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
        throw new Error("Please provide valid start and end dates.");
      }

      if (endsAt <= startsAt) {
        throw new Error("The end time must be later than the start time.");
      }

      if (role === "trainer" && !data.courseId) {
        throw new Error("Please select a course for this activity.");
      }

      if (data.meetingUrl) {
        let meetingUrl;

        try {
          meetingUrl = new URL(data.meetingUrl);
        } catch {
          throw new Error("Please enter a valid meeting URL.");
        }

        if (meetingUrl.protocol !== "https:") {
          throw new Error("Meeting links must use HTTPS.");
        }
      }

      const event = {
        ...data,
        courseId: data.courseId || null,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString()
      };

      return initial._id
        ? apiClient.put(
            `/calendar/events/${initial._id}`,
            {
              expectedRevision: initial.revision,
              event
            },
            { organizationId }
          )
        : apiClient.post("/calendar/events", event, { organizationId });
    },

    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ["calendar", organizationId]
      });

      toast.success(
        initial._id
          ? "Calendar activity updated."
          : "Calendar activity scheduled."
      );

      onClose();
    }
  });

  const updateField = (name, value) => {
    setData((current) => ({
      ...current,
      [name]: value
    }));
  };

  const input = (
    name,
    label,
    type = "text",
    required = false,
    options = {}
  ) => (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-foreground text-xs font-medium">
        {label}
        {required && <span className="text-destructive ml-1">*</span>}
      </span>

      <input
        className={field}
        type={type}
        required={required}
        value={data[name]}
        maxLength={name === "title" ? 200 : 500}
        placeholder={options.placeholder}
        disabled={options.disabled}
        onChange={(event) => updateField(name, event.target.value)}
      />

      {options.help && (
        <span className="text-muted-foreground block text-[11px] leading-4">
          {options.help}
        </span>
      )}
    </label>
  );

  const selectField = (name, label, values, options = {}) => (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-foreground text-xs font-medium">
        {label}
        {options.required && <span className="text-destructive ml-1">*</span>}
      </span>

      <select
        className={field}
        value={data[name]}
        required={options.required}
        disabled={options.disabled}
        onChange={(event) => {
          const value =
            name === "reminderMinutes"
              ? Number(event.target.value)
              : event.target.value;

          updateField(name, value);
        }}
      >
        {values.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>

      {options.help && (
        <span className="text-muted-foreground block text-[11px] leading-4">
          {options.help}
        </span>
      )}
    </label>
  );

  const courseOptions = courses.data?.items ?? [];
  const initialCourseId =
    initial.course?._id ?? initial.course?.id ?? initial.course ?? "";

  const hasInitialCourse =
    initialCourseId &&
    !courseOptions.some((course) => course.id === initialCourseId);

  return (
    <div className="space-y-5">
      <div className="border-border flex items-start gap-3 border-b pb-4">
        <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <CalendarPlus className="size-5" />
        </div>

        <div className="min-w-0">
          <h2 className="text-base font-semibold">
            {initial._id
              ? "Update activity details"
              : "Create a learning activity"}
          </h2>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Add the activity details, schedule and audience for your
            organization.
          </p>
        </div>
      </div>

      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
      >
        {/* Basic activity information */}
        <section className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Activity information</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Give this activity a clear title and description.
            </p>
          </div>

          {input("title", "Activity title", "text", true, {
            placeholder: "e.g. Advanced React workshop"
          })}

          <label className="block space-y-1.5">
            <span className="text-foreground text-xs font-medium">
              Description
            </span>
            <textarea
              className={`${field} min-h-24 resize-y`}
              rows={4}
              maxLength={3000}
              placeholder="Add details about the activity, what participants should prepare, or any important instructions."
              value={data.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
            />
            <span className="text-muted-foreground block text-right text-[11px]">
              {data.description.length}/3000
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            {selectField("category", "Category", [
              { value: "session", label: "Session" },
              { value: "workshop", label: "Workshop" },
              { value: "deadline", label: "Deadline" },
              { value: "training", label: "Training" },
              { value: "other", label: "Other" }
            ])}

            {selectField("audience", "Audience", [
              { value: "everyone", label: "Everyone" },
              { value: "trainers", label: "Trainers" },
              { value: "trainees", label: "Trainees" }
            ])}
          </div>
        </section>

        <div className="border-border border-t" />

        {/* Course association */}
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold">Course association</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Associate this activity with a course when applicable.
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-foreground text-xs font-medium">
              Course
              {role === "trainer" && (
                <span className="text-destructive ml-1">*</span>
              )}
            </span>

            <select
              className={field}
              required={role === "trainer"}
              value={data.courseId}
              disabled={Boolean(initial._id)}
              onChange={(event) => updateField("courseId", event.target.value)}
            >
              <option value="">Organization event</option>

              {hasInitialCourse && (
                <option value={initialCourseId}>
                  {initial.course?.title || "Current course"}
                </option>
              )}

              {courseOptions.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>

            {initial._id ? (
              <span className="text-muted-foreground block text-[11px] leading-4">
                Course association cannot be changed while editing this event.
              </span>
            ) : (
              <span className="text-muted-foreground block text-[11px] leading-4">
                {role === "trainer"
                  ? "A course is required when scheduling an activity as a trainer."
                  : "Leave this as an organization event if it is not associated with a specific course."}
              </span>
            )}
          </label>

          <QueryState
            query={courses}
            label="Loading course choices"
            variant="calendarCourseChoices"
            rows={2}
          >
            {courses.data?.pagination && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-[11px]">
                  Browse available courses
                </p>

                <Pagination
                  page={coursePage}
                  {...courses.data.pagination}
                  onChange={setCoursePage}
                  busy={courses.isFetching}
                />
              </div>
            )}
          </QueryState>
        </section>

        <div className="border-border border-t" />

        {/* Schedule */}
        <section className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Schedule</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Choose when the activity starts and ends.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {input("startsAt", "Start date and time", "datetime-local", true)}

            {input("endsAt", "End date and time", "datetime-local", true)}
          </div>

          {input("timeZone", "Display timezone (IANA)", "text", true, {
            placeholder: "e.g. Asia/Kolkata",
            help: "Use a valid IANA timezone identifier. Event times are displayed using this timezone."
          })}
        </section>

        <div className="border-border border-t" />

        {/* Location and reminders */}
        <section className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Location and reminders</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Help participants know where to attend and when to prepare.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {input("location", "Location", "text", false, {
              placeholder: "e.g. Training room 2"
            })}

            {input("meetingUrl", "Online meeting URL", "url", false, {
              placeholder: "https://..."
            })}

            {selectField("reminderMinutes", "Reminder", [
              { value: 0, label: "No reminder" },
              { value: 15, label: "15 minutes before" },
              { value: 30, label: "30 minutes before" },
              { value: 60, label: "1 hour before" },
              { value: 1440, label: "1 day before" }
            ])}
          </div>
        </section>

        {mutation.isError && (
          <div
            role="alert"
            className="border-destructive/25 bg-destructive/5 flex items-start gap-2.5 rounded-lg border px-3 py-3"
          >
            <AlertCircle className="text-destructive mt-0.5 size-4 shrink-0" />
            <p className="text-destructive text-sm leading-5">
              {getErrorMessage(
                mutation.error,
                "Unable to save this activity. Please try again."
              )}
            </p>
          </div>
        )}

        <div className="border-border flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Close
          </Button>

          <Button
            type="submit"
            loading={mutation.isPending}
            disabled={mutation.isPending}
          >
            <CalendarPlus className="mr-2 size-4" />
            {initial._id ? "Save changes" : "Schedule activity"}
          </Button>
        </div>
      </form>
    </div>
  );
}
