import { EmptyState } from "./EmptyState.jsx";
import { useState } from "react";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { TableSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const EMPTY_FORM = {
  name: "",
  slug: "",
  description: "",
  category: "",
  competencies: []
};

/**
 * Reusable field for catalogue creation and editing.
 *
 * Supports text inputs and multiline descriptions while keeping labels,
 * validation messages, and character limits consistent.
 *
 * @name CatalogField
 */
function CatalogField({
  label,
  name,
  value,
  onChange,
  error,
  multiline = false,
  maxLength,
  placeholder,
  required = false,
  hint
}) {
  const commonProps = {
    id: name,
    name,
    "aria-label": label,
    value,
    onChange: (event) => onChange(event.target.value),
    maxLength,
    placeholder,
    required,
    "aria-invalid": Boolean(error),
    "aria-describedby": error
      ? `${name}-error`
      : hint
        ? `${name}-hint`
        : undefined,
    className:
      "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring w-full rounded-xl border px-3.5 py-3 text-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={name} className="text-foreground text-sm font-medium">
          {label}
          {required && (
            <span aria-hidden="true" className="text-destructive ml-1">
              *
            </span>
          )}
        </label>

        {maxLength && (
          <span className="text-muted-foreground text-xs tabular-nums">
            {value.length}/{maxLength}
          </span>
        )}
      </div>

      {multiline ? (
        <textarea
          {...commonProps}
          rows={4}
          className={`${commonProps.className} min-h-28 resize-y`}
        />
      ) : (
        <input {...commonProps} />
      )}

      {error ? (
        <p
          id={`${name}-error`}
          className="text-destructive text-xs"
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Small section heading used inside the catalogue form.
 *
 * @name FormSectionHeading
 */
function FormSectionHeading({ number, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
        {number}
      </span>

      <div className="min-w-0">
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>
        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
          {description}
        </p>
      </div>
    </div>
  );
}

/**
 * Catalogue record status indicator.
 *
 * @name CatalogStatus
 */
function CatalogStatus({ status }) {
  const isArchived = status === "archived";

  return (
    <Badge tone={isArchived ? "neutral" : "success"}>
      {isArchived ? "Archived" : "Active"}
    </Badge>
  );
}

/**
 * Formats competency relationships for display.
 *
 * @name getCompetencyLabel
 */
function getCompetencyLabel(competency) {
  if (typeof competency === "string") {
    return competency;
  }

  return competency?.name ?? "Competency";
}

/**
 * Gets a stable identifier for a competency relationship.
 *
 * @name getCompetencyId
 */
function getCompetencyId(competency) {
  if (typeof competency === "string") {
    return competency;
  }

  return competency?.id ?? competency?._id;
}

/**
 * Displays associated competencies when the catalogue type supports them.
 *
 * @name CompetencyRelationships
 */
function CompetencyRelationships({ competencies = [] }) {
  if (!Array.isArray(competencies) || competencies.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {competencies.map((competency, index) => (
        <Badge key={getCompetencyId(competency) ?? index} tone="neutral">
          {getCompetencyLabel(competency)}
        </Badge>
      ))}
    </div>
  );
}

/**
 * Reusable catalogue record content.
 *
 * Shared by the grid and row layouts so both views display the same
 * record information and relationship metadata.
 *
 * @name CatalogItemContent
 */
function CatalogItemContent({ item, showCompetencies }) {
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-foreground min-w-0 text-base leading-snug font-semibold break-words">
          {item.name}
        </h3>

        <CatalogStatus status={item.status} />
      </div>

      {item.slug && (
        <p className="text-muted-foreground font-mono text-xs break-all">
          {item.slug}
        </p>
      )}

      {item.description && (
        <p className="text-muted-foreground line-clamp-3 text-sm leading-relaxed whitespace-pre-wrap">
          {item.description}
        </p>
      )}

      {item.category && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-xs font-medium">
            Category
          </span>
          <Badge tone="neutral">{item.category}</Badge>
        </div>
      )}

      {showCompetencies && (
        <CompetencyRelationships competencies={item.competencies} />
      )}
    </div>
  );
}

/**
 * Catalogue record actions.
 *
 * @name CatalogItemActions
 */
function CatalogItemActions({ item, onEdit, onRequestArchive }) {
  if (item.status === "archived") {
    return (
      <span className="text-muted-foreground text-xs">
        Archived records cannot be edited.
      </span>
    );
  }

  return (
    <TableActionsMenu
      label={`Actions for ${item.name}`}
      primary={
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onEdit(item)}
        >
          Edit
        </Button>
      }
      actions={[
        {
          label: "Archive",
          danger: true,
          onSelect: () => onRequestArchive(item)
        }
      ]}
    />
  );
}

/**
 * Reusable catalogue management workspace.
 *
 * Supports catalogue creation, editing, searching, filtering, pagination,
 * archive confirmation, and optional competency relationships.
 *
 * The component delegates persistence and authorization to the supplied
 * page-level handlers. It does not perform direct API requests.
 *
 * @name CatalogManagementPage
 */
export function CatalogManagementPage({
  title,
  description,
  noun,
  items = [],
  pagination,
  isLoading,
  isError,
  error,
  isFetching,
  onRefresh,
  onSave,
  onArchive,
  isSaving,
  isArchiving,
  schema,
  competencyOptions = [],
  showCompetencies = false,
  search,
  onSearchChange,
  status,
  onStatusChange,
  page,
  onPageChange
}) {
  const [editingItem, setEditingItemState] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formOpen, setFormOpen] = useState(false);
  const [view, setView] = useCollectionViewMode(
    `catalog-${noun.toLowerCase()}`,
    "grid"
  );
  const [archiveItem, setArchiveItem] = useState(null);

  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const totalRecords = pagination?.total ?? items.length;
  const itemName = noun.toLowerCase();
  const pluralName =
    itemName === "competency" ? "competencies" : itemName + "s";

  /**
   * Opens the creation form with a clean draft.
   */
  function handleCreate() {
    setEditingItemState(null);
    setForm({ ...EMPTY_FORM, competencies: [] });
    setErrors({});
    setFormOpen(true);
  }

  /**
   * Opens the editing form with the selected record's current values.
   *
   * @param {Object} item
   */
  function handleEdit(item) {
    setEditingItemState(item);
    setErrors({});

    setForm({
      name: item.name ?? "",
      slug: item.slug ?? "",
      description: item.description ?? "",
      category: item.category ?? "",
      competencies: (item.competencies ?? [])
        .map(getCompetencyId)
        .filter(Boolean)
    });

    setFormOpen(true);
  }

  /**
   * Handles the panel's open state and resets the draft after closing.
   *
   * @param {boolean} open
   */
  function handlePanelOpenChange(open) {
    setFormOpen(open);

    if (!open && !isSaving) {
      setEditingItemState(null);
      setForm({ ...EMPTY_FORM, competencies: [] });
      setErrors({});
    }
  }

  /**
   * Updates an individual form field.
   *
   * @param {string} name
   * @param {string|string[]} value
   */
  function updateField(name, value) {
    setForm((current) => ({
      ...current,
      [name]: value
    }));

    setErrors((current) => ({
      ...current,
      [name]: undefined,
      form: undefined
    }));
  }

  /**
   * Toggles a competency relationship in the form.
   *
   * @param {string} competencyId
   */
  function toggleCompetency(competencyId) {
    setForm((current) => {
      const selected = current.competencies.includes(competencyId);

      return {
        ...current,
        competencies: selected
          ? current.competencies.filter((id) => id !== competencyId)
          : [...current.competencies, competencyId]
      };
    });

    setErrors((current) => ({
      ...current,
      competencies: undefined,
      form: undefined
    }));
  }

  /**
   * Validates and submits the catalogue form.
   *
   * The original draft is preserved if validation or persistence fails.
   *
   * @param {SubmitEvent} event
   */
  async function handleSubmit(event) {
    event.preventDefault();

    const { competencies, ...catalogFields } = form;

    const result = schema.safeParse(
      showCompetencies ? { ...catalogFields, competencies } : catalogFields
    );

    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors);
      return;
    }

    setErrors({});

    try {
      await onSave(result.data, editingItem);

      setFormOpen(false);
      setEditingItemState(null);
      setForm({ ...EMPTY_FORM, competencies: [] });
    } catch (saveError) {
      setErrors({
        form: [
          saveError?.message ||
            `Unable to save this ${itemName}. Your draft is still here.`
        ]
      });
    }
  }

  /**
   * Confirms and archives the selected catalogue record.
   */
  async function handleConfirmArchive() {
    if (!archiveItem || isArchiving) {
      return;
    }

    try {
      await onArchive(archiveItem);
      setArchiveItem(null);
    } catch {
      // The page-level handler owns error notification.
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Organization administration"
        title={title}
        help={{
          title: "Using the catalogue",
          content:
            "Search by name or filter by status. Switch to List for a side-by-side comparison or Grid for individual entries. Archived entries are available under the status filter."
        }}
        description={description}
        actions={
          <Button type="button" onClick={handleCreate}>
            <span aria-hidden="true" className="text-base leading-none">
              +
            </span>
            Create {itemName}
          </Button>
        }
      />

      {/* Create and edit panel */}
      <ResponsivePanel
        open={formOpen}
        onOpenChange={handlePanelOpenChange}
        title={editingItem ? `Edit ${noun}` : `Create ${noun}`}
        description={
          editingItem
            ? `Update the information and relationships for this ${itemName}.`
            : `Add a new ${itemName} to your organization's catalogue.`
        }
        busy={isSaving}
        protectChanges
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Form introduction */}
          <div className="border-border bg-muted/20 rounded-xl border p-4">
            <p className="text-foreground text-sm font-medium">
              {editingItem ? "Update catalogue entry" : "New catalogue entry"}
            </p>

            <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
              {editingItem
                ? "Keep the information accurate so it can be used consistently across your organization."
                : "Provide clear, descriptive information to help members understand this catalogue entry."}
            </p>
          </div>

          {/* Basic information */}
          <section className="space-y-5">
            <FormSectionHeading
              number="01"
              title="Basic information"
              description="Enter the name and identifying details."
            />

            <div className="space-y-4 pl-0 sm:pl-11">
              <CatalogField
                label="Name"
                name="name"
                value={form.name}
                onChange={(value) => updateField("name", value)}
                error={errors.name?.[0]}
                maxLength={120}
                placeholder={`Enter ${itemName} name`}
                required
                hint="Choose a clear name that members can easily recognize."
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <CatalogField
                  label="Slug"
                  name="slug"
                  value={form.slug}
                  onChange={(value) => updateField("slug", value)}
                  error={errors.slug?.[0]}
                  maxLength={140}
                  placeholder="optional-url-slug"
                  hint="Optional URL-friendly identifier."
                />

                <CatalogField
                  label="Category"
                  name="category"
                  value={form.category}
                  onChange={(value) => updateField("category", value)}
                  error={errors.category?.[0]}
                  maxLength={100}
                  placeholder="e.g. Technical, Management"
                  hint="Group this entry under a relevant category."
                />
              </div>

              <CatalogField
                label="Description"
                name="description"
                value={form.description}
                onChange={(value) => updateField("description", value)}
                error={errors.description?.[0]}
                multiline
                maxLength={1500}
                placeholder={`Describe this ${itemName}, its purpose, and what it represents...`}
                hint="A useful description makes catalogue entries easier to understand and apply."
              />
            </div>
          </section>

          {/* Optional competency relationships */}
          {showCompetencies && (
            <>
              <div className="border-border border-t" />

              <section className="space-y-5">
                <FormSectionHeading
                  number="02"
                  title="Associated competencies"
                  description="Connect this entry with the relevant competency areas."
                />

                <div className="space-y-3 pl-0 sm:pl-11">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-foreground text-sm font-medium">
                      Select competencies
                    </p>

                    <span className="text-muted-foreground text-xs tabular-nums">
                      {form.competencies.length} selected
                    </span>
                  </div>

                  {competencyOptions.length === 0 ? (
                    <div className="border-border bg-muted/20 rounded-xl border border-dashed p-5 text-center">
                      <p className="text-foreground text-sm font-medium">
                        No competencies available
                      </p>

                      <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                        Create active competencies before associating them with
                        this entry.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {competencyOptions.map((competency) => {
                        const checked = form.competencies.includes(
                          competency.id
                        );

                        return (
                          <label
                            key={competency.id}
                            className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                              checked
                                ? "border-primary/50 bg-primary/5"
                                : "border-border bg-card hover:bg-muted/30"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCompetency(competency.id)}
                              className="border-input accent-primary mt-0.5 size-4 shrink-0 rounded"
                            />

                            <span className="text-foreground min-w-0 text-sm leading-relaxed font-medium">
                              {competency.name}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {errors.competencies?.[0] && (
                    <p className="text-destructive text-xs" role="alert">
                      {errors.competencies[0]}
                    </p>
                  )}
                </div>
              </section>
            </>
          )}

          {/* Form-level error */}
          {errors.form?.[0] && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 rounded-xl border p-3.5"
            >
              <p className="text-destructive text-sm">{errors.form[0]}</p>
            </div>
          )}

          {/* Form actions */}
          <div className="border-border flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => handlePanelOpenChange(false)}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving…"
                : editingItem
                  ? `Save changes`
                  : `Create ${itemName}`}
            </Button>
          </div>
        </form>
      </ResponsivePanel>

      {/* Catalogue workspace */}
      <div className="space-y-4">
        {/* Catalogue heading */}
        <div>
          <h2 className="text-foreground text-base font-semibold">
            {noun} catalogue
          </h2>

          <p className="text-muted-foreground mt-1 text-sm">
            Manage and organize your organization's {pluralName}.
          </p>
        </div>

        <DataToolbar
          searchId={`catalog-${itemName}-search`}
          searchLabel={`Search ${pluralName}`}
          searchPlaceholder={`Search ${pluralName}...`}
          searchValue={search}
          onSearchChange={onSearchChange}
          filters={
            <DataToolbarSelect
              id={`catalog-${itemName}-status`}
              label={`Filter ${pluralName} by status`}
              visibleLabel="Status"
              value={status}
              onChange={(event) => onStatusChange(event.target.value)}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All statuses</option>
            </DataToolbarSelect>
          }
          resultCount={items.length}
          totalCount={totalRecords}
          resultLabel={pluralName}
          isBusy={isFetching}
          hasActiveFilters={Boolean(search || status !== "active")}
          onClearFilters={() => {
            onSearchChange("");
            onStatusChange("active");
          }}
          view={view}
          onViewChange={setView}
          viewLabel={`${noun} catalogue layout`}
          actions={
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isFetching}
              onClick={onRefresh}
            >
              {isFetching ? "Refreshing..." : "Refresh"}
            </Button>
          }
        />

        <div className="min-w-0 space-y-3">
          {/* Loading state */}
          {isLoading && view === "list" && (
            <TableSkeleton
              label={`Loading ${pluralName}`}
              rows={5}
              columns={showCompetencies ? 6 : 5}
            />
          )}
          {isLoading && view === "grid" && (
            <div className="collection-grid grid">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="border-border bg-muted/20 animate-pulse rounded-xl border p-5"
                >
                  <div className="bg-muted h-4 w-2/3 rounded" />
                  <div className="bg-muted mt-4 h-3 w-1/3 rounded" />
                  <div className="bg-muted mt-6 h-3 w-full rounded" />
                  <div className="bg-muted mt-2 h-3 w-4/5 rounded" />
                  <div className="bg-muted mt-7 h-8 w-1/2 rounded-lg" />
                </div>
              ))}
            </div>
          )}

          {/* Error state */}
          {!isLoading && isError && (
            <div className="px-5 py-14 text-center">
              <div className="bg-destructive/10 text-destructive mx-auto flex size-12 items-center justify-center rounded-2xl text-xl">
                !
              </div>

              <h3 className="text-foreground mt-4 text-sm font-semibold">
                Unable to load {pluralName}
              </h3>

              <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
                {error?.message ||
                  `Something went wrong while loading your ${pluralName}.`}
              </p>

              <Button
                type="button"
                variant="outline"
                className="mt-5"
                onClick={onRefresh}
              >
                Try again
              </Button>
            </div>
          )}

          {!isLoading && !isError && items.length === 0 && (
            <EmptyState
              title={`No ${pluralName} found`}
              description={
                search || status === "archived"
                  ? "Try another search or change the status filter."
                  : `Use Create ${itemName} above to start your catalogue.`
              }
            />
          )}

          {/* Grid view */}
          {!isLoading && !isError && items.length > 0 && view === "grid" && (
            <div className="collection-grid grid">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="border-border bg-card group hover:bg-muted/10 flex min-w-0 flex-col rounded-xl border p-4 transition-colors sm:p-5"
                >
                  <div className="flex-1">
                    <CatalogItemContent
                      item={item}
                      showCompetencies={showCompetencies}
                    />
                  </div>

                  <div className="border-border mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <span className="text-muted-foreground text-xs">
                      {item.status === "archived"
                        ? "Read only"
                        : "Catalogue entry"}
                    </span>

                    <CatalogItemActions
                      item={item}
                      onEdit={handleEdit}
                      onRequestArchive={setArchiveItem}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Standard table view */}
          {!isLoading && !isError && items.length > 0 && view === "list" && (
            <DataTable
              caption={`${noun} catalogue`}
              rows={items}
              getRowKey={(item) => item.id}
              columns={[
                {
                  key: "name",
                  label: noun,
                  rowHeader: true,
                  render: (item) => (
                    <div className="min-w-0">
                      <p className="font-medium">{item.name}</p>
                      {item.slug ? (
                        <p className="text-muted-foreground mt-1 font-mono text-[10px] font-normal">
                          {item.slug}
                        </p>
                      ) : null}
                    </div>
                  )
                },
                {
                  key: "description",
                  label: "Description",
                  render: (item) =>
                    item.description || "No description provided"
                },
                {
                  key: "category",
                  label: "Category",
                  render: (item) =>
                    item.category ? (
                      <Badge tone="neutral">{item.category}</Badge>
                    ) : (
                      "Not categorized"
                    )
                },
                ...(showCompetencies
                  ? [
                      {
                        key: "competencies",
                        label: "Related competencies",
                        render: (item) => (
                          <CompetencyRelationships
                            competencies={item.competencies}
                          />
                        )
                      }
                    ]
                  : []),
                {
                  key: "status",
                  label: "Status",
                  render: (item) => <CatalogStatus status={item.status} />
                },
                {
                  key: "actions",
                  label: "Actions",
                  width: "15rem",
                  actionMenu: false,
                  render: (item) => (
                    <CatalogItemActions
                      item={item}
                      onEdit={handleEdit}
                      onRequestArchive={setArchiveItem}
                    />
                  )
                }
              ]}
            />
          )}
          {/* Pagination */}
          {!isLoading && !isError && items.length > 0 && (
            <div className="border-border bg-muted/10 flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-muted-foreground text-sm">
                Page <span className="text-foreground font-medium">{page}</span>{" "}
                of{" "}
                <span className="text-foreground font-medium">
                  {totalPages}
                </span>
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || isFetching}
                  onClick={() => onPageChange((current) => current - 1)}
                >
                  Previous
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || isFetching}
                  onClick={() => onPageChange((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Archive confirmation */}
      {archiveItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isArchiving) {
              setArchiveItem(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="archive-dialog-title"
            aria-describedby="archive-dialog-description"
            className="border-border bg-card w-full max-w-md rounded-2xl border p-5 shadow-xl sm:p-6"
          >
            <div className="bg-destructive/10 text-destructive flex size-11 items-center justify-center rounded-xl text-lg font-semibold">
              !
            </div>

            <h2
              id="archive-dialog-title"
              className="text-foreground mt-4 text-lg font-semibold"
            >
              Archive {itemName}?
            </h2>

            <p
              id="archive-dialog-description"
              className="text-muted-foreground mt-2 text-sm leading-relaxed"
            >
              You are about to archive{" "}
              <span className="text-foreground font-medium">
                {archiveItem.name}
              </span>
              . It will no longer be available as an active catalogue entry.
            </p>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isArchiving}
                onClick={() => setArchiveItem(null)}
              >
                Cancel
              </Button>

              <Button
                type="button"
                variant="danger"
                disabled={isArchiving}
                onClick={handleConfirmArchive}
              >
                {isArchiving ? "Archiving…" : "Confirm archive"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
