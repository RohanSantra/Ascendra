import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  UserRound
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import { OnboardingStatusCard } from "@/features/onboarding/components/OnboardingStatusCard.jsx";

import {
  useMyTrainerProfile,
  useUpdateMyProfessionalDetails
} from "@/features/trainerProfiles/hooks/useTrainerProfile.js";

/**
 * Editable professional details supported by the backend.
 *
 * Keep these fields aligned with professionalDetailsSchema. Do not add
 * evidence, certification, experience, or approval fields here unless
 * corresponding backend write contracts are implemented.
 */
const INITIAL_DETAILS = {
  headline: "",
  bio: "",
  specialization: "",
  currentDesignation: ""
};

function getInitialDetails(profile) {
  return {
    ...INITIAL_DETAILS,
    headline: profile?.professionalDetails?.headline ?? "",
    bio: profile?.professionalDetails?.bio ?? "",
    specialization: profile?.professionalDetails?.specialization ?? "",
    currentDesignation: profile?.professionalDetails?.currentDesignation ?? ""
  };
}

/**
 * Maps backend trainer eligibility states to explanatory content.
 *
 * Membership approval and trainer eligibility approval are separate.
 */
const TRAINER_APPROVAL_MESSAGES = {
  pending: {
    title: "Trainer eligibility is under review",
    description:
      "Your trainer profile has been created and its eligibility status is pending review. Your organisation membership approval does not automatically approve your trainer eligibility."
  },
  approved: {
    title: "Your trainer eligibility is approved",
    description:
      "The backend confirms that your trainer profile has been approved. Your trainer permissions remain subject to your current organisation membership."
  },
  rejected: {
    title: "Trainer eligibility was not approved",
    description:
      "Your trainer profile was reviewed but not approved. Review the feedback returned by the backend if available."
  },
  suspended: {
    title: "Trainer eligibility is suspended",
    description:
      "Your trainer eligibility is currently suspended. Contact the appropriate organisation administrator for assistance."
  }
};

/**
 * Trainer onboarding and professional profile completion.
 *
 * This component is intended for users who have an approved trainer
 * membership in the selected organisation.
 *
 * The backend controls trainer profile creation, eligibility approval,
 * evidence verification, and trainer permissions. This component only
 * edits professional details through the existing supported API.
 *
 * @param {object} props Component properties.
 * @param {string} props.organizationId Selected organisation ID.
 * @param {string} [props.membershipStatus] Backend trainer membership status.
 * @param {(profile: object) => void} [props.onProfileUpdated]
 *   Called after a successful professional-details update.
 * @param {string} [props.className] Optional additional classes.
 */
