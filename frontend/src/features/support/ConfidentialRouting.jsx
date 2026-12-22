import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  ShieldCheck,
  Users,
  LockKeyhole,
  UserRoundPlus,
  X,
  RefreshCw
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { apiClient } from "@/lib/api/apiClient.js";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";

const field =
  "border-input bg-background focus-visible:outline-ring w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-2";

const label = (value = "") => value.replaceAll("_", " ");

function getHandlerName(user) {
  return (
    `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || "Unnamed handler"
  );
}

/**
 * Displays confidential support cases that require explicit handler routing.
 * The list contains routing metadata only; case content remains protected
 * by the separate handler-grant authorization mechanism.
 */
export function ConfidentialRouting() {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);

  const query = useQuery({
    queryKey: ["confidential-routing", viewer, page],
    queryFn: async () => {
      const result = await apiClient.get("/support/confidential-routing", {
        params: { scope: "platform", page, limit: 10 }
      });

      return {
        items: result.data.data,
        pagination: result.data.meta
      };
    }
  });

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="bg-primary/10 text-primary rounded-lg p-2.5">
            <ShieldCheck size={20} aria-hidden="true" />
          </div>

          <div>
            <h2 className="font-semibold">Confidential handler routing</h2>
            <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
              Manage which authorized platform handlers can access confidential
              support cases.
            </p>
          </div>
        </div>

        <Badge tone="neutral">Restricted access</Badge>
      </div>

      <div className="bg-muted/40 flex items-start gap-3 rounded-lg border p-3">
        <LockKeyhole
          size={17}
          className="text-muted-foreground mt-0.5 shrink-0"
          aria-hidden="true"
        />
        <p className="text-muted-foreground text-sm leading-5">
          This queue displays routing metadata only. Case content requires a
          separate handler grant. Reporters cannot route their own cases.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-medium">Cases requiring access management</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Review existing grants and assign eligible handlers.
            </p>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw
              size={14}
              className={query.isFetching ? "animate-spin" : ""}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>

        <QueryState
          query={query}
          label="Loading confidential routing settings"
          variant="details"
        >
          {query.data && (
            <>
              {query.data.items.length > 0 ? (
                <div className="divide-border divide-y">
                  {query.data.items.map((item) => (
                    <article
                      key={item._id}
                      className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold">
                            {item.reference}
                          </span>
                          <Badge tone="neutral">{label(item.status)}</Badge>
                        </div>

                        <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
                          <span>{label(item.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.authorizedHandlers.length} handler grants
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing(item)}
                        >
                          <Users size={15} aria-hidden="true" />
                          Manage access
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No cases need routing"
                  description="Confidential cases requiring handler access management will appear here."
                />
              )}

              <div className="border-border border-t pt-3">
                <Pagination
                  {...query.data.pagination}
                  onChange={setPage}
                  busy={query.isFetching}
                />
              </div>
            </>
          )}
        </QueryState>
      </Card>

      {editing && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setEditing(null);
          }}
          title="Manage confidential access"
          description={`Review handler permissions for ${editing.reference}.`}
          busy={false}
          protectChanges
          size="lg"
        >
          <RoutingEditor
            key={editing._id}
            item={editing}
            onClose={() => setEditing(null)}
          />
        </ResponsivePanel>
      )}
    </section>
  );
}

/**
 * Edits the explicit handler grants for one confidential support case.
 * The backend remains responsible for validating handler eligibility,
 * preserving at least one active grant, and checking the case revision.
 */
function RoutingEditor({ item, onClose }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const [selected, setSelected] = useState(
    (item.authorizedHandlers ?? []).map(String)
  );
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const client = useQueryClient();

  const query = useQuery({
    queryKey: ["confidential-handler-options", viewer, search, page],
    queryFn: async () => {
      const result = await apiClient.get("/support/handlers", {
        params: {
          scope: "platform",
          confidential: "true",
          search,
          page,
          limit: 20
        }
      });

      return {
        items: result.data.data,
        pagination: result.data.meta
      };
    }
  });

  const mutation = useMutation({
    mutationFn: () =>
      apiClient.put(
        `/support/cases/${item._id}/handlers`,
        {
          expectedRevision: item.revision,
          handlerIds: selected,
          reason: reason.trim()
        },
        { params: { scope: "platform" } }
      ),

    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ["confidential-routing"]
      });
      client.invalidateQueries({ queryKey: ["support"] });
      client.invalidateQueries({ queryKey: ["support-detail"] });

      toast.success("Handler access updated.");
      onClose();
    },

    onError: (error) => toast.error(error.message)
  });

  const selectedUsers =
    query.data?.items?.filter((user) => selected.includes(String(user._id))) ??
    [];

  function toggleHandler(id, checked) {
    const normalizedId = String(id);

    setSelected((current) =>
      checked
        ? [...new Set([...current, normalizedId])]
        : current.filter((value) => value !== normalizedId)
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      <div className="bg-muted/40 flex items-start gap-3 rounded-lg border p-3">
        <ShieldCheck
          size={18}
          className="text-primary mt-0.5 shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium">Confidential case access</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Case reference: <span className="font-mono">{item.reference}</span>
          </p>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Only the explicitly authorized handlers can access the confidential
            case content.
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Authorized handlers</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Select eligible platform handlers for this case.
            </p>
          </div>

          <Badge tone={selected.length ? "success" : "warning"}>
            {selected.length} selected
          </Badge>
        </div>

        <label className="relative block">
          <Search
            size={16}
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            className={`${field} pl-9`}
            type="search"
            placeholder="Search eligible handlers"
            aria-label="Search eligible handlers"
            maxLength={100}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>

        <QueryState
          query={query}
          label="Loading support handlers"
          variant="table"
          rows={4}
          columns={4}
        >
          {query.data && (
            <>
              {query.data.items.length > 0 ? (
                <div className="divide-border max-h-64 divide-y overflow-y-auto rounded-lg border">
                  {query.data.items.map((user) => {
                    const id = String(user._id);
                    const checked = selected.includes(id);

                    return (
                      <label
                        key={id}
                        className="hover:bg-accent/50 flex cursor-pointer items-center gap-3 px-3 py-3 transition-colors"
                      >
                        <input
                          type="checkbox"
                          className="accent-primary size-4 shrink-0"
                          checked={checked}
                          onChange={(event) =>
                            toggleHandler(id, event.target.checked)
                          }
                        />

                        <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-full">
                          <span className="text-muted-foreground text-xs font-semibold">
                            {getHandlerName(user)
                              .split(" ")
                              .map((part) => part[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {getHandlerName(user)}
                            {id === String(viewer) && (
                              <span className="text-muted-foreground ml-2 text-xs">
                                You
                              </span>
                            )}
                          </span>
                          <span className="text-muted-foreground block truncate text-xs">
                            {user.email ?? "Platform handler"}
                          </span>
                        </span>

                        {checked && <Badge tone="success">Selected</Badge>}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  title="No eligible handlers found"
                  description="Try another search term or check another page."
                />
              )}

              <Pagination
                {...query.data.pagination}
                onChange={setPage}
                busy={query.isFetching}
              />
            </>
          )}
        </QueryState>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">Selected access grants</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Review the handlers currently selected for this case.
            </p>
          </div>

          <Badge tone="neutral">{selected.length} grants</Badge>
        </div>

        {selected.length > 0 ? (
          <div className="divide-border divide-y rounded-lg border">
            {selected.map((id) => {
              const user = selectedUsers.find(
                (entry) => String(entry._id) === id
              );

              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-3 px-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
                      <Users size={16} aria-hidden="true" />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {user
                          ? getHandlerName(user)
                          : `Handler ending ${id.slice(-6)}`}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {user?.email ?? "Existing handler grant"}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={mutation.isPending}
                    onClick={() => toggleHandler(id, false)}
                    aria-label={`Remove handler ${user ? getHandlerName(user) : id}`}
                  >
                    <X size={15} aria-hidden="true" />
                    Remove
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-destructive border-destructive/30 bg-destructive/5 rounded-lg border p-3 text-sm">
            No handlers selected. At least one active authorized handler must
            remain.
          </p>
        )}

        <p className="text-muted-foreground text-xs leading-5">
          Existing grants that are no longer eligible must be removed before
          saving. The server validates the final handler list.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Access change justification</h3>
        <label className="block space-y-1 text-sm">
          <span>Reason for updating handler access</span>
          <textarea
            className={field}
            rows={3}
            minLength={10}
            maxLength={1000}
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why these access grants need to change..."
          />
        </label>
        <p className="text-muted-foreground text-xs">
          Provide a clear reason for the access change. This is retained for
          audit purposes.
        </p>
      </section>

      <div className="border-border flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={mutation.isPending}
        >
          Cancel
        </Button>

        <Button
          type="submit"
          loading={mutation.isPending}
          disabled={
            !selected.length || reason.trim().length < 10 || mutation.isPending
          }
        >
          <ShieldCheck size={15} aria-hidden="true" />
          Save handler access
        </Button>
      </div>
    </form>
  );
}
