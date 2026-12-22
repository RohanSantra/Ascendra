import { useUnreadNotificationCount } from "@/features/notifications/hooks/useNotifications.js";

export function NotificationNavigationBadge({
  organizationId,
  enabled = true
}) {
  const unread = useUnreadNotificationCount(organizationId, { enabled });
  if (!Number.isInteger(unread.data) || unread.data <= 0 || unread.isError)
    return null;
  return (
    <span
      aria-hidden="true"
      title={`${unread.data} unread notifications`}
      className="bg-muted text-muted-foreground ml-auto rounded-full px-2 py-0.5 font-mono text-xs"
    >
      {unread.data > 99 ? "99+" : unread.data}
    </span>
  );
}
