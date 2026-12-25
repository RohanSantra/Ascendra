import { ApplicationDocuments } from "@/features/organizations/components/ApplicationDocuments.jsx";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  ShieldCheck
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { useAuthStore } from "@/stores/auth.store.js";

import { useSubmitOrganizationApplication } from "@/features/organizations/hooks/useOrganizationApplications.js";
import { organizationApplicationSchema } from "@/features/organizations/schemas/organization.schema.js";
import { OrganizationLogo } from "@/features/organizations/components/OrganizationLogo.jsx";
import { OrganizationLogoUpload } from "@/features/organizations/components/OrganizationLogoUpload.jsx";

/**
 * Default values for the organisation application form.
 *
 * These fields correspond exactly to organizationApplicationSchema.
 * No applicant identity, role, approval state, or organisation status
 * is submitted by the frontend.
 */
const DEFAULT_VALUES = {
  name: "",
  slug: "",
  description: "",
  contactEmail: "",
  contactPhone: "",
  address: ""
};

/**
 * Converts an organisation name into a URL-friendly slug suggestion.
 *
 * This is only a convenience for the form. The backend validates the
 * submitted slug and remains authoritative.
 *
 * @param {string} value Organisation name.
 * @returns {string}
 */
function createOrganizationSlug(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160);
}

/**
 * Restricts saved organisation drafts to the fields accepted by the
 * organisation application contract.
 *
 * @param {object} values Form values.
 * @returns {object}
 */
function getSafeOrganizationDraft(values = {}) {
  return {
    name: values.name ?? "",
    slug: values.slug ?? "",
    description: values.description ?? "",
    contactEmail: values.contactEmail ?? "",
    contactPhone: values.contactPhone ?? "",
    address: values.address ?? ""
  };
}

/**
 * Renders an accessible organisation application field.
 *
 * @param {object} props Field configuration.
 */
