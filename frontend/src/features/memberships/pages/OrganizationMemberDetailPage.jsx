import { useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  GraduationCap,
  ListChecks
} from "@/components/ui/icons.jsx";

import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { EndMembershipAction } from "@/features/memberships/components/EndMembershipAction.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useOrganizationMemberDocuments } from "@/features/memberships/hooks/useMyMemberships.js";

import { apiClient } from "@/lib/api/apiClient.js";

/**
 * @name formatMemberDate
 * @description Formats membership and activity timestamps consistently.
 */
const formatMemberDate = (value) => {
  if (!value) return "Not recorded";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "Not recorded";

  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
};

/**
 * @name humanize
 * @description Converts backend enum values into readable labels.
 */
const humanize = (value) =>
  String(value || "Not recorded")
    .replaceAll("_", " ")
    .replaceAll(".", " / ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

const linkClass =
  "font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * @name MemberSkeleton
 * @description Reusable semantic-theme skeleton primitive.
 */
function MemberSkeleton({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-muted animate-pulse rounded-md ${className}`}
    />
  );
}

/**
 * @name MemberRecordSkeleton
 * @description Structured loading state for the complete member record.
 * Prevents the page from displaying a generic loading message.
 */
function MemberRecordSkeleton() {
  return (
    <div
      className="min-w-0 space-y-6"
      role="status"
      aria-label="Loading member details"
    >
      <MemberSkeleton className="h-4 w-44" />

      <div className="space-y-3">
        <MemberSkeleton className="h-3 w-32" />
        <MemberSkeleton className="h-9 w-64 max-w-full" />
        <MemberSkeleton className="h-4 w-full max-w-2xl" />
      </div>

      {/* Member identity skeleton */}
      <Card className="overflow-hidden p-0">
        <div className="border-border flex flex-col gap-5 border-b p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-start gap-4">
            <MemberSkeleton className="size-14 shrink-0 rounded-xl" />

            <div className="min-w-0 flex-1 space-y-3 pt-1">
              <MemberSkeleton className="h-5 w-48 max-w-full" />
              <MemberSkeleton className="h-4 w-64 max-w-full" />
              <MemberSkeleton className="h-3 w-36 max-w-full" />
            </div>
          </div>

          <div className="flex gap-2">
            <MemberSkeleton className="h-7 w-20 rounded-full" />
            <MemberSkeleton className="h-7 w-24 rounded-full" />
          </div>
        </div>

        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap gap-5">
            <MemberSkeleton className="h-4 w-32" />
            <MemberSkeleton className="h-4 w-28" />
          </div>
          <MemberSkeleton className="h-9 w-36" />
        </div>
      </Card>

      {/* Summary skeleton */}
      <div className="space-y-3">
        <MemberSkeleton className="h-5 w-36" />

        <div className="border-border bg-card grid grid-cols-2 overflow-hidden rounded-xl border sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className={`space-y-3 p-4 sm:p-5 ${
                index % 2 === 1 ? "border-border border-l" : ""
              } ${index >= 2 ? "border-border border-t sm:border-t-0" : ""}`}
            >
              <MemberSkeleton className="h-3 w-24" />
              <MemberSkeleton className="h-8 w-16" />
            </div>
          ))}
        </div>
      </div>

      {/* Member information skeleton */}
      <div className="space-y-3">
        <MemberSkeleton className="h-5 w-40" />
        <MemberSkeleton className="h-4 w-72 max-w-full" />

        <div className="grid gap-5 xl:grid-cols-2">
          {[0, 1].map((item) => (
            <Card key={item} className="space-y-5">
              <MemberSkeleton className="h-5 w-48" />
              <MemberSkeleton className="h-4 w-full" />
              <MemberSkeleton className="h-4 w-4/5" />
              <MemberSkeleton className="h-20 w-full rounded-lg" />
              <MemberSkeleton className="h-4 w-2/3" />
            </Card>
          ))}
        </div>
      </div>

      {/* History skeleton */}
      <Card className="space-y-5">
        <MemberSkeleton className="h-5 w-40" />
        <MemberSkeleton className="h-12 w-full rounded-lg" />

        {[0, 1].map((item) => (
          <div key={item} className="border-border space-y-3 border-b pb-5">
            <MemberSkeleton className="h-4 w-48" />
            <MemberSkeleton className="h-3 w-3/4" />
            <MemberSkeleton className="h-16 w-full rounded-lg" />
          </div>
        ))}
      </Card>
    </div>
  );
}

/**
 * @name MemberStat
 * @description Compact summary metric for the member record overview.
 */
function MemberStat({ label, value, icon: Icon }) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-4 sm:px-5 sm:py-5">
      <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl">
        <Icon size={17} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-muted-foreground text-xs leading-5 font-medium">
          {label}
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
          {value ?? 0}
        </p>
      </div>
    </div>
  );
}

/**
 * @name SectionHeading
 * @description Reusable heading for sections within the member record.
 */
function SectionHeading({ title, description, action }) {
  return (
    <div className="section-heading flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>

        {description && (
          <p className="text-muted-foreground max-w-2xl text-sm leading-6">
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

/**
 * @name DetailField
 * @description Displays a label and its corresponding member information.
 */
function DetailField({ label, children }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="text-sm break-words">{children || "Not recorded"}</dd>
    </div>
  );
}

/**
 * @name MemberHistoryItem
 * @description Renders one record from the selected member history section.
 */
function MemberHistoryItem({ item, section, trainer }) {
  const title =
    section === "membership" || section === "activity"
      ? humanize(item.action)
      : item.title ||
        item.material?.title ||
        item.assessment?.title ||
        item.requirement?.title ||
        item.course?.title ||
        "Record unavailable";

  const status = item.after?.status || item.status;

  const dates = [
    ["Enrolled", item.enrolledAt],
    ["Deadline", item.deadlineAt],
    ["Completed", item.completedAt],
    ["Started", item.startedAt || item.startDate],
    ["Submitted", item.submittedAt],
    ["Issued", item.issuedAt],
    ["Assigned", item.assignedAt],
    ["Last accessed", item.lastAccessedAt],
    ["Recorded", item.occurredAt],
    ["Created", item.createdAt],
    ["Published", item.publishedAt]
  ].filter(([, value]) => value);

  return (
    <article className="space-y-4 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm leading-6 font-semibold">
            {section === "activity" ? (
              <Link
                to={`/workspace/audit-logs/${item.id}`}
                className={linkClass}
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>

          {section === "membership" && item.actor && (
            <p className="text-muted-foreground text-xs">
              Recorded by {item.actor.name || "Unknown actor"}
              {item.actor.role ? ` · ${humanize(item.actor.role)}` : ""}
            </p>
          )}
        </div>

        {status && <Badge tone="neutral">{humanize(status)}</Badge>}
      </div>

      {section === "membership" && (
        <div className="border-border/70 bg-muted/30 space-y-2 rounded-lg border p-3 text-sm">
          <p>
            {item.before
              ? `${humanize(item.before.role)} / ${humanize(item.before.status)} → `
              : "Initial membership: "}
            {humanize(item.after?.role)} / {humanize(item.after?.status)}
          </p>

          {(item.after?.endReason || item.after?.rejectionReason) && (
            <p className="text-muted-foreground leading-5">
              {item.after.endReason || item.after.rejectionReason}
            </p>
          )}

          {item.before?.joinedAt && (
            <p className="text-muted-foreground text-xs">
              Previous period joined {formatMemberDate(item.before.joinedAt)}
              {item.before.endedAt
                ? ` · Ended ${formatMemberDate(item.before.endedAt)}`
                : ""}
            </p>
          )}
        </div>
      )}

      {section === "activity" && item.description && (
        <p className="text-muted-foreground text-sm leading-6">
          {item.description}
        </p>
      )}

      {section !== "activity" && item.course && (
        <Link
          className={`${linkClass} text-sm`}
          to={`/workspace/courses/${item.course.id}`}
        >
          View course: {item.course.title}
        </Link>
      )}

      {(dates.length > 0 ||
        item.percentage != null ||
        item.watchedSeconds != null ||
        item.number) && (
        <dl className="border-border/70 bg-muted/20 grid gap-x-8 gap-y-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-3">
          {dates.map(([label, value]) => (
            <DetailField key={label} label={label}>
              {formatMemberDate(value)}
            </DetailField>
          ))}

          {item.percentage != null && (
            <DetailField label="Assessment result">
              {item.percentage}% ({item.score}/{item.totalMarks})
            </DetailField>
          )}

          {item.watchedSeconds != null && (
            <DetailField label="Learning progress">
              {Math.floor(item.watchedSeconds / 60)} minutes watched
              <span className="text-muted-foreground">
                {" "}
                ·{" "}
                {item.playbackVerified
                  ? "Playback verified"
                  : "Self-reported progress"}
              </span>
            </DetailField>
          )}

          {item.number && (
            <DetailField label="Certificate number">{item.number}</DetailField>
          )}
        </dl>
      )}

      {section === "courses" && trainer && item.course && (
        <Link
          className={`${linkClass} text-sm`}
          to={`/workspace/courses/${item.course.id}/curriculum`}
        >
          Open course curriculum
        </Link>
      )}
    </article>
  );
}

/**
 * @name ProfessionalBackground
 * @description Displays self-reported professional information and
 * organization-specific trainer eligibility information separately.
 */
function ProfessionalBackground({ data, trainer }) {
  const profile = data.professionalProfile;
  const trainerProfile = data.trainerProfile;

  return (
    <Card className="min-w-0 space-y-5">
      <SectionHeading
        title="Professional background"
        description="Qualifications, experience, and professional information."
      />

      {trainer && trainerProfile && (
        <div className="border-border bg-muted/20 space-y-4 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Trainer eligibility</p>
            <Badge tone="neutral">
              {humanize(trainerProfile.approval?.status)}
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <DetailField label="Verified evidence">
              {trainerProfile.evidenceStats?.verified || 0}
            </DetailField>

            <DetailField label="Active training assignments">
              {trainerProfile.availability?.activeTrainings || 0}
            </DetailField>
          </div>

          {trainerProfile.professionalDetails?.headline && (
            <p className="text-muted-foreground text-sm leading-6">
              {trainerProfile.professionalDetails.headline}
            </p>
          )}

          <p className="border-border text-muted-foreground border-t pt-3 text-xs leading-5">
            Trainer eligibility is determined within this organization.
          </p>
        </div>
      )}

      {profile ? (
        <div className="space-y-6">
          {profile.headline && (
            <p className="text-sm font-semibold">{profile.headline}</p>
          )}

          {profile.bio && (
            <p className="text-muted-foreground text-sm leading-6 whitespace-pre-wrap">
              {profile.bio}
            </p>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Qualifications</h3>

            {profile.qualifications?.length ? (
              <ul className="divide-border divide-y">
                {profile.qualifications.map((item, index) => (
                  <li
                    key={`${item.title}-${index}`}
                    className="py-3 first:pt-0"
                  >
                    <p className="text-sm font-medium">
                      {item.title || "Qualification"}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {[item.institution, item.year]
                        .filter(Boolean)
                        .join(" · ") || "Additional details not supplied"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">
                No qualifications have been supplied.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Experience</h3>

            {profile.experience?.length ? (
              <ul className="divide-border divide-y">
                {profile.experience.map((item, index) => (
                  <li
                    key={`${item.title}-${index}`}
                    className="py-3 first:pt-0"
                  >
                    <p className="text-sm font-medium">
                      {item.title || "Professional experience"}
                    </p>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {item.organization || "Organization not supplied"}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {item.startDate || "Start date unavailable"} –{" "}
                      {item.endDate || "Present"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">
                No experience has been supplied.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Skills</h3>

            {profile.skills?.length ? (
              <div className="flex flex-wrap gap-2">
                {profile.skills.map((skill, index) => (
                  <Badge key={`${skill}-${index}`} tone="neutral">
                    {skill}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                No skills supplied.
              </p>
            )}
          </div>

          <p className="border-border text-muted-foreground border-t pt-4 text-xs leading-5">
            This information is self-reported. Organization-level competency
            verification is handled separately.
          </p>
        </div>
      ) : (
        <div className="border-border rounded-lg border border-dashed px-4 py-8 text-center">
          <p className="text-sm font-medium">
            No professional background available
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            The member has not added optional professional information.
          </p>
        </div>
      )}
    </Card>
  );
}

/**
 * @name DocumentSkeleton
 * @description Loading placeholder for shared member documents.
 */
function DocumentSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading documents">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="border-border flex flex-col gap-3 border-b pb-4 last:border-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <MemberSkeleton className="h-4 w-48 max-w-full" />
            <MemberSkeleton className="h-3 w-32" />
            <MemberSkeleton className="h-3 w-40" />
          </div>
          <MemberSkeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

/**
 * @name MemberDocuments
 * @description Displays application documents shared with the organization.
 * Documents are not queried for ended memberships.
 */
function MemberDocuments({ organizationId, memberId, member }) {
  const documents = useOrganizationMemberDocuments({
    organizationId,
    memberUserId: memberId,
    enabled: Boolean(member && !member.endedAt)
  });

  return (
    <Card className="min-w-0 space-y-5">
      <SectionHeading
        title="Application documents"
        description="Documents shared by this member with the organization."
      />

      {member.endedAt ? (
        <div className="border-border rounded-lg border border-dashed px-4 py-8 text-center">
          <p className="text-sm font-medium">Document access unavailable</p>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Private profile documents are unavailable after this membership
            ends.
          </p>
        </div>
      ) : documents.isPending ? (
        <DocumentSkeleton />
      ) : documents.isError ? (
        <div className="border-destructive/30 bg-destructive/5 rounded-lg border px-4 py-6">
          <p className="text-sm font-semibold">
            Unable to load application documents
          </p>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {documents.error?.response?.data?.message ||
              documents.error?.message ||
              "Something went wrong while retrieving the documents."}
          </p>
          <Button
            className="mt-4"
            variant="outline"
            size="sm"
            onClick={() => documents.refetch()}
            disabled={documents.isFetching}
          >
            Retry
          </Button>
        </div>
      ) : documents.data?.length ? (
        <ul className="divide-border divide-y">
          {documents.data.map((document) => (
            <li
              key={document.id}
              className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold break-words">
                  {document.title}
                </p>
                <p className="text-muted-foreground text-xs">
                  {humanize(document.type)} · {document.originalName}
                </p>
                <p className="text-muted-foreground text-xs">
                  Uploaded {formatMemberDate(document.uploadedAt)}
                </p>
              </div>

              <Link
                className={`${linkClass} shrink-0 text-sm`}
                to={`/workspace/documents/${document.id}?memberId=${memberId}`}
              >
                View document
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="border-border rounded-lg border border-dashed px-4 py-8 text-center">
          <p className="text-sm font-medium">No shared documents</p>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            No application documents are currently available for review.
          </p>
        </div>
      )}

      <p className="border-border text-muted-foreground border-t pt-3 text-xs leading-5">
        Review documents before making eligibility decisions. Uploading a
        certificate does not automatically mark it as verified.
      </p>
    </Card>
  );
}

/**
 * @name MemberHistorySkeleton
 * @description Local loading state for history records.
 * The history navigation remains visible while its content loads.
 */
function MemberHistorySkeleton() {
  return (
    <div
      className="space-y-5 py-2"
      role="status"
      aria-label="Loading history records"
    >
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="border-border space-y-3 border-b pb-5 last:border-0"
        >
          <div className="flex items-center justify-between gap-3">
            <MemberSkeleton className="h-4 w-48 max-w-[65%]" />
            <MemberSkeleton className="h-6 w-20 rounded-full" />
          </div>
          <MemberSkeleton className="h-3 w-3/4" />
          <MemberSkeleton className="h-16 w-full rounded-lg" />
        </div>
      ))}
    </div>
  );
}

/**
 * @name MemberHistoryNavigation
 * @description Sticky history navigation matching the platform dashboard.
 * IntersectionObserver is intentionally unnecessary here because this
 * navigation switches data tabs rather than navigating page sections.
 */
function MemberHistoryNavigation({ tabs, section, setSection, setPage }) {
  return (
    <nav
      aria-label="Member history sections"
      className="border-border bg-card/95 supports-[backdrop-filter]:bg-card/85 sticky top-16 z-30 -mx-5 border-y px-5 py-2 shadow-sm backdrop-blur-xl sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="text-muted-foreground hidden shrink-0 text-xs font-semibold tracking-wider uppercase sm:block">
          History
        </span>

        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain py-0.5">
          {tabs.map(([key, label]) => {
            const active = section === key;

            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (section === key) return;

                  setSection(key);
                  setPage(1);
                }}
                className={`focus-visible:ring-ring relative shrink-0 rounded-lg px-3 py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 ${
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {label}

                {active && (
                  <span
                    aria-hidden="true"
                    className="bg-primary absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

/**
 * @name MemberHistory
 * @description Independently fetches and renders the selected history section.
 * Changing tabs or pages only updates this component's query. The parent
 * member record query remains untouched.
 */
function MemberHistory({
  organizationId,
  memberId,
  section,
  setSection,
  page,
  setPage,
  tabs,
  trainer
}) {
  const historyQuery = useQuery({
    queryKey: [
      "organization-member-detail-history",
      organizationId,
      memberId,
      section,
      page
    ],
    enabled: Boolean(organizationId && memberId),
    queryFn: async () =>
      (
        await apiClient.get(`/memberships/members/${memberId}`, {
          organizationId,
          params: {
            section,
            page,
            limit: 10
          }
        })
      ).data.data.history,
    placeholderData: keepPreviousData
  });

  const history = historyQuery.data;
  const items = history?.items || [];

  return (
    <Card className="min-w-0 space-y-5">
      <SectionHeading
        title="Detailed history"
        description="Explore this member's recorded activity and organization history."
      />

      <MemberHistoryNavigation
        tabs={tabs}
        section={section}
        setSection={setSection}
        setPage={setPage}
      />

      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          Showing {humanize(section)}
        </p>

        {historyQuery.isFetching && (
          <span
            role="status"
            className="text-muted-foreground inline-flex items-center gap-2 text-xs"
          >
            <span
              aria-hidden="true"
              className="bg-primary size-2 animate-pulse rounded-full"
            />
            Updating history…
          </span>
        )}
      </div>

      {historyQuery.isPending ? (
        <MemberHistorySkeleton />
      ) : historyQuery.isError && !history ? (
        <div className="border-destructive/30 bg-destructive/5 rounded-lg border px-4 py-8 text-center">
          <p className="text-sm font-semibold">Unable to load this history</p>
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {historyQuery.error?.response?.data?.message ||
              historyQuery.error?.message ||
              "Something went wrong while retrieving this section."}
          </p>
          <Button
            className="mt-4"
            variant="outline"
            size="sm"
            onClick={() => historyQuery.refetch()}
            disabled={historyQuery.isFetching}
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          {historyQuery.isError && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3"
            >
              <p className="text-muted-foreground text-xs leading-5">
                Unable to refresh this history. Previously loaded records are
                still displayed.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => historyQuery.refetch()}
                disabled={historyQuery.isFetching}
              >
                Retry
              </Button>
            </div>
          )}

          {items.length ? (
            <div
              className={`divide-border divide-y transition-opacity ${
                historyQuery.isPlaceholderData ? "opacity-60" : "opacity-100"
              }`}
              aria-live="polite"
              aria-busy={historyQuery.isFetching}
            >
              {items.map((item) => (
                <MemberHistoryItem
                  key={item.id}
                  item={item}
                  section={section}
                  trainer={trainer}
                />
              ))}
            </div>
          ) : (
            <div className="border-border rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">No records found</p>
              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-xs leading-5">
                {section === "membership"
                  ? "No preserved membership transitions are available. Earlier overwritten periods may not be reconstructable from legacy dates."
                  : "There are no records in this section for the selected organization."}
              </p>
            </div>
          )}
        </>
      )}

      {history?.pagination && (
        <div className="border-border border-t pt-4">
          <Pagination
            {...history.pagination}
            busy={historyQuery.isFetching}
            onChange={setPage}
          />
        </div>
      )}
    </Card>
  );
}

/**
 * @name MembershipTimeline
 * @description Shows the lifecycle events preserved for the current membership.
 */
function MembershipTimeline({ lifecycle = [] }) {
  return (
    <Card className="space-y-5">
      <SectionHeading
        title="Membership timeline"
        description="Important events recorded during this membership's lifecycle."
      />

      {lifecycle.length ? (
        <ol className="border-border relative ml-2 space-y-6 border-l pl-6">
          {lifecycle.map((event, index) => (
            <li
              key={`${event.label}-${event.at}-${index}`}
              className="relative"
            >
              <span
                aria-hidden="true"
                className="border-background bg-primary absolute top-1.5 -left-[29px] size-2.5 rounded-full border-2"
              />

              <div className="space-y-1">
                <p className="text-sm font-semibold">{event.label}</p>
                <p className="text-muted-foreground text-xs">
                  {formatMemberDate(event.at)}
                  {event.by?.name ? ` · ${event.by.name}` : ""}
                </p>
                {event.reason && (
                  <p className="text-muted-foreground pt-1 text-sm leading-6">
                    {event.reason}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground text-sm">
          No membership lifecycle events are available.
        </p>
      )}
    </Card>
  );
}

/**
 * @name OrganizationMemberDetailPage
 * @description Resolves the selected organization and member route parameters.
 */
export function OrganizationMemberDetailPage() {
  const { memberId } = useParams();
  const { organizationId } = useCurrentOrganizationMembership();

  return (
    <MemberRecord
      key={`${organizationId}:${memberId}`}
      organizationId={organizationId}
      memberId={memberId}
    />
  );
}

/**
 * @name MemberRecord
 * @description Loads the stable organization-scoped member record.
 *
 * The base query intentionally does not include history section or page in
 * its query key. History navigation is handled by MemberHistory separately,
 * preventing history changes from refetching or replacing the full page.
 */
function MemberRecord({ organizationId, memberId }) {
  const [section, setSection] = useState("courses");
  const [page, setPage] = useState(1);

  const memberQuery = useQuery({
    queryKey: ["organization-member-detail", organizationId, memberId],
    enabled: Boolean(organizationId && memberId),
    queryFn: async () =>
      (
        await apiClient.get(`/memberships/members/${memberId}`, {
          organizationId,
          params: {
            section: "courses",
            page: 1,
            limit: 10
          }
        })
      ).data.data
  });

  const data = memberQuery.data;
  const member = data?.member;
  const trainer = member?.role === "trainer";

  if (!organizationId) {
    return (
      <Card className="py-10 text-center">
        <p className="font-semibold">No organization selected</p>
        <p className="text-muted-foreground mt-1 text-sm">
          Select an organization to view its member records.
        </p>
      </Card>
    );
  }

  if (memberQuery.isPending) {
    return <MemberRecordSkeleton />;
  }

  if (memberQuery.isError && !data) {
    return (
      <div className="space-y-5">
        <Link
          to="/workspace/members"
          className={`${linkClass} inline-flex items-center gap-2 text-sm`}
        >
          <span aria-hidden="true">←</span>
          Back to organization members
        </Link>

        <Card className="space-y-4 p-5">
          <div>
            <h2 className="text-base font-semibold">
              Unable to load member details
            </h2>
            <p className="text-muted-foreground mt-1 text-sm leading-6">
              {memberQuery.error?.response?.data?.message ||
                memberQuery.error?.message ||
                "Something went wrong while retrieving this member record."}
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => memberQuery.refetch()}
            disabled={memberQuery.isFetching}
          >
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  if (!member) {
    return (
      <Card className="space-y-2 py-10 text-center">
        <h2 className="font-semibold">Member record unavailable</h2>
        <p className="text-muted-foreground text-sm">
          This member record could not be found in the selected organization.
        </p>
        <Link
          to="/workspace/members"
          className={`${linkClass} mt-2 inline-block text-sm`}
        >
          Return to organization members
        </Link>
      </Card>
    );
  }

  const tabs = [
    ["membership", "Membership periods"],
    ["courses", trainer ? "Courses taught" : "Course history"],
    ...(trainer
      ? [
          ["enrollments", "Courses learned"],
          ["assignments", "Training assignments"],
          ["evidence", "Competency evidence"],
          ["questionnaires", "Questionnaires authored"]
        ]
      : []),
    ["lessons", "Lesson progress"],
    ["assessments", "Assessment results"],
    ["certificates", "Certificates"],
    ["activity", "Audit activity"]
  ];

  const summaryItems = trainer
    ? [
        ["Courses taught", data?.summary?.courses],
        ["Training assignments", data?.summary?.assignments],
        ["Recorded actions", data?.summary?.activity],
        ["Courses completed", data?.summary?.completedEnrollments]
      ]
    : [
        ["Courses enrolled", data?.summary?.enrollments],
        ["Courses completed", data?.summary?.completedEnrollments],
        ["Lessons completed", data?.summary?.completedLessons],
        ["Assessment attempts", data?.summary?.assessmentAttempts]
      ];

  return (
    <div className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Organization member"
        title={member.user?.name || "Member details"}
        description="Review membership, professional information, learning, teaching, and recorded activity within this organization."
      />

      <div className="space-y-7">
        {/* Member identity and membership controls */}
        <Card className="overflow-hidden p-0">
          <div className="border-border bg-muted/20 border-b p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                <div
                  aria-hidden="true"
                  className="bg-primary/10 text-primary flex size-14 shrink-0 items-center justify-center rounded-xl text-xl font-semibold"
                >
                  {(member.user?.name || "M").trim().charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <h2 className="text-lg font-semibold tracking-tight break-words sm:text-xl">
                    {member.user?.name || "Member"}
                  </h2>

                  <p className="text-muted-foreground text-sm break-all">
                    {member.user?.email || "Email unavailable"}
                  </p>

                  {member.user?.phone && (
                    <p className="text-muted-foreground text-sm">
                      {member.user.phone}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <Badge>{humanize(member.role)}</Badge>

                <Badge
                  tone={
                    member.status === "approved" && !member.endedAt
                      ? "success"
                      : "neutral"
                  }
                >
                  {member.endedAt ? "Ended" : humanize(member.status)}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <dl className="grid min-w-0 flex-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              <DetailField label="Membership joined">
                {formatMemberDate(member.joinedAt)}
              </DetailField>

              <DetailField label="Account status">
                {humanize(member.user?.status)}
              </DetailField>

              {member.endedAt && (
                <DetailField label="Membership ended">
                  {formatMemberDate(member.endedAt)}
                </DetailField>
              )}
            </dl>

            <div className="shrink-0">
              <EndMembershipAction
                organizationId={organizationId}
                member={member}
              />
            </div>
          </div>
        </Card>

        {/* Role-specific summary metrics */}
        <section aria-label="Member activity summary" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Activity overview
              </h2>
              <p className="text-muted-foreground mt-1 text-xs">
                Summary of this member's organization records.
              </p>
            </div>

            <span className="text-muted-foreground text-xs">
              {trainer ? "Trainer activity" : "Member activity"}
            </span>
          </div>

          <div className="border-border bg-card grid grid-cols-2 overflow-hidden rounded-xl border sm:grid-cols-4">
            {summaryItems.map(([label, value], index) => (
              <div
                key={label}
                className={`${
                  index % 2 === 1 ? "border-border border-l" : ""
                } ${
                  index >= 2 ? "border-border border-t sm:border-t-0" : ""
                } ${index === 2 ? "sm:border-l-0" : ""} ${
                  index === 3 ? "border-border sm:border-l" : ""
                }`}
              >
                <MemberStat
                  label={label}
                  value={value}
                  icon={
                    {
                      "Courses taught": BookOpen,
                      "Courses enrolled": BookOpen,
                      "Training assignments": ClipboardCheck,
                      "Recorded actions": Activity,
                      "Courses completed": GraduationCap,
                      "Lessons completed": ListChecks,
                      "Assessment attempts": FileCheck2
                    }[label] ?? Activity
                  }
                />
              </div>
            ))}
          </div>
        </section>

        {/* Professional information and shared documents */}
        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Member information
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Professional background, trainer eligibility, and supporting
              application documents.
            </p>
          </div>

          <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
            <ProfessionalBackground data={data} trainer={trainer} />

            <MemberDocuments
              organizationId={organizationId}
              memberId={memberId}
              member={member}
            />
          </div>
        </section>

        {/* Independently queried, sticky, paginated member history */}
        <MemberHistory
          organizationId={organizationId}
          memberId={memberId}
          section={section}
          setSection={setSection}
          page={page}
          setPage={setPage}
          tabs={tabs}
          trainer={trainer}
        />

        {/* Preserved lifecycle history */}
        <MembershipTimeline lifecycle={member.lifecycle || []} />

        {/* Technical identifiers */}
        <Card>
          <PanelDisclosure title="Technical identifiers">
            <dl className="mt-4 grid gap-4 font-mono text-xs break-all sm:grid-cols-2">
              <DetailField label="User ID">{member.user?.id}</DetailField>
              <DetailField label="Membership ID">{member.id}</DetailField>
              <DetailField label="Organization ID">
                {organizationId}
              </DetailField>
            </dl>
          </PanelDisclosure>
        </Card>
      </div>
    </div>
  );
}
