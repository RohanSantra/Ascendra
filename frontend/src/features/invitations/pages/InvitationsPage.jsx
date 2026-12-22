import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Mail,
  MailPlus,
  RefreshCw,
  ShieldCheck,
  XCircle
} from "@/components/ui/icons.jsx";

import { DataTable } from "@/components/shared/DataTable.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { CollectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import {
  useCreateOrganizationInvitation,
  useOrganizationInvitations,
  useRevokeOrganizationInvitation
} from "@/features/invitations/hooks/useInvitations.js";

import { createInvitationSchema } from "@/features/invitations/schemas/invitation.schema.js";
import { useMyMemberships } from "@/features/memberships/hooks/useMyMemberships.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

const PAGE_SIZE = 10;

const DEFAULT_INVITATION_VALUES = {
  email: "",
  role: "trainee",
  expiresInDays: 7
};

const INVITATION_STATUSES = [
  { value: "", label: "All invitations" },
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "revoked", label: "Revoked" },
  { value: "expired", label: "Expired" }
];

/**
 * Formats invitation timestamps using the browser's locale.
 */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/**
 * Resolves an invitation's effective status.
 * A pending invitation whose expiry timestamp has passed is displayed
 * as expired even if its persisted server status is still pending.
 */
function getEffectiveInvitationStatus(invitation) {
  if (invitation.status !== "pending") {
    return invitation.status;
  }

  const expiryTime = new Date(invitation.expiresAt).getTime();

  if (Number.isFinite(expiryTime) && expiryTime <= Date.now()) {
    return "expired";
  }

  return invitation.status;
}

/**
 * Converts invitation lifecycle states into readable labels.
 */
function formatStatus(status) {
  if (!status) return "Unknown";

  return status.charAt(0).toUpperCase() + status.slice(1);
}

function getInvitationRoleTone(role) {
  const normalizedRole = String(role ?? "").toLowerCase();

  if (["admin", "administrator", "owner"].includes(normalizedRole)) {
    return "violet";
  }
  if (["trainer", "instructor"].includes(normalizedRole)) {
    return "secondary";
  }
  if (["trainee", "learner", "student"].includes(normalizedRole)) {
    return "info";
  }

  return "neutral";
}

/**
 * Displays an invitation status with a consistent semantic treatment.
 */
function InvitationStatus({ status }) {
  const statusConfig = {
    pending: {
      tone: "warning",
      icon: Clock3
    },
    accepted: {
      tone: "success",
      icon: CheckCircle2
    },
    revoked: {
      tone: "danger",
      icon: Ban
    },
    expired: {
      tone: "danger",
      icon: XCircle
    }
  };

  const config = statusConfig[status] || {
    tone: "neutral",
    icon: AlertCircle
  };

  const Icon = config.icon;

  return (
    <Badge
      tone={config.tone}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      {formatStatus(status)}
    </Badge>
  );
}

/**
 * Empty state for an invitation list with no matching records.
 */
function EmptyInvitations({ status, search, onInvite }) {
  const hasSearch = Boolean(search?.trim());

  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <div className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl">
        <Mail className="size-6" aria-hidden="true" />
      </div>

      <h3 className="text-foreground mt-4 text-base font-semibold">
        {hasSearch
          ? "No matching invitations"
          : status
            ? `No ${status} invitations`
            : "No invitations yet"}
      </h3>

      <p className="text-muted-foreground mt-2 max-w-sm text-sm leading-6">
        {hasSearch
          ? "No invitations on this page match your search. Try a different email address."
          : status
            ? `There are no ${status} invitations matching this filter. Try another status or view all invitations.`
            : "Invite trainers and trainees to join your organization. Their invitation records will appear here."}
      </p>

      {!status && !hasSearch && (
        <Button className="mt-5" onClick={onInvite}>
          <MailPlus className="size-4" />
          Invite a member
        </Button>
      )}
    </div>
  );
}

/**
 * Invitation form field wrapper.
 */
