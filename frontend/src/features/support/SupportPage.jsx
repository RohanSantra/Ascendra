import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  FileText,
  Filter,
  LockKeyhole,
  Mail,
  MessageSquare,
  Paperclip,
  Search,
  Send,
  ShieldCheck,
  UserRound,
  Users
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

import { apiClient } from "@/lib/api/apiClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

import { ConfidentialRouting } from "./ConfidentialRouting.jsx";

/**
 * Shared form-control styling.
 * Uses semantic theme tokens for consistent light and dark themes.
 */
const field =
  "min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

const categories = [
  "technical",
  "authentication",
  "upload_download",
  "video",
  "course",
  "assessment",
  "enrollment",
  "organization_access",
  "permissions",
  "security",
  "privacy",
  "data_exposure",
  "misconduct",
  "complaint",
  "suggestion",
  "other"
];

const states = [
  "submitted",
  "acknowledged",
  "under_review",
  "waiting_for_reporter",
  "escalated",
  "resolved",
  "closed",
  "reopened"
];

const priorities = ["low", "normal", "high", "critical"];

const confidentialCategories = [
  "security",
  "privacy",
  "data_exposure",
  "misconduct"
];

/**
 * Converts API enum values into readable labels.
 */
const label = (value = "") => String(value).replaceAll("_", " ");

/**
 * Returns a consistent status presentation.
 * Unknown backend values remain visible without breaking the UI.
 */
function getStatusPresentation(status) {
  if (["resolved", "closed"].includes(status)) {
    return { label: label(status), tone: "success" };
  }

  if (
    ["submitted", "waiting_for_reporter", "reopened", "escalated"].includes(
      status
    )
  ) {
    return { label: label(status), tone: "warning" };
  }

  return {
    label: label(status || "unknown"),
    tone: "neutral"
  };
}

/**
 * Returns a priority presentation using supported Badge tones.
 */
function getPriorityPresentation(priority) {
  if (priority === "critical" || priority === "high") {
    return { label: label(priority), tone: "warning" };
  }

  return {
    label: label(priority || "normal"),
    tone: "neutral"
  };
}

/**
 * Reusable section heading for support page sections.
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
 * Consistent labelled form field wrapper.
 */
function FormField({ label: fieldLabel, hint, children, className = "" }) {
  return (
    <label className={`block min-w-0 space-y-1.5 text-sm ${className}`}>
      <span className="block font-medium">{fieldLabel}</span>
      {children}
      {hint && (
        <span className="text-muted-foreground block text-xs">{hint}</span>
      )}
    </label>
  );
}

/**
 * Compact status and priority display for a support case.
 */
function CaseBadges({ status, priority }) {
  const statusPresentation = getStatusPresentation(status);
  const priorityPresentation = getPriorityPresentation(priority);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone={priorityPresentation.tone}>
        {priorityPresentation.label}
      </Badge>
      <Badge tone={statusPresentation.tone}>{statusPresentation.label}</Badge>
    </div>
  );
}

/**
 * Support page entry point.
 *
 * Determines the active support scope from membership context and URL state.
 * Case navigation is kept in search parameters so a conversation can be
 * opened directly and shared through the application's normal routing.
 */
export function SupportPage() {
  const { organizationId, role, isPlatformAdmin, isPending } =
    useCurrentOrganizationMembership();

  const [params, setParams] = useSearchParams();

  if (isPending && !isPlatformAdmin) {
    return (
      <SectionSkeleton
        label="Loading your support context"
        variant="supportContext"
      />
    );
  }

  if (
    !isPlatformAdmin &&
    !organizationId &&
    params.get("scope") === "organization"
  ) {
    return (
      <ErrorNotice
        title="Organisation support is unavailable"
        message="Open an organisation workspace to see its cases, or switch to platform support."
        actions={
          <Button
            variant="outline"
            onClick={() => setParams({ scope: "platform" })}
          >
            Open platform support
          </Button>
        }
      />
    );
  }

  const scope =
    isPlatformAdmin || !organizationId
      ? "platform"
      : params.get("scope") === "platform"
        ? "platform"
        : "organization";

  return (
    <Support
      key={`${scope}:${organizationId}`}
      availableOrganizationId={organizationId}
      organizationId={scope === "organization" ? organizationId : null}
      role={role}
      isPlatformAdmin={isPlatformAdmin}
      scope={scope}
      caseId={params.get("caseId")}
      navigate={(next) => setParams({ scope, ...next })}
      changeScope={(value) => setParams({ scope: value })}
    />
  );
}

/**
 * Main support workspace.
 *
 * Organization users can submit reports to their organization or platform
 * support. Platform administrators can review platform cases subject to
 * backend authorization and confidential-routing permissions.
 */
