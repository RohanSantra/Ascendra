import { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Mail,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 20;

const field =
  "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const ACCOUNT_STATUSES = ["active", "suspended", "deactivated"];

const PLATFORM_PERMISSIONS = [
  "manage_administrators",
  "manage_settings",
  "confidential_cases"
];

/**
 * Format a date using the user's locale.
 *
 * @param {string | Date | null | undefined} value
 * @returns {string}
 */
function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium"
  }).format(date);
}

/**
 * Generate readable initials for a user's avatar.
 *
 * @param {string | undefined} firstName
 * @param {string | undefined} lastName
 * @returns {string}
 */
function getInitials(firstName, lastName) {
  const initials = [firstName, lastName]
    .filter(Boolean)
    .map((name) => name.trim().charAt(0).toUpperCase())
    .join("");

  return initials || "U";
}

/**
 * Convert platform role identifiers into readable labels.
 *
 * @param {string | undefined} role
 * @returns {string}
 */
function formatPlatformRole(role) {
  return (
    {
      user: "User",
      platform_admin: "Platform administrator"
    }[role] ??
    role?.replaceAll("_", " ") ??
    "Unknown role"
  );
}

/**
 * Return a supported badge tone for the account status.
 *
 * @param {string | undefined} status
 * @returns {"success" | "warning" | "neutral"}
 */
function getStatusTone(status) {
  if (status === "active") return "success";
  if (status === "suspended") return "warning";

  return "neutral";
}

/**
 * Display a user's account status.
 *
 * @param {{ status?: string }} props
 */
