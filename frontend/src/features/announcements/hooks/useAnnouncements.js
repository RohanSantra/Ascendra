import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  archiveAnnouncement,
  createAnnouncement,
  getAnnouncement,
  getAnnouncements,
  publishAnnouncement,
  updateAnnouncement
} from "@/features/announcements/api/announcements.api.js";

/** Centralized query keys for organisation-scoped announcement data. */
export const announcementKeys = {
  all: ["announcements"],

  lists: () => ["announcements", "list"],

  list: (organizationId, filters) => [
    "announcements",
    "list",
    organizationId,
    filters
  ],

  details: () => ["announcements", "detail"],

  detail: (organizationId, announcementId) => [
    "announcements",
    "detail",
    organizationId,
    announcementId
  ]
};

/**
 * Retrieves a paginated announcement list.
 *
 * No previous organisation's data is retained as placeholder data,
 * preventing stale cross-organisation information from appearing
 * during organisation switching.
 */
export function useAnnouncements(filters, options = {}) {
  return useQuery({
    queryKey: announcementKeys.list(filters.organizationId, filters),
    queryFn: () => getAnnouncements(filters),
    enabled: Boolean(filters.organizationId) && (options.enabled ?? true),
    staleTime: 30_000
  });
}

/** Retrieves one announcement by its organisation-scoped identifier. */
export function useAnnouncement(
  { organizationId, announcementId },
  options = {}
) {
  return useQuery({
    queryKey: announcementKeys.detail(organizationId, announcementId),
    queryFn: () =>
      getAnnouncement({
        organizationId,
        announcementId
      }),
    enabled:
      Boolean(organizationId && announcementId) && (options.enabled ?? true),
    staleTime: 30_000
  });
}

/**
 * Creates announcement mutations with consistent cache invalidation.
 * List and detail queries are invalidated after every successful write
 * so lifecycle transitions and edits are reflected across the UI.
 */
function useAnnouncementMutation(mutationFn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: announcementKeys.lists()
        }),
        queryClient.invalidateQueries({
          queryKey: announcementKeys.details()
        })
      ]);

      if (variables?.organizationId) {
        await queryClient.invalidateQueries({
          queryKey: announcementKeys.list(variables.organizationId)
        });
      }
    }
  });
}

/** Creates a new draft announcement. */
export function useCreateAnnouncement() {
  return useAnnouncementMutation(createAnnouncement);
}

/** Updates an existing draft announcement. */
export function useUpdateAnnouncement() {
  return useAnnouncementMutation(updateAnnouncement);
}

/** Publishes a draft announcement. */
export function usePublishAnnouncement() {
  return useAnnouncementMutation(publishAnnouncement);
}

/** Archives an announcement. */
export function useArchiveAnnouncement() {
  return useAnnouncementMutation(archiveAnnouncement);
}
