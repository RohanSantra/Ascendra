import { useDeferredValue, useState } from "react";
import { toast } from "sonner";

import { CatalogManagementPage } from "@/components/shared/CatalogManagementPage.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import {
  useArchiveCompetency,
  useCompetencies,
  useCreateCompetency,
  useUpdateCompetency
} from "@/features/competencies/hooks/useCompetencies.js";

import {
  competencyFormSchema,
  toCatalogPayload
} from "@/features/competencies/schemas/catalog.schema.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/**
 * Competency catalogue management workspace.
 *
 * Organization administrators can create, update, search, filter, and archive
 * competencies within their currently selected organization.
 *
 * All data access remains organization-scoped through the membership-derived
 * organization ID. The backend remains responsible for enforcing authorization
 * and tenant isolation.
 *
 * @name CompetenciesPage
 */
export function CompetenciesPage() {
  const membership = useCurrentOrganizationMembership();

  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const organizationId = membership.organizationId;
  const isOrganizationAdmin = membership.role === "admin";

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);

  // Defer search requests so typing does not trigger a request for every keystroke.
  const deferredSearch = useDeferredValue(search);

  const limit = 20;

  /*
   * Do not fetch catalogue data until organization membership has been
   * resolved and the current member is confirmed as an organization admin.
   */
  const query = useCompetencies({
    organizationId,
    page,
    limit,
    search: deferredSearch,
    status,
    enabled:
      !membership.isPending &&
      !membership.isError &&
      isOrganizationAdmin &&
      Boolean(organizationId)
  });

  const createMutation = useCreateCompetency();
  const updateMutation = useUpdateCompetency();
  const archiveMutation = useArchiveCompetency();

  const isSaving = createMutation.isPending || updateMutation.isPending;

  /**
   * Update a catalogue filter and return pagination to the first page.
   *
   * @param {(value: string) => void} setter
   * @param {string} value
   */
  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  /**
   * Create or update a competency using the shared catalogue payload mapper.
   *
   * Errors are rethrown after notification so the shared catalogue form
   * can retain its existing submission error behavior.
   *
   * @param {Object} values
   * @param {Object|null} editingItem
   */
  async function handleSave(values, editingItem) {
    const payload = toCatalogPayload(values);

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({
          organizationId,
          competencyId: editingItem.id,
          ...payload
        });

        toast.success("Competency updated.");
        return;
      }

      await createMutation.mutateAsync({
        organizationId,
        ...payload
      });

      toast.success("Competency created.");

      // Newly created records should be visible from the first page.
      setPage(1);
    } catch (error) {
      toast.error(error?.message || "Unable to save competency.");
      throw error;
    }
  }

  /**
   * Archive a competency within the current organization.
   *
   * @param {Object} item
   */
  async function handleArchive(item) {
    try {
      await archiveMutation.mutateAsync({
        organizationId,
        competencyId: item.id
      });

      toast.success("Competency archived.");
    } catch (error) {
      toast.error(error?.message || "Unable to archive competency.");
    }
  }

  /*
   * Access states are handled before rendering the catalogue so users
   * without an approved organization-admin membership cannot interact
   * with organization management controls.
   */
  if (membership.isPending) {
    return (
      <SectionSkeleton
        label="Loading competencies"
        variant="competencyCatalog"
      />
    );
  }

  if (membership.isError) {
    return (
      <div
        role="alert"
        className="border-destructive/30 bg-card mx-auto w-full max-w-3xl rounded-2xl border p-5 shadow-sm sm:p-6"
      >
        <h1 className="text-foreground font-semibold">
          Unable to load competency catalogue
        </h1>

        <p className="text-muted-foreground mt-2 text-sm">
          {membership.error?.message ||
            "We couldn't verify your organization access."}
        </p>

        <button
          type="button"
          className="text-primary focus-visible:ring-ring mt-4 text-sm font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          onClick={() => membership.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!selectedOrganizationId || !organizationId) {
    return (
      <div className="border-border bg-card mx-auto w-full max-w-3xl rounded-2xl border p-5 shadow-sm sm:p-6">
        <h1 className="text-foreground font-semibold">Competency catalogue</h1>

        <p className="text-muted-foreground mt-2 text-sm">
          Select an organization to manage its competencies.
        </p>
      </div>
    );
  }

  if (!isOrganizationAdmin) {
    return (
      <div className="border-border bg-card mx-auto w-full max-w-3xl rounded-2xl border p-5 shadow-sm sm:p-6">
        <h1 className="text-foreground font-semibold">Competency catalogue</h1>

        <p className="text-muted-foreground mt-2 text-sm">
          An organization administrator role is required to manage competencies.
        </p>
      </div>
    );
  }

  return (
    <CatalogManagementPage
      title="Competency catalogue"
      description="Define the capability areas used to describe trainer expertise and support competency-based matching."
      noun="Competency"
      items={query.data?.items ?? []}
      pagination={query.data?.pagination}
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      isFetching={query.isFetching}
      onRefresh={() => query.refetch()}
      onSave={handleSave}
      onArchive={handleArchive}
      isSaving={isSaving}
      isArchiving={archiveMutation.isPending}
      schema={competencyFormSchema}
      search={search}
      onSearchChange={(value) => updateFilter(setSearch, value)}
      status={status}
      onStatusChange={(value) => updateFilter(setStatus, value)}
      page={page}
      onPageChange={setPage}
    />
  );
}
