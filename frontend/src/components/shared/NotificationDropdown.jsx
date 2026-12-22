import { useState } from "react";
import { notificationDestination } from "@/features/notifications/notificationDestination.js";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";
import * as Popover from "@radix-ui/react-popover";
import { Link } from "react-router";
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ArrowRight,
  X
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button.jsx";
import { Skeleton } from "@/components/ui/Skeleton.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import {
  useNotifications,
  useUnreadNotificationCount,
  useMarkNotificationRead,
  useMarkAllNotificationsRead
} from "@/features/notifications/hooks/useNotifications.js";

function time(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }).format(date);
}

function NotificationPreviewSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading notifications"
      className="divide-border divide-y"
    >
      <span className="sr-only">Loading notifications</span>
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex min-w-0 items-start gap-3 px-4 py-3.5"
          aria-hidden="true"
        >
          <Skeleton className="mt-0.5 size-8 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2 pt-0.5">
            <Skeleton className="h-3.5 w-3/5 max-w-52" />
            <Skeleton className="h-3 w-full max-w-72" />
            <Skeleton className="h-2.5 w-16" />
          </div>
          <Skeleton className="mt-1 size-2 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Notifications require organization membership; platform status alone grants no access. */
export function NotificationDropdown() {
  const { membership, organizationId } = useCurrentOrganizationMembership();
  const { isPlatformWorkspace } = useWorkspaceScope();
  const account = isPlatformWorkspace || !membership || !organizationId;
  return (
    <OrganizationNotifications
      key={account ? "account" : organizationId}
      organizationId={account ? null : organizationId}
      organizationName={
        account ? "Account & platform updates" : membership.organization.name
      }
    />
  );
}