function FormField({ label, htmlFor, error, children }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-foreground text-sm font-medium">
        {label}
      </label>

      {children}

      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="text-destructive text-xs"
        >
          {error.message}
        </p>
      )}
    </div>
  );
}

const fieldClassName =
  "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-10 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus-visible:ring-2";

/**
 * Invitations management page.
 *
 * Access is restricted to approved administrators of the selected active
 * organization. The backend remains responsible for final authorization
 * and validation of invitation operations.
 */
export function InvitationsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const {
    data: memberships = [],
    isPending: membershipsPending,
    isError: membershipsError
  } = useMyMemberships();

  const selectedMembership = memberships.find(
    (membership) =>
      membership.organization?.id === organizationId &&
      membership.status === "approved" &&
      membership.organization?.status === "active"
  );

  const canManageInvitations = selectedMembership?.role === "admin";

  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("organization-invitations");

  const { data, isPending, isError, error, isFetching, refetch } =
    useOrganizationInvitations(
      {
        organizationId,
        page,
        limit: PAGE_SIZE,
        status: status || undefined
      },
      {
        enabled: canManageInvitations
      }
    );

  const createInvitation = useCreateOrganizationInvitation();
  const revokeInvitation = useRevokeOrganizationInvitation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(createInvitationSchema),
    defaultValues: DEFAULT_INVITATION_VALUES
  });

  /**
   * Creates an invitation for the selected organization.
   * Form values are reset only after the mutation succeeds.
   */
  async function onCreate(values) {
    try {
      await createInvitation.mutateAsync({
        organizationId,
        ...values
      });

      reset(DEFAULT_INVITATION_VALUES);
      setInviteOpen(false);
      setStatus("pending");
      setPage(1);

      toast.success(
        "Invitation email sent successfully. The recipient can accept it using the link in the email."
      );
    } catch (mutationError) {
      toast.error(mutationError?.message || "Unable to send the invitation.");
    }
  }

  /**
   * Revokes one pending invitation without changing other invitation records.
   */
  async function handleRevoke(invitationId) {
    try {
      await revokeInvitation.mutateAsync({
        organizationId,
        invitationId
      });

      toast.success("Invitation revoked.");
    } catch (mutationError) {
      toast.error(
        mutationError?.message || "Unable to revoke this invitation."
      );
    }
  }

  // Resolve membership permissions before rendering invitation management.
  if (membershipsPending) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader
          eyebrow="Organization administration"
          title="Invitations"
          description="Invite people to your organization and manage their access."
        />

        <Card className="flex items-center gap-3 p-5">
          <RefreshCw
            className="text-muted-foreground size-4 animate-spin"
            aria-hidden="true"
          />
          <p
            role="status"
            aria-live="polite"
            className="text-muted-foreground text-sm"
          >
            Verifying organization permissions…
          </p>
        </Card>
      </div>
    );
  }

  if (membershipsError) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader
          eyebrow="Organization administration"
          title="Invitations"
          description="Invite people to your organization and manage their access."
        />

        <Card className="border-destructive/30 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="text-destructive mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-foreground font-semibold">
                Unable to verify permissions
              </h2>
              <p className="text-muted-foreground text-sm leading-6">
                Your organization membership could not be loaded. Refresh the
                page and try again.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (!organizationId) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader
          eyebrow="Organization administration"
          title="Invitations"
          description="Invite people to your organization and manage their access."
        />

        <Card className="p-6">
          <div className="flex items-start gap-3">
            <Building2
              className="text-muted-foreground mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-foreground font-semibold">
                Select an organization
              </h2>
              <p className="text-muted-foreground text-sm leading-6">
                Choose an organization from the workspace switcher before
                managing invitations.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (!canManageInvitations) {
    return (
      <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
        <PageHeader
          eyebrow="Organization administration"
          title="Invitations"
          description="Invite people to your organization and manage their access."
        />

        <Card className="p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="text-muted-foreground mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-foreground font-semibold">
                Administrator access required
              </h2>
              <p className="text-muted-foreground text-sm leading-6">
                Only an approved administrator of the selected active
                organization can manage its invitations.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const invitations = data?.invitations ?? [];
  const pagination = data?.pagination;

  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const total = pagination?.total ?? invitations.length;
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleInvitations = normalizedSearch
    ? invitations.filter((invitation) =>
        [
          invitation.email,
          invitation.role,
          invitation.status,
          getEffectiveInvitationStatus(invitation)
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(normalizedSearch)
      )
    : invitations;

  const isCreating = isSubmitting || createInvitation.isPending;

  return (
    <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-8">
      <PageHeader
        eyebrow="Organization administration"
        title="Invitations"
        description="Bring trainers and trainees into your organization and keep track of their invitation progress."
        help={{
          title: "Invitation access",
          content:
            "Choose a role and expiry when inviting someone. Pending invitations can be revoked before they are accepted."
        }}
        actions={
          <Button
            className="w-full sm:w-auto"
            onClick={() => setInviteOpen(true)}
          >
            <MailPlus className="size-4" aria-hidden="true" />
            Invite member
          </Button>
        }
      />

      {/* Invitation creation panel */}
      <ResponsivePanel
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title="Send an invitation"
        description="Choose the recipient, organization role and invitation validity."
        size="md"
        protectChanges
        busy={isCreating}
      >
        <form
          onSubmit={handleSubmit(onCreate)}
          noValidate
          className="space-y-5"
        >
          <div className="space-y-4">
            <FormField
              label="Recipient email"
              htmlFor="invitation-email"
              error={errors.email}
            >
              <input
                id="invitation-email"
                type="email"
                autoComplete="email"
                placeholder="person@example.org"
                {...register("email")}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? "invitation-email-error" : undefined
                }
                className={fieldClassName}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Organization role"
                htmlFor="invitation-role"
                error={errors.role}
              >
                <select
                  id="invitation-role"
                  {...register("role")}
                  aria-invalid={Boolean(errors.role)}
                  aria-describedby={
                    errors.role ? "invitation-role-error" : undefined
                  }
                  className={fieldClassName}
                >
                  <option value="trainee">Trainee</option>
                  <option value="trainer">Trainer</option>
                </select>
              </FormField>

              <FormField
                label="Validity (days)"
                htmlFor="invitation-expiry"
                error={errors.expiresInDays}
              >
                <input
                  id="invitation-expiry"
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  {...register("expiresInDays", {
                    valueAsNumber: true
                  })}
                  aria-invalid={Boolean(errors.expiresInDays)}
                  aria-describedby={
                    errors.expiresInDays ? "invitation-expiry-error" : undefined
                  }
                  className={fieldClassName}
                />
              </FormField>
            </div>
          </div>

          <div className="bg-muted/40 flex items-start gap-2.5 rounded-lg p-3.5">
            <Mail
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p className="text-muted-foreground text-xs leading-5">
              An invitation email will be sent to the recipient. They can use
              the link in that email to respond before it expires.
            </p>
          </div>

          {createInvitation.isError && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm"
            >
              {createInvitation.error?.message ||
                "The invitation could not be sent."}
            </div>
          )}

          <div className="border-border flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isCreating}
              onClick={() => setInviteOpen(false)}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={isCreating}>
              {isCreating ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  Sending…
                </>
              ) : (
                <>
                  <MailPlus className="size-4" />
                  Send invitation
                </>
              )}
            </Button>
          </div>
        </form>
      </ResponsivePanel>

      {/* Invitation records */}
      <section className="space-y-4">
        <DataToolbar
          searchId="organization-invitation-search"
          searchLabel="Search invitations"
          searchPlaceholder="Search recipient email or role..."
          searchValue={search}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          filters={
            <DataToolbarSelect
              id="invitation-status"
              label="Filter invitations by status"
              visibleLabel="Status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              {INVITATION_STATUSES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </DataToolbarSelect>
          }
          resultCount={visibleInvitations.length}
          totalCount={total}
          resultLabel="invitations on this page"
          isBusy={isFetching}
          hasActiveFilters={Boolean(status || search.trim())}
          onClearFilters={() => {
            setStatus("");
            setSearch("");
            setPage(1);
          }}
          view={view}
          onViewChange={setView}
          viewLabel="Invitation display mode"
          actions={
            <Button
              type="button"
              variant="outline"
              aria-label={
                isFetching ? "Refreshing invitations" : "Refresh invitations"
              }
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw
                className={`size-4 ${isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {isFetching ? "Refreshing?" : "Refresh"}
              </span>
            </Button>
          }
        />
        {isPending ? (
          <CollectionSkeleton
            label="Loading organization invitations"
            view={view}
            rows={4}
            columns={6}
            cardVariant="invitationCards"
          />
        ) : isError ? (
          <Card className="overflow-hidden p-0">
            <div
              role="alert"
              className="flex flex-col items-center px-5 py-12 text-center"
            >
              <div className="bg-destructive/10 text-destructive flex size-12 items-center justify-center rounded-xl">
                <AlertCircle className="size-5" aria-hidden="true" />
              </div>
              <h3 className="text-foreground mt-4 font-semibold">
                Unable to load invitations
              </h3>
              <p className="text-muted-foreground mt-1 max-w-md text-sm leading-6">
                {error?.message ||
                  "Something went wrong while retrieving organization invitations."}
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-5"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                <RefreshCw className="size-4" />
                Try again
              </Button>
            </div>
          </Card>
        ) : (
          <DataTable
            caption="Organization invitations"
            view={view}
            rows={visibleInvitations}
            getRowKey={(invitation) => invitation.id}
            empty={
              <EmptyInvitations
                status={status}
                search={search}
                onInvite={() => setInviteOpen(true)}
              />
            }
            columns={[
              {
                key: "email",
                label: "Recipient",
                rowHeader: true,
                render: (invitation) => invitation.email || "Email unavailable"
              },
              {
                key: "role",
                label: "Role",
                render: (invitation) => (
                  <Badge tone={getInvitationRoleTone(invitation.role)}>
                    {invitation.role ? formatStatus(invitation.role) : "—"}
                  </Badge>
                )
              },
              {
                key: "createdAt",
                label: "Date sent",
                render: (invitation) => formatDate(invitation.createdAt)
              },
              {
                key: "expiresAt",
                label: "Expires",
                render: (invitation) => formatDate(invitation.expiresAt)
              },
              {
                key: "status",
                label: "Status",
                render: (invitation) => (
                  <InvitationStatus
                    status={getEffectiveInvitationStatus(invitation)}
                  />
                )
              },
              {
                key: "actions",
                label: "Actions",
                render: (invitation) => {
                  const effectiveStatus =
                    getEffectiveInvitationStatus(invitation);
                  const isRevoking =
                    revokeInvitation.isPending &&
                    revokeInvitation.variables?.invitationId === invitation.id;
                  const canRevoke =
                    invitation.status === "pending" &&
                    effectiveStatus === "pending";

                  return canRevoke ? (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={isRevoking}
                      onClick={() => handleRevoke(invitation.id)}
                    >
                      {isRevoking ? "Revoking…" : "Revoke"}
                    </Button>
                  ) : (
                    <span className="text-muted-foreground text-xs">—</span>
                  );
                }
              }
            ]}
          />
        )}

        {/* Server-driven pagination */}
        {!isPending && !isError && invitations.length > 0 ? (
          <div className="border-border flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground text-sm">
              Page <span className="text-foreground font-medium">{page}</span>{" "}
              of{" "}
              <span className="text-foreground font-medium">{totalPages}</span>
              <span className="ml-2 tabular-nums">({total} total)</span>
            </p>
            <nav
              aria-label="Invitation pagination"
              className="flex items-center gap-2"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || isFetching}
              >
                <ChevronLeft className="size-4" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                disabled={page >= totalPages || isFetching}
              >
                Next
                <ChevronRight className="size-4" />
              </Button>
            </nav>
          </div>
        ) : null}
      </section>
    </div>
  );
}
