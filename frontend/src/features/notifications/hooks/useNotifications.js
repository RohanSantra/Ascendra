import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getNotification,
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead
} from "@/features/notifications/api/notifications.api.js";

/** Centralized organisation-scoped notification query keys. */
export const notificationKeys = {
  all: ["notifications"],

  lists: (organizationId) => ["notifications", "list", organizationId],

  list: (organizationId, filters) => [
    "notifications",
    "list",
    organizationId,
    filters
  ],

  details: (organizationId) => ["notifications", "detail", organizationId],

  detail: (organizationId, notificationId) => [
    "notifications",
    "detail",
    organizationId,
    notificationId
  ],

  unread: (organizationId) => ["notifications", "unread", organizationId]
};

/**
 * Retrieves notifications for the selected organisation.
 * Previous query data is not reused across organisation changes.
 */
export function useNotifications(filters, options = {}) {
  return useQuery({
    queryKey: notificationKeys.list(filters.organizationId, filters),
    queryFn: () => getNotifications(filters),
    enabled: options.enabled ?? true,
    staleTime: 30_000
  });
}

/** Retrieves one notification by its identifier. */
export function useNotification(
  { organizationId, notificationId },
  options = {}
) {
  return useQuery({
    queryKey: notificationKeys.detail(organizationId, notificationId),
    queryFn: () =>
      getNotification({
        organizationId,
        notificationId
      }),
    enabled: Boolean(notificationId) && (options.enabled ?? true),
    staleTime: 30_000
  });
}

/** Retrieves and periodically refreshes the unread count. */
export function useUnreadNotificationCount(organizationId, options = {}) {
  return useQuery({
    queryKey: notificationKeys.unread(organizationId),
    queryFn: () => getUnreadNotificationCount({ organizationId }),
    enabled: options.enabled ?? true,
    refetchInterval: 60_000,
    staleTime: 30_000
  });
}

/**
 * Invalidates notification lists, details and unread counts after
 * read-state changes so all visible notification surfaces stay current.
 */
function useReadMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (_data, variables) => {
      const organizationId = variables?.organizationId;

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: notificationKeys.lists(organizationId)
        }),
        queryClient.invalidateQueries({
          queryKey: notificationKeys.details(organizationId)
        }),
        queryClient.invalidateQueries({
          queryKey: notificationKeys.unread(organizationId)
        })
      ]);
    }
  });
}

/** Marks one notification as read. */
export function useMarkNotificationRead() {
  return useReadMutation(markNotificationRead);
}

/** Marks all notifications as read. */
export function useMarkAllNotificationsRead() {
  return useReadMutation(markAllNotificationsRead);
}
