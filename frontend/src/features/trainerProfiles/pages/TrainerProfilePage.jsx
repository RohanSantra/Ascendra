import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import {
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronRight,
  Clock3,
  GraduationCap,
  Info,
  Layers3,
  Save,
  ShieldCheck,
  UserRound,
  Users,
  XCircle
} from "@/components/ui/icons.jsx";

import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import {
  useMyTrainerProfile,
  useUpdateMyProfessionalDetails,
  useUpdateMyTrainerAvailability
} from "@/features/trainerProfiles/hooks/useTrainerProfile.js";

import {
  professionalDetailsSchema,
  trainerAvailabilitySchema
} from "@/features/trainerProfiles/schemas/trainerProfile.schema.js";

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const approvalLabels = {
  pending: "Awaiting review",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended"
};

const availabilityLabels = {
  available: "Available",
  limited: "Limited availability",
  unavailable: "Unavailable",
  on_leave: "On leave"
};

const approvalDescriptions = {
  pending:
    "Your trainer profile is awaiting review by your organization administrator.",
  approved:
    "Your trainer profile has been approved. Your eligibility is subject to your organization's membership and assignment rules.",
  rejected:
    "Your trainer profile was not approved. Review the feedback below and update your information where appropriate.",
  suspended:
    "Your trainer profile is currently suspended. Contact your organization administrator for further information."
};

/* -------------------------------------------------------------------------- */
/* Shared components                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Displays field-level and form-level validation errors.
 */
