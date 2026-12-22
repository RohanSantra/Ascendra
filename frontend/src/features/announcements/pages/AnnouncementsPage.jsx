import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useState } from "react";
import { toast } from "sonner";
import { Archive, CheckCircle2, FileEdit } from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import {
  useArchiveAnnouncement,
  useAnnouncement,
  useAnnouncements,
  useCreateAnnouncement,
  usePublishAnnouncement,
  useUpdateAnnouncement
} from "@/features/announcements/hooks/useAnnouncements.js";
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_STATUSES
} from "@/features/announcements/schemas/announcement.schema.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

const audienceLabels = {
  everyone: "Everyone",
  trainers: "Trainers",
  trainees: "Trainees"
};
const statusTone = {
  draft: "neutral",
  published: "success",
  archived: "warning"
};

/** Makes announcement lifecycle state scannable in both list and card views. */
function AnnouncementStatusBadge({ status }) {
  const Icon =
    status === "published"
      ? CheckCircle2
      : status === "archived"
        ? Archive
        : FileEdit;

  return (
    <Badge
      tone={statusTone[status] ?? "neutral"}
      className="inline-flex items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <Icon size={13} aria-hidden="true" />
      {status ?? "Unknown"}
    </Badge>
  );
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

function AnnouncementForm({ announcement, pending, onSave, onCancel }) {
  const [title, setTitle] = useState(announcement?.title ?? "");
  const [message, setMessage] = useState(announcement?.message ?? "");
  const [audience, setAudience] = useState(
    announcement?.audience ?? "everyone"
  );

  function submit(event) {
    event.preventDefault();
    onSave({ title, message, audience });
  }

  return (
    <Card>
      <form className="space-y-4" onSubmit={submit}>
        <h2 className="text-lg font-semibold">
          {announcement ? "Edit draft" : "Create announcement"}
        </h2>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="announcement-title">
            Title
          </label>
          <input
            id="announcement-title"
            required
            minLength={3}
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="border-input bg-background focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-2"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="announcement-message">
            Message
          </label>
          <textarea
            id="announcement-message"
            required
            maxLength={5000}
            rows={6}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className="border-input bg-background focus-visible:ring-ring w-full resize-y rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-2"
          />
          <p className="text-muted-foreground text-xs">
            {message.length}/5000 characters
          </p>
        </div>
        <div className="space-y-2">
          <label
            className="text-sm font-medium"
            htmlFor="announcement-audience"
          >
            Audience
          </label>
          <select
            id="announcement-audience"
            value={audience}
            onChange={(event) => setAudience(event.target.value)}
            className="border-input bg-background focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-2"
          >
            {ANNOUNCEMENT_AUDIENCES.map((value) => (
              <option key={value} value={value}>
                {audienceLabels[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save draft"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function AnnouncementCard({
  announcement,
  isAdmin,
  selected,
  busy,
  onSelect,
  onEdit,
  onPublish,
  onArchive
}) {
  return (
    <article
      className={`rounded-lg border p-4 ${selected ? "border-primary" : "border-border"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => onSelect(announcement)}
        >
          <span className="text-foreground block truncate font-semibold">
            {announcement.title}
          </span>
          <span className="text-muted-foreground mt-1 block text-xs">
            Updated{" "}
            {formatDate(announcement.updatedAt ?? announcement.createdAt)}
          </span>
        </button>
        <div className="flex items-center gap-2">
          <AnnouncementStatusBadge status={announcement.status} />
          <Badge>{audienceLabels[announcement.audience]}</Badge>
        </div>
      </div>
      <p className="text-muted-foreground mt-3 line-clamp-3 text-sm whitespace-pre-wrap">
        {announcement.message}
      </p>
      {isAdmin && (
        <div className="mt-4 flex flex-wrap gap-2">
          {announcement.status === "draft" && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEdit(announcement)}
              >
                Edit draft
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => onPublish(announcement)}
              >
                {busy ? "Publishing…" : "Publish"}
              </Button>
            </>
          )}
          {announcement.status !== "archived" && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onArchive(announcement)}
            >
              {busy ? "Archiving…" : "Archive"}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export function AnnouncementsPage() {
  const {
    organizationId,
    role,
    isPending: membershipPending,
    isError: membershipError,
    refetch: refetchMembership
  } = useCurrentOrganizationMembership();
  const isAdmin = role === "admin";
  const [status, setStatus] = useState("");
  const [audience, setAudience] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("announcements");
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const filters = {
    organizationId: organizationId ?? "",
    page,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "desc",
    ...(isAdmin && status ? { status } : {}),
    ...(isAdmin && audience ? { audience } : {})
  };
  const listQuery = useAnnouncements(filters, {
    enabled: Boolean(organizationId)
  });
  const detailQuery = useAnnouncement(
    { organizationId: organizationId ?? "", announcementId: selectedId ?? "" },
    { enabled: Boolean(organizationId && selectedId) }
  );
  const createMutation = useCreateAnnouncement();
  const updateMutation = useUpdateAnnouncement();
  const publishMutation = usePublishAnnouncement();
  const archiveMutation = useArchiveAnnouncement();
  const pending = createMutation.isPending || updateMutation.isPending;
  const activeActionId = publishMutation.isPending
    ? publishMutation.variables?.announcementId
    : archiveMutation.isPending
      ? archiveMutation.variables?.announcementId
      : null;
  const pages = Math.max(1, listQuery.data?.pagination?.totalPages ?? 1);

  async function save(payload) {
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          organizationId,
          announcementId: editing.id,
          payload
        });
        toast.success("Announcement draft updated.");
      } else {
        await createMutation.mutateAsync({ organizationId, payload });
        toast.success("Announcement draft created.");
      }
      setEditing(null);
      setCreating(false);
    } catch (error) {
      toast.error(error?.message || "Unable to save the announcement.");
    }
  }

  async function transition(mutation, item, action) {
    try {
      await mutation.mutateAsync({ organizationId, announcementId: item.id });
      toast.success(
        action === "publish"
          ? "Announcement published."
          : "Announcement archived."
      );
    } catch (error) {
      toast.error(error?.message || `Unable to ${action} the announcement.`);
    }
  }

  if (membershipPending)
    return (
      <Card>
        <SectionSkeleton
          label="Checking organization access"
          variant="announcementAccess"
        />
      </Card>
    );
  if (membershipError)
    return (
      <Card
        role="alert"
        className="border-destructive/30 bg-destructive/[0.025]"
      >
        <p className="text-sm">Could not load your organization access.</p>
        <Button
          className="mt-3"
          variant="outline"
          onClick={() => refetchMembership()}
        >
          Try again
        </Button>
      </Card>
    );
  if (!organizationId)
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          Select an active organization where you have an approved membership to
          view announcements.
        </p>
      </Card>
    );

  return (
    <div className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
      <PageHeader
        eyebrow="Organization"
        title="Announcements"
        description={
          isAdmin
            ? "Create drafts, publish updates, and review your organization’s announcement history."
            : "Updates shared with your organization."
        }
        help={{
          title: "Working with announcements",
          content: isAdmin
            ? "Drafts are visible to administrators. Publish an update when it is ready for its selected audience; archived updates remain in the history."
            : "Published announcements are shared with the audience selected by your organization administrator. Open an announcement to read its full details."
        }}
        actions={
          isAdmin && !creating && !editing ? (
            <Button
              className="w-full sm:w-auto"
              onClick={() => setCreating(true)}
            >
              Create announcement
            </Button>
          ) : null
        }
      />
      {(creating || editing) && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              setCreating(false);
              setEditing(null);
            }
          }}
          title={editing ? "Edit announcement" : "Create announcement"}
          busy={pending}
          protectChanges={true}
          size="lg"
        >
          <AnnouncementForm
            key={editing?.id ?? "new-announcement"}
            announcement={editing}
            pending={pending}
            onSave={save}
            onCancel={() => {
              setCreating(false);
              setEditing(null);
            }}
          />
        </ResponsivePanel>
      )}
      <DataToolbar
        filters={
          isAdmin ? (
            <>
              <select
                aria-label="Filter by status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className="border-input bg-background text-foreground h-10 min-w-0 flex-1 rounded-xl border px-3 text-sm sm:flex-none"
              >
                <option value="">All statuses</option>
                {ANNOUNCEMENT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by audience"
                value={audience}
                onChange={(event) => {
                  setAudience(event.target.value);
                  setPage(1);
                }}
                className="border-input bg-background text-foreground h-10 min-w-0 flex-1 rounded-xl border px-3 text-sm sm:flex-none"
              >
                <option value="">All audiences</option>
                {ANNOUNCEMENT_AUDIENCES.map((value) => (
                  <option key={value} value={value}>
                    {audienceLabels[value]}
                  </option>
                ))}
              </select>
            </>
          ) : null
        }
        resultCount={listQuery.data?.items.length ?? 0}
        totalCount={listQuery.data?.pagination?.total}
        resultLabel={isAdmin ? "announcements" : "updates"}
        isBusy={listQuery.isFetching}
        view={view}
        onViewChange={setView}
        viewLabel="Announcement layout"
        hasActiveFilters={Boolean(isAdmin && (status || audience))}
        onClearFilters={() => {
          setStatus("");
          setAudience("");
          setPage(1);
        }}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => listQuery.refetch()}
            disabled={listQuery.isFetching}
          >
            {listQuery.isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />
      <div className="min-w-0 space-y-4">
        {listQuery.isPending ? (
          view === "list" ? (
            <TableSkeleton label="Loading announcements" rows={4} columns={4} />
          ) : (
            <SectionSkeleton
              label="Loading announcements"
              variant="announcementCards"
            />
          )
        ) : listQuery.isError ? (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/5 rounded-xl border p-4 sm:p-5"
          >
            <p className="text-destructive text-sm leading-6">
              {listQuery.error?.message || "Could not load announcements."}
            </p>
            <Button
              className="mt-3"
              variant="outline"
              onClick={() => listQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : listQuery.data?.items.length ? (
          view === "list" ? (
            <DataTable
              caption="Organization announcements"
              minWidth="68rem"
              rows={listQuery.data.items}
              getRowKey={(item) => item.id}
              columns={[
                {
                  key: "title",
                  label: "Announcement",
                  rowHeader: true,
                  cellClassName: "min-w-52",
                  render: (item) => (
                    <div className="max-w-sm min-w-0">
                      <button
                        type="button"
                        className="hover:text-primary block max-w-full truncate text-left font-semibold"
                        onClick={() => setSelectedId(item.id)}
                      >
                        {item.title}
                      </button>
                      <p className="text-muted-foreground mt-1 line-clamp-2 text-xs font-normal">
                        {item.message}
                      </p>
                    </div>
                  )
                },
                {
                  key: "audience",
                  label: "Audience",
                  render: (item) =>
                    audienceLabels[item.audience] ?? item.audience
                },
                {
                  key: "status",
                  label: "Status",
                  render: (item) => (
                    <AnnouncementStatusBadge status={item.status} />
                  )
                },
                {
                  key: "updatedAt",
                  label: "Last updated",
                  render: (item) => formatDate(item.updatedAt ?? item.createdAt)
                },
                {
                  key: "actions",
                  label: "Actions",
                  actionMenu: false,
                  cellClassName: "min-w-52",
                  render: (item) => {
                    const busy = activeActionId === item.id;
                    const primary = (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedId(item.id)}
                      >
                        View
                      </Button>
                    );
                    if (!isAdmin) {
                      return (
                        <TableActionsMenu
                          label={`Actions for ${item.title || "announcement"}`}
                          primary={primary}
                        />
                      );
                    }

                    return (
                      <TableActionsMenu
                        label={`Actions for ${item.title || "announcement"}`}
                        primary={primary}
                        actions={[
                          ...(item.status === "draft"
                            ? [
                                {
                                  label: "Edit announcement",
                                  onSelect: () => setEditing(item)
                                },
                                {
                                  label: "Publish announcement",
                                  onSelect: () =>
                                    transition(
                                      publishMutation,
                                      item,
                                      "publish"
                                    ),
                                  disabled: busy
                                }
                              ]
                            : []),
                          ...(item.status !== "archived"
                            ? [
                                {
                                  label: "Archive announcement",
                                  onSelect: () =>
                                    transition(
                                      archiveMutation,
                                      item,
                                      "archive"
                                    ),
                                  disabled: busy,
                                  danger: true
                                }
                              ]
                            : [])
                        ]}
                      />
                    );
                  }
                }
              ]}
            />
          ) : (
            <div className="space-y-3">
              {listQuery.data.items.map((item) => (
                <AnnouncementCard
                  key={item.id}
                  announcement={item}
                  isAdmin={isAdmin}
                  selected={selectedId === item.id}
                  busy={activeActionId === item.id}
                  onSelect={(value) => setSelectedId(value.id)}
                  onEdit={setEditing}
                  onPublish={(value) =>
                    transition(publishMutation, value, "publish")
                  }
                  onArchive={(value) =>
                    transition(archiveMutation, value, "archive")
                  }
                />
              ))}
            </div>
          )
        ) : (
          <div className="border-border rounded-lg border border-dashed px-4 py-10 text-center">
            <p className="font-medium">No announcements found</p>
            <p className="text-muted-foreground mt-1 text-sm">
              {isAdmin
                ? "Create a draft or adjust the selected filters."
                : "There are no announcements for you yet."}
            </p>
          </div>
        )}
        {listQuery.data?.items.length > 0 && (
          <div className="border-border flex items-center justify-between border-t pt-4">
            <span className="text-muted-foreground text-sm">
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || listQuery.isFetching}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pages || listQuery.isFetching}
                onClick={() => setPage((value) => Math.min(pages, value + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
      {selectedId && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              setSelectedId(null);
            }
          }}
          title={"Announcement details"}
          busy={false}
          protectChanges={false}
          size="lg"
        >
          <Card aria-live="polite">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Announcement detail
                </p>
                {detailQuery.data && (
                  <h2 className="mt-2 text-lg font-semibold">
                    {detailQuery.data.title}
                  </h2>
                )}
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedId(null)}
              >
                Close
              </Button>
            </div>
            {detailQuery.isPending ? (
              <SectionSkeleton
                label="Loading announcement details"
                variant="announcementDetails"
                className="mt-4"
              />
            ) : detailQuery.isError ? (
              <div
                role="alert"
                className="border-destructive/30 bg-destructive/5 mt-3 rounded-lg border p-4"
              >
                <p className="text-destructive text-sm leading-6">
                  {detailQuery.error?.message ||
                    "Could not load this announcement."}
                </p>
                <Button
                  className="mt-2"
                  size="sm"
                  variant="outline"
                  onClick={() => detailQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : (
              detailQuery.data && (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <AnnouncementStatusBadge status={detailQuery.data.status} />
                    <Badge>{audienceLabels[detailQuery.data.audience]}</Badge>
                  </div>
                  <p className="mt-4 text-sm leading-6 whitespace-pre-wrap">
                    {detailQuery.data.message}
                  </p>
                  <p className="text-muted-foreground mt-4 text-xs">
                    Published {formatDate(detailQuery.data.publishedAt)} ·
                    Updated{" "}
                    {formatDate(
                      detailQuery.data.updatedAt ?? detailQuery.data.createdAt
                    )}
                  </p>
                </>
              )
            )}
          </Card>
        </ResponsivePanel>
      )}
    </div>
  );
}
