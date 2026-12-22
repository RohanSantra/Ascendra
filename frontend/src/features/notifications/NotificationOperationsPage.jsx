import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock3,
  Mail,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

/**
 * Shared form-control styling.
 * Uses semantic theme tokens to support light and dark themes.
 */
const field =
  "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Delivery status presentation.
 * SMTP acceptance is deliberately distinguished from actual inbox delivery.
 */
const DELIVERY_STATUSES = {
  pending: {
    label: "Pending",
    tone: "warning",
    icon: Clock3
  },
  sent: {
    label: "SMTP accepted",
    tone: "success",
    icon: CheckCircle2
  },
  failed: {
    label: "Failed",
    tone: "warning",
    icon: XCircle
  },
  skipped: {
    label: "Skipped",
    tone: "neutral",
    icon: AlertCircle
  }
};

/**
 * Returns a safe presentation configuration for a delivery status.
 */
function getDeliveryStatus(status) {
  return (
    DELIVERY_STATUSES[status] ?? {
      label: status || "Unknown",
      tone: "neutral",
      icon: AlertCircle
    }
  );
}

/**
 * Displays one notification-operation metric.
 */
function OperationStat({
  label,
  value,
  icon: Icon,
  description,
  tone = "default"
}) {
  const iconStyles = {
    default: "bg-muted text-muted-foreground",
    success: "bg-primary/10 text-primary",
    warning: "bg-muted text-foreground",
    danger: "bg-destructive/10 text-destructive"
  };

  return (
    <Card className="relative min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground text-sm font-medium">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {value ?? 0}
          </p>
          {description && (
            <p className="text-muted-foreground mt-1 text-xs">{description}</p>
          )}
        </div>

        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyles[tone]}`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </div>
      </div>
    </Card>
  );
}

/**
 * Introduces a section with a consistent icon, heading and description.
 */
function SectionHeading({ icon: Icon, title, description, action }) {
  return (
    <div className="section-heading flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Icon className="size-4" aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h2 className="font-semibold tracking-tight">{title}</h2>
          {description && (
            <p className="text-muted-foreground mt-1 text-sm">{description}</p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

/**
 * Displays the notification delivery status without implying inbox delivery.
 */
function DeliveryStatus({ status }) {
  const config = getDeliveryStatus(status);
  const Icon = config.icon;

  return (
    <Badge
      tone={config.tone}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {config.label}
    </Badge>
  );
}

/**
 * Displays a notification's delivery and processing details.
 */
function DeliveryRow({ item, canOperate, onRetry }) {
  const emailStatus = getDeliveryStatus(item.emailStatus);

  return (
    <div className="flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 gap-3">
        <div className="bg-muted text-muted-foreground mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Mail className="size-4" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium">
              {item.title || "Untitled notification"}
            </h3>
            <DeliveryStatus status={item.emailStatus} />
          </div>

          <p className="text-muted-foreground mt-1 text-sm">
            Email: {emailStatus.label}
            <span className="mx-1.5">·</span>
            {item.attempts ?? 0} failed attempts
          </p>

          <div className="text-muted-foreground mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span>
              In-app: {item.inAppDeliveredAt ? "Persisted" : "Not persisted"}
            </span>

            {item.lastFailureCode && (
              <span>
                Failure code:{" "}
                <span className="text-foreground font-mono">
                  {item.lastFailureCode}
                </span>
              </span>
            )}

            {item.createdAt && (
              <span>{new Date(item.createdAt).toLocaleString()}</span>
            )}
          </div>
        </div>
      </div>

      {canOperate && item.emailStatus === "failed" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="shrink-0"
          onClick={() => onRetry(item)}
        >
          <RefreshCw className="mr-2 size-3.5" />
          Review retry
        </Button>
      )}
    </div>
  );
}

/**
 * Notification delivery operations page.
 *
 * Platform administrators can inspect platform-wide operations.
 * Organization administrators can inspect their organization's operations.
 *
 * Existing API contracts and permission boundaries are preserved.
 */
export function NotificationOperationsPage() {
  const membership = useCurrentOrganizationMembership();

  return (
    <Operations
      key={`${membership.organizationId}:${membership.isPlatformAdmin}`}
      {...membership}
    />
  );
}

function Operations({ organizationId, isPlatformAdmin, role }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const canOperate =
    useAuthStore((state) =>
      state.user?.platformPermissions?.includes("manage_settings")
    ) || !isPlatformAdmin;

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("failed");
  const [view, setView] = useCollectionViewMode("notification-deliveries");

  const [retry, setRetry] = useState(null);
  const [reason, setReason] = useState("");

  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [kind, setKind] = useState("announcement");
  const [confirm, setConfirm] = useState(false);

  const scope = isPlatformAdmin ? "platform" : "organization";

  const options = {
    organizationId: isPlatformAdmin ? null : organizationId,
    params: { scope }
  };

  const client = useQueryClient();

  const query = useQuery({
    queryKey: [
      "notification-operations",
      scope,
      organizationId,
      viewer,
      status,
      page
    ],
    enabled: isPlatformAdmin || (role === "admin" && Boolean(organizationId)),
    queryFn: async () => {
      const result = await apiClient.get("/notification-operations", {
        ...options,
        params: {
          scope,
          page,
          limit: 20,
          ...(status && { status })
        }
      });

      const data = result.data.data;

      if (!Array.isArray(data?.items) || !data?.stats) {
        throw new Error("Notification operations response is invalid.");
      }

      return {
        ...data,
        pagination: result.data.meta
      };
    },
    refetchInterval: 30000
  });

  /**
   * Retries one failed notification after an administrator supplies a reason.
   */
  const mutation = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/notification-operations/${retry._id}/retry`,
        { reason },
        options
      ),

    onSuccess: () => {
      setRetry(null);
      setReason("");

      client.invalidateQueries({
        queryKey: ["notification-operations"]
      });

      client.invalidateQueries({
        queryKey: ["audience-jobs"]
      });

      toast.success("Notification queued for retry.");
    },

    onError: (error) => toast.error(error.message)
  });

  /**
   * Queues a platform communication.
   * The confirmation step is kept separate from the composition form.
   */
  const communication = useMutation({
    mutationFn: () =>
      apiClient.post(
        "/notification-operations/communications",
        { title, message, kind },
        options
      ),

    onSuccess: () => {
      setConfirm(false);
      setComposeOpen(false);
      setTitle("");
      setMessage("");
      setKind("announcement");

      client.invalidateQueries({
        queryKey: ["notification-operations"]
      });

      toast.success("Communication queued.");
    },

    onError: (error) => toast.error(error.message)
  });

  if (!isPlatformAdmin && role !== "admin") {
    return (
      <Card className="flex items-start gap-3">
        <ShieldCheck className="text-muted-foreground mt-0.5 size-5 shrink-0" />
        <div>
          <h2 className="font-medium">Administrator access required</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Notification delivery operations are available only to authorized
            administrators.
          </p>
        </div>
      </Card>
    );
  }

  const stats = query.data?.stats ?? {};

  return (
    <div className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
      <PageHeader
        eyebrow="System operations"
        title="Notification delivery"
        description="Monitor notification processing, investigate failed deliveries, and manage audience delivery jobs."
      />

      <QueryState
        query={query}
        label="Loading delivery details"
        variant="notificationDeliveryDetails"
      >
        {query.data && (
          <>
            {/* Delivery overview */}
            <section className="space-y-3">
              <SectionHeading
                icon={Activity}
                title="Delivery overview"
                description="Current delivery counts for the selected scope."
              />

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <OperationStat
                  label="Pending"
                  value={stats.pending}
                  icon={Clock3}
                  description="Awaiting processing"
                  tone="warning"
                />

                <OperationStat
                  label="SMTP accepted"
                  value={stats.sent}
                  icon={CheckCircle2}
                  description="Accepted by email provider"
                  tone="success"
                />

                <OperationStat
                  label="Failed"
                  value={stats.failed}
                  icon={XCircle}
                  description="Require investigation"
                  tone="danger"
                />

                <OperationStat
                  label="Skipped"
                  value={stats.skipped}
                  icon={AlertCircle}
                  description="Not sent"
                />

                <OperationStat
                  label="Audience jobs pending"
                  value={query.data.fanoutPending}
                  icon={Users}
                  description="Awaiting recipient processing"
                />
              </div>

              <div className="border-border bg-muted/40 text-muted-foreground flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <p>
                  SMTP acceptance confirms that the email provider accepted a
                  message. It does not confirm delivery to the recipient's
                  inbox.
                </p>
              </div>
            </section>

            {/* Individual notification deliveries */}
            <section className="space-y-4">
              <SectionHeading
                icon={Bell}
                title="Notification deliveries"
                description="Inspect individual notification delivery attempts and retry eligible failures."
              />

              <div className="min-w-0 space-y-3">
                <div>
                  <h3 className="font-medium">Delivery records</h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Review the latest delivery activity.
                  </p>
                </div>

                <DataToolbar
                  filters={
                    <DataToolbarSelect
                      label="Filter delivery records by status"
                      visibleLabel="Status"
                      value={status}
                      onChange={(event) => {
                        setStatus(event.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">All statuses</option>
                      {["pending", "sent", "failed", "skipped"].map((value) => (
                        <option key={value} value={value}>
                          {getDeliveryStatus(value).label}
                        </option>
                      ))}
                    </DataToolbarSelect>
                  }
                  resultCount={query.data.items.length}
                  totalCount={query.data.pagination?.total}
                  resultLabel="deliveries"
                  isBusy={query.isFetching}
                  view={view}
                  onViewChange={setView}
                  viewLabel="Delivery records layout"
                  hasActiveFilters={Boolean(status)}
                  onClearFilters={() => {
                    setStatus("");
                    setPage(1);
                  }}
                />

                {query.data.items.length > 0 ? (
                  view === "list" ? (
                    <DataTable
                      caption="Notification delivery attempts"
                      minWidth="70rem"
                      rows={query.data.items}
                      getRowKey={(item) => item._id}
                      columns={[
                        {
                          key: "title",
                          label: "Notification",
                          rowHeader: true,
                          cellClassName: "min-w-48",
                          render: (item) =>
                            item.title || "Untitled notification"
                        },
                        {
                          key: "emailStatus",
                          label: "Email status",
                          render: (item) => (
                            <DeliveryStatus status={item.emailStatus} />
                          )
                        },
                        {
                          key: "attempts",
                          label: "Failed attempts",
                          numeric: true,
                          render: (item) => item.attempts ?? 0
                        },
                        {
                          key: "inApp",
                          label: "In-app",
                          render: (item) =>
                            item.inAppDeliveredAt
                              ? "Persisted"
                              : "Not persisted"
                        },
                        {
                          key: "failure",
                          label: "Last failure",
                          cellClassName: "min-w-36 font-mono text-xs",
                          render: (item) => item.lastFailureCode || "—"
                        },
                        {
                          key: "createdAt",
                          label: "Created",
                          render: (item) =>
                            item.createdAt
                              ? new Date(item.createdAt).toLocaleString()
                              : "—"
                        },
                        {
                          key: "actions",
                          label: "Actions",
                          render: (item) =>
                            canOperate && item.emailStatus === "failed" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRetry(item);
                                  setReason("");
                                }}
                              >
                                Review retry
                              </Button>
                            ) : (
                              <span className="text-muted-foreground text-xs">
                                —
                              </span>
                            )
                        }
                      ]}
                    />
                  ) : (
                    <div>
                      {query.data.items.map((item) => (
                        <DeliveryRow
                          key={item._id}
                          item={item}
                          canOperate={canOperate}
                          onRetry={(selected) => {
                            setRetry(selected);
                            setReason("");
                          }}
                        />
                      ))}
                    </div>
                  )
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <div className="bg-muted flex size-11 items-center justify-center rounded-full">
                      <Mail className="text-muted-foreground size-5" />
                    </div>
                    <h3 className="mt-3 font-medium">No matching deliveries</h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      No notification deliveries were found for this status.
                    </p>
                  </div>
                )}

                <div className="border-t pt-4">
                  <Pagination {...query.data.pagination} onChange={setPage} />
                </div>
              </div>
            </section>
          </>
        )}
      </QueryState>

      {/* Individual notification retry panel */}
      {retry && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setRetry(null);
          }}
          title="Retry notification delivery"
          description="Review the failed notification before queueing another attempt."
          busy={mutation.isPending}
          protectChanges
          size="md"
        >
          <div className="space-y-5">
            <div className="border-border bg-muted/30 rounded-xl border p-4">
              <div className="flex items-start gap-3">
                <div className="bg-background flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <RefreshCw className="text-muted-foreground size-4" />
                </div>

                <div className="min-w-0">
                  <h3 className="font-semibold">{retry.title}</h3>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <DeliveryStatus status={retry.emailStatus} />
                    <span className="text-muted-foreground text-xs">
                      {retry.attempts ?? 0} failed attempts
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-border text-muted-foreground flex items-start gap-2 rounded-lg border px-3 py-3 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>
                The worker will check preferences and stale deadlines again.
                SMTP delivery can be duplicated after an ambiguous provider
                response.
              </p>
            </div>

            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                mutation.mutate();
              }}
            >
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">
                  Reason for retry
                </span>
                <textarea
                  className={field}
                  rows={4}
                  minLength={10}
                  maxLength={1000}
                  required
                  placeholder="Explain why this notification should be retried..."
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <span className="text-muted-foreground mt-1 block text-xs">
                  Minimum 10 characters. Maximum 1000 characters.
                </span>
              </label>

              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button type="submit" loading={mutation.isPending}>
                  <RefreshCw className="mr-2 size-4" />
                  Queue retry
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => setRetry(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </ResponsivePanel>
      )}

      {/* Audience delivery jobs */}
      <AudienceJobs
        scope={scope}
        organizationId={options.organizationId}
        viewer={viewer}
        canOperate={canOperate}
      />

      {/* Platform communication composer */}
      {isPlatformAdmin && canOperate && (
        <section className="space-y-4">
          <SectionHeading
            icon={Megaphone}
            title="Platform communications"
            description="Prepare announcements, maintenance notices, and security communications."
            action={
              <Button type="button" onClick={() => setComposeOpen(true)}>
                <Send className="mr-2 size-4" />
                New communication
              </Button>
            }
          />

          <Card className="flex items-start gap-3">
            <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
              <ShieldCheck className="size-4" />
            </div>

            <div>
              <h3 className="font-medium">Controlled platform messaging</h3>
              <p className="text-muted-foreground mt-1 text-sm">
                Communications are queued for active accounts. Announcements and
                maintenance notices respect notification preferences; security
                communications bypass them.
              </p>
            </div>
          </Card>

          <ResponsivePanel
            open={composeOpen}
            onOpenChange={setComposeOpen}
            title="New platform communication"
            description="Compose and review a communication before it is queued."
            busy={communication.isPending}
            protectChanges
          >
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                setConfirm(true);
              }}
            >
              <div className="border-border bg-muted/30 rounded-xl border p-4">
                <div className="flex items-start gap-3">
                  <div className="bg-background flex size-9 shrink-0 items-center justify-center rounded-lg">
                    <Megaphone className="text-muted-foreground size-4" />
                  </div>
                  <div>
                    <h3 className="font-medium">Communication details</h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      Select the communication type and provide its content.
                    </p>
                  </div>
                </div>
              </div>

              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">
                  Communication type
                </span>
                <select
                  className={field}
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                >
                  {["announcement", "maintenance", "security"].map((value) => (
                    <option key={value} value={value}>
                      {value.charAt(0).toUpperCase() + value.slice(1)}
                    </option>
                  ))}
                </select>
                <span className="text-muted-foreground mt-1 block text-xs">
                  Security communications bypass notification preferences.
                </span>
              </label>

              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">
                  Communication title
                </span>
                <input
                  className={field}
                  required
                  minLength={5}
                  maxLength={200}
                  placeholder="Enter a clear communication title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
                <span className="text-muted-foreground mt-1 block text-xs">
                  5–200 characters.
                </span>
              </label>

              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Message</span>
                <textarea
                  className={field}
                  required
                  minLength={20}
                  maxLength={1000}
                  rows={6}
                  placeholder="Write the message that active accounts will receive..."
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <span className="text-muted-foreground mt-1 block text-xs">
                  20–1000 characters.
                </span>
              </label>

              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button type="submit">Review communication</Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setComposeOpen(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </ResponsivePanel>
        </section>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Queue platform communication?"
        description={`This will queue “${title}” for all active accounts.`}
        confirmLabel="Queue communication"
        pending={communication.isPending}
        onConfirm={() => communication.mutate()}
      />
    </div>
  );
}

