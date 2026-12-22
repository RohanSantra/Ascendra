import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserRound,
  XCircle
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { EmptyState } from "@/components/shared/EmptyState.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCourses } from "@/features/courses/hooks/useCourses.js";
import { useEnrollments } from "@/features/enrollments/hooks/useEnrollments.js";

import {
  useCertificateVerification,
  useCertificates,
  useIssueCertificate,
  useRevokeCertificate
} from "@/features/certifications/hooks/useCertificates.js";

import { CertificateDownloadButton } from "@/features/certifications/components/CertificateDownloadButton.jsx";
import { CertificateIssuancePanel } from "@/features/certifications/components/CertificateIssuancePanel.jsx";
import "./certificate-preview.css";

const fieldClassName =
  "w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

const labelClassName = "block space-y-1.5 text-sm font-medium";

const id = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id ?? "");

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
};

const formatCertificateDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toISOString().slice(0, 10);
};

const cleanCertificateText = (value) =>
  String(value ?? "")
    .replace(/\u00e2\u20ac[\u0080-\u0095\u2018-\u201f]/gu, "-")
    .replace(/\u00e2\u20ac\u2122/gu, "'")
    .replace(/[\u2010-\u2015\u2212]/gu, "-")
    .trim();

const getErrorMessage = (error) =>
  error?.response?.data?.message ??
  error?.message ??
  "Something went wrong. Please try again.";

const getCertificateStatus = (status) => {
  if (status === "issued") {
    return {
      label: "Issued",
      tone: "success",
      icon: CheckCircle2
    };
  }

  return {
    label: status?.replaceAll("_", " ") ?? "Unknown",
    tone: "danger",
    icon: XCircle
  };
};

/**
 * Organization-scoped certificate management and trainee certificate workspace.
 *
 * Administrators can issue and revoke certificates. Trainers can browse
 * certificates for their authorized courses. Trainees can view their own
 * certificates.
 */
export function CertificatesPage() {
  const { organizationId, role } = useCurrentOrganizationMembership();

  return (
    <Certificates
      key={`${organizationId}:${role}`}
      organizationId={organizationId}
      role={role}
    />
  );
}

