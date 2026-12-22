import { apiClient } from "@/lib/api/apiClient.js";

import {
  announcementFiltersSchema,
  announcementIdentifierSchema,
  announcementRecordSchema,
  createAnnouncementSchema,
  updateAnnouncementSchema
} from "@/features/announcements/schemas/announcement.schema.js";

/**
 * Normalizes MongoDB identifiers and validates the returned record.
 * Populated creator fields are preserved for display.
 */
function normalizeAnnouncement(item) {
  if (!item) {
    throw new Error("The server returned an empty announcement.");
  }

  const normalized = {
    ...item,
    id: item.id ?? item._id
  };

  return announcementRecordSchema.parse(normalized);
}

/**
 * Retrieves announcements available to the current organisation member.
 *
 * The backend applies role and audience restrictions. Client-side filters
 * must never be treated as authorization controls.
 */
export async function getAnnouncements(filters) {
  const query = announcementFiltersSchema.parse(filters);

  const response = await apiClient.get("/announcements", {
    organizationId: query.organizationId,
    params: {
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      ...(query.status ? { status: query.status } : {}),
      ...(query.audience ? { audience: query.audience } : {})
    }
  });

  if (!Array.isArray(response.data?.data)) {
    throw new Error("The server returned an invalid announcements list.");
  }

  const metadata = response.data?.meta?.pagination ?? response.data?.meta ?? {};

  return {
    items: response.data.data.map(normalizeAnnouncement),
    pagination: {
      page: metadata.page ?? query.page,
      limit: metadata.limit ?? query.limit,
      total: metadata.total ?? 0,
      totalPages: metadata.totalPages ?? 1
    }
  };
}

/** Retrieves one announcement within the selected organisation. */
export async function getAnnouncement({ organizationId, announcementId }) {
  const params = announcementIdentifierSchema.parse({
    organizationId,
    announcementId
  });

  const response = await apiClient.get(
    `/announcements/${params.announcementId}`,
    { organizationId: params.organizationId }
  );

  return normalizeAnnouncement(response.data?.data);
}

/** Creates a draft announcement. */
export async function createAnnouncement({ organizationId, payload }) {
  const parsedPayload = createAnnouncementSchema.parse(payload);

  if (!organizationId) {
    throw new Error("An active organisation is required.");
  }

  const response = await apiClient.post("/announcements", parsedPayload, {
    organizationId
  });

  return normalizeAnnouncement(response.data?.data);
}

/** Updates the content or audience of an existing draft. */
export async function updateAnnouncement({
  organizationId,
  announcementId,
  payload
}) {
  const params = announcementIdentifierSchema.parse({
    organizationId,
    announcementId
  });

  const parsedPayload = updateAnnouncementSchema.parse(payload);

  const response = await apiClient.patch(
    `/announcements/${params.announcementId}`,
    parsedPayload,
    { organizationId: params.organizationId }
  );

  return normalizeAnnouncement(response.data?.data);
}

/**
 * Executes a backend-supported announcement lifecycle transition.
 * The backend remains responsible for validating the current status.
 */
async function transitionAnnouncement({
  organizationId,
  announcementId,
  action
}) {
  const params = announcementIdentifierSchema.parse({
    organizationId,
    announcementId
  });

  if (!["publish", "archive"].includes(action)) {
    throw new Error("Unsupported announcement action.");
  }

  const response = await apiClient.patch(
    `/announcements/${params.announcementId}/${action}`,
    {},
    { organizationId: params.organizationId }
  );

  return normalizeAnnouncement(response.data?.data);
}

/** Publishes a draft announcement. */
export function publishAnnouncement(args) {
  return transitionAnnouncement({ ...args, action: "publish" });
}

/** Archives a draft or published announcement. */
export function archiveAnnouncement(args) {
  return transitionAnnouncement({ ...args, action: "archive" });
}
