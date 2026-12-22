import { useDeferredValue, useState } from "react";
import { toast } from "sonner";

import { CatalogManagementPage } from "@/components/shared/CatalogManagementPage.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import {
  useArchiveSkill,
  useCreateSkill,
  useSkills,
  useUpdateSkill
} from "@/features/skills/hooks/useSkills.js";

import { useCompetencies } from "@/features/competencies/hooks/useCompetencies.js";

import {
  skillFormSchema,
  toCatalogPayload
} from "@/features/competencies/schemas/catalog.schema.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

export function SkillsPage() {
  const membership = useCurrentOrganizationMembership();
  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );
  const organizationId = membership.organizationId;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);

  const deferredSearch = useDeferredValue(search);
  const limit = 20;

  const skillsQuery = useSkills({
    organizationId,
    page,
    limit,
    search: deferredSearch,
    status,
    enabled: membership.role === "admin"
  });

  const competenciesQuery = useCompetencies({
    organizationId,
    page: 1,
    limit: 100,
    status: "active",
    enabled: membership.role === "admin"
  });

  const createMutation = useCreateSkill();
  const updateMutation = useUpdateSkill();
  const archiveMutation = useArchiveSkill();

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  async function handleSave(values, editingItem) {
    const payload = toCatalogPayload(values);

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({
          organizationId,
          skillId: editingItem.id,
          ...payload
        });

        toast.success("Skill updated.");
      } else {
        await createMutation.mutateAsync({
          organizationId,
          ...payload
        });

        toast.success("Skill created.");
        setPage(1);
      }
    } catch (error) {
      toast.error(error?.message || "Unable to save skill.");
      throw error;
    }
  }

  async function handleArchive(item) {
    try {
      await archiveMutation.mutateAsync({
        organizationId,
        skillId: item.id
      });

      toast.success("Skill archived.");
    } catch (error) {
      toast.error(error?.message || "Unable to archive skill.");
    }
  }

  if (membership.isPending) {
    return <SectionSkeleton label="Loading skills" variant="skillsCatalog" />;
  }

  if (membership.isError) {
    return (
      <div
        role="alert"
        className="border-destructive/30 bg-destructive/5 mx-auto w-full max-w-3xl rounded-2xl border p-5 sm:p-6"
      >
        <p className="text-destructive text-sm">
          {membership.error?.message || "Unable to verify organization access."}
        </p>
        <button
          type="button"
          className="text-primary focus-visible:ring-ring mt-3 rounded-sm text-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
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
        <h1 className="text-foreground font-semibold">Skill catalogue</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Select an organization to manage its skills.
        </p>
      </div>
    );
  }

  if (membership.role !== "admin") {
    return (
      <div className="border-border bg-card mx-auto w-full max-w-3xl rounded-2xl border p-5 shadow-sm sm:p-6">
        <h1 className="text-foreground font-semibold">Skill catalogue</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          An organization administrator role is required to manage skills.
        </p>
      </div>
    );
  }

  return (
    <CatalogManagementPage
      title="Skill catalogue"
      description="Manage specific capabilities and associate them with broader competencies. These relationships help describe trainer expertise."
      noun="Skill"
      items={skillsQuery.data?.items ?? []}
      pagination={skillsQuery.data?.pagination}
      isLoading={skillsQuery.isLoading}
      isError={skillsQuery.isError}
      error={skillsQuery.error}
      isFetching={skillsQuery.isFetching}
      onRefresh={() => skillsQuery.refetch()}
      onSave={handleSave}
      onArchive={handleArchive}
      isSaving={createMutation.isPending || updateMutation.isPending}
      isArchiving={archiveMutation.isPending}
      schema={skillFormSchema}
      showCompetencies
      competencyOptions={competenciesQuery.data?.items ?? []}
      search={search}
      onSearchChange={(value) => updateFilter(setSearch, value)}
      status={status}
      onStatusChange={(value) => updateFilter(setStatus, value)}
      page={page}
      onPageChange={setPage}
    />
  );
}