function Certificates({ organizationId, role }) {
  const [page, setPage] = useState(1);
  const [courseId, setCourseId] = useState("");
  const [traineeId, setTraineeId] = useState("");
  const [view, setView] = useCollectionViewMode("certificates");

  const [coursePage, setCoursePage] = useState(1);
  const [learnerPage, setLearnerPage] = useState(1);

  const [revoke, setRevoke] = useState(null);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);

  const isAdmin = role === "admin";
  const isTrainer = role === "trainer";
  const isTrainee = role === "trainee";
  const canManage = isAdmin || isTrainer;

  const courses = useCourses({
    organizationId,
    page: coursePage,
    limit: 10,
    enabled: canManage
  });

  const learners = useEnrollments({
    organizationId,
    courseId,
    page: learnerPage,
    limit: 10,
    enabled: isAdmin && Boolean(courseId)
  });

  const query = useCertificates({
    organizationId,
    role,
    page,
    courseId
  });

  const issueMutation = useIssueCertificate();
  const revokeMutation = useRevokeCertificate();

  const mutation = {
    isPending: issueMutation.isPending || revokeMutation.isPending
  };

  /**
   * Issues a certificate through the backend eligibility verification flow.
   * The backend remains responsible for validating course completion and
   * assessment requirements.
   */
  const issue = () => {
    if (!organizationId || !courseId || !traineeId) return;

    issueMutation.mutate(
      { organizationId, courseId, traineeId },
      {
        onSuccess: () => {
          toast.success("Certificate record updated.");
          setTraineeId("");
        },
        onError: (error) => toast.error(getErrorMessage(error))
      }
    );
  };

  /**
   * Revokes the selected certificate after explicit confirmation.
   * The reason is sent unchanged to the existing revocation mutation.
   */
  const revokeCertificate = () => {
    if (!revoke || reason.trim().length < 10) return;

    revokeMutation.mutate(
      {
        organizationId,
        certificateId: id(revoke),
        reason: reason.trim()
      },
      {
        onSuccess: () => {
          setRevoke(null);
          setConfirm(false);
          setReason("");
          toast.success("Certificate record updated.");
        },
        onError: (error) => toast.error(getErrorMessage(error))
      }
    );
  };

  const handleCourseChange = (value) => {
    setCourseId(value);
    setTraineeId("");
    setPage(1);
    setLearnerPage(1);
  };

  const openRevocation = (certificate) => {
    setRevoke(certificate);
    setReason("");
  };

  const closeRevocation = () => {
    if (revokeMutation.isPending) return;

    setRevoke(null);
    setReason("");
  };

  const certificates = query.data?.items ?? [];

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-6 pb-10">
      <PageHeader
        eyebrow="Achievements"
        title={isTrainee ? "My certificates" : "Certification management"}
        description={
          isTrainee
            ? "Keep your earned credentials together, download a copy, or share a public verification link."
            : "Issue eligible course credentials, review their status, and keep every public record accurate."
        }
        icon={Award}
        badges={
          <Badge
            tone={isTrainee ? "info" : isTrainer ? "secondary" : "violet"}
            appearance="solid"
          >
            {isTrainee
              ? "Learner workspace"
              : isTrainer
                ? "Trainer workspace"
                : "Administrator workspace"}
          </Badge>
        }
        meta={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <ShieldCheck size={14} aria-hidden="true" />
            {query.data?.pagination?.total ?? certificates.length} certificate
            records in this view
          </span>
        }
        footer={
          <span className="text-muted-foreground flex items-center gap-2 text-xs">
            <ShieldCheck
              size={14}
              className="text-secondary shrink-0"
              aria-hidden="true"
            />
            Issued credentials include a public page where their current status
            can be verified.
          </span>
        }
      />

      {/* Certificate issuance is restricted to administrators. */}
      {isAdmin && (
        <CertificateIssuancePanel
          courses={courses}
          learners={learners}
          courseId={courseId}
          traineeId={traineeId}
          coursePage={coursePage}
          learnerPage={learnerPage}
          isPending={mutation.isPending}
          onCourseChange={handleCourseChange}
          onTraineeChange={setTraineeId}
          onCoursePageChange={setCoursePage}
          onLearnerPageChange={setLearnerPage}
          onIssue={issue}
        />
      )}

      {/* Course filtering is available to administrators and trainers. */}
      {isTrainer && (
        <section aria-label="Filter certificates by course">
          <Card className="overflow-hidden p-0">
            <div className="border-border bg-muted/20 flex items-center gap-3 border-b px-4 py-4 sm:px-5">
              <span className="bg-secondary/10 text-secondary grid size-10 shrink-0 place-items-center rounded-xl">
                <BookOpen size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">Choose a course</h2>
                <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
                  Show the certificate records for one of your authorized
                  courses.
                </p>
              </div>
            </div>
            <div className="space-y-3 p-4 sm:p-5">
              <label className={labelClassName}>
                <span className="text-foreground">Course</span>
                <select
                  className={fieldClassName}
                  value={courseId}
                  onChange={(event) => handleCourseChange(event.target.value)}
                >
                  <option value="">Select your course</option>
                  {courses.data?.items?.map((course) => (
                    <option key={id(course)} value={id(course)}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </label>
              <QueryState
                query={courses}
                label="Loading course options"
                variant="certificateCourseRows"
                rows={2}
              >
                {courses.data?.pagination && (
                  <Pagination
                    page={coursePage}
                    {...courses.data.pagination}
                    onChange={setCoursePage}
                    busy={courses.isFetching}
                  />
                )}
              </QueryState>
            </div>
          </Card>
        </section>
      )}

      {isTrainer && !courseId ? (
        <EmptyState
          title="Select a course"
          description="Choose one of your authorized courses to view its issued certificates."
        />
      ) : (
        <section className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award
                  size={18}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold">
                  {isTrainee ? "Your credentials" : "Issued certificates"}
                </h2>
              </div>

              <p className="text-muted-foreground text-sm">
                {isTrainee
                  ? "Your earned course completion credentials."
                  : "Browse certificate records and their current verification status."}
              </p>
            </div>
          </div>

          <DataToolbar
            resultCount={certificates.length}
            totalCount={query.data?.pagination?.total}
            resultLabel="certificates"
            isBusy={query.isFetching}
            view={view}
            onViewChange={setView}
            viewLabel="Certificate layout"
            actions={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => query.refetch()}
                disabled={query.isFetching}
              >
                <RefreshCw
                  size={15}
                  className={query.isFetching ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                {query.isFetching ? "Refreshing…" : "Refresh"}
              </Button>
            }
          />

          <QueryState
            query={query}
            label="Loading certificates"
            variant="table"
            view={view}
            gridVariant="certificateCards"
            rows={5}
            columns={6}
          >
            {certificates.length > 0 ? (
              view === "list" ? (
                <DataTable
                  caption="Certificates"
                  minWidth="72rem"
                  rows={certificates}
                  getRowKey={(certificate) => id(certificate)}
                  columns={[
                    {
                      key: "courseTitle",
                      label: "Course",
                      rowHeader: true,
                      cellClassName: "min-w-48",
                      render: (certificate) => (
                        <div className="min-w-0 space-y-1">
                          <p className="font-semibold">
                            {certificate.courseTitle || "Untitled course"}
                          </p>
                          <p className="text-muted-foreground text-xs font-normal">
                            {certificate.organizationName ||
                              "Organization unavailable"}
                          </p>
                        </div>
                      )
                    },
                    {
                      key: "recipientName",
                      label: "Recipient",
                      render: (certificate) =>
                        certificate.recipientName || "Certificate recipient"
                    },
                    {
                      key: "number",
                      label: "Certificate number",
                      cellClassName: "min-w-40 font-mono text-xs",
                      render: (certificate) =>
                        certificate.number || "Not recorded"
                    },
                    {
                      key: "status",
                      label: "Status",
                      render: (certificate) => {
                        const status = getCertificateStatus(certificate.status);
                        return (
                          <Badge
                            tone={status.tone}
                            className="w-full justify-center whitespace-nowrap"
                          >
                            {status.label}
                          </Badge>
                        );
                      }
                    },
                    {
                      key: "issuedAt",
                      label: "Date issued",
                      render: (certificate) => formatDate(certificate.issuedAt)
                    },
                    {
                      key: "actions",
                      label: "Actions",
                      width: "16rem",
                      actionMenu: false,
                      render: (certificate) => {
                        const isRevoking = id(revoke) === id(certificate);
                        return (
                          <div className="space-y-3">
                            <TableActionsMenu
                              label={`Actions for certificate ${certificate.number || certificate.id}`}
                              primary={
                                <CertificateDownloadButton
                                  certificate={certificate}
                                />
                              }
                              actions={[
                                {
                                  label: "View certificate",
                                  to: `/verify-certificate/${certificate.verificationRef}`
                                },
                                ...(isAdmin && certificate.status === "issued"
                                  ? [
                                      {
                                        label: "Revoke certificate",
                                        danger: true,
                                        onSelect: () =>
                                          openRevocation(certificate)
                                      }
                                    ]
                                  : [])
                              ]}
                            />
                            {isRevoking && (
                              <CertificateRevocationForm
                                reason={reason}
                                onReasonChange={setReason}
                                onCancel={closeRevocation}
                                onReview={() => setConfirm(true)}
                              />
                            )}
                          </div>
                        );
                      }
                    }
                  ]}
                />
              ) : (
                <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
                  {certificates.map((item) => (
                    <CertificateItem
                      key={id(item)}
                      certificate={item}
                      role={role}
                      revoke={revoke}
                      reason={reason}
                      onReasonChange={setReason}
                      onRevoke={openRevocation}
                      onReviewRevocation={() => setConfirm(true)}
                      onCancelRevocation={closeRevocation}
                    />
                  ))}
                </div>
              )
            ) : (
              <EmptyState
                icon={Award}
                title="No certificates yet"
                description={
                  isTrainee
                    ? "Certificates earned from completed courses will appear here."
                    : "No certificate records match the current selection. Certificates will appear here once they have been issued."
                }
              />
            )}

            {query.data?.pagination && (
              <Pagination
                page={page}
                {...query.data.pagination}
                onChange={setPage}
                busy={query.isFetching}
              />
            )}
          </QueryState>
        </section>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={(open) => {
          setConfirm(open);

          if (!open && !revokeMutation.isPending) {
            setRevoke(null);
            setReason("");
          }
        }}
        title="Revoke this certificate?"
        description="The public verification record will show that this certificate has been revoked. This action is recorded in the audit history."
        confirmLabel="Revoke certificate"
        destructive
        pending={mutation.isPending}
        onConfirm={revokeCertificate}
      />
    </div>
  );
}

/**
 * Collects the audit reason before an administrator revokes a certificate.
 */
function CertificateRevocationForm({
  reason,
  onReasonChange,
  onCancel,
  onReview
}) {
  return (
    <div className="border-destructive/30 bg-destructive/5 space-y-3 rounded-lg border p-3">
      <div>
        <p className="text-sm font-semibold">Revoke certificate</p>
        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
          Provide a reason of at least 10 characters. It will be recorded with
          the revocation.
        </p>
      </div>
      <label className={labelClassName}>
        <span>Revocation reason</span>
        <textarea
          className={`${fieldClassName} min-h-20 resize-y`}
          value={reason}
          maxLength={1000}
          placeholder="Explain why this certificate is being revoked..."
          onChange={(event) => onReasonChange(event.target.value)}
        />
        <span className="text-muted-foreground block text-right text-xs">
          {reason.length}/1000 characters
        </span>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={reason.trim().length < 10}
          onClick={onReview}
        >
          Review revocation
        </Button>
      </div>
    </div>
  );
}

/**
 * Displays one certificate and its lifecycle information.
 */
function CertificateItem({
  certificate,
  role,
  revoke,
  reason,
  onReasonChange,
  onRevoke,
  onReviewRevocation,
  onCancelRevocation
}) {
  const certificateId = id(certificate);
  const isRevoking = id(revoke) === certificateId;
  const isAdmin = role === "admin";
  const status = getCertificateStatus(certificate.status);
  const StatusIcon = status.icon;

  return (
    <article className="certificate-management-card">
      <div className="certificate-management-card-head">
        <div className="flex min-w-0 gap-3">
          <div className="certificate-management-icon">
            <Award size={22} aria-hidden="true" />
          </div>

          <div className="min-w-0 space-y-1">
            <p className="certificate-management-issuer">
              {certificate.organizationName}
            </p>

            <h3 className="text-base leading-snug font-semibold break-words">
              {certificate.courseTitle || "Untitled course"}
            </h3>

            <div className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <UserRound size={14} aria-hidden="true" />
              <span className="break-words">
                {certificate.recipientName || "Certificate recipient"}
              </span>
            </div>
          </div>
        </div>

        <Badge tone={status.tone} className="certificate-management-status">
          <StatusIcon size={12} aria-hidden="true" />
          {status.label}
        </Badge>
      </div>

      <div className="certificate-management-metadata">
        <div className="certificate-management-metadata-cell">
          <p>Certificate number</p>
          <p className="font-mono text-sm font-medium break-all">
            {certificate.number || "—"}
          </p>
        </div>

        <div className="certificate-management-metadata-cell">
          <p>Date issued</p>
          <p className="flex items-center gap-2 text-sm font-medium">
            <CalendarDays
              size={14}
              className="text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            {formatDate(certificate.issuedAt)}
          </p>
        </div>
      </div>

      <div className="border-border mt-4 flex flex-col gap-3 border-t pt-4">
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <CertificateDownloadButton certificate={certificate} />

          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
          >
            <Link to={`/verify-certificate/${certificate.verificationRef}`}>
              <ExternalLink size={14} aria-hidden="true" />
              View certificate
            </Link>
          </Button>

          {isAdmin && certificate.status === "issued" && !isRevoking && (
            <Button
              variant="danger"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => onRevoke(certificate)}
            >
              <XCircle size={14} aria-hidden="true" />
              Revoke
            </Button>
          )}
        </div>

        {isRevoking && (
          <div className="border-destructive/30 bg-destructive/5 space-y-3 rounded-lg border p-3 sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h4 className="text-sm font-semibold">Revoke certificate</h4>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Provide a reason for this action. The reason will be
                  associated with the revocation record.
                </p>
              </div>

              <Button
                variant="ghost"
                size="sm"
                uniform
                aria-label="Cancel revocation"
                onClick={onCancelRevocation}
              >
                <XCircle size={16} aria-hidden="true" />
              </Button>
            </div>

            <label className={labelClassName}>
              <span>
                Revocation reason
                <span className="text-muted-foreground ml-1">
                  (minimum 10 characters)
                </span>
              </span>

              <textarea
                className={`${fieldClassName} min-h-24 resize-y`}
                value={reason}
                maxLength={1000}
                placeholder="Explain why this certificate is being revoked..."
                onChange={(event) => onReasonChange(event.target.value)}
              />

              <span className="text-muted-foreground text-right text-xs">
                {reason.length}/1000 characters
              </span>
            </label>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                onClick={onCancelRevocation}
              >
                Cancel
              </Button>

              <Button
                variant="danger"
                size="sm"
                className="w-full sm:w-auto"
                disabled={reason.trim().length < 10}
                onClick={onReviewRevocation}
              >
                Review revocation
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * Public certificate verification page.
 *
 * Displays only the verification data returned by the public verification
 * endpoint. It does not infer validity from the certificate number or URL.
 */
export function CertificateVerificationPage() {
  const { reference } = useParams();
  const query = useCertificateVerification(reference);

  const certificate = query.data;
  const isIssued = certificate?.status === "issued";
  const downloadableCertificate = certificate
    ? {
        ...certificate,
        recipientName: cleanCertificateText(certificate.recipientPublicName),
        verificationRef: reference
      }
    : null;

  return (
    <div className="certificate-page-shell">
      <header className="certificate-viewer-toolbar">
        <div className="certificate-viewer-heading">
          <span className="certificate-viewer-icon">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="certificate-viewer-eyebrow">
              Ascendra / public record
            </p>
            <h1 className="certificate-viewer-title">
              Certificate verification
            </h1>
          </div>
          {certificate && (
            <Badge
              tone={isIssued ? "success" : "danger"}
              className="certificate-viewer-status"
            >
              {isIssued ? "Valid certificate" : "Revoked certificate"}
            </Badge>
          )}
        </div>
        <div className="certificate-viewer-actions">
          {certificate && (
            <span className="certificate-number-chip">
              <span>Certificate no.</span>
              <strong>{cleanCertificateText(certificate.number)}</strong>
            </span>
          )}
          {downloadableCertificate && (
            <CertificateDownloadButton
              certificate={downloadableCertificate}
              className="w-full sm:w-auto"
            />
          )}
        </div>
      </header>

      <QueryState
        query={query}
        label="Loading certificate details"
        variant="certificate"
      >
        {certificate && (
          <div className="space-y-3">
            <article
              className={`certificate-paper ${isIssued ? "" : "certificate-paper--revoked"}`}
              aria-label="Course completion certificate"
            >
              <div className="certificate-paper-inner">
                <div className="certificate-brand-mark" aria-hidden="true">
                  A
                </div>
                <p className="certificate-wordmark">Ascendra</p>
                <div className="certificate-wordmark-rule" aria-hidden="true" />

                <div className="certificate-document-body">
                  <h2 className="certificate-document-title">
                    Certificate of completion
                  </h2>
                  <p className="certificate-presented-to">
                    This certificate is proudly presented to
                  </p>
                  <p className="certificate-recipient">
                    {cleanCertificateText(certificate.recipientPublicName)}
                  </p>
                  <p className="certificate-completion-copy">
                    for successfully completing the learning programme
                  </p>
                  <h3 className="certificate-course-title">
                    {cleanCertificateText(certificate.courseTitle)}
                  </h3>
                  <p className="certificate-organization">
                    {cleanCertificateText(certificate.organizationName)}
                  </p>
                </div>

                <div className="certificate-document-footer">
                  <div className="certificate-document-meta">
                    <p>
                      <strong>Issued</strong>{" "}
                      {formatCertificateDate(certificate.issuedAt)}
                    </p>
                    <p>
                      <strong>Certificate number</strong>{" "}
                      {cleanCertificateText(certificate.number)}
                    </p>
                  </div>

                  <div className="certificate-document-status">
                    <CertificateQr reference={reference} />
                    <span className="certificate-document-status-label">
                      {isIssued ? "Valid certificate" : "Revoked certificate"}
                    </span>
                    <span className="certificate-document-status-caption">
                      Scan to verify online
                    </span>
                  </div>
                </div>
              </div>
            </article>

            <div className="certificate-viewer-footnote">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>
                This public record is maintained by Ascendra. Scan the QR code
                to confirm its current status.
              </span>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}

function CertificateQr({ reference }) {
  const [qrDataUrl, setQrDataUrl] = useState("");

  useEffect(() => {
    let isCurrent = true;
    const verificationUrl = new URL(
      `${import.meta.env.BASE_URL}verify-certificate/${encodeURIComponent(reference)}`,
      window.location.origin
    ).toString();

    import("qrcode")
      .then((qrModule) => {
        const createQrDataUrl =
          qrModule.toDataURL ?? qrModule.default?.toDataURL;
        if (!createQrDataUrl) return "";

        return createQrDataUrl(verificationUrl, {
          errorCorrectionLevel: "H",
          margin: 1,
          width: 240,
          color: { dark: "#153d4b", light: "#fffdf7" }
        });
      })
      .then((dataUrl) => {
        if (isCurrent && dataUrl) setQrDataUrl(dataUrl);
      })
      .catch(() => {});

    return () => {
      isCurrent = false;
    };
  }, [reference]);

  return (
    <span className="certificate-qr-frame">
      {qrDataUrl ? (
        <img src={qrDataUrl} alt="Scan to verify this certificate online" />
      ) : (
        <QrCode size={36} aria-hidden="true" />
      )}
    </span>
  );
}