function AccountStatusBadge({ status }) {
  const presentation = {
    active: { Icon: CheckCircle2 },
    suspended: { Icon: CircleAlert },
    deactivated: { Icon: XCircle }
  }[status] ?? { Icon: CircleAlert };
  const { Icon } = presentation;

  return (
    <Badge
      tone={getStatusTone(status)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <Icon size={13} aria-hidden="true" />
      {status ?? "Unknown"}
    </Badge>
  );
}

/**
 * Display a platform user as a continuous directory row.
 *
 * Platform administrator accounts receive a subtle visual distinction.
 * Account management remains an explicit administrator action.
 *
 * @param {object} props
 * @param {object} props.user
 * @param {boolean} props.canManageAdmins
 * @param {(user: object) => void} props.onManage
 */
function PlatformUserRow({ user, canManageAdmins, onManage, layout = "list" }) {
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");

  const isPlatformAdmin = user.platformRole === "platform_admin";

  const isProtectedAdministrator = isPlatformAdmin && !canManageAdmins;

  return (
    <article
      className={
        layout === "grid"
          ? `border-border bg-card hover:border-primary/30 h-full rounded-xl border p-4 transition-colors hover:shadow-sm ${
              isPlatformAdmin ? "border-primary/20 bg-primary/[0.025]" : ""
            }`
          : `hover:bg-muted/30 px-5 py-5 transition-colors sm:px-6 ${
              isPlatformAdmin ? "bg-primary/[0.035]" : ""
            }`
      }
    >
      <div className="flex flex-col gap-4">
        {/* User identity and contact information */}
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            className={`grid size-11 shrink-0 place-items-center rounded-full border text-sm font-semibold ${
              isPlatformAdmin
                ? "border-primary/20 bg-primary/10 text-primary"
                : "border-border bg-muted text-muted-foreground"
            }`}
            aria-hidden="true"
          >
            {getInitials(user.firstName, user.lastName)}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground truncate text-sm font-semibold sm:text-base">
                {fullName || "Name unavailable"}
              </h3>

              {isPlatformAdmin ? (
                <Badge tone="neutral">
                  <ShieldCheck size={12} className="mr-1" aria-hidden="true" />
                  Platform administrator
                </Badge>
              ) : null}
            </div>

            <p className="text-muted-foreground mt-1 flex min-w-0 items-center gap-2 text-sm">
              <Mail size={14} className="shrink-0" aria-hidden="true" />

              <span className="truncate">
                {user.email ?? "Email unavailable"}
              </span>
            </p>
          </div>
        </div>

        {/* Account metadata and management action */}
        <div className="border-border flex flex-col gap-4 border-t pt-4 sm:ml-14 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-xs">Role</span>

              <Badge tone="neutral">
                {formatPlatformRole(user.platformRole)}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-xs">Status</span>

              <AccountStatusBadge status={user.status} />
            </div>

            <div className="text-muted-foreground flex items-center gap-2 text-xs">
              <CalendarDays size={13} aria-hidden="true" />

              <span>Registered</span>

              <span className="text-foreground font-medium">
                {formatDate(user.createdAt)}
              </span>
            </div>
          </div>

          <div className="flex justify-start lg:justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isProtectedAdministrator}
              onClick={() => onManage(user)}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              Manage access
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Loading skeleton matching the platform-user directory layout.
 */
/**
 * Lists and manages global platform user accounts.
 *
 * Platform roles and permissions are managed separately from
 * organization memberships. The backend remains authoritative
 * for account-access changes and security restrictions.
 *
 * API contracts:
 * - GET /platform-admin/users
 * - PATCH /platform-admin/users/:userId
 *
 * Security:
 * - Administrator role and permission changes require
 *   manage_administrators.
 * - Backend validation remains authoritative for protected
 *   administrator and self-lockout restrictions.
 * - Successful access changes revoke existing sessions.
 */
export function PlatformUsersPage() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("");
  const [platformRole, setPlatformRole] = useState("");
  const [viewMode, setViewMode] = useCollectionViewMode(
    "platform-users",
    "list"
  );

  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState("active");
  const [nextRole, setNextRole] = useState("user");
  const [permissions, setPermissions] = useState([]);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);

  const canManageAdmins =
    user?.platformPermissions?.includes("manage_administrators") ?? false;

  /**
   * Fetch paginated platform users with the active filters.
   */
  const query = useQuery({
    queryKey: ["platform-users", user?.id, page, search, status, platformRole],

    queryFn: async () => {
      const response = await apiClient.get("/platform-admin/users", {
        params: {
          page,
          limit: PAGE_SIZE,
          ...(search && { search }),
          ...(status && { status }),
          ...(platformRole && { platformRole })
        }
      });

      return {
        items: response.data.data,
        pagination: response.data.meta
      };
    }
  });

  /**
   * Update global account access through the platform administration API.
   *
   * Administrator permissions are included only when the current operator
   * has explicit permission to manage platform administrators.
   */
  const mutation = useMutation({
    mutationFn: () => {
      if (!selected?._id) {
        throw new Error("No user selected.");
      }

      const payload = {
        reason: reason.trim(),
        status: nextStatus,
        ...(canManageAdmins && {
          platformRole: nextRole,
          platformPermissions: nextRole === "platform_admin" ? permissions : []
        })
      };

      return apiClient.patch(`/platform-admin/users/${selected._id}`, payload);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["platform-users"]
      });

      setSelected(null);
      setConfirm(false);
      setReason("");

      toast.success(
        "Account access updated. Existing sessions have been revoked."
      );
    },

    onError: (error) => {
      toast.error(
        error?.response?.data?.message ??
          error.message ??
          "Unable to update account access."
      );
    }
  });

  /**
   * Open the access editor with the selected account's current values.
   *
   * @param {object} selectedUser
   */
  function handleManageUser(selectedUser) {
    setSelected(selectedUser);
    setNextStatus(selectedUser.status ?? "active");
    setNextRole(selectedUser.platformRole ?? "user");
    setPermissions(selectedUser.platformPermissions ?? []);
    setReason("");
    setConfirm(false);
  }

  /**
   * Apply search and reset server pagination.
   *
   * @param {React.FormEvent<HTMLFormElement>} event
   */
  function handleSearch() {
    setSearch(searchInput.trim());
    setPage(1);
  }

  /**
   * Clear all filters and return to the first result page.
   */
  function handleClearFilters() {
    setSearch("");
    setSearchInput("");
    setStatus("");
    setPlatformRole("");
    setPage(1);
  }

  /**
   * Toggle one platform permission without mutating state.
   *
   * @param {string} permission
   */
  function togglePermission(permission) {
    setPermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission]
    );
  }

  /**
   * Validate the access-change reason before requesting confirmation.
   *
   * @param {React.FormEvent<HTMLFormElement>} event
   */
  function handleReviewChanges(event) {
    event.preventDefault();

    const trimmedReason = reason.trim();

    if (trimmedReason.length < 10) {
      toast.error("Please provide a reason with at least 10 characters.");
      return;
    }

    if (trimmedReason.length > 1000) {
      toast.error("The reason cannot exceed 1000 characters.");
      return;
    }

    setConfirm(true);
  }

  const users = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  const totalUsers =
    pagination?.total ?? pagination?.totalItems ?? users.length;

  const totalPages = Math.max(1, pagination?.totalPages ?? 1);

  const currentPage = pagination?.page ?? page;

  const hasActiveFilters = Boolean(search || status || platformRole);

  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      {/* Page introduction */}
      <PageHeader
        eyebrow="Platform governance"
        title="Platform users"
        description="Manage global account access and platform-level administrator privileges. Organization roles remain under organization membership administration."
        icon={Users}
        help={{
          title: "Platform account access",
          content:
            "This directory manages account status and platform administrator permissions. Organization roles, course access, and membership decisions are managed inside each organization."
        }}
      />

      <div className="border-border flex flex-col gap-1 border-b pb-4">
        <h2 className="text-foreground text-sm font-semibold">
          Platform account directory
        </h2>
        <p className="text-muted-foreground text-sm">
          Search accounts, narrow by role or status, then manage access from the
          matching row.
        </p>
      </div>

      <DataToolbar
        searchId="platform-user-search"
        searchLabel="Search platform users"
        searchPlaceholder="Name or email address"
        searchSubmitLabel="Search"
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        onSearchSubmit={handleSearch}
        filters={
          <>
            <DataToolbarSelect
              id="platform-user-status"
              label="Filter platform users by account status"
              visibleLabel="Account status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {ACCOUNT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </option>
              ))}
            </DataToolbarSelect>
            <DataToolbarSelect
              id="platform-user-role"
              label="Filter platform users by platform role"
              visibleLabel="Platform role"
              value={platformRole}
              onChange={(event) => {
                setPlatformRole(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              <option value="user">User</option>
              <option value="platform_admin">Platform administrator</option>
            </DataToolbarSelect>
          </>
        }
        resultCount={users.length}
        totalCount={totalUsers}
        resultLabel="accounts"
        view={viewMode}
        onViewChange={setViewMode}
        viewLabel="Platform user results layout"
        isBusy={query.isFetching}
        hasActiveFilters={hasActiveFilters || Boolean(searchInput)}
        onClearFilters={handleClearFilters}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh platform users"
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={query.isFetching ? "animate-spin" : ""}
            />
            Refresh
          </Button>
        }
      >
        Search and filters apply to the full directory. Use pagination to review
        matching accounts.
      </DataToolbar>

      {/* Platform user directory */}
      <div className="min-w-0 space-y-3">
        {query.isPending ? (
          <CollectionSkeleton
            label="Loading platform users"
            view={viewMode}
            rows={6}
            columns={5}
            cardVariant="platformUserCards"
          />
        ) : query.isError ? (
          <Card
            role="alert"
            className="border-destructive/30 space-y-4 border p-5"
          >
            <div>
              <h3 className="text-foreground text-sm font-semibold">
                Unable to load platform users
              </h3>

              <p className="text-muted-foreground mt-1 text-sm">
                {query.error?.response?.data?.message ??
                  query.error?.message ??
                  "Something went wrong while retrieving platform accounts."}
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Try again
            </Button>
          </Card>
        ) : users.length === 0 ? (
          <Card className="px-5 py-10 sm:py-14">
            <EmptyState
              title={
                hasActiveFilters
                  ? "No matching users"
                  : "No platform users found"
              }
              description={
                hasActiveFilters
                  ? "No accounts match your search or selected filters. Try adjusting your filters."
                  : "There are currently no user accounts to display."
              }
            />

            {hasActiveFilters ? (
              <div className="mt-4 flex justify-center">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              </div>
            ) : null}
          </Card>
        ) : (
          <div className="min-w-0">
            {viewMode === "list" ? (
              <DataTable
                caption="Platform user accounts"
                minWidth="64rem"
                rows={users}
                getRowKey={(item) => item.id ?? item._id}
                columns={[
                  {
                    key: "name",
                    label: "Name",
                    rowHeader: true,
                    render: (item) =>
                      [item.firstName, item.lastName]
                        .filter(Boolean)
                        .join(" ") || "Name unavailable"
                  },
                  {
                    key: "email",
                    label: "Email",
                    render: (item) => item.email ?? "Email unavailable"
                  },
                  {
                    key: "platformRole",
                    label: "Platform role",
                    render: (item) => formatPlatformRole(item.platformRole)
                  },
                  {
                    key: "status",
                    label: "Account status",
                    render: (item) => (
                      <AccountStatusBadge status={item.status} />
                    )
                  },
                  {
                    key: "createdAt",
                    label: "Registered",
                    render: (item) => formatDate(item.createdAt)
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    cellClassName: "text-right",
                    render: (item) => (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          item.platformRole === "platform_admin" &&
                          !canManageAdmins
                        }
                        onClick={() => handleManageUser(item)}
                      >
                        Manage access
                      </Button>
                    )
                  }
                ]}
              />
            ) : (
              <div className="collection-grid grid">
                {users.map((item) => (
                  <PlatformUserRow
                    key={item.id ?? item._id}
                    user={item}
                    canManageAdmins={canManageAdmins}
                    onManage={handleManageUser}
                    layout="grid"
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Server-side pagination */}
      {!query.isPending && !query.isError && users.length > 0 ? (
        <nav
          aria-label="Platform user pagination"
          className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-muted-foreground text-sm">
            Page{" "}
            <span className="text-foreground font-medium tabular-nums">
              {currentPage}
            </span>{" "}
            of{" "}
            <span className="text-foreground font-medium tabular-nums">
              {totalPages}
            </span>
          </p>

          <Pagination
            {...pagination}
            page={page}
            onChange={setPage}
            busy={query.isFetching}
          />
        </nav>
      ) : null}

      {/* Account access editor */}
      {selected ? (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              setSelected(null);
              setConfirm(false);
            }
          }}
          title="Manage account access"
          busy={mutation.isPending}
          protectChanges
          size="lg"
        >
          <div className="space-y-5">
            {/* Selected account summary */}
            <div className="border-border bg-muted/20 flex items-center gap-3 rounded-lg border p-4">
              <div
                className="border-primary/15 bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-full border text-sm font-semibold"
                aria-hidden="true"
              >
                {getInitials(selected.firstName, selected.lastName)}
              </div>

              <div className="min-w-0">
                <p className="text-foreground truncate text-sm font-semibold">
                  {[selected.firstName, selected.lastName]
                    .filter(Boolean)
                    .join(" ") || "Name unavailable"}
                </p>

                <p className="text-muted-foreground truncate text-xs">
                  {selected.email}
                </p>
              </div>
            </div>

            <form className="space-y-5" onSubmit={handleReviewChanges}>
              <div>
                <h3 className="text-foreground text-sm font-semibold">
                  Account permissions
                </h3>

                <p className="text-muted-foreground mt-1 text-xs">
                  Changes to global account access affect this user's platform
                  access.
                </p>
              </div>

              <label className="block space-y-1.5 text-sm">
                <span className="text-foreground font-medium">
                  Account status
                </span>

                <select
                  className={field}
                  value={nextStatus}
                  onChange={(event) => setNextStatus(event.target.value)}
                >
                  {ACCOUNT_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {value.charAt(0).toUpperCase() + value.slice(1)}
                    </option>
                  ))}
                </select>
              </label>

              {canManageAdmins ? (
                <div className="border-border space-y-4 border-t pt-4">
                  <label className="block space-y-1.5 text-sm">
                    <span className="text-foreground font-medium">
                      Platform role
                    </span>

                    <select
                      className={field}
                      value={nextRole}
                      onChange={(event) => {
                        const value = event.target.value;

                        setNextRole(value);

                        if (value !== "platform_admin") {
                          setPermissions([]);
                        }
                      }}
                    >
                      <option value="user">User</option>
                      <option value="platform_admin">
                        Platform administrator
                      </option>
                    </select>
                  </label>

                  {nextRole === "platform_admin" ? (
                    <fieldset className="border-border space-y-3 rounded-lg border p-4">
                      <legend className="text-foreground px-1 text-sm font-semibold">
                        Administrator permissions
                      </legend>

                      <p className="text-muted-foreground text-xs leading-5">
                        Assign only the explicit platform permissions required
                        for this administrator's responsibilities.
                      </p>

                      <div className="space-y-3">
                        {PLATFORM_PERMISSIONS.map((permission) => (
                          <label
                            key={permission}
                            className="flex cursor-pointer items-start gap-3 text-sm"
                          >
                            <input
                              type="checkbox"
                              checked={permissions.includes(permission)}
                              onChange={() => togglePermission(permission)}
                              className="accent-primary mt-0.5 size-4 shrink-0"
                            />

                            <span className="text-foreground">
                              {permission
                                .replaceAll("_", " ")
                                .replace(/\b\w/g, (letter) =>
                                  letter.toUpperCase()
                                )}
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}
                </div>
              ) : null}

              <label className="block space-y-1.5 text-sm">
                <span className="text-foreground font-medium">
                  Reason for this change
                </span>

                <textarea
                  className={`${field} min-h-28 resize-y`}
                  required
                  minLength={10}
                  maxLength={1000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Explain why this account access change is required..."
                />

                <span className="text-muted-foreground flex justify-between gap-2 text-xs">
                  <span>Required · 10–1000 characters</span>

                  <span className="tabular-nums">{reason.length}/1000</span>
                </span>
              </label>

              <div className="border-border bg-muted/20 rounded-lg border p-3">
                <p className="text-muted-foreground text-xs leading-5">
                  Access changes revoke active sessions and are recorded in the
                  platform audit log. The backend enforces
                  protected-administrator and self-lockout restrictions.
                </p>
              </div>

              <div className="border-border flex flex-wrap justify-end gap-2 border-t pt-4">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSelected(null)}
                  disabled={mutation.isPending}
                >
                  Close
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    reason.trim().length < 10 ||
                    reason.trim().length > 1000 ||
                    mutation.isPending
                  }
                >
                  Review change
                </Button>
              </div>
            </form>
          </div>
        </ResponsivePanel>
      ) : null}

      {/* Explicit confirmation before applying access changes */}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Update this account’s access?"
        description="Existing sessions will be revoked. Role and status changes affect access across the platform."
        confirmLabel="Update account access"
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate()}
      />
    </section>
  );
}

export default PlatformUsersPage;
