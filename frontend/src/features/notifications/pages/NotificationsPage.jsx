import { RequestErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useState } from "react";
import { Link } from "react-router";
import { notificationDestination } from "@/features/notifications/notificationDestination.js";
import {
  Archive,
  BellRing,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { NOTIFICATION_TYPES } from "@/features/notifications/schemas/notification.schema.js";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotification,
  useNotifications,
  useUnreadNotificationCount
} from "@/features/notifications/hooks/useNotifications.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

const TYPE_LABELS = {
  announcement_published: "Announcement",
  course_assigned: "Course assigned",
  enrollment_updated: "Enrollment update",
  assessment_available: "Assessment available",
  assessment_evaluated: "Assessment evaluated",
  general: "General"
};

const STATUS_LABELS = {
  unread: "Unread",
  read: "Read",
  archived: "Archived"
};

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function getActorName(actor) {
  if (!actor || typeof actor !== "object") return null;
  const name = [actor.firstName, actor.lastName].filter(Boolean).join(" ");
  return name || null;
}

function NotificationStatus({ status }) {
  const Icon =
    status === "unread"
      ? BellRing
      : status === "read"
        ? CheckCheck
        : status === "archived"
          ? Archive
          : BellRing;

  return (
    <Badge
      tone={status === "unread" ? "warning" : "neutral"}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon size={13} aria-hidden="true" />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

function NotificationDetail({ organizationId, notificationId, onClose }) {
  const detailQuery = useNotification({ organizationId, notificationId });
  const detailId = `notification-detail-${notificationId}`;

  return (
    <Card
      id={detailId}
      aria-labelledby="notification-detail-title"
      aria-live="polite"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="notification-detail-title" className="text-lg font-semibold">
            Notification details
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Full message and delivery information.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close details
        </Button>
      </div>

      {detailQuery.isPending ? (
        <SectionSkeleton
          label="Loading notification details"
          variant="notificationDetails"
        />
      ) : detailQuery.isError ? (
        <RequestErrorNotice
          title="Could not open this notification"
          error={detailQuery.error}
          onRetry={detailQuery.refetch}
          retrying={detailQuery.isFetching}
        />
      ) : detailQuery.data ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <NotificationStatus status={detailQuery.data.status} />
            <Badge tone="neutral">
              {TYPE_LABELS[detailQuery.data.type] ?? detailQuery.data.type}
            </Badge>
          </div>
          <div>
            <h3 className="text-base font-semibold">
              {detailQuery.data.title}
            </h3>
            <p className="text-muted-foreground mt-2 text-sm leading-6 whitespace-pre-wrap">
              {detailQuery.data.message}
            </p>
          </div>
          <dl className="border-border grid gap-3 border-t pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Received</dt>
              <dd className="mt-1">{formatDate(detailQuery.data.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Read</dt>
              <dd className="mt-1">
                {detailQuery.data.readAt
                  ? formatDate(detailQuery.data.readAt)
                  : "Not read yet"}
              </dd>
            </div>
            {getActorName(detailQuery.data.actor) ? (
              <div>
                <dt className="text-muted-foreground">From</dt>
                <dd className="mt-1">{getActorName(detailQuery.data.actor)}</dd>
              </div>
            ) : null}
            {detailQuery.data.resource?.type ? (
              <div>
                <dt className="text-muted-foreground">Related to</dt>
                <dd className="mt-1 capitalize">
                  {detailQuery.data.resource.type.replaceAll("_", " ")}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </Card>
  );
}

export function NotificationsPage({ accountScope = false }) {
  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );
  const organizationId = accountScope ? null : selectedOrganizationId;
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("notifications");
  const [selectedNotificationId, setSelectedNotificationId] = useState(null);

  const filters = {
    organizationId,
    page,
    limit: 20,
    sortOrder: "desc",
    ...(status ? { status } : {}),
    ...(type ? { type } : {})
  };
  const notificationsQuery = useNotifications(filters);
  const unreadQuery = useUnreadNotificationCount(organizationId);
  const markReadMutation = useMarkNotificationRead();
  const markAllMutation = useMarkAllNotificationsRead();

  const notifications = notificationsQuery.data?.items ?? [];
  const pagination = notificationsQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const unreadCount = unreadQuery.data ?? 0;

  function changeFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  async function handleMarkRead(notificationId) {
    try {
      await markReadMutation.mutateAsync({ organizationId, notificationId });
      toast.success("Notification marked as read.");
    } catch (error) {
      toast.error(
        error?.message || "Unable to mark this notification as read."
      );
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllMutation.mutateAsync({ organizationId });
      toast.success("All notifications marked as read.");
    } catch (error) {
      toast.error(
        error?.message || "Unable to mark all notifications as read."
      );
    }
  }

  if (!organizationId && !accountScope) {
    return (
      <section className="page-tone-rose mx-auto w-full max-w-screen-2xl space-y-6">
        <PageHeader
          eyebrow="Account activity"
          title="Notifications"
          description="Messages and updates help you stay current with your organization."
          icon={BellRing}
        />
        <Card className="text-muted-foreground text-sm">
          Select an organization to view its notifications.
        </Card>
      </section>
    );
  }

  return (
    <section className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
      <PageHeader
        eyebrow="Account activity"
        title="Notifications"
        help={{
          title: "Managing your inbox",
          content:
            "Filter by read status to find unread messages. Mark all as read updates the whole inbox, not just the items on this page."
        }}
        description={
          accountScope
            ? "Personal and platform updates for your account."
            : "Messages and updates for your selected organization."
        }
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
            <Badge
              tone="warning"
              className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap"
              aria-label={`${unreadCount} unread notifications`}
            >
              <BellRing aria-hidden="true" className="size-3.5" />
              {unreadQuery.isPending ? "…" : unreadCount} unread
            </Badge>
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => notificationsQuery.refetch()}
              disabled={notificationsQuery.isFetching}
            >
              <RefreshCw aria-hidden="true" className="size-4" /> Refresh
            </Button>
            <Button
              size="sm"
              className="w-full sm:w-auto"
              onClick={handleMarkAllRead}
              disabled={
                (unreadCount === 0 && !unreadQuery.isError) ||
                markAllMutation.isPending
              }
            >
              <CheckCheck aria-hidden="true" className="size-4" />
              {markAllMutation.isPending ? "Marking all…" : "Mark all as read"}
            </Button>
          </div>
        }
      />

      {unreadQuery.isError && !notificationsQuery.isError ? (
        <RequestErrorNotice
          title="Could not load the unread count"
          error={unreadQuery.error}
          onRetry={unreadQuery.refetch}
          retrying={unreadQuery.isFetching}
        />
      ) : null}

      <section className="min-w-0 space-y-3">
        <div>
          <h2 className="font-semibold">Inbox</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {pagination?.total ?? 0} notification
            {pagination?.total === 1 ? "" : "s"}
            {status ? ` · ${STATUS_LABELS[status]?.toLowerCase()}` : ""}
          </p>
        </div>

        <DataToolbar
          filters={
            <>
              <DataToolbarSelect
                id="notification-status"
                label="Filter notifications by status"
                value={status}
                onChange={(event) =>
                  changeFilter(setStatus, event.target.value)
                }
              >
                <option value="">All statuses</option>
                <option value="unread">Unread</option>
                <option value="read">Read</option>
                <option value="archived">Archived</option>
              </DataToolbarSelect>
              <DataToolbarSelect
                id="notification-type"
                label="Filter notifications by type"
                value={type}
                onChange={(event) => changeFilter(setType, event.target.value)}
              >
                <option value="">All types</option>
                {NOTIFICATION_TYPES.map((notificationType) => (
                  <option key={notificationType} value={notificationType}>
                    {TYPE_LABELS[notificationType] ?? notificationType}
                  </option>
                ))}
              </DataToolbarSelect>
            </>
          }
          resultCount={notifications.length}
          totalCount={pagination?.total}
          resultLabel="notifications"
          isBusy={notificationsQuery.isFetching}
          view={view}
          onViewChange={setView}
          viewLabel="Notification layout"
          hasActiveFilters={Boolean(status || type)}
          onClearFilters={() => {
            setStatus("");
            setType("");
            setPage(1);
          }}
        />

        {notificationsQuery.isPending ? (
          view === "list" ? (
            <TableSkeleton label="Loading notifications" rows={6} columns={5} />
          ) : (
            <SectionSkeleton
              label="Loading notifications"
              variant="notificationCards"
            />
          )
        ) : notificationsQuery.isError ? (
          <RequestErrorNotice
            title="Could not load notifications"
            error={notificationsQuery.error}
            onRetry={notificationsQuery.refetch}
            retrying={notificationsQuery.isFetching}
          />
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications found"
            description={
              status || type
                ? "Try changing the filters to see more notifications."
                : "New messages and organization updates will appear here."
            }
            action={
              status || type ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setStatus("");
                    setType("");
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : view === "list" ? (
          <DataTable
            caption="Notifications"
            minWidth="68rem"
            rows={notifications}
            getRowKey={(notification) => notification.id}
            columns={[
              {
                key: "title",
                label: "Notification",
                rowHeader: true,
                cellClassName: "min-w-56",
                render: (notification) => (
                  <div className="max-w-md min-w-0">
                    <div className="flex items-center gap-2">
                      {notification.status === "unread" ? (
                        <span
                          className="bg-primary size-2 shrink-0 rounded-full"
                          aria-hidden="true"
                        />
                      ) : null}
                      {notificationDestination(notification) ? (
                        <Link
                          className="truncate font-semibold hover:underline"
                          to={notificationDestination(notification)}
                        >
                          {notification.title}
                        </Link>
                      ) : (
                        <span className="truncate font-semibold">
                          {notification.title}
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground mt-1 line-clamp-2 text-xs font-normal">
                      {notification.message}
                    </p>
                  </div>
                )
              },
              {
                key: "type",
                label: "Type",
                render: (notification) =>
                  TYPE_LABELS[notification.type] ?? notification.type
              },
              {
                key: "status",
                label: "Status",
                render: (notification) => (
                  <NotificationStatus status={notification.status} />
                )
              },
              {
                key: "createdAt",
                label: "Received",
                render: (notification) => formatDate(notification.createdAt)
              },
              {
                key: "actions",
                label: "Actions",
                actionMenu: false,
                cellClassName: "min-w-44",
                render: (notification) => {
                  const isMarkingThis =
                    markReadMutation.isPending &&
                    markReadMutation.variables?.notificationId ===
                      notification.id;
                  return (
                    <TableActionsMenu
                      label={`Actions for ${notification.title || "notification"}`}
                      actions={[
                        {
                          label: "View details",
                          onSelect: () =>
                            setSelectedNotificationId(notification.id)
                        },
                        ...(notification.status === "unread"
                          ? [
                              {
                                label: isMarkingThis
                                  ? "Marking as read"
                                  : "Mark as read",
                                onSelect: () => handleMarkRead(notification.id),
                                disabled:
                                  isMarkingThis || markAllMutation.isPending
                              }
                            ]
                          : [])
                      ]}
                    />
                  );
                }
              }
            ]}
          />
        ) : (
          <div className="space-y-3" role="list" aria-label="Notifications">
            {notifications.map((notification) => {
              const isMarkingThis =
                markReadMutation.isPending &&
                markReadMutation.variables?.notificationId === notification.id;

              return (
                <article
                  key={notification.id}
                  role="listitem"
                  className={`rounded-lg border p-4 transition-colors ${
                    notification.status === "unread"
                      ? "border-primary/30 bg-primary/[0.03]"
                      : "border-border bg-background"
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {notification.status === "unread" ? (
                          <span
                            aria-hidden="true"
                            className="bg-primary size-2 rounded-full"
                          />
                        ) : null}
                        <h3 className="font-semibold">
                          {notificationDestination(notification) ? (
                            <Link
                              className="hover:underline"
                              to={notificationDestination(notification)}
                            >
                              {notification.title}
                            </Link>
                          ) : (
                            notification.title
                          )}
                        </h3>
                        <NotificationStatus status={notification.status} />
                        <Badge tone="neutral">
                          {TYPE_LABELS[notification.type] ?? notification.type}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground line-clamp-2 text-sm leading-6">
                        {notification.message}
                      </p>
                      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                        <Clock3 aria-hidden="true" className="size-3.5" />
                        <time dateTime={notification.createdAt}>
                          {formatDate(notification.createdAt)}
                        </time>
                      </p>
                    </div>

                    <div className="flex shrink-0 sm:justify-end">
                      <TableActionsMenu
                        label={`Actions for ${notification.title || "notification"}`}
                        actions={[
                          {
                            label:
                              selectedNotificationId === notification.id
                                ? "Hide details"
                                : "View details",
                            onSelect: () =>
                              setSelectedNotificationId((current) =>
                                current === notification.id
                                  ? null
                                  : notification.id
                              )
                          },
                          ...(notification.status === "unread"
                            ? [
                                {
                                  label: isMarkingThis
                                    ? "Marking as read"
                                    : "Mark as read",
                                  onSelect: () =>
                                    handleMarkRead(notification.id),
                                  disabled:
                                    isMarkingThis || markAllMutation.isPending
                                }
                              ]
                            : [])
                        ]}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!notificationsQuery.isError && notifications.length > 0 ? (
          <nav
            aria-label="Notification pagination"
            className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-4"
          >
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || notificationsQuery.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft aria-hidden="true" className="size-4" /> Previous
            </Button>
            <p className="text-muted-foreground text-sm" aria-live="polite">
              Page {pagination?.page ?? page} of {totalPages}
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || notificationsQuery.isFetching}
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
            >
              Next <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </nav>
        ) : null}
      </section>

      {selectedNotificationId ? (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              setSelectedNotificationId(null);
            }
          }}
          title={"Notification details"}
          busy={false}
          protectChanges={false}
          size="lg"
        >
          <NotificationDetail
            organizationId={organizationId}
            notificationId={selectedNotificationId}
            onClose={() => setSelectedNotificationId(null)}
          />
        </ResponsivePanel>
      ) : null}
    </section>
  );
}