export function FieldError({ children }) {
  if (!children) return null;

  return (
    <p
      className="text-destructive flex items-start gap-1.5 text-sm"
      role="alert"
    >
      <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Reusable accessible input field for professional profile details.
 */
export function FormField({
  label,
  name,
  value,
  onChange,
  error,
  multiline = false,
  maxLength
}) {
  const commonProps = {
    id: name,
    name,
    value,
    onChange: (event) => onChange(event.target.value),
    maxLength,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${name}-error` : undefined,
    className:
      "w-full rounded-xl border border-input bg-background px-3.5 py-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
  };

  return (
    <div className="min-w-0 space-y-2">
      <label className="text-foreground text-sm font-medium" htmlFor={name}>
        {label}
      </label>

      {multiline ? (
        <textarea {...commonProps} rows={5} />
      ) : (
        <input {...commonProps} type="text" />
      )}

      {error && (
        <div id={`${name}-error`}>
          <FieldError>{error}</FieldError>
        </div>
      )}

      {maxLength && (
        <p className="text-muted-foreground text-right text-xs">
          {value.length}/{maxLength}
        </p>
      )}
    </div>
  );
}

/**
 * Displays the trainer approval status using semantic badge tones.
 */
export function ApprovalStatus({ status }) {
  const tone =
    status === "approved"
      ? "success"
      : status === "rejected" || status === "suspended"
        ? "danger"
        : "warning";
  const Icon =
    status === "approved"
      ? CheckCircle2
      : status === "rejected" || status === "suspended"
        ? XCircle
        : Clock3;

  return (
    <Badge
      tone={tone}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon size={13} aria-hidden="true" />
      {approvalLabels[status] ?? status ?? "Unknown"}
    </Badge>
  );
}

/**
 * Consistent section heading with an icon and optional supporting text.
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
 * Compact information tile for profile and competency statistics.
 */
function ProfileMetric({ icon: Icon, label, value, description }) {
  return (
    <div className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-xl border p-4">
      <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
        <Icon className="size-5" aria-hidden="true" />
      </div>

      <div className="min-w-0">
        <p className="text-foreground text-xl leading-tight font-semibold tracking-tight tabular-nums">
          {value}
        </p>
        <p className="text-foreground mt-1 text-sm font-medium">{label}</p>
        {description && (
          <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Displays a label and value in the profile summary.
 */
function ProfileDetail({ label, value }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
        {label}
      </p>
      <p className="text-foreground text-sm font-medium break-words">
        {value || "Not provided"}
      </p>
    </div>
  );
}

/**
 * Displays a non-editable trainer availability indicator.
 */
function AvailabilityIndicator({ status }) {
  const tone =
    status === "available"
      ? "success"
      : status === "limited"
        ? "warning"
        : "neutral";
  const Icon =
    status === "available"
      ? CheckCircle2
      : status === "limited"
        ? Info
        : status === "unavailable"
          ? XCircle
          : Clock3;

  return (
    <Badge
      tone={tone}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
    >
      <Icon size={13} aria-hidden="true" />
      {availabilityLabels[status] ?? status ?? "Unknown"}
    </Badge>
  );
}

/**
 * Shows an informative message when no organization is selected.
 */
function NoOrganizationState() {
  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Trainer workspace"
        title="My trainer profile"
        description="Manage your professional information and training availability."
      />

      <Card className="flex flex-col items-center px-6 py-12 text-center">
        <div className="border-border bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-2xl border">
          <UserRound className="size-7" aria-hidden="true" />
        </div>

        <h2 className="text-foreground mt-4 text-lg font-semibold">
          No organization selected
        </h2>

        <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
          Select an organization to access your trainer profile, manage your
          availability, and review your competency information.
        </p>
      </Card>
    </div>
  );
}

/**
 * Displays the loading state while the trainer profile is being retrieved.
 */
function TrainerProfileLoading() {
  return (
    <div
      className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10"
      aria-live="polite"
      aria-busy="true"
    >
      <PageHeader
        eyebrow="Trainer workspace"
        title="My trainer profile"
        description="Loading your professional information and training availability."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="border-border bg-muted/50 h-24 animate-pulse rounded-xl border"
          />
        ))}
      </div>

      <div className="border-border bg-muted/50 h-40 animate-pulse rounded-xl border" />
      <div className="border-border bg-muted/50 h-72 animate-pulse rounded-xl border" />
    </div>
  );
}

/**
 * Displays the error state and allows the user to retry loading the profile.
 */
function TrainerProfileError({ error, refetch }) {
  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Trainer workspace"
        title="My trainer profile"
        description="Your professional information and training availability."
      />

      <Card className="flex flex-col items-center px-6 py-12 text-center">
        <div className="border-destructive/20 bg-destructive/5 text-destructive flex size-14 items-center justify-center rounded-2xl border">
          <Info className="size-7" aria-hidden="true" />
        </div>

        <h2 className="text-foreground mt-4 text-lg font-semibold">
          Unable to load your profile
        </h2>

        <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
          {error?.message ||
            "Something went wrong while loading your trainer profile."}
        </p>

        <Button type="button" className="mt-5" onClick={() => refetch()}>
          Try again
        </Button>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Eligibility section                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Shows organization-controlled trainer eligibility and review feedback.
 */
function EligibilitySection({ approval }) {
  const status = approval?.status ?? "pending";

  return (
    <Card className="overflow-hidden p-0">
      <div className="border-border/70 bg-muted/30 flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="border-border bg-background text-muted-foreground flex size-10 items-center justify-center rounded-xl border">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>

          <div>
            <h2 className="text-foreground font-semibold">
              Trainer eligibility
            </h2>
            <p className="text-muted-foreground text-xs">
              Organization approval status
            </p>
          </div>
        </div>

        <ApprovalStatus status={status} />
      </div>

      <div className="space-y-4 p-5 sm:p-6">
        <p className="text-muted-foreground text-sm leading-relaxed">
          {approvalDescriptions[status] ??
            "Your trainer eligibility is managed by your organization administrator."}
        </p>

        {(approval?.rejectionReason || approval?.suspensionReason) && (
          <div className="space-y-3">
            {approval.rejectionReason && (
              <div className="border-destructive/20 bg-destructive/5 rounded-xl border p-4">
                <div className="flex items-start gap-2">
                  <Info
                    className="text-destructive mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-foreground text-sm font-semibold">
                      Review feedback
                    </p>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                      {approval.rejectionReason}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {approval.suspensionReason && (
              <div className="border-destructive/20 bg-destructive/5 rounded-xl border p-4">
                <div className="flex items-start gap-2">
                  <Info
                    className="text-destructive mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-foreground text-sm font-semibold">
                      Suspension information
                    </p>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                      {approval.suspensionReason}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Professional information section                                          */
/* -------------------------------------------------------------------------- */

/**
 * Allows trainers to edit and submit their professional details.
 */
function ProfessionalInformationSection({
  profile,
  organizationId,
  onDirtyChange
}) {
  const updateProfessionalDetails = useUpdateMyProfessionalDetails();

  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});

  const professionalDetails = draft ?? {
    headline: profile.professionalDetails?.headline ?? "",
    bio: profile.professionalDetails?.bio ?? "",
    specialization: profile.professionalDetails?.specialization ?? "",
    currentDesignation: profile.professionalDetails?.currentDesignation ?? ""
  };

  const isDirty = Object.entries(professionalDetails).some(
    ([field, value]) => value !== (profile.professionalDetails?.[field] ?? "")
  );

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  function updateField(field, value) {
    setDraft((current) => ({
      ...(current ?? professionalDetails),
      [field]: value
    }));

    setErrors((current) => ({
      ...current,
      [field]: undefined,
      form: undefined
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const changedDetails = Object.fromEntries(
      Object.entries(professionalDetails).filter(
        ([field, value]) =>
          value !== (profile.professionalDetails?.[field] ?? "")
      )
    );

    if (Object.keys(changedDetails).length === 0) {
      setErrors({
        form: "There are no professional detail changes to save."
      });
      return;
    }

    const result = professionalDetailsSchema.safeParse(changedDetails);

    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors);
      return;
    }

    setErrors({});

    try {
      await updateProfessionalDetails.mutateAsync({
        organizationId,
        ...result.data
      });

      setDraft(null);
      toast.success("Professional details updated.");
    } catch (mutationError) {
      toast.error(
        mutationError?.message || "Unable to update professional details."
      );
    }
  }

  return (
    <Card className="space-y-6">
      <SectionHeading
        icon={BriefcaseBusiness}
        title="Professional information"
        description="Present your professional background, current role, and areas of expertise to your organization."
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-5 lg:grid-cols-2">
          <FormField
            label="Professional headline"
            name="headline"
            value={professionalDetails.headline}
            onChange={(value) => updateField("headline", value)}
            maxLength={200}
            error={errors.headline?.[0]}
          />

          <FormField
            label="Current designation"
            name="currentDesignation"
            value={professionalDetails.currentDesignation}
            onChange={(value) => updateField("currentDesignation", value)}
            maxLength={150}
            error={errors.currentDesignation?.[0]}
          />

          <div className="lg:col-span-2">
            <FormField
              label="Specialization"
              name="specialization"
              value={professionalDetails.specialization}
              onChange={(value) => updateField("specialization", value)}
              maxLength={200}
              error={errors.specialization?.[0]}
            />
          </div>

          <div className="lg:col-span-2">
            <FormField
              label="Professional biography"
              name="bio"
              value={professionalDetails.bio}
              onChange={(value) => updateField("bio", value)}
              multiline
              maxLength={3000}
              error={errors.bio?.[0]}
            />
          </div>
        </div>

        {errors.form && <FieldError>{errors.form}</FieldError>}

        {updateProfessionalDetails.isError && (
          <FieldError>
            {updateProfessionalDetails.error?.message ||
              "Unable to update professional details."}
          </FieldError>
        )}

        <div className="border-border/70 flex flex-col items-stretch gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs">
            {isDirty
              ? "You have unsaved professional detail changes."
              : "Your professional information is up to date."}
          </p>

          <Button
            type="submit"
            disabled={updateProfessionalDetails.isPending || !isDirty}
            className="w-full sm:w-auto"
          >
            <Save className="mr-2 size-4" aria-hidden="true" />
            {updateProfessionalDetails.isPending
              ? "Saving changes…"
              : "Save professional details"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Availability section                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Allows trainers to update their availability and concurrent training limit.
 */
function AvailabilitySection({ profile, organizationId, onDirtyChange }) {
  const updateAvailability = useUpdateMyTrainerAvailability();

  const activeTrainings = profile.availability?.activeTrainings ?? 0;

  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});

  const availability = draft ?? {
    status: profile.availability?.status ?? "available",
    maxConcurrentTrainings: profile.availability?.maxConcurrentTrainings ?? 1
  };

  const isDirty =
    availability.status !== (profile.availability?.status ?? "available") ||
    Number(availability.maxConcurrentTrainings) !==
      (profile.availability?.maxConcurrentTrainings ?? 1);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  function updateField(field, value) {
    setDraft((current) => ({
      ...(current ?? availability),
      [field]: value
    }));

    setErrors((current) => ({
      ...current,
      [field]: undefined,
      form: undefined
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const currentAvailability = profile.availability ?? {};
    const changedAvailability = {};

    if (availability.status !== currentAvailability.status) {
      changedAvailability.status = availability.status;
    }

    const maxConcurrentTrainings = Number(availability.maxConcurrentTrainings);

    if (maxConcurrentTrainings !== currentAvailability.maxConcurrentTrainings) {
      changedAvailability.maxConcurrentTrainings = maxConcurrentTrainings;
    }

    if (Object.keys(changedAvailability).length === 0) {
      setErrors({
        form: ["There are no availability changes to save."]
      });
      return;
    }

    const result = trainerAvailabilitySchema.safeParse(changedAvailability);

    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors);
      return;
    }

    if (result.data.maxConcurrentTrainings < activeTrainings) {
      setErrors({
        maxConcurrentTrainings: [
          "Capacity cannot be lower than your current active training count."
        ]
      });
      return;
    }

    setErrors({});

    try {
      await updateAvailability.mutateAsync({
        organizationId,
        ...result.data
      });

      setDraft(null);
      toast.success("Availability updated.");
    } catch (mutationError) {
      toast.error(mutationError?.message || "Unable to update availability.");
    }
  }

  const maxCapacity = Number(availability.maxConcurrentTrainings) || 0;
  const capacityPercentage =
    maxCapacity > 0 ? Math.min((activeTrainings / maxCapacity) * 100, 100) : 0;

  return (
    <Card className="space-y-6">
      <SectionHeading
        icon={Clock3}
        title="Training availability"
        description="Control whether you can receive new training assignments and set your preferred concurrent training capacity."
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="border-border/70 bg-muted/30 rounded-xl border p-4">
          <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Current availability
          </p>
          <div className="mt-2">
            <AvailabilityIndicator
              status={profile.availability?.status ?? "available"}
            />
          </div>
          <p className="text-muted-foreground mt-2 text-xs leading-relaxed">
            Your current saved availability setting.
          </p>
        </div>

        <div className="border-border/70 bg-muted/30 rounded-xl border p-4">
          <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Active training capacity
          </p>
          <p className="text-foreground mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {activeTrainings}
            <span className="text-muted-foreground ml-1 text-base font-normal">
              / {profile.availability?.maxConcurrentTrainings ?? 1}
            </span>
          </p>
          <div
            className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-label="Active training capacity"
            aria-valuemin={0}
            aria-valuemax={profile.availability?.maxConcurrentTrainings ?? 1}
            aria-valuenow={Math.min(
              activeTrainings,
              profile.availability?.maxConcurrentTrainings ?? 1
            )}
          >
            <div
              className="bg-primary h-full rounded-full transition-all"
              style={{ width: `${capacityPercentage}%` }}
            />
          </div>
          <p className="text-muted-foreground mt-2 text-xs">
            Active trainings against saved capacity.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <label
              className="text-foreground text-sm font-medium"
              htmlFor="availability-status"
            >
              Availability status
            </label>

            <select
              id="availability-status"
              value={availability.status}
              onChange={(event) => updateField("status", event.target.value)}
              aria-invalid={Boolean(errors.status?.[0])}
              className="border-input bg-background text-foreground focus-visible:border-primary focus-visible:ring-ring/30 w-full rounded-xl border px-3.5 py-3 text-sm transition outline-none focus-visible:ring-2"
            >
              {Object.entries(availabilityLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <FieldError>{errors.status?.[0]}</FieldError>

            <p className="text-muted-foreground text-xs">
              Choose the availability that best reflects your current workload.
            </p>
          </div>

          <div className="min-w-0 space-y-2">
            <label
              className="text-foreground text-sm font-medium"
              htmlFor="max-concurrent-trainings"
            >
              Maximum concurrent trainings
            </label>

            <input
              id="max-concurrent-trainings"
              type="number"
              min={Math.max(1, activeTrainings)}
              max="50"
              step="1"
              value={availability.maxConcurrentTrainings}
              onChange={(event) =>
                updateField("maxConcurrentTrainings", event.target.value)
              }
              aria-invalid={Boolean(errors.maxConcurrentTrainings?.[0])}
              aria-describedby="capacity-help"
              className="border-input bg-background text-foreground focus-visible:border-primary focus-visible:ring-ring/30 w-full rounded-xl border px-3.5 py-3 text-sm transition outline-none focus-visible:ring-2"
            />

            <FieldError>{errors.maxConcurrentTrainings?.[0]}</FieldError>

            <p id="capacity-help" className="text-muted-foreground text-xs">
              Your capacity cannot be lower than your {activeTrainings} active
              training engagement{activeTrainings === 1 ? "" : "s"}.
            </p>
          </div>
        </div>

        {errors.form?.[0] && <FieldError>{errors.form[0]}</FieldError>}

        {updateAvailability.isError && (
          <FieldError>
            {updateAvailability.error?.message ||
              "Unable to update availability."}
          </FieldError>
        )}

        <div className="border-border/70 flex flex-col items-stretch gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs">
            {isDirty
              ? "You have unsaved availability changes."
              : "Your availability settings are up to date."}
          </p>

          <Button
            type="submit"
            disabled={updateAvailability.isPending || !isDirty}
            className="w-full sm:w-auto"
          >
            <Save className="mr-2 size-4" aria-hidden="true" />
            {updateAvailability.isPending
              ? "Saving changes…"
              : "Save availability"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Competency overview                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Displays evidence-derived competencies and skills for the current tenant.
 */
function CompetencyOverview({ profile }) {
  const verifiedEvidence = profile.evidenceStats?.verified ?? 0;
  const totalEvidence = profile.evidenceStats?.total ?? 0;
  const completionPercentage = profile.completion?.percentage ?? 0;

  return (
    <Card className="space-y-6">
      <SectionHeading
        icon={Award}
        title="Competency overview"
        description="Review the evidence and professional competency information associated with your trainer profile."
        action={
          <Button asChild size="sm" variant="outline">
            <Link to="/workspace/competency-evidence">
              Manage evidence
              <ChevronRight className="ml-1 size-4" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <div className="collection-grid grid sm:grid-cols-2 xl:grid-cols-3">
        <ProfileMetric
          icon={ShieldCheck}
          label="Verified evidence"
          value={verifiedEvidence}
          description="Administrator-reviewed records"
        />

        <ProfileMetric
          icon={Layers3}
          label="Total evidence"
          value={totalEvidence}
          description="All submitted evidence records"
        />

        <ProfileMetric
          icon={CheckCircle2}
          label="Profile completion"
          value={`${completionPercentage}%`}
          description="Professional details completion"
        />
      </div>

      <div className="border-border/70 bg-muted/30 rounded-xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-foreground text-sm font-semibold">
              Evidence verification
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              Verified records compared with all submitted evidence.
            </p>
          </div>

          <p className="text-foreground text-sm font-semibold tabular-nums">
            {verifiedEvidence} / {totalEvidence}
          </p>
        </div>

        <div
          className="bg-muted mt-3 h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Verified evidence ratio"
          aria-valuemin={0}
          aria-valuemax={totalEvidence || 1}
          aria-valuenow={Math.min(verifiedEvidence, totalEvidence)}
        >
          <div
            className="bg-primary h-full rounded-full transition-all"
            style={{
              width: `${
                totalEvidence > 0
                  ? Math.min((verifiedEvidence / totalEvidence) * 100, 100)
                  : 0
              }%`
            }}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <h3 className="text-foreground text-sm font-semibold">
            Competency breakdown
          </h3>
          <p className="text-muted-foreground mt-1 text-xs">
            Evidence-derived competency levels and verification counts.
          </p>
        </div>

        {Array.isArray(profile.competencySummary) &&
        profile.competencySummary.length > 0 ? (
          <div className="divide-border/70 border-border/70 divide-y rounded-xl border">
            {profile.competencySummary.map((item, index) => (
              <div
                key={
                  item.competency?.id ??
                  item.competency?._id ??
                  item.competency ??
                  index
                }
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                    <GraduationCap className="size-4" aria-hidden="true" />
                  </div>

                  <div className="min-w-0">
                    <p className="text-foreground text-sm font-medium break-words">
                      {item.competencyName ??
                        item.competency?.name ??
                        item.competency?.title ??
                        "Competency"}
                    </p>

                    <p className="text-muted-foreground mt-1 text-xs">
                      {item.verifiedEvidenceCount ?? 0} verified of{" "}
                      {item.evidenceCount ?? 0} evidence records
                    </p>
                  </div>
                </div>

                <Badge tone="neutral">{item.level ?? "Beginner"}</Badge>
              </div>
            ))}
          </div>
        ) : (
          <div className="border-border rounded-xl border border-dashed p-6 text-center">
            <GraduationCap
              className="text-muted-foreground mx-auto size-7"
              aria-hidden="true"
            />
            <p className="text-foreground mt-3 text-sm font-medium">
              No competency summary available
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              Add competency evidence to build your professional profile.
            </p>
          </div>
        )}
      </div>

      {profile.skills?.length > 0 && (
        <div className="border-border/70 space-y-3 border-t pt-5">
          <div>
            <h3 className="text-foreground text-sm font-semibold">
              Evidence-derived skills
            </h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Skill verification status based on your submitted evidence.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {profile.skills.map((item, index) => (
              <Badge
                key={`${item.skill ?? item.skillName ?? "skill"}-${index}`}
                tone={item.verified ? "success" : "warning"}
              >
                {item.skillName || "Archived skill"} ·{" "}
                {item.verified ? "Verified" : "Provisional"}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <div className="border-border/70 bg-muted/30 flex items-start gap-2 rounded-xl border p-4">
        <Info
          className="text-muted-foreground mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <p className="text-muted-foreground text-xs leading-relaxed">
          Tenant evidence determines these values. Self-reported evidence is
          provisional; verified counts reflect administrator review. Your global
          professional profile does not confer trainer eligibility.
        </p>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Organization-scoped trainer profile page.
 *
 * The organization key remounts the content when the selected organization
 * changes, preventing unsaved drafts from carrying into another tenant.
 */
export function TrainerProfilePage() {
  const { organizationId } = useCurrentOrganizationMembership();

  if (!organizationId) {
    return <NoOrganizationState />;
  }

  return <TrainerProfileContent key={organizationId} />;
}

function TrainerProfileContent() {
  const { organizationId } = useCurrentOrganizationMembership();
  const [professionalDetailsDirty, setProfessionalDetailsDirty] =
    useState(false);
  const [availabilityDirty, setAvailabilityDirty] = useState(false);

  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch
  } = useMyTrainerProfile(organizationId);

  if (isLoading) {
    return <TrainerProfileLoading />;
  }

  if (isError) {
    return <TrainerProfileError error={error} refetch={refetch} />;
  }

  if (!profile) return null;

  return (
    <div className="page-tone-sage mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <UnsavedChangesGuard
        dirty={professionalDetailsDirty || availabilityDirty}
      />
      <PageHeader
        eyebrow="Trainer workspace"
        title="My trainer profile"
        description="Manage your professional identity, organization eligibility, training availability, and competency evidence."
      />

      <EligibilitySection approval={profile.approval} />

      <ProfessionalInformationSection
        profile={profile}
        organizationId={organizationId}
        onDirtyChange={setProfessionalDetailsDirty}
      />

      <AvailabilitySection
        profile={profile}
        organizationId={organizationId}
        onDirtyChange={setAvailabilityDirty}
      />

      <CompetencyOverview profile={profile} />
    </div>
  );
}
