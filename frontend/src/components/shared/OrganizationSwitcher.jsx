import { useEffect, useMemo } from "react";
import { Link } from "react-router";
import { Building2, RefreshCw } from "@/components/ui/icons.jsx";
import { OrganizationLogo } from "@/features/organizations/components/OrganizationLogo.jsx";

import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { cn } from "@/lib/utils/cn.js";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";
import { requestConfirmation } from "@/lib/ui/confirmationQueue.js";
import { ListSkeleton } from "@/components/shared/ContentSkeleton.jsx";

async function confirmOrganizationChange() {
  const { activeAssessment, dirty } = useDraftNavigationStore.getState();
  if (activeAssessment) {
    return requestConfirmation({
      title: "Leave this assessment?",
      description:
        "Your answers will be saved before switching organizations. Your assessment timer will keep running.",
      confirmLabel: "Save and switch",
      cancelLabel: "Stay here"
    });
  }
  if (!dirty) return true;
  return requestConfirmation({
    title: "Discard unsaved changes?",
    description:
      "Your current draft has unsaved changes. Discard them and switch organization?",
    confirmLabel: "Discard and switch",
    cancelLabel: "Stay here",
    destructive: true
  });
}

async function saveBeforeOrganizationChange() {
  try {
    await useDraftNavigationStore.getState().flushStudy?.();
    return true;
  } catch {
    return requestConfirmation({
      title: "Switch without saving?",
      description:
        "Your latest changes couldn’t be saved. If you switch organizations, only your last saved progress will be kept.",
      confirmLabel: "Switch anyway",
      cancelLabel: "Stay here",
      destructive: true
    });
  }
}

/**
 * Returns memberships that can be used to enter an organization workspace.
 *
 * Both membership and organization must be active. Pending, rejected,
 * suspended, or inactive organization records are never selectable.
 *
 * @param {Array} memberships User memberships.
 * @returns {Array} Eligible memberships.
 */
function getAvailableMemberships(memberships) {
  return memberships.filter(
    (membership) =>
      membership.status === "approved" &&
      !membership.endedAt &&
      membership.organization?.status === "active" &&
      typeof membership.organization.id === "string"
  );
}

/**
 * Provides organization context for the authenticated workspace.
 *
 * The selector is populated exclusively from the authenticated user's
 * membership records. Public organization discovery is never used to grant
 * workspace access.
 *
 * Both selectedOrganizationId and selectedOrganization are synchronized
 * so existing feature pages and newer RBAC code use the same selection.
 */