export function TrainerOnboarding({
  organizationId,
  membershipStatus,
  onProfileUpdated,
  className = ""
}) {
  const membershipApproved = membershipStatus === "approved";

  const {
    data: profile,
    isPending,
    isError,
    error,
    refetch,
    isFetching
  } = useMyTrainerProfile(organizationId, {
    enabled: Boolean(organizationId) && membershipApproved
  });

  const updateProfessionalDetails = useUpdateMyProfessionalDetails();

  const [details, setDetails] = useState(() => getInitialDetails(profile));
  const [feedback, setFeedback] = useState(null);

  function handleFieldChange(event) {
    const { name, value } = event.target;

    setDetails((current) => ({
      ...current,
      [name]: value
    }));

    setFeedback(null);
  }

  /**
   * Persists only professional details accepted by the backend schema.
   *
   * Empty fields are omitted so that the strict backend schema receives
   * only supported fields. At least one non-empty field is required.
   */
  async function handleSave(event) {
    event.preventDefault();

    if (!organizationId || !membershipApproved) {
      return;
    }

    const professionalDetails = Object.fromEntries(
      Object.entries(details)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value.length > 0)
    );

    if (Object.keys(professionalDetails).length === 0) {
      setFeedback({
        type: "error",
        message: "Complete at least one professional detail before saving."
      });
      return;
    }

    try {
      setFeedback(null);

      const updatedProfile = await updateProfessionalDetails.mutateAsync({
        organizationId,
        ...professionalDetails
      });

      setDetails(getInitialDetails(updatedProfile));
      setFeedback({
        type: "success",
        message: "Your professional details have been saved."
      });

      onProfileUpdated?.(updatedProfile);
    } catch (saveError) {
      setFeedback({
        type: "error",
        message:
          saveError?.message ||
          "Unable to save your professional details. Please try again."
      });
    }
  }

  if (!organizationId) {
    return (
      <Card className="space-y-2">
        <AlertCircle
          size={20}
          className="text-muted-foreground"
          aria-hidden="true"
        />

        <h3 className="text-foreground text-sm font-semibold">
          Organisation required
        </h3>

        <p className="text-muted-foreground text-sm leading-6">
          Select an organisation before continuing with trainer onboarding.
        </p>
      </Card>
    );
  }

  if (!membershipApproved) {
    return (
      <section className={`space-y-4 ${className}`}>
        <header>
          <p className="text-primary mb-2 text-xs font-semibold tracking-[0.12em] uppercase">
            Trainer onboarding
          </p>

          <h2 className="text-foreground text-xl font-semibold tracking-tight">
            Your trainer membership must be approved first
          </h2>

          <p className="text-muted-foreground mt-2 text-sm leading-6">
            Trainer profile access becomes available after the organisation
            approves your trainer membership request.
          </p>
        </header>

        <OnboardingStatusCard
          status={membershipStatus}
          title={
            membershipStatus === "pending"
              ? "Waiting for organisation approval"
              : membershipStatus === "rejected"
                ? "Trainer membership was rejected"
                : membershipStatus === "suspended"
                  ? "Trainer membership is suspended"
                  : "Trainer membership is not approved"
          }
          description={
            membershipStatus === "pending"
              ? "Your trainer membership request is awaiting an organisation administrator's decision. You can complete your trainer profile after approval."
              : membershipStatus === "rejected"
                ? "Your trainer membership request was not approved. Review the feedback from your organisation if available."
                : membershipStatus === "suspended"
                  ? "Your trainer membership is suspended. Contact an organisation administrator for assistance."
                  : "The backend has not confirmed an approved trainer membership. Trainer profile editing is unavailable."
          }
        />
      </section>
    );
  }

  if (isPending) {
    return (
      <div className="border-border rounded-xl border p-5 sm:p-6">
        <SectionSkeleton
          label="Loading your trainer profile"
          variant="trainerProfileDetails"
        />
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle
            size={20}
            className="text-destructive mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <div>
            <h3 className="text-foreground text-sm font-semibold">
              Unable to load trainer profile
            </h3>

            <p className="text-muted-foreground mt-1 text-sm leading-5">
              {error?.message || "Your trainer profile could not be retrieved."}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Retry
        </Button>
      </Card>
    );
  }

  if (!profile) {
    return (
      <Card className="space-y-3" role="alert">
        <AlertCircle
          size={20}
          className="text-destructive"
          aria-hidden="true"
        />
        <h3 className="text-foreground text-sm font-semibold">
          Trainer profile data is unavailable
        </h3>
        <p className="text-muted-foreground text-sm leading-6">
          The backend did not return a trainer profile. Retry before continuing
          so that eligibility is not inferred from local data.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Retry
        </Button>
      </Card>
    );
  }

  const approvalStatus = profile.approval?.status;
  const approvalMessage = TRAINER_APPROVAL_MESSAGES[approvalStatus];
  const completionPercentage = profile.completion?.percentage;

  if (
    !approvalMessage ||
    !Number.isFinite(completionPercentage) ||
    completionPercentage < 0 ||
    completionPercentage > 100
  ) {
    return (
      <Card className="space-y-3" role="alert">
        <AlertCircle
          size={20}
          className="text-destructive"
          aria-hidden="true"
        />
        <h3 className="text-foreground text-sm font-semibold">
          Trainer profile response is invalid
        </h3>
        <p className="text-muted-foreground text-sm leading-6">
          The backend returned an unsupported eligibility status or completion
          value. Retry the status check before continuing.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <section className={`w-full space-y-7 ${className}`}>
      <header>
        <p className="text-primary mb-3 text-xs font-semibold tracking-[0.12em] uppercase">
          Trainer onboarding
        </p>

        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Build your professional profile
        </h2>

        <p className="text-muted-foreground mt-3 max-w-2xl text-sm leading-6">
          Introduce your expertise and professional background. Your
          organisation's trainer approval process is managed separately from
          your membership.
        </p>
      </header>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
              <UserRound size={20} aria-hidden="true" />
            </span>

            <div>
              <h3 className="text-foreground text-sm font-semibold">
                Profile completion
              </h3>

              <p className="text-muted-foreground mt-1 text-xs">
                Backend-calculated completion
              </p>
            </div>
          </div>

          <span className="text-foreground text-lg font-semibold tabular-nums">
            {completionPercentage}%
          </span>
        </div>

        <div
          className="bg-muted h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Trainer profile completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completionPercentage}
        >
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-300"
            style={{
              width: `${completionPercentage}%`
            }}
          />
        </div>

        <p className="text-muted-foreground text-xs leading-5">
          Completion is calculated by the backend. Saving the fields below does
          not itself grant trainer approval.
        </p>
      </Card>

      {approvalMessage ? (
        <OnboardingStatusCard
          status={approvalStatus}
          title={approvalMessage.title}
          description={approvalMessage.description}
          reason={
            approvalStatus === "rejected"
              ? profile.approval.rejectionReason
              : approvalStatus === "suspended"
                ? profile.approval.suspensionReason
                : undefined
          }
        />
      ) : null}

      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <label
            htmlFor="trainer-headline"
            className="text-foreground text-sm font-medium"
          >
            Professional headline
          </label>

          <input
            id="trainer-headline"
            name="headline"
            type="text"
            maxLength={200}
            value={details.headline}
            onChange={handleFieldChange}
            placeholder="e.g. Leadership and organisational development trainer"
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
          />

          <p className="text-muted-foreground mt-1 text-xs">
            Up to 200 characters.
          </p>
        </div>

        <div>
          <label
            htmlFor="trainer-specialization"
            className="text-foreground text-sm font-medium"
          >
            Specialisation
          </label>

          <input
            id="trainer-specialization"
            name="specialization"
            type="text"
            maxLength={200}
            value={details.specialization}
            onChange={handleFieldChange}
            placeholder="e.g. Project management, leadership, digital skills"
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
          />
        </div>

        <div>
          <label
            htmlFor="trainer-designation"
            className="text-foreground text-sm font-medium"
          >
            Current designation
          </label>

          <input
            id="trainer-designation"
            name="currentDesignation"
            type="text"
            maxLength={150}
            value={details.currentDesignation}
            onChange={handleFieldChange}
            placeholder="e.g. Senior Learning Consultant"
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
          />
        </div>

        <div>
          <label
            htmlFor="trainer-bio"
            className="text-foreground text-sm font-medium"
          >
            Professional biography
          </label>

          <textarea
            id="trainer-bio"
            name="bio"
            rows={5}
            maxLength={3000}
            value={details.bio}
            onChange={handleFieldChange}
            placeholder="Describe your professional background, areas of expertise, and experience supporting learners..."
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 min-h-32 w-full resize-y rounded-xl border px-3 py-3 text-sm leading-6 shadow-sm transition-colors outline-none focus-visible:ring-2"
          />

          <div className="text-muted-foreground mt-1 flex justify-end text-xs tabular-nums">
            {details.bio.length}/3000
          </div>
        </div>

        {feedback ? (
          <p
            role={feedback.type === "error" ? "alert" : "status"}
            className={[
              "rounded-lg border px-4 py-3 text-sm leading-5",
              feedback.type === "success"
                ? "border-primary/30 bg-primary/5 text-foreground"
                : "border-destructive/30 bg-destructive/5 text-destructive"
            ].join(" ")}
          >
            {feedback.message}
          </p>
        ) : null}

        <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground max-w-md text-xs leading-5">
            Your professional details are saved to your trainer profile within
            this organisation.
          </p>

          <Button type="submit" disabled={updateProfessionalDetails.isPending}>
            {updateProfessionalDetails.isPending ? (
              <>
                <LoaderCircle
                  size={16}
                  className="animate-spin"
                  aria-hidden="true"
                />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 size={16} aria-hidden="true" />
                Save professional details
              </>
            )}
          </Button>
        </div>
      </form>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck
            size={18}
            className="text-muted-foreground"
            aria-hidden="true"
          />

          <h3 className="text-foreground text-sm font-semibold">
            Trainer verification
          </h3>
        </div>

        <p className="text-muted-foreground text-sm leading-6">
          Trainer evidence, certifications, competency verification, and
          eligibility decisions must follow the organisation's configured review
          process. The current backend does not expose a trainer
          evidence-submission endpoint through this onboarding flow.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">
            {approvalStatus === "approved"
              ? "Eligibility approved"
              : approvalStatus === "pending"
                ? "Awaiting review"
                : approvalStatus === "rejected"
                  ? "Review not approved"
                  : "Eligibility suspended"}
          </Badge>

          {profile.completion.profileCompletedAt ? (
            <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
              <Clock3 size={13} aria-hidden="true" />
              Profile completed
            </span>
          ) : null}
        </div>
      </Card>
    </section>
  );
}
