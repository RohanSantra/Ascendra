import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useDeferredValue, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";
import {
  Archive,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Plus,
  Search,
  Users
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";

import { useCompetencies } from "@/features/competencies/hooks/useCompetencies.js";
import { useSkills } from "@/features/skills/hooks/useSkills.js";

import { TrainingRequirementForm } from "@/features/trainingRequirements/components/TrainingRequirementForm.jsx";

import { requirementStatusLabels } from "@/features/trainingRequirements/schemas/trainingRequirement.schema.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import {
  useArchiveTrainingRequirement,
  useCreateTrainingRequirement,
  useTrainingRequirements,
  useUpdateTrainingRequirement
} from "@/features/trainingRequirements/hooks/useTrainingRequirements.js";

import { useOrganizationStore } from "@/stores/organization.store.js";

/**
 * Formats dates consistently using the browser's local timezone.
 */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium"
      }).format(date);
}

/**
 * Maps requirement lifecycle states to semantic badge tones.
 */
function getStatusTone(status) {
  const tones = {
    draft: "neutral",
    ready: "success",
    matched: "neutral",
    assigned: "success",
    cancelled: "warning",
    archived: "neutral"
  };

  return tones[status] ?? "neutral";
}

/** Resolves a readable lifecycle label. */
function getStatusLabel(status) {
  return requirementStatusLabels[status] ?? status ?? "Unknown";
}

/**
 * Displays a compact summary of the criteria attached to a requirement.
 */
