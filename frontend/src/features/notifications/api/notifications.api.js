import { apiClient } from "@/lib/api/apiClient.js";

import {
  notificationFiltersSchema,
  notificationIdentifierSchema,
  notificationRecordSchema,
  markAllNotificationsReadResultSchema
} from "@/features/notifications/schemas/notification.schema.js";

/**
 * Normalizes MongoDB identifiers and validates notification responses.
 * The actor may be a populated user object or an identifier.
 */
const notificationPath = (organizationId) =>
  organizationId ? "/notifications" : "/account/notifications";

function normalizeNotification(item) {
  if (!item) {
    throw new Error("The server returned an empty notification.");
  }

  return notificationRecordSchema.parse({
    ...item,
    id: item.id ?? item._id
  });
}

/** Retrieves the authenticated member's paginated notifications. */
export async function getNotifications(filters) {
  const query = notificationFiltersSchema.parse(filters);

  const response = await apiClient.get(notificationPath(query.organizationId), {
    organizationId: query.organizationId,
    params: {
      page: query.page,
      limit: query.limit,
      sortOrder: query.sortOrder,
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {})
    }
  });

  if (!Array.isArray(response.data?.data)) {
    throw new Error("The server returned an invalid notification list.");
  }

  const metadata = response.data?.meta?.pagination ?? response.data?.meta ?? {};

  return {
    items: response.data.data.map(normalizeNotification),
    pagination: {
      page: metadata.page ?? query.page,
      limit: metadata.limit ?? query.limit,
      total: metadata.total ?? 0,
      totalPages: metadata.totalPages ?? 1
    }
  };
}

/** Retrieves one notification belonging to the authenticated recipient. */
export async function getNotification({ organizationId, notificationId }) {
  const params = notificationIdentifierSchema.parse({
    organizationId,
    notificationId
  });

  const response = await apiClient.get(
    `${notificationPath(params.organizationId)}/${params.notificationId}`,
    { organizationId: params.organizationId }
  );

  return normalizeNotification(response.data?.data);
}

/** Retrieves the unread notification count for the current recipient. */
export async function getUnreadNotificationCount({ organizationId }) {
  const response = await apiClient.get(
    `${notificationPath(organizationId)}/unread-count`,
    {
      organizationId
    }
  );

  const unreadCount = response.data?.data?.unreadCount;

  if (!Number.isInteger(unreadCount) || unreadCount < 0) {
    throw new Error(
      "The server returned an invalid unread notification count."
    );
  }

  return unreadCount;
}

/** Marks one recipient-owned notification as read. */
export async function markNotificationRead({ organizationId, notificationId }) {
  const params = notificationIdentifierSchema.parse({
    organizationId,
    notificationId
  });

  const response = await apiClient.patch(
    `${notificationPath(params.organizationId)}/${params.notificationId}/read`,
    {},
    { organizationId: params.organizationId }
  );

  return normalizeNotification(response.data?.data);
}

/** Marks all unread notifications for the current recipient as read. */
export async function markAllNotificationsRead({ organizationId }) {
  const response = await apiClient.patch(
    `${notificationPath(organizationId)}/read-all`,
    {},
    { organizationId }
  );

  return markAllNotificationsReadResultSchema.parse(response.data?.data);
}
