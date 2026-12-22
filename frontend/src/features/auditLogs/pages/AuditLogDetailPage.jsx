import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import {
  Clock3,
  Fingerprint,
  History,
  ShieldCheck
} from "@/components/ui/icons.jsx";

import {
  getOrganizationAuditLog,
  getPlatformAuditLog
} from "@/features/auditLogs/api/auditLogs.api.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { objectIdSchema } from "@/features/auditLogs/schemas/auditLog.schema.js";
import { auditLogKeys } from "@/features/auditLogs/hooks/useAuditLogs.js";

const hrefClass =
  "inline-flex min-w-0 max-w-full items-center gap-1.5 break-words text-sm font-medium text-primary outline-none transition-colors hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring";

const human = (value) =>
  String(value || "Not recorded")
    .replaceAll("_", " ")
    .replaceAll(".", " / ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

/**
 * Formats scalar and structured audit values for safe, readable inspection.
 */
function formatValue(value) {
  if (value === undefined) return "Not recorded";
  if (value === null) return "None";
  if (value === "") return "Empty value";

  if (typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return "[Value unavailable]";
    }
  }

  return String(value);
}

/**
 * Formats timestamps without allowing invalid dates to break the page.
 */
function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "full",
    timeStyle: "medium"
  }).format(date);
}

/**
 * Resolves a readable actor label from the available historical actor data.
 */
function getActorName(actor) {
  return (
    actor?.name ||
    actor?.email ||
    (actor?.type === "system" ? "System" : "Actor name unavailable")
  );
}

/**
 * Returns a supported semantic badge tone for an audit outcome.
 */
function getStatusTone(status) {
  if (status === "success") return "success";
  if (status === "failure" || status === "denied") return "danger";

  return "neutral";
}

/**
 * Displays an individual before/after field change.
 */
function ChangeItem({ change }) {
  if (!change || typeof change !== "object" || Array.isArray(change)) {
    return (
      <section className="min-w-0 px-5 py-4">
        <p className="mb-2 text-sm font-medium">Recorded change</p>
        <pre className="bg-muted/40 max-h-64 overflow-auto rounded-lg p-3 text-xs break-all whitespace-pre-wrap">
          {formatValue(change)}
        </pre>
      </section>
    );
  }
  const field = typeof change.field === "string" ? change.field : "";
  const label = typeof change.label === "string" ? change.label : "";
  return (
    <section className="min-w-0 space-y-3 px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 text-sm font-semibold break-words">
          {label || (field ? human(field) : "Recorded change")}
        </h3>
        <span className="text-muted-foreground max-w-full font-mono text-xs break-all">
          {field || "Field not recorded"}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0">
          <p className="text-muted-foreground mb-1.5 text-xs font-medium">
            Before
          </p>
          <pre className="border-border bg-muted/40 max-h-64 overflow-auto rounded-md border p-3 text-xs leading-relaxed break-all whitespace-pre-wrap">
            {formatValue(change.before)}
          </pre>
        </div>

        <div className="min-w-0">
          <p className="text-muted-foreground mb-1.5 text-xs font-medium">
            After
          </p>
          <pre className="border-border bg-muted/40 max-h-64 overflow-auto rounded-md border p-3 text-xs leading-relaxed break-all whitespace-pre-wrap">
            {formatValue(change.after)}
          </pre>
        </div>
      </div>
    </section>
  );
}

/**
 * Renders the detail view for an organization or platform audit event.
 *
 * Platform events use the platform audit API. Organization events use the
 * current organization membership context and organization-scoped API.
 */