function RequirementSummary({ requirement, compact = false }) {
  const summaries = [
    {
      label: "Competencies",
      value: requirement.competencies?.length ?? 0
    },
    {
      label: "Skills",
      value: requirement.requiredSkills?.length ?? 0
    },
    {
      label: "Qualifications",
      value: requirement.qualificationKeywords?.length ?? 0
    },
    {
      label: "Certifications",
      value: requirement.requiredCertifications?.length ?? 0
    }
  ];

  return (
    <dl
      className={
        compact
          ? "grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4"
          : "grid grid-cols-2 gap-2 sm:grid-cols-4"
      }
    >
      {summaries.map((summary) => (
        <div
          key={summary.label}
          className={compact ? "min-w-0" : "bg-muted/50 min-w-0 rounded-lg p-3"}
        >
          <dt className="text-muted-foreground text-xs">{summary.label}</dt>

          <dd className="text-foreground mt-1 text-sm font-semibold tabular-nums">
            {summary.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Renders a requirement in either grid-card or continuous-row presentation.
 * Lifecycle restrictions are shared between both presentations.
 */
function RequirementCard({
  requirement,
  layout,
  onEdit,
  onArchive,
  onFindTrainers,
  isArchiving
}) {
  const canEdit = ["draft", "ready"].includes(requirement.status);
  const canArchive = !["archived", "assigned"].includes(requirement.status);

  const canFindTrainers = !["archived", "cancelled"].includes(
    requirement.status
  );

  const actions = (canFindTrainers || canEdit || canArchive) && (
    <TableActionsMenu
      label={`Actions for ${requirement.title}`}
      actions={[
        canFindTrainers && {
          label: "Find trainers",
          icon: Users,
          onSelect: () => onFindTrainers(requirement)
        },
        canEdit && {
          label: "Edit",
          icon: Edit3,
          onSelect: () => onEdit(requirement)
        },
        canArchive && {
          label: isArchiving ? "Archiving…" : "Archive",
          icon: Archive,
          disabled: isArchiving,
          onSelect: () => onArchive(requirement)
        }
      ]}
      className="w-full sm:w-auto"
    />
  );

  const metadata = (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
      <span className="inline-flex items-center gap-1.5">
        <CalendarDays size={13} aria-hidden="true" />
        Updated {formatDate(requirement.updatedAt)}
      </span>

      <span>
        Professional experience:{" "}
        <span className="text-foreground font-medium">
          {requirement.minimumExperienceYears ?? 0} years
        </span>
      </span>

      <span>
        Teaching experience:{" "}
        <span className="text-foreground font-medium">
          {requirement.minimumTeachingYears ?? 0} years
        </span>
      </span>
    </div>
  );

  if (layout === "list") {
    return (
      <Card className="hover:border-primary/30 p-4 transition-colors sm:p-5">
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground min-w-0 text-sm font-semibold break-words sm:text-base">
                {requirement.title}
              </h3>

              <Badge tone={getStatusTone(requirement.status)}>
                {getStatusLabel(requirement.status)}
              </Badge>
            </div>

            {requirement.description && (
              <p className="text-muted-foreground text-sm leading-6 whitespace-pre-wrap">
                {requirement.description}
              </p>
            )}

            {metadata}

            <div className="border-border border-t pt-3">
              <RequirementSummary requirement={requirement} compact />
            </div>
          </div>

          <div className="border-border flex flex-wrap gap-2 border-t pt-3 lg:w-auto lg:shrink-0 lg:border-0 lg:pt-0">
            {actions}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="hover:border-primary/30 flex h-full min-w-0 flex-col p-4 transition-colors sm:p-5">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-foreground text-sm leading-6 font-semibold break-words sm:text-base">
            {requirement.title}
          </h3>
        </div>

        <Badge tone={getStatusTone(requirement.status)}>
          {getStatusLabel(requirement.status)}
        </Badge>
      </div>

      {requirement.description ? (
        <p className="text-muted-foreground mt-2 line-clamp-3 text-sm leading-6 whitespace-pre-wrap">
          {requirement.description}
        </p>
      ) : (
        <p className="text-muted-foreground mt-2 text-sm italic">
          No description provided.
        </p>
      )}

      <div className="border-border mt-4 border-t pt-4">
        <p className="text-foreground mb-3 text-xs font-semibold">
          Requirement criteria
        </p>

        <RequirementSummary requirement={requirement} />
      </div>

      <div className="mt-4 space-y-3">
        {metadata}

        <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <span>
            Professional experience:{" "}
            <span className="text-foreground font-medium">
              {requirement.minimumExperienceYears ?? 0} years
            </span>
          </span>

          <span>
            Teaching experience:{" "}
            <span className="text-foreground font-medium">
              {requirement.minimumTeachingYears ?? 0} years
            </span>
          </span>
        </div>
      </div>

      <div className="border-border mt-auto flex flex-wrap gap-2 border-t pt-4">
        {actions}
      </div>
    </Card>
  );
}

/** Displays the organization-selection prompt. */
function NoOrganizationState() {
  return (
    <Card className="flex flex-col items-center px-5 py-12 text-center">
      <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-xl">
        <ClipboardList size={22} aria-hidden="true" />
      </span>

      <h2 className="text-foreground mt-4 text-sm font-semibold">
        Select an organization
      </h2>

      <p className="text-muted-foreground mt-1 max-w-sm text-sm leading-6">
        Select an organization to manage its training requirements.
      </p>
    </Card>
  );
}

/** Displays the empty state for the current filters. */
function EmptyRequirements({ hasFilters, onCreate }) {
  return (
    <Card className="px-5 py-10 text-center sm:py-12">
      <span className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-xl">
        <Search size={21} aria-hidden="true" />
      </span>

      <h2 className="text-foreground mt-4 text-sm font-semibold">
        {hasFilters
          ? "No matching requirements"
          : "No training requirements yet"}
      </h2>

      <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-6">
        {hasFilters
          ? "Try changing your search term or lifecycle filter to find what you are looking for."
          : "Create a requirement to define the competencies, skills and experience your organization needs."}
      </p>

      {!hasFilters && (
        <Button type="button" className="mt-5" onClick={onCreate}>
          <Plus size={15} className="mr-1.5" aria-hidden="true" />
          Create first requirement
        </Button>
      )}
    </Card>
  );
}

export function TrainingRequirementsPage() {
  const navigate = useNavigate();

  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [layout, setLayout] = useCollectionViewMode(
    "training-requirements-table-first",
    "list"
  );
  const [editingRequirement, setEditingRequirement] = useState(null);
  const [isCreating, setIsCreating] = useState(false);

  const deferredSearch = useDeferredValue(search);
  const limit = 10;

  const requirementsQuery = useTrainingRequirements({
    organizationId,
    page,
    limit,
    status: status || undefined,
    search: deferredSearch
  });

  const competenciesQuery = useCompetencies({
    organizationId,
    page: 1,
    limit: 100,
    status: "active"
  });

  const skillsQuery = useSkills({
    organizationId,
    page: 1,
    limit: 100,
    status: "active"
  });

  const createMutation = useCreateTrainingRequirement();
  const updateMutation = useUpdateTrainingRequirement();
  const archiveMutation = useArchiveTrainingRequirement();

  const requirements = requirementsQuery.data?.items ?? [];
  const pagination = requirementsQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);

  const formOpen = isCreating || Boolean(editingRequirement);
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const hasFilters = Boolean(search.trim() || status);

  function closeForm() {
    setIsCreating(false);
    setEditingRequirement(null);
  }

  async function handleSave(payload) {
    try {
      if (editingRequirement) {
        await updateMutation.mutateAsync({
          organizationId,
          requirementId: editingRequirement.id,
          payload
        });

        toast.success("Training requirement updated.");
      } else {
        await createMutation.mutateAsync({
          organizationId,
          payload
        });

        toast.success("Training requirement created.");
      }

      closeForm();
    } catch (error) {
      toast.error(error?.message || "Unable to save the training requirement.");
    }
  }

  async function handleArchive(requirement) {
    const confirmed = await confirmAction(
      `“${requirement.title}” will remain in historical records but will no longer be available for normal matching.`,
      {
        title: "Archive this training requirement?",
        confirmLabel: "Archive requirement",
        destructive: true
      }
    );

    if (!confirmed) return;

    try {
      await archiveMutation.mutateAsync({
        organizationId,
        requirementId: requirement.id
      });

      toast.success("Training requirement archived.");
    } catch (error) {
      toast.error(error?.message || "Unable to archive this requirement.");
    }
  }

  function handleFindTrainers(requirement) {
    // Pass the selected requirement through router state to the matching page.
    navigate("/workspace/matching", {
      state: { requirementId: requirement.id }
    });
  }

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  if (!organizationId) {
    return <NoOrganizationState />;
  }

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organization administration"
        title="Training requirements"
        description="Define the competencies, skills, qualifications and experience needed for each training programme."
        help={{
          title: "Define a need before matching trainers",
          content:
            "Create a requirement that describes the learning outcome, skills and experience your programme needs. Save it, then choose Find trainers to compare candidates against those requirements. Archived requirements remain in history and stop appearing in normal matching."
        }}
      />

      {/* Main actions and view controls. */}
      {!formOpen && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-foreground text-sm font-semibold">
              Requirement directory
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              Review and manage your organization's training needs.
            </p>
          </div>

          <Button
            type="button"
            onClick={() => setIsCreating(true)}
            className="w-full sm:w-auto"
          >
            <Plus size={16} className="mr-1.5" aria-hidden="true" />
            Create requirement
          </Button>
        </div>
      )}

      {/* Create and edit form. */}
      {formOpen && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) closeForm();
          }}
          title={editingRequirement ? "Edit requirement" : "Create requirement"}
          busy={isSaving}
          protectChanges={true}
          size="lg"
        >
          <TrainingRequirementForm
            key={editingRequirement?.id ?? "new-requirement"}
            initialRequirement={editingRequirement}
            competenciesQuery={competenciesQuery}
            skillsQuery={skillsQuery}
            isSubmitting={isSaving}
            onSubmit={handleSave}
            onCancel={closeForm}
          />
        </ResponsivePanel>
      )}

      <DataToolbar
        searchId="requirement-search"
        searchLabel="Search training requirements"
        searchPlaceholder="Search by title or description..."
        searchValue={search}
        onSearchChange={(value) => updateFilter(setSearch, value)}
        filters={
          <DataToolbarSelect
            id="requirement-status-filter"
            label="Filter training requirements by status"
            visibleLabel="Status"
            value={status}
            onChange={(event) => updateFilter(setStatus, event.target.value)}
          >
            <option value="">All statuses</option>
            {Object.entries(requirementStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </DataToolbarSelect>
        }
        resultCount={requirements.length}
        totalCount={pagination?.total ?? requirements.length}
        resultLabel="requirements"
        isBusy={requirementsQuery.isFetching}
        hasActiveFilters={hasFilters}
        onClearFilters={() => {
          setSearch("");
          setStatus("");
          setPage(1);
        }}
        view={layout}
        onViewChange={setLayout}
        viewLabel="Training requirement layout"
      />

      {/* Loading state. */}
      {requirementsQuery.isLoading && (
        <CollectionSkeleton
          label="Loading training requirements"
          view={layout}
          rows={5}
          columns={6}
          cardVariant="trainingRequirementCards"
        />
      )}

      {/* Error state. */}
      {requirementsQuery.isError && (
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <span className="bg-destructive/10 text-destructive flex size-9 shrink-0 items-center justify-center rounded-lg">
              <ClipboardList size={17} aria-hidden="true" />
            </span>

            <div className="min-w-0 flex-1">
              <h3 className="text-foreground text-sm font-semibold">
                Unable to load requirements
              </h3>

              <p role="alert" className="text-destructive mt-1 text-sm">
                {requirementsQuery.error?.message ??
                  "Something went wrong while loading training requirements."}
              </p>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => requirementsQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Empty state. */}
      {!requirementsQuery.isLoading &&
        !requirementsQuery.isError &&
        requirements.length === 0 && (
          <EmptyRequirements
            hasFilters={hasFilters}
            onCreate={() => setIsCreating(true)}
          />
        )}

      {/* Grid or continuous row presentation. */}
      {!requirementsQuery.isLoading &&
        !requirementsQuery.isError &&
        requirements.length > 0 &&
        (layout === "list" ? (
          <DataTable
            caption="Training requirements"
            minWidth="72rem"
            rows={requirements}
            getRowKey={(requirement) => requirement.id}
            columns={[
              {
                key: "title",
                label: "Requirement",
                rowHeader: true,
                width: "14rem",
                render: (requirement) => (
                  <div className="max-w-md min-w-0 space-y-1">
                    <p className="font-semibold">{requirement.title}</p>
                    <p className="text-muted-foreground line-clamp-2 text-xs font-normal">
                      {requirement.description || "No description provided."}
                    </p>
                  </div>
                )
              },
              {
                key: "status",
                label: "Status",
                render: (requirement) => (
                  <Badge tone={getStatusTone(requirement.status)}>
                    {getStatusLabel(requirement.status)}
                  </Badge>
                )
              },
              {
                key: "criteria",
                label: "Criteria",
                cellClassName: "min-w-56",
                render: (requirement) =>
                  `${requirement.competencies?.length ?? 0} competencies · ${requirement.requiredSkills?.length ?? 0} skills · ${requirement.qualificationKeywords?.length ?? 0} qualifications · ${requirement.requiredCertifications?.length ?? 0} certifications`
              },
              {
                key: "experience",
                label: "Experience",
                render: (requirement) =>
                  `${requirement.minimumExperienceYears ?? 0} years professional · ${requirement.minimumTeachingYears ?? 0} years teaching`
              },
              {
                key: "updatedAt",
                label: "Updated",
                render: (requirement) => formatDate(requirement.updatedAt)
              },
              {
                key: "actions",
                label: "Actions",
                cellClassName: "min-w-40",
                render: (requirement) =>
                  requirement.status === "archived" ? null : (
                    <TableActionsMenu
                      label={`Actions for ${requirement.title}`}
                      actions={[
                        !["archived", "cancelled"].includes(
                          requirement.status
                        ) && {
                          label: "Find trainers",
                          icon: Users,
                          onSelect: () => handleFindTrainers(requirement)
                        },
                        ["draft", "ready"].includes(requirement.status) && {
                          label: "Edit",
                          icon: Edit3,
                          onSelect: () => setEditingRequirement(requirement)
                        },
                        !["archived", "assigned"].includes(
                          requirement.status
                        ) && {
                          label: "Archive",
                          icon: Archive,
                          disabled:
                            archiveMutation.isPending &&
                            archiveMutation.variables?.requirementId ===
                              requirement.id,
                          onSelect: () => handleArchive(requirement)
                        }
                      ]}
                    />
                  )
              }
            ]}
          />
        ) : (
          <div
            className="grid gap-4 md:grid-cols-2"
            aria-label="Training requirements cards"
          >
            {requirements.map((requirement) => (
              <RequirementCard
                key={requirement.id}
                requirement={requirement}
                layout="grid"
                onEdit={setEditingRequirement}
                onArchive={handleArchive}
                onFindTrainers={handleFindTrainers}
                isArchiving={
                  archiveMutation.isPending &&
                  archiveMutation.variables?.requirementId === requirement.id
                }
              />
            ))}
          </div>
        ))}

      {/* Pagination. */}
      {!requirementsQuery.isLoading &&
        !requirementsQuery.isError &&
        requirements.length > 0 && (
          <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground text-sm tabular-nums">
              Page {page} of {totalPages}
            </p>

            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button
                type="button"
                variant="outline"
                className="min-h-10"
                disabled={page <= 1 || requirementsQuery.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>

              <Button
                type="button"
                variant="outline"
                className="min-h-10"
                disabled={page >= totalPages || requirementsQuery.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
    </div>
  );
}