function OrganizationField({
  id,
  label,
  error,
  hint,
  multiline = false,
  registration,
  className = "",
  ...inputProps
}) {
  const fieldClassName = [
    "border-input bg-background text-foreground placeholder:text-muted-foreground",
    "focus-visible:ring-ring mt-2 min-h-12 w-full rounded-xl border px-3 py-2.5 text-sm shadow-sm outline-none transition-colors focus-visible:ring-2",
    error ? "border-destructive/60 bg-destructive/5" : "",
    className
  ]
    .filter(Boolean)
    .join(" ");

  const describedBy =
    [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="min-w-0 space-y-1.5">
      <label
        htmlFor={id}
        className="text-foreground block text-sm font-semibold"
      >
        {label}
      </label>

      {multiline ? (
        <textarea
          id={id}
          rows={4}
          className={`${fieldClassName} resize-y leading-6`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...registration}
          {...inputProps}
        />
      ) : (
        <input
          id={id}
          className={fieldClassName}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...registration}
          {...inputProps}
        />
      )}

      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs leading-5">
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${id}-hint`}
          className="text-muted-foreground text-xs leading-5"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Organisation onboarding application flow.
 *
 * The backend creates the organisation and initial administrator
 * membership atomically. Both are pending until a platform administrator
 * approves the application.
 *
 * This component:
 * - Validates the exact existing backend application schema.
 * - Persists only safe, non-secret form draft fields through its parent.
 * - Requires an authenticated account before submission.
 * - Uses the existing organisation application mutation.
 * - Displays the backend-confirmed submission response.
 *
 * It does not create accounts, assign administrator roles, activate
 * organisations, or infer approval from browser state.
 *
 * @param {object} props Component properties.
 * @param {object} [props.initialValues] Restored safe form values.
 * @param {(draft: object) => void} [props.onDraftChange]
 *   Receives safe form values as the user edits.
 * @param {(result: object) => void} [props.onApplicationSubmitted]
 *   Receives the backend-confirmed application result.
 * @param {string} [props.className] Optional additional classes.
 */
export function OrganizationOnboarding({
  initialValues = {},
  onDraftChange,
  onApplicationSubmitted,
  className = ""
}) {
  const authStatus = useAuthStore((state) => state.status);
  const isAuthenticated = authStatus === "authenticated";

  const submitApplication = useSubmitOrganizationApplication();

  const [submittedResult, setSubmittedResult] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  /**
   * Prevents automatic slug suggestions from overwriting a slug that
   * the applicant has explicitly edited.
   */
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(
    Boolean(initialValues.slug)
  );

  const {
    register,
    handleSubmit,
    control,
    subscribe,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting, isDirty }
  } = useForm({
    resolver: zodResolver(organizationApplicationSchema),
    defaultValues: {
      ...DEFAULT_VALUES,
      ...getSafeOrganizationDraft(initialValues)
    },
    mode: "onBlur"
  });

  const organizationName = useWatch({ control, name: "name" });

  /**
   * Suggests a slug while the applicant is entering the organisation name.
   * Once the applicant edits the slug manually, their value is preserved.
   */
  useEffect(() => {
    if (slugManuallyEdited) {
      return;
    }

    setValue("slug", createOrganizationSlug(organizationName ?? ""), {
      shouldDirty: false,
      shouldValidate: false
    });
  }, [organizationName, setValue, slugManuallyEdited]);

  /**
   * Sends only schema-approved organisation fields to the parent wizard.
   *
   * React Hook Form's subscription avoids triggering a React render for
   * every draft update. The parent is responsible for safe local storage.
   */
  useEffect(() => {
    return subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        onDraftChange?.(getSafeOrganizationDraft(values));
      }
    });
  }, [subscribe, onDraftChange]);

  /**
   * Submits the organisation application using the existing API mutation.
   *
   * The backend derives the applicant identity and creates the initial
   * admin membership. Neither value is accepted from this form.
   */
  async function handleApplicationSubmit(values) {
    if (!isAuthenticated) {
      setSubmitError(
        "Sign in to your Ascendra account before submitting an organisation application."
      );
      return;
    }

    try {
      setSubmitError(null);

      const result = await submitApplication.mutateAsync({
        ...getSafeOrganizationDraft(values),
        logo: values.logo
      });

      setSubmittedResult(result);
      onApplicationSubmitted?.(result);
    } catch (error) {
      setSubmitError(
        error?.message ||
          "The organisation application could not be submitted. Please try again."
      );
    }
  }

  if (submittedResult) {
    const { organization, membership } = submittedResult;

    return (
      <section
        aria-labelledby="organization-submitted-title"
        className={`mx-auto w-full max-w-3xl space-y-6 ${className}`}
      >
        <header className="space-y-3">
          <span className="bg-primary/10 text-primary inline-flex size-12 items-center justify-center rounded-xl">
            <CheckCircle2 size={24} aria-hidden="true" />
          </span>

          <div>
            <p className="text-primary mb-2 text-xs font-semibold tracking-[0.12em] uppercase">
              Organisation application
            </p>

            <h2
              id="organization-submitted-title"
              className="text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Application submitted
            </h2>

            <p className="text-muted-foreground mt-3 text-sm leading-6">
              Your application has been received. It is now awaiting platform
              administrator review.
            </p>
            {organization?.id && (
              <ApplicationDocuments
                organizationId={organization.id}
                status={organization.status ?? "pending"}
              />
            )}
          </div>
        </header>

        <Card className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <OrganizationLogo
                logo={organization.logo}
                name={organization.name}
                sizeClassName="size-10 rounded-lg"
              />

              <div className="min-w-0">
                <p className="text-foreground truncate text-sm font-semibold">
                  {organization.name}
                </p>

                <p className="text-muted-foreground mt-1 text-xs">
                  {organization.slug}
                </p>
              </div>
            </div>

            <Badge tone="warning">Pending review</Badge>
          </div>

          <div className="border-border grid gap-4 border-t pt-4 sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground text-xs">
                Organisation status
              </p>

              <p className="text-foreground mt-1 text-sm font-medium">
                {organization.status}
              </p>
            </div>

            <div>
              <p className="text-muted-foreground text-xs">
                Initial administrator membership
              </p>

              <p className="text-foreground mt-1 text-sm font-medium">
                {membership.status}
              </p>
            </div>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock3
              size={18}
              className="text-muted-foreground"
              aria-hidden="true"
            />

            <h3 className="text-foreground text-sm font-semibold">
              What happens next?
            </h3>
          </div>

          <p className="text-muted-foreground text-sm leading-6">
            A platform administrator must review and approve your organisation
            application. The initial administrator membership is approved as
            part of that backend operation. Your organisation workspace becomes
            available only after approval.
          </p>

          <div className="border-border flex items-start gap-2 border-t pt-3">
            <ShieldCheck
              size={17}
              className="text-muted-foreground mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <p className="text-muted-foreground text-xs leading-5">
              Your application cannot be withdrawn through this onboarding form.
              Leaving the page does not cancel the submitted request.
            </p>
          </div>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/workspace/memberships">
              View my memberships
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="organization-onboarding-title"
      className={`mx-auto w-full max-w-3xl space-y-6 ${className}`}
    >
      <header className="space-y-3">
        <span className="bg-primary/10 text-primary inline-flex size-11 items-center justify-center rounded-lg">
          <Building2 size={21} aria-hidden="true" />
        </span>

        <div>
          <p className="text-primary mb-2 text-xs font-semibold tracking-[0.12em] uppercase">
            Organisation onboarding
          </p>

          <h2
            id="organization-onboarding-title"
            className="text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            Tell us about your organisation
          </h2>

          <p className="text-muted-foreground mt-3 text-sm leading-6">
            Provide the details below to apply for an organisation workspace on
            Ascendra. Your application will be reviewed before the workspace is
            activated.
          </p>
        </div>
      </header>

      {!isAuthenticated ? (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle
              size={20}
              className="text-muted-foreground mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <div>
              <h3 className="text-foreground text-sm font-semibold">
                Sign in before applying
              </h3>

              <p className="text-muted-foreground mt-1 text-sm leading-6">
                An authenticated Ascendra account is required to submit an
                organisation application. Your form draft can remain saved while
                you sign in.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link
                to="/sign-in"
                state={{ from: { pathname: "/get-started" } }}
              >
                Sign in
              </Link>
            </Button>

            <Button asChild variant="outline">
              <Link
                to="/register"
                state={{ from: { pathname: "/get-started" } }}
              >
                Create an account
              </Link>
            </Button>
          </div>
        </Card>
      ) : null}

      <form
        onSubmit={handleSubmit(handleApplicationSubmit)}
        noValidate
        className="space-y-6"
      >
        <Card className="space-y-5">
          <div>
            <h3 className="text-foreground text-base font-semibold">
              Organisation information
            </h3>

            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Provide the basic information used to identify your organisation.
            </p>
          </div>

          <OrganizationField
            id="onboarding-organization-name"
            label="Organisation name"
            placeholder="Example: National Training Institute"
            autoComplete="organization"
            maxLength={150}
            registration={register("name")}
            error={errors.name?.message}
          />

          <OrganizationField
            id="onboarding-organization-slug"
            label="Organisation URL identifier"
            placeholder="national-training-institute"
            maxLength={160}
            registration={register("slug", {
              onChange: () => {
                setSlugManuallyEdited(true);
              }
            })}
            error={errors.slug?.message}
            hint="Use lowercase letters, numbers, and single hyphens. This value must be unique."
          />

          <OrganizationField
            id="onboarding-organization-description"
            label="Organisation description"
            placeholder="Describe your organisation, its mission, and its capacity-building activities."
            maxLength={2000}
            multiline
            registration={register("description")}
            error={errors.description?.message}
            hint="Optional. Maximum 2,000 characters."
          />
        </Card>

        <Card>
          <OrganizationLogoUpload
            error={errors.logo?.message}
            disabled={
              isSubmitting || submitApplication.isPending || isUploadingLogo
            }
            onUploadStateChange={setIsUploadingLogo}
            onLogoChange={(logo) => {
              setValue("logo", logo ?? undefined, {
                shouldDirty: true,
                shouldValidate: true
              });
              clearErrors("logo");
            }}
          />
        </Card>

        <Card className="space-y-5">
          <div>
            <h3 className="text-foreground text-base font-semibold">
              Contact information
            </h3>

            <p className="text-muted-foreground mt-1 text-xs leading-5">
              These details are optional. Provide the contact information
              appropriate for your organisation.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <OrganizationField
              id="onboarding-organization-contact-email"
              label="Contact email"
              type="email"
              autoComplete="email"
              placeholder="contact@example.org"
              maxLength={254}
              registration={register("contactEmail")}
              error={errors.contactEmail?.message}
            />

            <OrganizationField
              id="onboarding-organization-contact-phone"
              label="Contact phone"
              type="tel"
              autoComplete="tel"
              placeholder="Organisation contact number"
              maxLength={20}
              registration={register("contactPhone")}
              error={errors.contactPhone?.message}
            />
          </div>

          <OrganizationField
            id="onboarding-organization-address"
            label="Organisation address"
            placeholder="Street, city, region, and postal code"
            maxLength={1000}
            multiline
            registration={register("address")}
            error={errors.address?.message}
          />
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck
              size={18}
              className="text-muted-foreground"
              aria-hidden="true"
            />

            <h3 className="text-foreground text-sm font-semibold">
              Application review
            </h3>
          </div>

          <p className="text-muted-foreground text-sm leading-6">
            Submitting this form creates a pending organisation application and
            its initial administrator membership. Platform administrator
            approval is required before organisation administration becomes
            available.
          </p>
        </Card>

        {submitError ? (
          <p
            role="alert"
            className="border-destructive/25 bg-destructive/5 text-destructive rounded-xl border px-4 py-3.5 text-sm leading-6"
          >
            {submitError}
          </p>
        ) : null}

        {submitApplication.isError && !submitError ? (
          <p
            role="alert"
            className="border-destructive/25 bg-destructive/5 text-destructive rounded-xl border px-4 py-3.5 text-sm leading-6"
          >
            {submitApplication.error?.message ||
              "The application could not be submitted."}
          </p>
        ) : null}

        <div className="border-border flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs leading-5">
            {isDirty
              ? "Your changes are ready to be saved with your onboarding progress."
              : "Complete the required organisation details to continue."}
          </p>

          <Button
            type="submit"
            disabled={
              !isAuthenticated ||
              isSubmitting ||
              submitApplication.isPending ||
              isUploadingLogo
            }
          >
            {isSubmitting || submitApplication.isPending ? (
              <>
                <LoaderCircle
                  size={16}
                  className="animate-spin"
                  aria-hidden="true"
                />
                Submitting application...
              </>
            ) : (
              <>
                Submit application
                <ArrowRight size={16} aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
