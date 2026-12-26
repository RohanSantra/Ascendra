import { useDeferredValue, useState } from "react";
import { toast } from "sonner";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";
import {
  Award,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileCheck2,
  FilePlus2,
  FileText,
  GraduationCap,
  Info,
  Layers3,
  Search,
  ShieldCheck,
  Trash2,
  XCircle
} from "@/components/ui/icons.jsx";

import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import {
  CollectionSkeleton,
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { EvidenceCatalogPicker } from "../components/EvidenceCatalogPicker.jsx";
import { EvidenceAttachment } from "../components/EvidenceAttachment.jsx";

import { EvidenceDetailsFields } from "@/features/competencyEvidence/components/EvidenceDetailsFields.jsx";

import {
  cleanEvidenceDetails,
  createEvidenceSchema,
  evidenceTypeLabels,
  evidenceTypes
} from "@/features/competencyEvidence/schemas/evidence.schema.js";

import {
  useCreateEvidence,
  useDeleteMyEvidence,
  useMyEvidence,
  useSubmitMyEvidenceDraft,
  useUpdateMyEvidenceDraft
} from "@/features/competencyEvidence/hooks/useEvidence.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Formats dates for evidence history and type-specific detail values.
 */
function formatEvidenceDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Not available"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium"
      }).format(date);
}

/**
 * Converts nested Zod issues into dot-separated field paths.
 */
function getFieldErrors(error) {
  return error.issues.reduce((result, issue) => {
    const path = issue.path.join(".");
    result[path] ??= [];
    result[path].push(issue.message);
    return result;
  }, {});
}

/**
 * Returns a readable label for a camelCase evidence detail key.
 */
function formatDetailLabel(key) {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (character) => character.toUpperCase());
}

/**
 * Formats values from the type-specific evidence details object.
 */
function formatDetailValue(key, value) {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (
    key.toLowerCase().includes("date") ||
    key === "issuedAt" ||
    key === "expiresAt" ||
    key === "takenAt"
  ) {
    return formatEvidenceDate(value);
  }

  return String(value);
}

/* -------------------------------------------------------------------------- */
/* Shared visual components                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Displays the verification status of an evidence submission.
 */
function EvidenceStatus({ status }) {
  const variants = {
    draft: "neutral",
    self_reported: "warning",
    verified: "success",
    rejected: "danger"
  };

  const labels = {
    draft: "Draft",
    self_reported: "Awaiting verification",
    verified: "Verified",
    rejected: "Rejected"
  };

  return (
    <Badge tone={variants[status] ?? "neutral"}>
      {labels[status] ?? status ?? "Unknown"}
    </Badge>
  );
}

/**
 * Displays a compact icon-based section heading.
 */