export function AuditLogDetailPage({ platform = false }) {
  const { auditLogId } = useParams();
  const membership = useCurrentOrganizationMembership();
  const { organizationId } = membership;
  const validId = objectIdSchema.safeParse(auditLogId).success;

  const query = useQuery({
    queryKey: platform
      ? auditLogKeys.platformDetail(auditLogId)
      : auditLogKeys.organizationDetail(organizationId, auditLogId),
    enabled: validId && (platform || Boolean(organizationId)),
    queryFn: () =>
      platform
        ? getPlatformAuditLog(auditLogId)
        : getOrganizationAuditLog({ organizationId, auditLogId })
  });

  const event = query.data;
  const resource = event?.resource ?? {};
  const actor = event?.actor ?? {};
  const changes = Array.isArray(event?.changes) ? event.changes : [];
  const resourceName =
    resource.name || event?.context?.resourceName || human(resource.type);
  const metadata = event?.metadata;
  const metadataEntries =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? Object.entries(metadata)
      : [];
  const hasMetadata =
    metadataEntries.length > 0 ||
    (metadata != null && typeof metadata !== "object") ||
    (Array.isArray(metadata) && metadata.length > 0);

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow={platform ? "Platform governance" : "Organization governance"}
        title="Audit event details"
        description="Inspect the recorded action, responsible actor, affected resource, and historical changes."
        icon={History}
      />

      {!validId ? (
        <Card className="space-y-2">
          <h2 className="font-semibold">Invalid audit event link</h2>
          <p className="text-muted-foreground text-sm">
            Return to the audit log and select an event to view its details.
          </p>
        </Card>
      ) : !platform && (membership.isPending || membership.isError) ? (
        <QueryState
          query={membership}
          label="Checking organization access..."
          variant="auditAccessCheck"
        />
      ) : !platform && !organizationId ? (
        <Card className="border-dashed p-6">
          <div className="flex items-start gap-3">
            <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg">
              <ShieldCheck
                size={18}
                className="text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <div>
              <h2 className="text-sm font-semibold">
                Organization context unavailable
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Select the organization that owns this audit event.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <QueryState
          query={query}
          label="Loading audit event details..."
          variant="auditEventDetails"
        >
          {event && (
            <div className="min-w-0 space-y-5">
              {/* Event overview */}
              <Card className="min-w-0 overflow-hidden p-0">
                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge tone={getStatusTone(event.status)}>
                          {human(event.status)}
                        </Badge>
                        <Badge
                          tone={
                            event.severity === "critical"
                              ? "danger"
                              : event.severity === "warning"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {human(event.severity)} severity
                        </Badge>
                        <span className="text-muted-foreground text-xs">
                          {human(event.category)}
                        </span>
                      </div>

                      <h2 className="text-lg font-semibold tracking-tight break-words">
                        {event.description || human(event.action)}
                      </h2>

                      <p className="text-muted-foreground mt-2 text-sm break-all">
                        {human(event.action)}
                      </p>
                    </div>

                    <div className="text-muted-foreground flex min-w-0 items-start gap-2 text-xs leading-5 xl:max-w-72 xl:pt-1">
                      <Clock3
                        size={14}
                        className="mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <time
                        dateTime={
                          event.occurredAt &&
                          !Number.isNaN(new Date(event.occurredAt).getTime())
                            ? new Date(event.occurredAt).toISOString()
                            : undefined
                        }
                      >
                        {formatDate(event.occurredAt)}
                      </time>
                    </div>
                  </div>
                </div>

                <div className="border-border bg-muted/20 grid gap-4 border-t px-5 py-4 sm:grid-cols-2 sm:px-6">
                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs">Event scope</p>
                    <p className="mt-1 text-sm font-medium break-words">
                      {platform ? "Platform" : "Organization"}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs">
                      Recorded changes
                    </p>
                    <p className="mt-1 text-sm font-medium break-words">
                      {changes.length}{" "}
                      {changes.length === 1 ? "field change" : "field changes"}
                    </p>
                  </div>
                </div>
              </Card>

              {/* Actor and resource context */}
              <div className="grid min-w-0 gap-5 lg:grid-cols-2">
                {/* Actor information */}
                <Card className="min-w-0 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
                      <History
                        size={17}
                        className="text-muted-foreground"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold">
                        Actor information
                      </h2>
                      <p className="text-muted-foreground text-xs">
                        Details of the person or system responsible
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words">
                      {getActorName(actor)}
                    </p>
                    {actor.email &&
                      actor.name &&
                      actor.email !== actor.name && (
                        <p className="text-muted-foreground mt-1 text-sm break-all">
                          {actor.email}
                        </p>
                      )}
                  </div>

                  <dl className="border-border grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4">
                    <div className="min-w-0">
                      <dt className="text-muted-foreground text-xs">
                        Actor type
                      </dt>
                      <dd className="mt-1 text-sm font-medium break-words">
                        {human(actor.type)}
                      </dd>
                    </div>

                    <div className="min-w-0">
                      <dt className="text-muted-foreground text-xs">
                        Role at the time
                      </dt>
                      <dd className="mt-1 text-sm font-medium break-words">
                        {human(actor.role)}
                      </dd>
                    </div>
                  </dl>

                  {event.context?.actorHref && (
                    <div className="border-border border-t pt-3">
                      <Link to={event.context.actorHref} className={hrefClass}>
                        View member history
                      </Link>
                    </div>
                  )}
                </Card>

                {/* Affected resource */}
                <Card className="min-w-0 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
                      <Fingerprint
                        size={17}
                        className="text-muted-foreground"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold">
                        Affected resource
                      </h2>
                      <p className="text-muted-foreground text-xs">
                        Record associated with this event
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words">
                      {resourceName}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {human(resource.type)}
                    </p>
                  </div>

                  <div className="border-border flex flex-col items-start gap-2 border-t pt-4">
                    {event.context?.course?.href && (
                      <Link
                        className={`${hrefClass} block`}
                        to={event.context.course.href}
                      >
                        Course: {event.context.course.title}
                      </Link>
                    )}

                    {event.context?.member?.href && (
                      <Link
                        className={`${hrefClass} block`}
                        to={event.context.member.href}
                      >
                        Member: {event.context.member.name}
                      </Link>
                    )}

                    {event.context?.resourceHref && (
                      <Link
                        className={`${hrefClass} block`}
                        to={event.context.resourceHref}
                      >
                        View affected record
                      </Link>
                    )}

                    {!event.context?.course?.href &&
                      !event.context?.member?.href &&
                      !event.context?.resourceHref && (
                        <p className="text-muted-foreground text-xs">
                          No additional resource links are available.
                        </p>
                      )}
                  </div>

                  <p className="border-border text-muted-foreground border-t pt-3 text-xs leading-relaxed">
                    {event.context?.labelsSource ||
                      "Names reflect the information available for this event. Linked records show their current state."}
                  </p>
                </Card>
              </div>

              {/* Before and after snapshots */}
              <Card className="min-w-0 overflow-hidden p-0">
                <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 sm:px-6">
                  <div>
                    <h2 className="text-sm font-semibold">Recorded changes</h2>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Historical field-level snapshots captured by this event
                    </p>
                  </div>
                  <span className="text-muted-foreground text-xs">
                    {changes.length}{" "}
                    {changes.length === 1 ? "change" : "changes"}
                  </span>
                </div>

                {changes.length > 0 ? (
                  <div className="divide-border divide-y">
                    {changes.map((change, index) => (
                      <ChangeItem
                        key={`${change?.field || change?.label || "change"}-${index}`}
                        change={change}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground px-5 py-8 text-sm sm:px-6">
                    This event did not include a field-by-field change snapshot.
                  </p>
                )}
              </Card>

              {/* Event metadata */}
              <Card className="min-w-0 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold">Event metadata</h2>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Additional structured information recorded with this event
                  </p>
                </div>

                {!hasMetadata ? (
                  <p className="text-muted-foreground text-sm">
                    No additional event metadata was recorded.
                  </p>
                ) : metadataEntries.length ? (
                  <dl className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
                    {metadataEntries.map(([key, value]) => (
                      <div
                        key={key}
                        className="bg-muted/20 min-w-0 rounded-lg border p-3"
                      >
                        <dt className="text-muted-foreground mb-2 text-xs font-medium break-words">
                          {human(key.replace(/([a-z])([A-Z])/g, "$1 $2"))}
                        </dt>
                        <dd className="min-w-0">
                          <pre
                            className={`max-h-52 overflow-auto text-sm leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap ${typeof value === "string" ? "font-sans" : "font-mono"}`}
                          >
                            {formatValue(value)}
                          </pre>
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <pre className="bg-muted/40 max-h-72 overflow-auto rounded-lg p-4 text-xs break-all whitespace-pre-wrap">
                    {formatValue(metadata)}
                  </pre>
                )}

                {hasMetadata && (
                  <PanelDisclosure title="View full event metadata">
                    <pre className="max-w-full overflow-auto text-xs leading-6 break-all whitespace-pre-wrap">
                      {formatValue(metadata)}
                    </pre>
                  </PanelDisclosure>
                )}

                <p className="text-muted-foreground text-xs">
                  Sensitive fields are redacted by the API.
                </p>
              </Card>

              {/* Technical information */}
              <Card className="min-w-0 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold">
                    Request and identifiers
                  </h2>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    Event identifiers and request information for
                    troubleshooting.
                  </p>
                </div>
                <PanelDisclosure title="View technical details">
                  <div className="min-w-0 space-y-5">
                    {/* Record identifiers */}
                    <section className="space-y-3">
                      <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                        Record identifiers
                      </h4>

                      <dl className="grid gap-4 sm:grid-cols-2">
                        {[
                          ["Audit event ID", event.id],
                          ["Organization ID", event.organizationId],
                          ["Actor ID", actor.id],
                          ["Resource ID", resource.id]
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-muted-foreground text-xs">
                              {label}
                            </dt>
                            <dd className="text-foreground mt-1 font-mono text-xs break-all">
                              {formatValue(value ?? undefined)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>

                    <div className="border-border border-t" />

                    {/* Request details */}
                    <section className="space-y-3">
                      <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                        Request details
                      </h4>

                      <dl className="grid gap-4 sm:grid-cols-2">
                        {[
                          ["Request ID", event.requestId],
                          ["Correlation ID", event.correlationId],
                          ["Source", event.source],
                          ["IP address", event.ipAddress]
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-muted-foreground text-xs">
                              {label}
                            </dt>
                            <dd className="text-foreground mt-1 font-mono text-xs break-all">
                              {formatValue(value ?? undefined)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>

                    {event.userAgent && (
                      <>
                        <div className="border-border border-t" />

                        {/* Client information */}
                        <section className="space-y-3">
                          <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                            Client information
                          </h4>

                          <dl>
                            <div className="min-w-0">
                              <dt className="text-muted-foreground text-xs">
                                User agent
                              </dt>
                              <dd className="text-foreground mt-1 font-mono text-xs leading-relaxed break-all">
                                {formatValue(event.userAgent)}
                              </dd>
                            </div>
                          </dl>
                        </section>
                      </>
                    )}
                  </div>
                </PanelDisclosure>
              </Card>
            </div>
          )}
        </QueryState>
      )}
    </div>
  );
}