export function OrganizationSwitcher({ compact = false }) {
  const authStatus = useAuthStore((state) => state.status);

  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const selectMembership = useOrganizationStore(
    (state) => state.selectMembership
  );

  const clearSelectedOrganization = useOrganizationStore(
    (state) => state.clearSelectedOrganization
  );

  const {
    data: memberships = [],
    isPending,
    isError,
    error,
    isSuccess,
    refetch,
    isFetching
  } = useMyMemberships({
    enabled: authStatus === "authenticated"
  });

  const availableMemberships = useMemo(
    () => getAvailableMemberships(memberships),
    [memberships]
  );

  const selectedMembership = useMemo(
    () =>
      availableMemberships.find(
        (membership) => membership.organization.id === selectedOrganizationId
      ) ?? null,
    [availableMemberships, selectedOrganizationId]
  );

  /**
   * Reconciles the selection with the latest backend memberships.
   *
   * This handles revoked memberships, suspended organizations, and
   * organization changes while keeping both store values synchronized.
   */
  useEffect(() => {
    if (!isSuccess) {
      return;
    }

    if (selectedMembership) {
      selectMembership(selectedMembership);
      return;
    }

    const nextOrganization = availableMemberships[0]?.organization ?? null;

    if (nextOrganization) {
      selectMembership(availableMemberships[0]);
    } else {
      clearSelectedOrganization();
    }
  }, [
    isSuccess,
    selectedMembership,
    availableMemberships,
    selectMembership,
    clearSelectedOrganization
  ]);

  if (authStatus !== "authenticated") {
    return null;
  }

  if (compact)
    return (
      <div className="relative flex min-w-0 items-center gap-2">
        {selectedMembership ? (
          <OrganizationLogo
            logo={selectedMembership.organization.logo}
            name={selectedMembership.organization.name}
            sizeClassName="size-6 rounded-md"
            className="pointer-events-none absolute left-1"
          />
        ) : (
          <Building2
            size={16}
            className="text-secondary pointer-events-none absolute left-2 shrink-0"
            aria-hidden="true"
          />
        )}
        {isError ? (
          <button
            type="button"
            disabled={isFetching}
            onClick={() => refetch()}
            className="text-destructive pl-8 text-[0.8125rem] font-medium"
          >
            Retry organizations
          </button>
        ) : isSuccess && !availableMemberships.length ? (
          <Link
            to="/workspace/journey"
            className="text-foreground hover:text-primary min-w-0 truncate py-2 pl-8 text-sm font-medium"
          >
            Account workspace
          </Link>
        ) : (
          <>
            <label htmlFor="organization-switcher" className="sr-only">
              Current organization
            </label>
            <select
              id="organization-switcher"
              value={selectedOrganizationId ?? ""}
              title={
                selectedMembership?.organization.name ?? "Current organization"
              }
              disabled={isPending || !availableMemberships.length}
              onChange={async (event) => {
                const next = availableMemberships.find(
                  (item) => item.organization.id === event.target.value
                );
                if (
                  next &&
                  (await confirmOrganizationChange()) &&
                  (await saveBeforeOrganizationChange())
                ) {
                  selectMembership(next);
                }
              }}
              className="border-border text-foreground focus-visible:ring-ring hover:bg-muted h-10 w-full min-w-0 truncate rounded-lg border bg-transparent pr-1 pl-8 text-sm font-semibold outline-none focus-visible:ring-2 disabled:opacity-60"
            >
              {(!selectedOrganizationId || !availableMemberships.length) && (
                <option value="">
                  {isPending
                    ? "Loading organizations…"
                    : "No active organization"}
                </option>
              )}
              {availableMemberships.map((item) => (
                <option key={item.id} value={item.organization.id}>
                  {item.organization.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    );

  return (
    <section
      aria-label="Organization workspace"
      className="border-border/80 bg-card mb-6 rounded-2xl border p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <OrganizationLogo
            logo={selectedMembership?.organization.logo}
            name={selectedMembership?.organization.name ?? "Organization"}
            sizeClassName="size-11 rounded-2xl border border-primary/10"
          />

          <div className="min-w-0">
            <p className="text-sm font-medium">
              {selectedMembership?.organization.name ??
                "Organization workspace"}
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              Organization workspace · access is based on approved memberships.
            </p>
          </div>
        </div>

        {isError ? (
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center justify-center gap-2",
              "border-border rounded-xl border px-3 py-2 text-sm font-medium",
              "hover:bg-accent hover:text-accent-foreground transition-colors",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              "disabled:pointer-events-none disabled:opacity-50"
            )}
          >
            <RefreshCw
              size={15}
              className={isFetching ? "animate-spin" : undefined}
              aria-hidden="true"
            />
            Retry
          </button>
        ) : null}
      </div>

      <div className="mt-4">
        {isPending ? (
          <ListSkeleton label="Loading organization memberships" rows={2} />
        ) : null}

        {isError ? (
          <p className="text-destructive text-sm" role="alert">
            {error?.message || "Unable to load your organization memberships."}
          </p>
        ) : null}

        {isSuccess && availableMemberships.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <label
                htmlFor="organization-switcher"
                className="text-muted-foreground mb-1.5 block text-xs font-medium"
              >
                Current organization
              </label>

              <select
                id="organization-switcher"
                value={selectedOrganizationId ?? ""}
                onChange={async (event) => {
                  const membership = availableMemberships.find(
                    (item) => item.organization.id === event.target.value
                  );

                  if (!(await confirmOrganizationChange())) return;
                  if (!(await saveBeforeOrganizationChange())) return;

                  if (membership) {
                    selectMembership(membership);
                  } else {
                    clearSelectedOrganization();
                  }
                }}
                className={cn(
                  "border-input min-h-11 w-full rounded-xl border",
                  "bg-background text-foreground px-3 py-2 text-sm",
                  "transition-colors outline-none",
                  "focus-visible:ring-ring focus-visible:ring-2"
                )}
              >
                {availableMemberships.map((membership) => (
                  <option
                    key={membership.id}
                    value={membership.organization.id}
                  >
                    {membership.organization.name} · {membership.role}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-muted-foreground pt-0 text-xs sm:pt-5">
              {availableMemberships.length}{" "}
              {availableMemberships.length === 1
                ? "available organization"
                : "available organizations"}
            </p>
          </div>
        ) : null}

        {isSuccess && availableMemberships.length === 0 ? (
          <div className="space-y-1">
            <p className="text-sm font-medium">
              No active organization membership
            </p>

            <p className="text-muted-foreground text-sm">
              {memberships.some((membership) => membership.status === "pending")
                ? "Your organization membership request is awaiting approval."
                : "You do not currently have an approved membership in an active organization."}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