function SectionHeading({ icon: Icon, title, description, action }) {
  return (
    <div className="section-heading flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <div className="border-border bg-muted/60 text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl border">
          <Icon className="size-5" aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h2 className="text-foreground text-base font-semibold tracking-tight">
            {title}
          </h2>
          {description && (
            <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

/**
 * Displays an evidence detail as a compact label/value pair.
 */
function EvidenceDetail({ label, value }) {
  return (
    <div className="bg-muted/40 min-w-0 rounded-lg p-3">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <p className="text-foreground mt-1 text-sm font-medium break-words">
        {value}
      </p>
    </div>
  );
}

/**
 * Shows a friendly empty state for the evidence history.
 */
function EmptyEvidence({ hasFilters }) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center">
      <div className="border-border bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl border">
        {hasFilters ? (
          <Search className="size-7" aria-hidden="true" />
        ) : (
          <FileCheck2 className="size-7" aria-hidden="true" />
        )}
      </div>

      <h3 className="text-foreground mt-4 text-base font-semibold">
        {hasFilters ? "No matching evidence" : "No evidence submissions yet"}
      </h3>

      <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
        {hasFilters
          ? "Try changing your search or filters to find the evidence you're looking for."
          : "Your submitted qualifications, certifications, experience and assessment records will appear here."}
      </p>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Evidence submission                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Provides the evidence submission workflow.
 *
 * The form submits metadata and catalog associations first. Supporting files
 * are attached later through the existing EvidenceAttachment workflow.
 */
function EvidenceSubmissionForm({
  organizationId,
  initialEvidence = null,
  onClose
}) {
  const createMutation = useCreateEvidence();
  const updateDraftMutation = useUpdateMyEvidenceDraft();
  const submitDraftMutation = useSubmitMyEvidenceDraft();

  const [isOpen, setIsOpen] = useState(Boolean(initialEvidence));
  const [type, setType] = useState(initialEvidence?.type ?? "qualification");
  const [title, setTitle] = useState(initialEvidence?.title ?? "");
  const [description, setDescription] = useState(
    initialEvidence?.description ?? ""
  );
  const [details, setDetails] = useState(initialEvidence?.details ?? {});
  const [errors, setErrors] = useState({});
  const [competencies, setCompetencies] = useState(() =>
    (initialEvidence?.competencies ?? []).map((id, index) => ({
      id,
      name: initialEvidence?.competencyNames?.[index] ?? "Archived competency"
    }))
  );
  const [skills, setSkills] = useState(() =>
    (initialEvidence?.skills ?? []).map((id, index) => ({
      id,
      name: initialEvidence?.skillNames?.[index] ?? "Archived skill"
    }))
  );

  const busy =
    createMutation.isPending ||
    updateDraftMutation.isPending ||
    submitDraftMutation.isPending;
  const currentDraft = {
    type,
    title,
    description,
    details,
    competencies: competencies.map((item) => item.id),
    skills: skills.map((item) => item.id)
  };
  const baseline = JSON.stringify(
    initialEvidence
      ? {
          type: initialEvidence.type,
          title: initialEvidence.title ?? "",
          description: initialEvidence.description ?? "",
          details: initialEvidence.details ?? {},
          competencies: initialEvidence.competencies ?? [],
          skills: initialEvidence.skills ?? []
        }
      : {
          type: "qualification",
          title: "",
          description: "",
          details: {},
          competencies: [],
          skills: []
        }
  );
  const dirty =
    JSON.stringify(currentDraft) !== baseline &&
    Boolean(
      title ||
      description ||
      Object.values(details).some(Boolean) ||
      competencies.length ||
      skills.length
    );

  async function handleTypeChange(nextType) {
    if (
      Object.values(details).some(Boolean) &&
      !(await confirmAction(
        "Changing evidence type clears the type-specific details.",
        {
          title: "Change evidence type?",
          confirmLabel: "Change type",
          destructive: true
        }
      ))
    ) {
      return;
    }

    setType(nextType);

    // Type-specific values must not carry over to another evidence category.
    setDetails(
      nextType === "experience"
        ? { isOngoing: false }
        : nextType === "teaching"
          ? { isTeachingOngoing: false }
          : {}
    );

    setErrors({});
  }

  function handleDetailChange(name, value) {
    setDetails((current) => ({
      ...current,
      [name]: value
    }));

    setErrors((current) => ({
      ...current,
      [`details.${name}`]: undefined
    }));
  }

  function formPayload(submissionStatus) {
    return createEvidenceSchema.safeParse({
      type,
      title,
      description,
      competencies: competencies.map((item) => item.id),
      skills: skills.map((item) => item.id),
      details: cleanEvidenceDetails(details),
      submissionStatus
    });
  }

  async function handleSaveDraft() {
    const result = formPayload("draft");
    if (!result.success) {
      setErrors(getFieldErrors(result.error));
      return;
    }

    setErrors({});

    try {
      if (initialEvidence) {
        await updateDraftMutation.mutateAsync({
          organizationId,
          evidenceId: initialEvidence.id,
          ...result.data
        });
      } else {
        await createMutation.mutateAsync({ organizationId, ...result.data });
      }
      toast.success("Evidence draft saved.");
      setIsOpen(false);
      onClose?.();
    } catch (error) {
      toast.error(error?.message || "Unable to save evidence draft.");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const result = formPayload("submitted");
    if (!result.success) {
      setErrors(getFieldErrors(result.error));
      return;
    }
    setErrors({});
    try {
      if (initialEvidence) {
        await updateDraftMutation.mutateAsync({
          organizationId,
          evidenceId: initialEvidence.id,
          ...result.data,
          submissionStatus: "draft"
        });
        await submitDraftMutation.mutateAsync({
          organizationId,
          evidenceId: initialEvidence.id
        });
      } else {
        await createMutation.mutateAsync({ ...result.data, organizationId });
      }
      toast.success("Evidence submitted for verification.");
      setIsOpen(false);
      onClose?.();
    } catch (error) {
      toast.error(error?.message || "Unable to submit evidence.");
    }
  }

  const detailErrors = Object.fromEntries(
    Object.entries(errors)
      .filter(([key]) => key.startsWith("details."))
      .map(([key, value]) => [key.slice("details.".length), value])
  );

  return (
    <>
      <UnsavedChangesGuard dirty={dirty} />

      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="border-primary/20 bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-xl border">
              <FilePlus2 className="size-6" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-foreground text-base font-semibold tracking-tight">
                  {initialEvidence
                    ? "Edit evidence draft"
                    : "Submit competency evidence"}
                </h2>
                <Badge tone="neutral">Trainer workspace</Badge>
              </div>

              <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">
                Build your professional record by submitting qualifications,
                certifications, experience, teaching history, and assessment
                results.
              </p>

              <div className="text-muted-foreground mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="size-3.5" aria-hidden="true" />
                  Multiple evidence types
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Administrator verification
                </span>
                <span className="flex items-center gap-1.5">
                  <Layers3 className="size-3.5" aria-hidden="true" />
                  Competency and skill links
                </span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            className="shrink-0"
            disabled={busy && !isOpen}
            variant={isOpen ? "outline" : "primary"}
            onClick={() => setIsOpen((current) => !current)}
          >
            {isOpen
              ? "Close form"
              : initialEvidence
                ? "Edit draft"
                : "Add evidence"}
          </Button>
        </div>

        <div className="border-border/70 bg-muted/30 border-t px-5 py-3 sm:px-6">
          <p className="text-muted-foreground flex items-start gap-2 text-xs leading-relaxed">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Evidence is initially self-reported. It becomes verified only after
            an organization administrator reviews it.
          </p>
        </div>
      </Card>

      {isOpen && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) setIsOpen(false);
          }}
          title={
            initialEvidence
              ? "Edit evidence draft"
              : "Prepare competency evidence"
          }
          busy={busy}
          protectChanges
          size="lg"
        >
          <form className="mt-6" onSubmit={handleSubmit}>
            <fieldset className="min-w-0 space-y-6" disabled={busy}>
              <div className="space-y-2">
                <label
                  htmlFor="evidence-type"
                  className="text-foreground text-sm font-medium"
                >
                  Evidence type
                </label>

                <select
                  id="evidence-type"
                  value={type}
                  onChange={(event) => handleTypeChange(event.target.value)}
                  className="border-input bg-background text-foreground focus-visible:border-primary focus-visible:ring-ring/30 w-full rounded-xl border px-3.5 py-3 text-sm transition outline-none focus-visible:ring-2"
                >
                  {evidenceTypes.map((item) => (
                    <option key={item} value={item}>
                      {evidenceTypeLabels[item]}
                    </option>
                  ))}
                </select>

                <p className="text-muted-foreground text-xs">
                  Choose the category that best describes the evidence you are
                  submitting.
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="evidence-title"
                  className="text-foreground text-sm font-medium"
                >
                  Evidence title
                </label>

                <input
                  id="evidence-title"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setErrors((current) => ({
                      ...current,
                      title: undefined
                    }));
                  }}
                  minLength={2}
                  maxLength={200}
                  aria-invalid={Boolean(errors.title?.[0])}
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-ring/30 w-full rounded-xl border px-3.5 py-3 text-sm transition outline-none focus-visible:ring-2"
                  placeholder="e.g. Bachelor of Computer Applications"
                />

                {errors.title?.[0] && (
                  <p className="text-destructive text-sm" role="alert">
                    {errors.title[0]}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="evidence-description"
                  className="text-foreground text-sm font-medium"
                >
                  Description
                  <span className="text-muted-foreground ml-1 font-normal">
                    (Optional)
                  </span>
                </label>

                <textarea
                  id="evidence-description"
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    setErrors((current) => ({
                      ...current,
                      description: undefined
                    }));
                  }}
                  rows={4}
                  maxLength={2000}
                  aria-invalid={Boolean(errors.description?.[0])}
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-ring/30 w-full resize-y rounded-xl border px-3.5 py-3 text-sm transition outline-none focus-visible:ring-2"
                  placeholder="Add relevant context about this evidence."
                />

                <div className="flex items-center justify-between gap-3">
                  {errors.description?.[0] ? (
                    <p className="text-destructive text-sm" role="alert">
                      {errors.description[0]}
                    </p>
                  ) : (
                    <span className="text-muted-foreground text-xs">
                      Provide additional information to support your submission.
                    </span>
                  )}

                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {description.length}/2000
                  </span>
                </div>
              </div>

              <section className="border-border/70 bg-muted/20 space-y-4 rounded-xl border p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="bg-background text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                    <FileText className="size-4" aria-hidden="true" />
                  </div>

                  <div>
                    <h3 className="text-foreground text-sm font-semibold">
                      Evidence details
                    </h3>
                    <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                      Complete the additional information required for the
                      selected evidence type.
                    </p>
                  </div>
                </div>

                <EvidenceDetailsFields
                  type={type}
                  details={details}
                  onChange={handleDetailChange}
                  errors={detailErrors}
                />
              </section>

              <section className="border-border/70 space-y-4 rounded-xl border p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                    <Layers3 className="size-4" aria-hidden="true" />
                  </div>

                  <div>
                    <h3 className="text-foreground text-sm font-semibold">
                      Competency and skill associations
                    </h3>
                    <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                      Connect this evidence to active catalog entries. Unlinked
                      evidence will not establish a competency or skill for
                      matching.
                    </p>
                  </div>
                </div>

                <div className="grid gap-5 lg:grid-cols-2">
                  <div className="min-w-0 space-y-3">
                    <div className="flex items-center gap-2">
                      <GraduationCap
                        className="text-muted-foreground size-4"
                        aria-hidden="true"
                      />
                      <h4 className="text-foreground text-sm font-medium">
                        Competencies
                      </h4>
                      <Badge tone="neutral">{competencies.length}</Badge>
                    </div>

                    <EvidenceCatalogPicker
                      organizationId={organizationId}
                      kind="competencies"
                      selected={competencies}
                      onChange={setCompetencies}
                    />
                  </div>

                  <div className="min-w-0 space-y-3">
                    <div className="flex items-center gap-2">
                      <BookOpen
                        className="text-muted-foreground size-4"
                        aria-hidden="true"
                      />
                      <h4 className="text-foreground text-sm font-medium">
                        Skills
                      </h4>
                      <Badge tone="neutral">{skills.length}</Badge>
                    </div>

                    <EvidenceCatalogPicker
                      organizationId={organizationId}
                      kind="skills"
                      selected={skills}
                      onChange={setSkills}
                    />
                  </div>
                </div>
              </section>

              <div className="border-border/70 bg-muted/30 flex items-start gap-3 rounded-xl border p-4">
                <Info
                  className="text-muted-foreground mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Save a draft to attach or replace a supporting document.
                  Drafts stay private and do not affect matching until you
                  submit them for administrator verification.
                </p>
              </div>

              <section
                className="border-border/70 bg-muted/20 space-y-2 rounded-xl border p-4"
                aria-label="Evidence submission preview"
              >
                <h3 className="text-sm font-semibold">Submission preview</h3>
                <p className="text-muted-foreground text-sm">
                  {title.trim() || "Untitled draft"} ·{" "}
                  {evidenceTypeLabels[type]} · {competencies.length}{" "}
                  competencies · {skills.length} skills
                </p>
                {description && (
                  <p className="text-muted-foreground text-sm whitespace-pre-wrap">
                    {description}
                  </p>
                )}
              </section>

              <div className="border-border/70 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
                <p className="text-muted-foreground text-xs">
                  {dirty
                    ? "Your evidence submission contains unsaved changes."
                    : "Complete the fields above to prepare your submission."}
                </p>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={handleSaveDraft}
                  >
                    {busy ? "Saving..." : "Save draft"}
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? "Submitting..." : "Review and submit"}
                  </Button>
                </div>
              </div>
            </fieldset>
          </form>
        </ResponsivePanel>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Evidence history                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Renders one evidence submission and its verification and attachment state.
 */
function EvidenceCard({
  evidence,
  organizationId,
  onDelete,
  onEdit,
  isDeleting
}) {
  const status = evidence.verification?.status;
  const details = Object.entries(evidence.details ?? {}).filter(
    ([, value]) => value !== undefined && value !== null && value !== ""
  );

  const competencies = evidence.competencies ?? [];
  const skills = evidence.skills ?? [];
  const competencyNames = evidence.competencyNames ?? [];
  const skillNames = evidence.skillNames ?? [];

  const linkedNames = [...competencyNames, ...skillNames];

  return (
    <Card className="group hover:border-primary/25 overflow-hidden p-0 transition-colors">
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="border-border bg-muted/60 text-muted-foreground flex size-11 shrink-0 items-center justify-center rounded-xl border">
              {evidence.type === "qualification" ? (
                <GraduationCap className="size-5" aria-hidden="true" />
              ) : evidence.type === "certification" ? (
                <Award className="size-5" aria-hidden="true" />
              ) : evidence.type === "experience" ? (
                <BriefcaseBusiness className="size-5" aria-hidden="true" />
              ) : (
                <FileCheck2 className="size-5" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-primary text-xs font-medium tracking-wider uppercase">
                {evidenceTypeLabels[evidence.type] ?? evidence.type}
              </p>

              <h3 className="text-foreground mt-1 text-base font-semibold tracking-tight break-words">
                {evidence.title}
              </h3>

              <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {evidence.submissionStatus === "draft"
                  ? "Draft saved"
                  : "Submitted"}{" "}
                {formatEvidenceDate(evidence.submittedAt || evidence.createdAt)}
              </p>
            </div>
          </div>

          <EvidenceStatus
            status={evidence.submissionStatus === "draft" ? "draft" : status}
          />
        </div>

        {evidence.description && (
          <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
            {evidence.description}
          </p>
        )}

        {details.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <FileText
                className="text-muted-foreground size-4"
                aria-hidden="true"
              />
              <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Evidence details
              </h4>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {details.map(([key, value]) => (
                <EvidenceDetail
                  key={key}
                  label={formatDetailLabel(key)}
                  value={formatDetailValue(key, value)}
                />
              ))}
            </div>
          </div>
        )}

        {(evidence.verification?.verifiedAt ||
          evidence.verification?.rejectedAt ||
          (status === "rejected" &&
            evidence.verification?.rejectionReason)) && (
          <div className="space-y-3">
            {evidence.verification?.verifiedAt && (
              <div className="border-success/20 bg-success/5 flex items-start gap-2 rounded-lg border p-3">
                <CheckCircle2
                  className="text-success mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Verified on{" "}
                  {formatEvidenceDate(evidence.verification.verifiedAt)} by an
                  organization administrator.
                </p>
              </div>
            )}

            {evidence.verification?.rejectedAt && (
              <div className="border-destructive/20 bg-destructive/5 flex items-start gap-2 rounded-lg border p-3">
                <XCircle
                  className="text-destructive mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Rejected on{" "}
                  {formatEvidenceDate(evidence.verification.rejectedAt)} by an
                  organization administrator.
                </p>
              </div>
            )}

            {status === "rejected" &&
              evidence.verification?.rejectionReason && (
                <div className="border-destructive/20 bg-destructive/5 rounded-xl border p-4">
                  <p className="text-foreground text-sm font-semibold">
                    Administrator feedback
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed whitespace-pre-wrap">
                    {evidence.verification.rejectionReason}
                  </p>
                </div>
              )}
          </div>
        )}

        <div className="border-border/70 space-y-3 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Catalog associations
            </h4>

            <p className="text-muted-foreground text-xs tabular-nums">
              {competencies.length} competencies · {skills.length} skills
            </p>
          </div>

          {linkedNames.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {linkedNames.map((name, index) => (
                <Badge key={`${index}:${name}`} tone="neutral">
                  {name}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              No competency or skill associations have been added.
            </p>
          )}
        </div>

        <div className="border-border/70 space-y-3 border-t pt-4">
          <div className="flex items-center gap-2">
            <FileText
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
            <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Supporting document
            </h4>
          </div>

          <EvidenceAttachment
            organizationId={organizationId}
            evidenceId={evidence.id}
            file={evidence.file}
            editable={evidence.submissionStatus === "draft"}
          />
        </div>
      </div>

      {(evidence.submissionStatus === "draft" || status === "rejected") && (
        <div className="border-border/70 bg-muted/20 flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 sm:px-6">
          <p className="text-muted-foreground text-xs">
            {evidence.submissionStatus === "draft"
              ? "This draft stays private until you submit it for verification."
              : status === "rejected"
                ? "This submission has been rejected and may be removed."
                : "This submission is awaiting verification."}
          </p>

          <div className="flex flex-wrap gap-2">
            {evidence.submissionStatus === "draft" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onEdit(evidence)}
              >
                Edit draft
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={isDeleting}
              onClick={() => onDelete(evidence)}
            >
              <Trash2 className="mr-2 size-3.5" aria-hidden="true" />
              {isDeleting ? "Deleting..." : "Delete submission"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Evidence page                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Organization-scoped evidence management page for trainers.
 */
export function MyEvidencePage() {
  const membership = useCurrentOrganizationMembership();

  const selectedOrganizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  const organizationId = membership.organizationId;

  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [editingEvidence, setEditingEvidence] = useState(null);
  const [view, setView] = useCollectionViewMode("my-evidence");

  const deferredSearch = useDeferredValue(search);
  const limit = 10;

  const evidenceQuery = useMyEvidence({
    organizationId,
    page,
    limit,
    type: type || undefined,
    verificationStatus,
    search: deferredSearch,
    enabled: membership.role === "trainer"
  });

  const deleteMutation = useDeleteMyEvidence();

  const items = evidenceQuery.data?.items ?? [];
  const totalPages = Math.max(
    1,
    evidenceQuery.data?.pagination?.totalPages ?? 1
  );

  const hasFilters = Boolean(search || type || verificationStatus !== "all");

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  async function handleDelete(item) {
    // The backend remains authoritative for whether a record can be deleted.
    const confirmed = await confirmAction(
      `“${item.title}” will be removed from your active evidence records.`,
      {
        title: "Delete this evidence submission?",
        confirmLabel: "Delete submission",
        destructive: true
      }
    );

    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync({
        organizationId,
        evidenceId: item.id
      });

      toast.success("Evidence submission deleted.");
    } catch (error) {
      toast.error(error?.message || "Unable to delete evidence.");
    }
  }

  if (membership.isPending) {
    return (
      <div
        className="mx-auto max-w-screen-2xl min-w-0 space-y-8 pb-10"
        aria-live="polite"
      >
        <PageHeader
          eyebrow="Trainer workspace"
          title="Competency evidence"
          description="Manage your professional evidence and verification history."
        />
        <Card>
          <SectionSkeleton
            label="Checking organization access"
            variant="evidenceAccess"
          />
        </Card>
      </div>
    );
  }

  if (membership.isError) {
    return (
      <div className="mx-auto max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader eyebrow="Trainer workspace" title="Competency evidence" />
        <Card>
          <p className="text-destructive text-sm" role="alert">
            {membership.error?.message ||
              "Unable to verify organization access."}
          </p>
          <Button
            type="button"
            className="mt-4"
            variant="outline"
            onClick={() => membership.refetch()}
          >
            Try again
          </Button>
        </Card>
      </div>
    );
  }

  if (!selectedOrganizationId || !organizationId) {
    return (
      <div className="mx-auto max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Trainer workspace"
          title="Competency evidence"
          description="Manage your professional evidence and verification history."
        />
        <Card className="flex flex-col items-center px-6 py-10 text-center">
          <Layers3
            className="text-muted-foreground size-8"
            aria-hidden="true"
          />
          <h2 className="text-foreground mt-3 font-semibold">
            No organization selected
          </h2>
          <p className="text-muted-foreground mt-1 max-w-md text-sm">
            Select an organization to manage your competency evidence.
          </p>
        </Card>
      </div>
    );
  }

  if (membership.role !== "trainer") {
    return (
      <div className="mx-auto max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Trainer workspace"
          title="Competency evidence"
          description="Manage your professional evidence and verification history."
        />
        <Card className="flex flex-col items-center px-6 py-10 text-center">
          <ShieldCheck
            className="text-muted-foreground size-8"
            aria-hidden="true"
          />
          <h2 className="text-foreground mt-3 font-semibold">
            Trainer access required
          </h2>
          <p className="text-muted-foreground mt-1 max-w-md text-sm">
            A trainer role in the selected organization is required to submit or
            manage personal competency evidence.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Trainer workspace"
        title="Competency evidence"
        description="Build and maintain a verified record of your qualifications, certifications, professional experience, teaching history, and assessment results."
      />

      <EvidenceSubmissionForm
        key={`${organizationId}:${editingEvidence?.id ?? "new"}`}
        organizationId={organizationId}
        initialEvidence={editingEvidence}
        onClose={() => setEditingEvidence(null)}
      />

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-foreground text-base font-semibold tracking-tight">
                Evidence history
              </h2>
              <Badge tone="neutral">
                {evidenceQuery.data?.pagination?.total ?? items.length}
              </Badge>
            </div>

            <p className="text-muted-foreground mt-1 text-sm">
              Review your submissions, verification decisions, linked catalog
              entries, and supporting documents.
            </p>
          </div>

          {evidenceQuery.data?.pagination?.total != null && (
            <p className="text-muted-foreground text-xs">
              {items.length} records on this page
            </p>
          )}
        </div>

        <DataToolbar
          searchId="evidence-search"
          searchLabel="Search submissions"
          searchPlaceholder="Search by title or description..."
          searchValue={search}
          onSearchChange={(value) => updateFilter(setSearch, value)}
          filters={
            <>
              <label className="text-muted-foreground flex min-w-0 flex-1 flex-col items-stretch gap-1 text-xs font-medium sm:max-w-xs">
                <span>Type</span>
                <select
                  id="evidence-type-filter"
                  value={type}
                  onChange={(event) =>
                    updateFilter(setType, event.target.value)
                  }
                  className="border-input bg-background text-foreground min-h-11 w-full min-w-0 flex-1 rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
                >
                  <option value="">All types</option>
                  {evidenceTypes.map((item) => (
                    <option key={item} value={item}>
                      {evidenceTypeLabels[item]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-muted-foreground flex min-w-0 flex-1 flex-col items-stretch gap-1 text-xs font-medium sm:max-w-xs">
                <span>Status</span>
                <select
                  id="evidence-status-filter"
                  value={verificationStatus}
                  onChange={(event) =>
                    updateFilter(setVerificationStatus, event.target.value)
                  }
                  className="border-input bg-background text-foreground min-h-11 w-full min-w-0 flex-1 rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
                >
                  <option value="all">All statuses</option>
                  <option value="draft">Drafts</option>
                  <option value="self_reported">Awaiting verification</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
            </>
          }
          resultCount={items.length}
          totalCount={evidenceQuery.data?.pagination?.total}
          resultLabel="evidence submissions"
          isBusy={evidenceQuery.isFetching}
          hasActiveFilters={hasFilters}
          onClearFilters={() => {
            setSearch("");
            setType("");
            setVerificationStatus("all");
            setPage(1);
          }}
          view={view}
          onViewChange={setView}
          viewLabel="Evidence history layout"
        />

        {evidenceQuery.isLoading && (
          <CollectionSkeleton
            label="Loading evidence history"
            view={view}
            rows={6}
            columns={6}
            cardVariant="evidenceCards"
          />
        )}

        {evidenceQuery.isError && (
          <Card>
            <div className="flex flex-col items-start gap-3">
              <div className="bg-destructive/10 text-destructive flex size-10 items-center justify-center rounded-xl">
                <XCircle className="size-5" aria-hidden="true" />
              </div>

              <div>
                <h3 className="text-foreground font-semibold">
                  Unable to load evidence
                </h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  {evidenceQuery.error?.message ||
                    "Something went wrong while retrieving your evidence."}
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => evidenceQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          </Card>
        )}

        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length === 0 && <EmptyEvidence hasFilters={hasFilters} />}

        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length > 0 &&
          (view === "grid" ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {items.map((item) => (
                <EvidenceCard
                  key={item.id}
                  evidence={item}
                  organizationId={organizationId}
                  onDelete={handleDelete}
                  onEdit={setEditingEvidence}
                  isDeleting={
                    deleteMutation.isPending &&
                    deleteMutation.variables?.evidenceId === item.id
                  }
                />
              ))}
            </div>
          ) : (
            <DataTable
              caption="My competency evidence history"
              rows={items}
              getRowKey={(item) => item.id}
              rowHeader="evidence"
              columns={[
                {
                  key: "evidence",
                  label: "Evidence",
                  rowHeader: true,
                  render: (item) => (
                    <div className="min-w-0">
                      <p className="font-medium">{item.title}</p>
                      <p className="text-muted-foreground mt-1 text-xs font-normal">
                        {evidenceTypeLabels[item.type] ?? item.type}
                      </p>
                      {item.description && (
                        <p className="text-muted-foreground mt-1 line-clamp-2 text-xs font-normal">
                          {item.description}
                        </p>
                      )}
                    </div>
                  )
                },
                {
                  key: "status",
                  label: "Verification",
                  render: (item) => (
                    <EvidenceStatus
                      status={
                        item.submissionStatus === "draft"
                          ? "draft"
                          : item.verification?.status
                      }
                    />
                  )
                },
                {
                  key: "submittedAt",
                  label: "Submitted",
                  render: (item) =>
                    formatEvidenceDate(item.submittedAt || item.createdAt)
                },
                {
                  key: "associations",
                  label: "Catalog links",
                  width: "15rem",
                  render: (item) => {
                    const names = [
                      ...(item.competencyNames ?? []),
                      ...(item.skillNames ?? [])
                    ];

                    return names.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {names.slice(0, 3).map((name, index) => (
                          <Badge
                            key={`${index}:${name}`}
                            tone="neutral"
                            title={name}
                          >
                            {name}
                          </Badge>
                        ))}
                        {names.length > 3 && (
                          <Badge tone="neutral">+{names.length - 3}</Badge>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        No catalog links
                      </span>
                    );
                  }
                },
                {
                  key: "document",
                  label: "Supporting document",
                  width: "15rem",
                  render: (item) => (
                    <EvidenceAttachment
                      organizationId={organizationId}
                      evidenceId={item.id}
                      file={item.file}
                      editable={item.submissionStatus === "draft"}
                      compact
                    />
                  )
                },
                {
                  key: "actions",
                  label: "Actions",
                  render: (item) =>
                    item.submissionStatus === "draft" ||
                    item.verification?.status === "rejected" ? (
                      <div className="flex flex-wrap gap-2">
                        {item.submissionStatus === "draft" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingEvidence(item)}
                          >
                            Edit draft
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={
                            deleteMutation.isPending &&
                            deleteMutation.variables?.evidenceId === item.id
                          }
                          onClick={() => handleDelete(item)}
                        >
                          {deleteMutation.isPending &&
                          deleteMutation.variables?.evidenceId === item.id
                            ? "Deleting..."
                            : "Delete"}
                        </Button>
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        {item.submissionStatus === "draft"
                          ? "Draft"
                          : item.verification?.status === "verified"
                            ? "Locked after verification"
                            : "Awaiting administrator review"}
                      </span>
                    )
                }
              ]}
            />
          ))}

        {!evidenceQuery.isLoading &&
          !evidenceQuery.isError &&
          items.length > 0 && (
            <div className="border-border/70 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="text-muted-foreground flex items-center gap-2 text-sm">
                <Clock3 className="size-4" aria-hidden="true" />
                Page {page} of {totalPages}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || evidenceQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  <ChevronLeft className="mr-1 size-4" aria-hidden="true" />
                  Previous
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || evidenceQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                  <ChevronRight className="ml-1 size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
      </section>
    </div>
  );
}