/**
 * Displays and manages audience fanout jobs.
 *
 * Audience jobs represent recipient-processing work, which is distinct from
 * individual notification delivery records.
 */
function AudienceJobs({ scope, organizationId, viewer, canOperate }) {
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(null);
  const [reason, setReason] = useState("");

  const client = useQueryClient();

  const query = useQuery({
    queryKey: ["audience-jobs", scope, organizationId, viewer, page],

    queryFn: async () => {
      const result = await apiClient.get("/notification-operations/fanout", {
        organizationId,
        params: {
          scope,
          page,
          limit: 10
        }
      });

      if (!Array.isArray(result.data.data)) {
        throw new Error("Audience delivery response is invalid.");
      }

      return {
        items: result.data.data,
        pagination: result.data.meta
      };
    },

    refetchInterval: 30000
  });

  /**
   * Resumes an audience job from its last committed recipient.
   */
  const mutation = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/notification-operations/fanout/${retry._id}/retry`,
        { reason },
        {
          organizationId,
          params: { scope }
        }
      ),

    onSuccess: () => {
      setRetry(null);
      setReason("");

      client.invalidateQueries({
        queryKey: ["audience-jobs"]
      });

      client.invalidateQueries({
        queryKey: ["notification-operations"]
      });

      toast.success("Audience delivery queued to resume.");
    },

    onError: (error) => toast.error(error.message)
  });

  return (
    <section className="space-y-4">
      <SectionHeading
        icon={Users}
        title="Audience delivery jobs"
        description="Monitor the processing of communication recipients and resume failed jobs."
      />

      <Card className="space-y-4">
        <QueryState
          query={query}
          label="Loading notification delivery history"
          variant="table"
          rows={5}
          columns={5}
        >
          {query.data && (
            <>
              {query.data.items.length > 0 ? (
                <div>
                  {query.data.items.map((item) => (
                    <AudienceJobRow
                      key={item._id}
                      item={item}
                      canOperate={canOperate}
                      onRetry={(selected) => {
                        setRetry(selected);
                        setReason("");
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-9 text-center">
                  <div className="bg-muted flex size-11 items-center justify-center rounded-full">
                    <Users className="text-muted-foreground size-5" />
                  </div>
                  <h3 className="mt-3 font-medium">
                    No audience delivery jobs
                  </h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Audience processing jobs will appear here when available.
                  </p>
                </div>
              )}

              <div className="border-t pt-4">
                <Pagination {...query.data.pagination} onChange={setPage} />
              </div>
            </>
          )}
        </QueryState>
      </Card>

      {retry && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setRetry(null);
          }}
          title="Resume audience delivery"
          description="Review the failed job before resuming recipient processing."
          busy={mutation.isPending}
          protectChanges
          size="md"
        >
          <div className="space-y-5">
            <div className="border-border bg-muted/30 rounded-xl border p-4">
              <div className="flex items-start gap-3">
                <div className="bg-background flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <Users className="text-muted-foreground size-4" />
                </div>

                <div className="min-w-0">
                  <h3 className="font-semibold">{retry.title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {retry.failed
                      ? `Failed: ${retry.failureCode ?? "Unknown error"}`
                      : "Audience processing incomplete"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {retry.attempts ?? 0} failed attempts
                  </p>
                </div>
              </div>
            </div>

            <div className="border-border text-muted-foreground flex items-start gap-2 rounded-lg border px-3 py-3 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>
                The job resumes from its last committed recipient. Already
                queued deliveries are deduplicated.
              </p>
            </div>

            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                mutation.mutate();
              }}
            >
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">
                  Reason for resuming
                </span>
                <textarea
                  className={field}
                  rows={4}
                  required
                  minLength={10}
                  maxLength={1000}
                  placeholder="Explain why this audience job should resume..."
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <span className="text-muted-foreground mt-1 block text-xs">
                  Minimum 10 characters. Maximum 1000 characters.
                </span>
              </label>

              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button type="submit" loading={mutation.isPending}>
                  <RefreshCw className="mr-2 size-4" />
                  Resume audience delivery
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => setRetry(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </ResponsivePanel>
      )}
    </section>
  );
}

/**
 * Displays one audience fanout job and its current processing state.
 */
function AudienceJobRow({ item, canOperate, onRetry }) {
  const StatusIcon = item.failed
    ? XCircle
    : item.finished
      ? CheckCircle2
      : Clock3;
  const state = item.failed
    ? {
        label: "Failed",
        tone: "warning"
      }
    : item.finished
      ? {
          label: "Processed",
          tone: "success"
        }
      : {
          label: "Queued / processing",
          tone: "neutral"
        };

  return (
    <div className="flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-muted text-muted-foreground mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Users className="size-4" aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{item.title || "Untitled job"}</h3>
            <Badge
              tone={state.tone}
              className="inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <StatusIcon className="size-3.5" aria-hidden="true" />
              {state.label}
            </Badge>
          </div>

          <p className="text-muted-foreground mt-1 text-sm">
            {item.failed
              ? `Failure: ${item.failureCode ?? "Unknown error"}`
              : item.finished
                ? "All audience recipients processed"
                : "Recipient processing is queued or in progress"}
          </p>

          <p className="text-muted-foreground mt-1 text-xs">
            {item.attempts ?? 0} failed attempts
          </p>
        </div>
      </div>

      {canOperate && item.failed && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="shrink-0"
          onClick={() => onRetry(item)}
        >
          <RefreshCw className="mr-2 size-3.5" />
          Review retry
        </Button>
      )}
    </div>
  );
}