function Support({
  organizationId,
  availableOrganizationId,
  role,
  isPlatformAdmin,
  scope,
  caseId,
  navigate,
  changeScope
}) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const platformPermissions = useAuthStore(
    (state) => state.user?.platformPermissions
  );

  const [page, setPage] = useState(1);
  const [view, setView] = useCollectionViewMode("support-reports");
  const [queue, setQueue] = useState(isPlatformAdmin ? "inbox" : "mine");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");

  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [composing, setComposing] = useState(false);

  const canManage = scope === "platform" ? isPlatformAdmin : role === "admin";

  const query = useQuery({
    queryKey: [
      "support",
      scope,
      organizationId,
      viewer,
      role,
      queue,
      status,
      priority,
      search,
      page
    ],

    queryFn: async () => {
      const response = await apiClient.get("/support/cases", {
        organizationId,
        params: {
          scope,
          queue,
          page,
          limit: 15,
          ...(status && { status }),
          ...(priority && { priority }),
          ...(search && { search })
        }
      });

      return {
        items: Array.isArray(response.data.data) ? response.data.data : [],
        pagination: response.data.meta
      };
    }
  });

  const hasConfidentialPermissions =
    isPlatformAdmin &&
    ["confidential_cases", "manage_administrators"].every((permission) =>
      platformPermissions?.includes(permission)
    );

  return (
    <div className="page-tone-rose mx-auto w-full max-w-screen-2xl min-w-0 space-y-8">
      <PageHeader
        eyebrow={scope === "platform" ? "Platform operations" : "Organization"}
        title="Support & reports"
        help={{
          title: "What to include in a report",
          content:
            "Describe what you tried, what happened and what you expected. Include the course or page name, but never share passwords or access codes. Open the report again to follow replies."
        }}
        description={
          isPlatformAdmin
            ? "Review and manage Platform Support cases."
            : "Report problems, follow responses, and communicate with the appropriate support team."
        }
        actions={
          !isPlatformAdmin && (
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() => {
                setComposing((current) => !current);
                navigate({});
              }}
            >
              {composing ? "Close report form" : "Report a problem"}
            </Button>
          )
        }
      />

      {hasConfidentialPermissions && <ConfidentialRouting />}

      {/* Support destination and queue controls */}
      <Card className="space-y-4">
        <SectionHeading
          icon={Filter}
          title="Find a report"
          description="Filter cases by destination, queue, status, or priority."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {!isPlatformAdmin && availableOrganizationId && (
            <FormField label="Support destination">
              <select
                className={field}
                value={scope}
                onChange={(event) => changeScope(event.target.value)}
              >
                <option value="organization">Organization support</option>
                <option value="platform">Platform support</option>
              </select>
            </FormField>
          )}

          {canManage && (
            <FormField label="Report queue">
              <select
                className={field}
                value={queue}
                onChange={(event) => {
                  setQueue(event.target.value);
                  setPage(1);
                }}
              >
                <option value="mine">My reports</option>
                <option value="inbox">Support inbox</option>
              </select>
            </FormField>
          )}

          <FormField label="Status">
            <select
              className={field}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {states.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Priority">
            <select
              className={field}
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All priorities</option>
              {priorities.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <form
          className="flex flex-col gap-2 border-t pt-4 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(searchInput.trim());
            setPage(1);
          }}
        >
          <label htmlFor="support-search" className="sr-only">
            Search report subjects
          </label>

          <div className="relative min-w-0 flex-1">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="support-search"
              className={`${field} pl-9`}
              type="search"
              maxLength={100}
              value={searchInput}
              placeholder="Search report subjects"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>

          <Button type="submit" variant="outline" className="w-full sm:w-auto">
            Search reports
          </Button>
        </form>

        {(status || priority || search) && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <span className="text-muted-foreground text-xs">
              Active filters:
            </span>

            {status && <Badge>{label(status)}</Badge>}
            {priority && <Badge>{label(priority)} priority</Badge>}
            {search && <Badge>Search: {search}</Badge>}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setStatus("");
                setPriority("");
                setSearch("");
                setSearchInput("");
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {/* New report form */}
      {composing && !isPlatformAdmin && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setComposing(false);
          }}
          title="New support report"
          description="Provide the details needed to investigate your issue."
          busy={false}
          protectChanges
          size="lg"
        >
          <ReportForm
            organizationId={organizationId}
            scope={scope}
            onCreated={(item) => {
              setComposing(false);
              navigate({ caseId: item._id });
              query.refetch();
            }}
          />
        </ResponsivePanel>
      )}

      {/* Case conversation */}
      {caseId ? (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) navigate({});
          }}
          title="Support conversation"
          description="Review the report, communicate with handlers, and follow its progress."
          busy={false}
          protectChanges
          size="lg"
        >
          {({ markSaved }) => (
            <CaseThread
              key={`${scope}:${caseId}`}
              onSaved={markSaved}
              organizationId={organizationId}
              scope={scope}
              caseId={caseId}
              onClose={() => navigate({})}
            />
          )}
        </ResponsivePanel>
      ) : (
        <section className="space-y-4">
          <SectionHeading
            icon={FileText}
            title="Support reports"
            description="Select a report to view its details and conversation."
          />

          <QueryState
            query={query}
            label="Loading support reports"
            variant="table"
            rows={5}
            columns={5}
          >
            {query.data && (
              <>
                <DataToolbar
                  resultCount={query.data.items?.length ?? 0}
                  totalCount={query.data.pagination?.total}
                  resultLabel="reports"
                  isBusy={query.isFetching}
                  view={view}
                  onViewChange={setView}
                  viewLabel="Support reports layout"
                  hasActiveFilters={Boolean(status || priority || search)}
                  onClearFilters={() => {
                    setStatus("");
                    setPriority("");
                    setSearch("");
                    setSearchInput("");
                    setPage(1);
                  }}
                  actions={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => query.refetch()}
                      disabled={query.isFetching}
                    >
                      {query.isFetching ? "Refreshing…" : "Refresh"}
                    </Button>
                  }
                />
                {query.data.items?.length > 0 ? (
                  view === "list" ? (
                    <DataTable
                      caption="Support reports"
                      minWidth="68rem"
                      view={view}
                      rows={query.data.items}
                      getRowKey={(item) => item._id}
                      columns={[
                        {
                          key: "report",
                          label: "Report",
                          rowHeader: true,
                          cellClassName: "min-w-60",
                          render: (item) => (
                            <div className="max-w-sm min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-muted-foreground font-mono text-xs">
                                  {item.reference}
                                </span>
                                {item.confidential && (
                                  <Badge tone="neutral">
                                    <ShieldCheck
                                      className="mr-1 size-3.5"
                                      aria-hidden="true"
                                    />
                                    Confidential
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1 truncate font-semibold">
                                {item.subject || "Untitled report"}
                              </p>
                            </div>
                          )
                        },
                        {
                          key: "category",
                          label: "Category",
                          render: (item) => label(item.category ?? "other")
                        },
                        {
                          key: "priorityStatus",
                          label: "Priority & status",
                          render: (item) => (
                            <CaseBadges
                              status={item.status}
                              priority={item.priority}
                            />
                          )
                        },
                        {
                          key: "updatedAt",
                          label: "Last updated",
                          render: (item) =>
                            item.updatedAt
                              ? new Date(item.updatedAt).toLocaleString()
                              : "Recently"
                        },
                        {
                          key: "actions",
                          label: "Actions",
                          render: (item) => (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => navigate({ caseId: item._id })}
                            >
                              Open report
                              <ArrowUpRight
                                className="ml-1 size-4"
                                aria-hidden="true"
                              />
                            </Button>
                          )
                        }
                      ]}
                    />
                  ) : (
                    <Card className="overflow-hidden p-0">
                      <div className="divide-border divide-y">
                        {query.data.items.map((item) => (
                          <button
                            key={item._id}
                            type="button"
                            onClick={() => navigate({ caseId: item._id })}
                            className="group hover:bg-accent/50 focus-visible:outline-ring flex w-full flex-col gap-3 px-4 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                          >
                            {/* Report identity and metadata */}
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <div className="bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors">
                                {item.confidential ? (
                                  <LockKeyhole
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <MessageSquare
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="text-muted-foreground font-mono text-xs">
                                    {item.reference}
                                  </span>

                                  {item.confidential && (
                                    <span className="text-primary inline-flex items-center gap-1 text-xs font-medium">
                                      <ShieldCheck
                                        className="size-3.5"
                                        aria-hidden="true"
                                      />
                                      Confidential
                                    </span>
                                  )}
                                </div>

                                <h3 className="mt-1 truncate text-sm font-semibold">
                                  {item.subject || "Untitled report"}
                                </h3>

                                <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
                                  <span className="capitalize">
                                    {label(item.category ?? "other")}
                                  </span>

                                  <span aria-hidden="true">·</span>

                                  <span>
                                    Updated{" "}
                                    {item.updatedAt
                                      ? new Date(
                                          item.updatedAt
                                        ).toLocaleString()
                                      : "recently"}
                                  </span>
                                </p>
                              </div>
                            </div>

                            {/* Status and navigation */}
                            <div className="flex items-center justify-between gap-3 pl-[52px] sm:shrink-0 sm:justify-end sm:pl-0">
                              <CaseBadges
                                status={item.status}
                                priority={item.priority}
                              />

                              <ArrowUpRight
                                className="text-muted-foreground group-hover:text-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    </Card>
                  )
                ) : (
                  <EmptyState
                    title="No reports in this queue"
                    description="Submitted reports and authorized support requests will appear here."
                  />
                )}

                <Pagination
                  page={page}
                  {...(query.data.pagination ?? {})}
                  onChange={setPage}
                  busy={query.isFetching}
                />
              </>
            )}
          </QueryState>
        </section>
      )}
    </div>
  );
}

/**
 * Creates a support report and optionally uploads its attachments.
 *
 * The report is created first. Attachments are then uploaded individually
 * through the existing support attachment endpoint.
 */
function ReportForm({ organizationId, scope, onCreated }) {
  const supportSettings = useQuery({
    queryKey: ["support-public-settings"],
    queryFn: async () =>
      (await apiClient.get("/settings/platform/public")).data.data
  });

  const [data, setData] = useState({
    subject: "",
    description: "",
    category: "technical",
    priority: "normal",
    confidential: false
  });

  const [files, setFiles] = useState([]);
  const [uploadError, setUploadError] = useState("");

  const confidentialCategory = confidentialCategories.includes(data.category);

  const availableCategories = Array.isArray(
    supportSettings.data?.issueCategories
  )
    ? supportSettings.data.issueCategories
    : categories;

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await apiClient.post(
        "/support/cases",
        {
          ...data,
          confidential:
            data.confidential || (scope === "platform" && confidentialCategory),
          route: window.location.pathname
        },
        {
          organizationId,
          params: { scope }
        }
      );

      const item = response.data.data;
      let failedAttachment = false;

      for (const file of files) {
        try {
          await apiClient.post(`/support/cases/${item._id}/attachments`, file, {
            organizationId,
            params: { scope },
            headers: {
              "Content-Type": file.type,
              "X-File-Name": file.name.replace(/[^\w .()-]/g, "_").slice(0, 150)
            }
          });
        } catch {
          failedAttachment = true;

          setUploadError(
            `Report ${item.reference} was submitted, but an attachment failed to upload.`
          );

          toast.error(
            `Report submitted, but an attachment failed. You can add it from the case conversation.`
          );

          break;
        }
      }

      return { item, failedAttachment };
    },

    onSuccess: ({ item, failedAttachment }) => {
      if (!failedAttachment) {
        toast.success("Your report was submitted.");
      }

      onCreated(item);
    },

    onError: (error) => toast.error(error.message)
  });

  /**
   * Validates the selected attachments before allowing submission.
   */
  function handleFilesChange(event) {
    const selected = Array.from(event.target.files ?? []);

    const invalid =
      selected.length > 3 ||
      selected.some(
        (file) =>
          file.size > 5242880 ||
          !["image/png", "image/jpeg", "application/pdf"].includes(file.type)
      );

    if (invalid) {
      setUploadError("Select up to three supported files, each at most 5 MB.");
      setFiles([]);
    } else {
      setUploadError("");
      setFiles(selected);
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-border bg-muted/30 rounded-xl border p-4">
        <div className="flex items-start gap-3">
          <div className="bg-background flex size-9 shrink-0 items-center justify-center rounded-lg">
            <MessageSquare className="text-muted-foreground size-4" />
          </div>

          <div>
            <h3 className="font-medium">Describe your issue</h3>
            <p className="text-muted-foreground mt-1 text-sm">
              Provide enough detail for the support team to understand and
              investigate the problem.
            </p>
          </div>
        </div>
      </div>

      {supportSettings.data?.supportEmail && (
        <div className="border-border flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm">
          <Mail className="text-muted-foreground size-4 shrink-0" />
          <span className="text-muted-foreground">Support contact:</span>
          <a
            className="text-primary focus-visible:ring-ring rounded-sm font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            href={`mailto:${supportSettings.data.supportEmail}`}
          >
            {supportSettings.data.supportEmail}
          </a>
        </div>
      )}

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
      >
        <FormField
          label="Report subject"
          hint="Use a short, descriptive title. 5–200 characters."
        >
          <input
            className={field}
            required
            minLength={5}
            maxLength={200}
            placeholder="Example: Unable to access course materials"
            value={data.subject}
            onChange={(event) =>
              setData({ ...data, subject: event.target.value })
            }
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Category">
            <select
              className={field}
              value={data.category}
              onChange={(event) => {
                const category = event.target.value;

                setData((current) => ({
                  ...current,
                  category,
                  confidential:
                    scope === "platform" &&
                    confidentialCategories.includes(category)
                      ? true
                      : current.confidential
                }));
              }}
            >
              {availableCategories.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Severity">
            <select
              className={field}
              value={data.priority}
              onChange={(event) =>
                setData({ ...data, priority: event.target.value })
              }
            >
              {priorities.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField
          label="Description"
          hint="Include the steps to reproduce the issue and what you expected to happen. 20–6000 characters."
        >
          <textarea
            className={field}
            required
            minLength={20}
            maxLength={6000}
            rows={6}
            placeholder="Explain what happened, when it happened, and what you were trying to do..."
            value={data.description}
            onChange={(event) =>
              setData({ ...data, description: event.target.value })
            }
          />
        </FormField>

        {scope === "platform" && (
          <div className="border-border rounded-xl border p-4">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="accent-primary mt-1 size-4"
                checked={data.confidential || confidentialCategory}
                disabled={confidentialCategory}
                onChange={(event) =>
                  setData({
                    ...data,
                    confidential: event.target.checked
                  })
                }
              />

              <span className="min-w-0">
                <span className="flex items-center gap-2 font-medium">
                  <ShieldCheck className="text-primary size-4" />
                  Confidential report
                </span>

                <span className="text-muted-foreground mt-1 block text-sm">
                  Restrict access to you and specifically authorized platform
                  handlers. Your organization administrator cannot view this
                  case.
                </span>

                {confidentialCategory && (
                  <span className="text-primary mt-2 block text-xs">
                    This category requires confidential handling.
                  </span>
                )}
              </span>
            </label>
          </div>
        )}

        {scope === "organization" && confidentialCategory && (
          <div
            role="alert"
            className="border-border bg-muted/40 flex items-start gap-2 rounded-lg border p-3 text-sm"
          >
            <ShieldCheck className="text-primary mt-0.5 size-4 shrink-0" />
            <p>
              Security, privacy, data exposure, and misconduct reports must be
              submitted directly to Platform Support. Change the support
              destination above.
            </p>
          </div>
        )}

        <FormField
          label="Attachments"
          hint="Up to 3 files. PNG, JPEG, or PDF. Maximum 5 MB per file."
        >
          <div className="border-border rounded-lg border border-dashed p-4">
            <div className="flex items-start gap-3">
              <Paperclip className="text-muted-foreground mt-0.5 size-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">Add supporting files</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Screenshots or documents can help the support team
                  investigate.
                </p>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,application/pdf"
                  className="file:bg-muted mt-3 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-2 file:text-sm file:font-medium"
                  onChange={handleFilesChange}
                />
              </div>
            </div>

            {files.length > 0 && (
              <div className="mt-3 space-y-2 border-t pt-3">
                {files.map((file) => (
                  <div
                    key={`${file.name}:${file.size}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="min-w-0 truncate">{file.name}</span>
                    <span className="text-muted-foreground shrink-0">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </FormField>

        <div className="bg-muted/40 text-muted-foreground flex items-start gap-2 rounded-lg px-3 py-3 text-xs">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>
            Include only information relevant to the issue. Remove passwords,
            tokens, and unrelated private information from attachments.
          </p>
        </div>

        {(mutation.isError || uploadError) && (
          <p role="alert" className="text-destructive text-sm">
            {mutation.error?.message || uploadError}
          </p>
        )}

        <div className="flex flex-col items-stretch justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
          <p className="text-muted-foreground text-xs">
            Your report will be submitted to{" "}
            {scope === "platform" ? "Platform Support" : "Organization Support"}
            .
          </p>

          <Button
            type="submit"
            className="w-full sm:w-auto"
            loading={mutation.isPending}
            disabled={
              Boolean(uploadError) ||
              (scope === "organization" && confidentialCategory)
            }
          >
            <Send className="mr-2 size-4" />
            Submit report
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Displays the details, messages, attachments, and management controls
 * for one support case.
 *
 * The backend revision is included in update and escalation requests to
 * preserve optimistic concurrency protection.
 */
function CaseThread({ organizationId, scope, caseId, onClose, onSaved }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState("public");

  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [reason, setReason] = useState("");
  const [resolution, setResolution] = useState("");
  const [assignee, setAssignee] = useState("");

  const [handlerSearch, setHandlerSearch] = useState("");
  const [handlerPage, setHandlerPage] = useState(1);
  const [restrictedEscalation, setRestrictedEscalation] = useState(false);

  const client = useQueryClient();
  const options = { organizationId, params: { scope } };

  const query = useQuery({
    queryKey: ["support-detail", scope, organizationId, viewer, caseId, page],

    queryFn: async () =>
      (
        await apiClient.get(`/support/cases/${caseId}`, {
          organizationId,
          params: { scope, page, limit: 30 }
        })
      ).data.data
  });

  const item = query.data?.item;

  const messages = Array.isArray(query.data?.messages)
    ? query.data.messages
    : [];

  const attachments = Array.isArray(query.data?.attachments)
    ? query.data.attachments
    : [];

  const handlers = useQuery({
    queryKey: [
      "case-handler-options",
      scope,
      organizationId,
      viewer,
      caseId,
      handlerSearch,
      handlerPage
    ],

    enabled: query.data?.canManage === true,

    queryFn: async () => {
      const result = await apiClient.get("/support/handlers", {
        organizationId,
        params: {
          scope,
          caseId,
          search: handlerSearch,
          page: handlerPage,
          limit: 20
        }
      });

      return {
        items: Array.isArray(result.data.data) ? result.data.data : [],
        pagination: result.data.meta
      };
    }
  });

  /**
   * Handles replies, escalation, attachment upload, and case updates.
   * The API contract is intentionally kept separate for each action.
   */
  const mutation = useMutation({
    mutationFn: async ({ action, file }) => {
      const path = `/support/cases/${caseId}`;

      if (action === "reply") {
        return apiClient.post(
          `${path}/messages`,
          { body, visibility },
          options
        );
      }

      if (action === "escalate") {
        return apiClient.post(
          `${path}/escalate`,
          {
            expectedRevision: item.revision,
            reason,
            destination: restrictedEscalation
              ? "platform_confidential"
              : "platform"
          },
          options
        );
      }

      if (action === "attach") {
        return apiClient.post(`${path}/attachments`, file, {
          ...options,
          headers: {
            "Content-Type": file.type,
            "X-File-Name": file.name.replace(/[^\w .()-]/g, "_").slice(0, 150)
          }
        });
      }

      return apiClient.patch(
        path,
        {
          expectedRevision: item.revision,
          reason,
          ...(status && { status }),
          ...(priority && { priority }),
          ...(resolution && { resolution }),
          ...(assignee && {
            assignedTo: assignee === "none" ? null : assignee
          })
        },
        options
      );
    },

    onSuccess: (_result, variables) => {
      onSaved?.();

      if (variables.action === "reply") {
        setBody("");
      }

      if (variables.action === "escalate") {
        setReason("");
        setRestrictedEscalation(false);
      }

      if (variables.action === "update") {
        setResolution("");
        setReason("");
        setStatus("");
        setPriority("");
        setAssignee("");
      }

      client.invalidateQueries({
        queryKey: ["support-detail"]
      });

      client.invalidateQueries({
        queryKey: ["support"]
      });

      toast.success(
        variables.action === "reply"
          ? "Reply sent."
          : variables.action === "escalate"
            ? "Case escalated."
            : variables.action === "attach"
              ? "Attachment uploaded."
              : "Case updated."
      );
    },

    onError: (error) => toast.error(error.message)
  });

  /**
   * Downloads an attachment through the authenticated API.
   * The temporary object URL is revoked after the download starts.
   */
  async function download(file) {
    try {
      const response = await apiClient.get(
        `/support/cases/${caseId}/attachments/${file._id}`,
        {
          ...options,
          responseType: "blob"
        }
      );

      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`${file.name} downloaded.`);
    } catch (error) {
      toast.error(error.message);
    }
  }

  const canManage = query.data?.canManage === true;
  const updatedAt = item?.updatedAt ? new Date(item.updatedAt) : null;
  const updatedAtLabel =
    updatedAt && !Number.isNaN(updatedAt.getTime())
      ? updatedAt.toLocaleString()
      : null;

  return (
    <div className="space-y-5">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onClose}
        className="px-0"
      >
        <ArrowLeft className="mr-2 size-4" />
        Back to reports
      </Button>

      <QueryState
        query={query}
        label="Loading report details"
        variant="supportReportDetails"
      >
        {item && (
          <>
            {/* Case overview */}
            <Card className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-muted-foreground font-mono text-xs">
                    {item.reference}
                  </p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight">
                    {item.subject}
                  </h2>
                </div>

                <CaseBadges status={item.status} priority={item.priority} />
              </div>

              {item.confidential && (
                <div className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm">
                  <ShieldCheck className="text-primary size-4 shrink-0" />
                  <span className="font-medium">Confidential case</span>
                  <span className="text-muted-foreground">
                    Restricted access
                  </span>
                </div>
              )}

              <div className="grid gap-3 border-y py-4 sm:grid-cols-2">
                <div>
                  <p className="text-muted-foreground text-xs">Category</p>
                  <p className="mt-1 text-sm font-medium capitalize">
                    {item.category ? label(item.category) : "Not specified"}
                  </p>
                </div>

                {updatedAtLabel && (
                  <div>
                    <p className="text-muted-foreground text-xs">
                      Last updated
                    </p>
                    <p className="mt-1 text-sm font-medium">{updatedAtLabel}</p>
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold">Report description</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-7 whitespace-pre-wrap">
                  {item.description}
                </p>
              </div>

              {item.resolution && (
                <div className="border-border bg-muted/30 rounded-lg border p-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="text-primary size-4" />
                    <h3 className="text-sm font-semibold">Resolution</h3>
                  </div>
                  <p className="mt-2 text-sm leading-6 whitespace-pre-wrap">
                    {item.resolution}
                  </p>
                </div>
              )}

              {/* Attachments */}
              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <Paperclip className="text-muted-foreground size-4" />
                    Attachments
                  </h3>

                  <span className="text-muted-foreground text-xs">
                    {attachments.length} file
                    {attachments.length === 1 ? "" : "s"}
                  </span>
                </div>

                {attachments.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((file) => (
                      <Button
                        key={file._id}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => download(file)}
                      >
                        <Paperclip className="mr-2 size-3.5" />
                        <span className="max-w-44 truncate">{file.name}</span>
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    No attachments have been added.
                  </p>
                )}

                {item.attachmentCount < 3 && item.status !== "closed" && (
                  <FormField
                    label="Add an attachment"
                    hint="PNG, JPEG, or PDF. Maximum 5 MB."
                  >
                    <input
                      type="file"
                      accept="image/png,image/jpeg,application/pdf"
                      disabled={mutation.isPending}
                      className="file:bg-muted block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-2 file:text-sm file:font-medium"
                      onChange={(event) => {
                        const file = event.target.files?.[0];

                        if (
                          file &&
                          file.size <= 5242880 &&
                          [
                            "image/png",
                            "image/jpeg",
                            "application/pdf"
                          ].includes(file.type)
                        ) {
                          mutation.mutate({ action: "attach", file });
                        } else if (file) {
                          toast.error(
                            "Select a PNG, JPEG, or PDF file of at most 5 MB."
                          );
                        }

                        event.target.value = "";
                      }}
                    />
                  </FormField>
                )}
              </div>
            </Card>

            {/* Conversation */}
            <Card className="space-y-5">
              <SectionHeading
                icon={MessageSquare}
                title="Conversation"
                description="Messages between the reporter and authorized support handlers."
              />

              {messages.length > 0 ? (
                <div className="space-y-3">
                  {messages.map((message) => {
                    const internal = message.visibility === "internal";

                    return (
                      <article
                        key={message._id}
                        className={`rounded-xl border p-4 ${
                          internal
                            ? "border-border bg-muted/50"
                            : "border-border bg-card"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full">
                              <UserRound className="text-muted-foreground size-4" />
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {[
                                  message.author?.firstName,
                                  message.author?.lastName
                                ]
                                  .filter(Boolean)
                                  .join(" ") || "Support user"}
                              </p>

                              {internal && (
                                <span className="text-primary mt-0.5 inline-flex items-center gap-1 text-xs">
                                  <LockKeyhole className="size-3" />
                                  Internal note
                                </span>
                              )}
                            </div>
                          </div>

                          <time
                            className="text-muted-foreground text-xs"
                            dateTime={message.createdAt}
                          >
                            {message.createdAt
                              ? new Date(message.createdAt).toLocaleString()
                              : ""}
                          </time>
                        </div>

                        <p className="mt-3 text-sm leading-7 whitespace-pre-wrap">
                          {message.body}
                        </p>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="border-border rounded-lg border border-dashed py-8 text-center">
                  <MessageSquare className="text-muted-foreground mx-auto size-5" />
                  <p className="mt-2 text-sm font-medium">No replies yet</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Your conversation will appear here.
                  </p>
                </div>
              )}

              <div className="border-t pt-4">
                <Pagination
                  page={page}
                  {...query.data.pagination}
                  onChange={setPage}
                  busy={query.isFetching}
                />
              </div>

              {item.status !== "closed" && (
                <form
                  className="space-y-4 border-t pt-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    mutation.mutate({ action: "reply" });
                  }}
                >
                  {canManage && (
                    <FormField label="Message visibility">
                      <select
                        className={field}
                        value={visibility}
                        onChange={(event) => setVisibility(event.target.value)}
                      >
                        <option value="public">Reply to reporter</option>
                        <option value="internal">
                          Internal note (handlers only)
                        </option>
                      </select>
                    </FormField>
                  )}

                  <FormField
                    label={
                      visibility === "internal"
                        ? "Internal investigation note"
                        : "Your response"
                    }
                  >
                    <textarea
                      className={field}
                      rows={4}
                      required
                      maxLength={6000}
                      placeholder={
                        visibility === "internal"
                          ? "Add an internal note for authorized handlers..."
                          : "Write your response..."
                      }
                      value={body}
                      onChange={(event) => setBody(event.target.value)}
                    />
                  </FormField>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      loading={mutation.isPending}
                      disabled={!body.trim()}
                    >
                      <Send className="mr-2 size-4" />
                      {visibility === "internal"
                        ? "Save internal note"
                        : "Send response"}
                    </Button>
                  </div>
                </form>
              )}
            </Card>

            {/* Case management */}
            {(canManage || ["resolved", "closed"].includes(item.status)) && (
              <Card className="space-y-5">
                <SectionHeading
                  icon={Users}
                  title={canManage ? "Case management" : "Reopen report"}
                  description={
                    canManage
                      ? "Manage case status, priority, assignment, and resolution."
                      : "If the issue is not resolved, you can reopen this report."
                  }
                />

                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    mutation.mutate({ action: "update" });
                  }}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Next status">
                      <select
                        className={field}
                        value={status}
                        onChange={(event) => setStatus(event.target.value)}
                      >
                        <option value="">Keep current status</option>

                        {(canManage
                          ? states.filter(
                              (value) =>
                                !["submitted", "escalated"].includes(value)
                            )
                          : ["reopened"]
                        ).map((value) => (
                          <option key={value} value={value}>
                            {label(value)}
                          </option>
                        ))}
                      </select>
                    </FormField>

                    {canManage && (
                      <FormField label="Priority">
                        <select
                          className={field}
                          value={priority}
                          onChange={(event) => setPriority(event.target.value)}
                        >
                          <option value="">Keep current priority</option>
                          {priorities.map((value) => (
                            <option key={value} value={value}>
                              {label(value)}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    )}
                  </div>

                  {canManage && (
                    <>
                      <div className="border-border space-y-3 rounded-xl border p-4">
                        <div>
                          <h3 className="text-sm font-semibold">Assignment</h3>
                          <p className="text-muted-foreground mt-1 text-xs">
                            Find an eligible handler and assign this case.
                          </p>
                        </div>

                        <FormField label="Find a handler">
                          <input
                            className={field}
                            value={handlerSearch}
                            maxLength={100}
                            placeholder="Search handlers"
                            onChange={(event) => {
                              setHandlerSearch(event.target.value);
                              setHandlerPage(1);
                            }}
                          />
                        </FormField>

                        <FormField label="Assigned handler">
                          <select
                            className={field}
                            value={assignee}
                            onChange={(event) =>
                              setAssignee(event.target.value)
                            }
                          >
                            <option value="">Keep current assignment</option>
                            <option value="none">Unassigned</option>

                            {(handlers.data?.items ?? []).map((user) => (
                              <option key={user._id} value={user._id}>
                                {user.firstName} {user.lastName}
                                {user._id === viewer ? " (you)" : ""}
                              </option>
                            ))}
                          </select>
                        </FormField>

                        {handlers.isError && (
                          <p role="alert" className="text-destructive text-sm">
                            Handler options are unavailable.
                          </p>
                        )}

                        {handlers.data && (
                          <Pagination
                            {...handlers.data.pagination}
                            onChange={setHandlerPage}
                            busy={handlers.isFetching}
                          />
                        )}
                      </div>

                      <FormField
                        label="Resolution summary"
                        hint="Required by the backend when resolving or closing a case."
                      >
                        <textarea
                          className={field}
                          rows={3}
                          maxLength={3000}
                          placeholder="Describe the resolution or action taken..."
                          value={resolution}
                          onChange={(event) =>
                            setResolution(event.target.value)
                          }
                        />
                      </FormField>
                    </>
                  )}

                  <FormField
                    label="Reason / update context"
                    hint="Provide a reason for the requested case update."
                  >
                    <textarea
                      className={field}
                      rows={3}
                      required
                      minLength={5}
                      maxLength={3000}
                      placeholder="Explain why this case update is required..."
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </FormField>

                  <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                    {canManage && scope === "organization" && (
                      <label className="flex w-full items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="accent-primary mt-1 size-4"
                          checked={restrictedEscalation}
                          onChange={(event) =>
                            setRestrictedEscalation(event.target.checked)
                          }
                        />

                        <span>
                          Restrict escalation to confidential platform handlers
                          <span className="text-muted-foreground mt-1 block text-xs">
                            Use this for sensitive issues that require
                            restricted platform handling.
                          </span>
                        </span>
                      </label>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="submit"
                        loading={
                          mutation.isPending && !mutation.variables?.action
                        }
                        disabled={
                          (!status && !priority && !assignee) ||
                          mutation.isPending
                        }
                      >
                        Update case
                      </Button>

                      {canManage &&
                        scope === "organization" &&
                        !["closed", "resolved", "escalated"].includes(
                          item.status
                        ) && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={
                              reason.trim().length < 20 || mutation.isPending
                            }
                            onClick={() =>
                              mutation.mutate({ action: "escalate" })
                            }
                          >
                            <ArrowUpRight className="mr-2 size-4" />
                            Escalate to platform
                          </Button>
                        )}
                    </div>
                  </div>

                  {canManage && scope === "organization" && (
                    <p className="text-muted-foreground text-xs leading-5">
                      Escalation shares only the subject and summary you
                      provide. Internal notes, attachments, and organization
                      records remain in the original case.
                    </p>
                  )}
                </form>
              </Card>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
