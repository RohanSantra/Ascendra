import { create } from "zustand";

/**
 * Holds the currently selected organization context.
 *
 * The organization ID is the value used by organization-scoped API requests.
 * The organization object is retained for existing feature pages that need
 * to display organization details or read its ID.
 *
 * This state is only a client-side context hint. The backend independently
 * validates membership, organization status, and role permissions.
 *
 * Selection remains in memory and is reconciled against the authenticated
 * user's approved memberships by OrganizationSwitcher.
 */
export const useOrganizationStore = create((set) => ({
  selectedOrganizationId: null,
  selectedOrganization: null,
  /** Select only a backend-returned approved membership in an active organization. */
  selectMembership: (membership) => {
    if (
      membership?.status !== "approved" ||
      membership.endedAt ||
      membership.organization?.status !== "active" ||
      !membership.organization.id
    )
      return false;
    set({
      selectedOrganizationId: membership.organization.id,
      selectedOrganization: membership.organization
    });
    return true;
  },

  /**
   * Updates the selected organization ID.
   *
   * When the ID changes, clear the previous object until the switcher
   * supplies the matching organization record. This prevents stale
   * organization details from being paired with a new ID.
   *
   * @param {string | null} selectedOrganizationId Organization identifier.
   */
  setSelectedOrganizationId: (selectedOrganizationId) =>
    set((state) => ({
      selectedOrganizationId,
      selectedOrganization:
        state.selectedOrganization?.id === selectedOrganizationId
          ? state.selectedOrganization
          : null
    })),

  /**
   * Selects an organization using a membership-backed organization record.
   *
   * @param {object | null} organization Approved membership organization.
   */
  setSelectedOrganization: (organization) =>
    set({
      selectedOrganizationId: organization?.id ?? null,
      selectedOrganization: organization ?? null
    }),

  /**
   * Clears both representations of the selected organization.
   */
  clearSelectedOrganization: () =>
    set({
      selectedOrganizationId: null,
      selectedOrganization: null
    })
}));