function OrganizationNotifications({ organizationId, organizationName }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const unread = useUnreadNotificationCount(organizationId);
  const list = useNotifications(
    {
      organizationId,
      page: 1,
      limit: 5,
      sortOrder: "desc",
      ...(filter === "unread" ? { status: "unread" } : {})
    },
    { enabled: open }
  );
  const markOne = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const count =
    !unread.isError && Number.isInteger(unread.data) ? unread.data : null;
  const busy = markOne.isPending || markAll.isPending;
  const hasUnread =
    count > 0 || list.data?.items.some((item) => item.status === "unread");

  async function markRead(notificationId) {
    try {
      await markOne.mutateAsync({ organizationId, notificationId });
    } catch (error) {
      toast.error(error?.message ?? "Unable to mark notification as read.");
    }
  }
  async function markEverythingRead() {
    try {
      await markAll.mutateAsync({ organizationId });
      toast.success("Notifications marked as read.");
    } catch (error) {
      toast.error(error?.message ?? "Unable to update notifications.");
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-foreground relative size-10 rounded-lg p-0 sm:size-9"
          aria-label={
            count === null ? "Notifications" : `Notifications, ${count} unread`
          }
          title="Notifications"
        >
          <Bell size={18} aria-hidden="true" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="border-card bg-destructive text-destructive-foreground absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full border-2 px-1 text-[9px] leading-4 font-semibold"
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={12}
          collisionPadding={12}
          aria-label="Notifications"
          className="border-border bg-popover text-popover-foreground z-50 w-[calc(100vw-1.5rem)] max-w-sm overflow-hidden rounded-2xl border shadow-xl outline-none"
        >
          <div className="border-border flex items-start justify-between gap-3 border-b px-4 py-4">
            <div>
              <h2 className="text-sm font-semibold">
                Notifications{" "}
                {count > 0 && (
                  <span className="bg-primary/10 text-primary ml-1 rounded-md px-1.5 py-0.5 text-[10px]">
                    {count} new
                  </span>
                )}
              </h2>
              <p
                className="text-muted-foreground mt-1 max-w-64 truncate text-[11px]"
                title={organizationName}
              >
                {organizationName}
              </p>
            </div>
            <Popover.Close
              aria-label="Close notifications"
              className="text-muted-foreground hover:bg-accent grid size-7 shrink-0 place-items-center rounded-md"
            >
              <X size={15} aria-hidden="true" />
            </Popover.Close>
          </div>
          <div className="border-border flex items-center justify-between gap-2 border-b px-4 py-2.5">
            <div
              className="bg-muted/70 flex rounded-lg p-0.5"
              role="group"
              aria-label="Notification filters"
            >
              {["all", "unread"].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${filter === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {value === "all" ? "All" : "Unread"}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-primary gap-1 px-1.5 text-[10px]"
              disabled={busy || !hasUnread || list.isError}
              loading={markAll.isPending}
              onClick={markEverythingRead}
            >
              <CheckCheck size={13} aria-hidden="true" />
              Mark all read
            </Button>
          </div>
          <div className="max-h-[min(24rem,55vh)] overflow-y-auto overscroll-contain">
            {list.isPending ? (
              <NotificationPreviewSkeleton />
            ) : list.isError ? (
              <div className="space-y-3 px-5 py-8">
                <p role="alert" className="text-destructive text-xs">
                  {list.error?.message ?? "Unable to load notifications."}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={list.isFetching}
                  onClick={() => {
                    void list.refetch();
                    void unread.refetch();
                  }}
                >
                  Try again
                </Button>
              </div>
            ) : list.data?.items.length ? (
              <ul className="divide-border divide-y">
                {list.data.items.map((item) => (
                  <li
                    key={item.id}
                    className={`flex gap-3 px-4 py-3.5 ${item.status === "unread" ? "bg-primary/[0.03]" : ""}`}
                  >
                    <span className="border-border bg-muted/60 text-primary mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border">
                      <Bell size={14} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xs leading-5 font-semibold">
                          {notificationDestination(item) ? (
                            <Link
                              to={notificationDestination(item)}
                              onClick={() => setOpen(false)}
                              className="hover:underline"
                            >
                              {item.title}
                            </Link>
                          ) : (
                            item.title
                          )}
                        </h3>
                        {item.status === "unread" && (
                          <span
                            role="img"
                            aria-label="Unread"
                            className="bg-primary mt-1.5 size-1.5 shrink-0 rounded-full"
                          />
                        )}
                      </div>
                      <p className="text-muted-foreground mt-1 line-clamp-3 text-[11px] leading-5 whitespace-pre-wrap">
                        {item.message}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <time
                          dateTime={item.createdAt}
                          className="text-muted-foreground text-[10px]"
                        >
                          {time(item.createdAt)}
                        </time>
                        {item.status === "unread" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => markRead(item.id)}
                            aria-label={`Mark ${item.title} as read`}
                            className="text-primary inline-flex items-center gap-1 rounded text-[10px] font-medium hover:underline disabled:opacity-50"
                          >
                            <Check size={12} aria-hidden="true" />
                            {markOne.isPending &&
                            markOne.variables?.notificationId === item.id
                              ? "Updating…"
                              : "Mark as read"}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-10 text-center">
                <span className="bg-muted text-muted-foreground mx-auto mb-3 grid size-11 place-items-center rounded-full">
                  <BellOff size={21} aria-hidden="true" />
                </span>
                <p className="text-sm font-medium">
                  {filter === "unread"
                    ? "You're all caught up"
                    : "No notifications yet"}
                </p>
                <p className="text-muted-foreground mx-auto mt-1 max-w-60 text-xs leading-5">
                  Updates from this organization will appear here.
                </p>
              </div>
            )}
          </div>
          <Popover.Close asChild>
            <Link
              to={
                organizationId
                  ? "/workspace/notifications"
                  : "/workspace/account-notifications"
              }
              className="border-border text-primary hover:bg-accent flex items-center justify-center gap-2 border-t px-4 py-3 text-xs font-semibold transition-colors"
            >
              View all notifications <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
