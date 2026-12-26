import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Globe2,
  Info,
  ShieldCheck
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { ApplicationDocuments } from "@/features/organizations/components/ApplicationDocuments.jsx";
import { organizationApplicationDocumentKeys } from "@/features/organizations/api/organizationApplicationDocuments.api.js";
import { OrganizationLogo } from "@/features/organizations/components/OrganizationLogo.jsx";
import { OrganizationLogoUpload } from "@/features/organizations/components/OrganizationLogoUpload.jsx";
import {
  useOrganizationApplication,
  useResubmitOrganizationApplication,
  useSubmitOrganizationApplication
} from "@/features/organizations/hooks/useOrganizationApplications.js";
import {
  organizationApplicationResubmissionSchema,
  organizationApplicationSchema
} from "@/features/organizations/schemas/organization.schema.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";

/**
 * Shared form field for organization application inputs.
 *
 * Supports native inputs and textareas while preserving React Hook Form
 * registration, validation messages and accessible descriptions.
 */
function ApplicationField({
  id,
  label,
  registration,
  error,
  hint,
  multiline = false,
  className,
  ...inputProps
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");

  const controlClassName = [
    "w-full rounded-lg border border-input bg-background px-3.5 py-2.5",
    "text-sm text-foreground outline-none transition-colors",
    "placeholder:text-muted-foreground",
    "focus-visible:ring-2 focus-visible:ring-ring",
    "disabled:cursor-not-allowed disabled:opacity-60",
    error ? "border-destructive" : "",
    className ?? ""
  ]
    .filter(Boolean)
    .join(" ");

  const sharedProps = {
    ...registration,
    ...inputProps,
    id,
    className: controlClassName,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy || undefined
  };

  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="text-foreground block text-sm font-medium">
        {label}
        {inputProps.required ? (
          <span className="text-destructive ml-1" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      {multiline ? (
        <textarea {...sharedProps} rows={4} />
      ) : (
        <input {...sharedProps} />
      )}

      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs leading-5">
          {error}
        </p>
      ) : null}

      {hint ? (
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
 * Displays one stage in the organization application review process.
 */
function ApplicationStep({
  number,
  title,
  description,
  completed = false,
  last = false
}) {
  return (
    <div className="relative flex gap-3">
      {!last ? (
        <span
          className="bg-border absolute top-9 left-4 h-[calc(100%-0.5rem)] w-px"
          aria-hidden="true"
        />
      ) : null}

      <span
        className={[
          "relative z-10 grid size-8 shrink-0 place-items-center rounded-full",
          completed
            ? "bg-primary text-primary-foreground"
            : "border-border bg-background text-muted-foreground border"
        ].join(" ")}
      >
        {completed ? (
          <CheckCircle2 size={16} aria-hidden="true" />
        ) : (
          <span className="text-xs font-semibold">{number}</span>
        )}
      </span>

      <div className="min-w-0 flex-1 pb-6">
        <h3 className="text-foreground text-sm font-medium">{title}</h3>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          {description}
        </p>
      </div>
    </div>
  );
}

/**
 * Displays a compact informational row in the application sidebar.
 */
function InformationRow({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <span className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon size={17} aria-hidden="true" />
      </span>

      <div className="min-w-0">
        <h3 className="text-foreground text-sm font-medium">{title}</h3>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          {description}
        </p>
      </div>
    </div>
  );
}

/**
 * Authenticated organization creation and application experience.
 *
 * The backend creates the organization and its initial administrator
 * membership together. Both remain pending until platform approval.
 */
export function OrganizationApplicationPage({
  onSubmitted,
  onCreated,
  initialValues = {},
  onDraftChange,
  applicationId,
  embedded = false
} = {}) {
  const [params] = useSearchParams();
  const existingApplicationId = applicationId ?? params.get("applicationId");
  const applicationQuery = useOrganizationApplication(existingApplicationId, {
    enabled: Boolean(existingApplicationId)
  });
  const client = useQueryClient();
  const [attachments, setAttachments] = useState([]);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const uploadTasks = useRef(new Map());
  const user = useAuthStore((state) => state.user);
  const submitApplication = useSubmitOrganizationApplication();
  const resubmitApplication = useResubmitOrganizationApplication();

  const [submittedApplication, setSubmittedApplication] = useState(null);
  const [submissionError, setSubmissionError] = useState("");
  const [editingRejectedApplication, setEditingRejectedApplication] =
    useState(false);
  const application = submittedApplication ?? applicationQuery.data;
  const resubmitting =
    editingRejectedApplication &&
    application?.organization.status === "rejected";

  function chooseDocuments(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const valid = files.filter((file) => {
      if (
        !/\.(pdf|docx?|jpe?g|png)$/i.test(file.name) ||
        file.size <= 0 ||
        file.size > 20 * 1024 * 1024
      ) {
        toast.error(
          `${file.name}: choose a PDF, Word document, JPG or PNG up to 20 MB.`
        );
        return false;
      }
      return true;
    });
    setAttachments((current) =>
      [
        ...current,
        ...valid.map((file) => ({
          id: crypto.randomUUID(),
          file,
          status: "queued",
          progress: 0
        }))
      ].slice(0, 10)
    );
  }

  async function uploadAttachment(organizationId, attachment) {
    const update = (values) =>
      setAttachments((current) =>
        current.map((item) =>
          item.id === attachment.id ? { ...item, ...values } : item
        )
      );
    update({ status: "uploading", error: null });
    try {
      let task = uploadTasks.current.get(attachment.id);
      if (!task) {
        const base = `/organizations/applications/${organizationId}/documents/upload`;
        task = createDirectUploadTask({
          file: attachment.file,
          metadata: { title: attachment.file.name.slice(0, 120) },
          initiatePath: `${base}/initiate`,
          confirmPath: `${base}/confirm`
        });
        uploadTasks.current.set(attachment.id, task);
      }
      await task.run({
        onProgress: (value) =>
          update({
            progress: Math.round(
              typeof value === "number"
                ? value
                : (value.percent ?? value.percentage ?? 0)
            )
          })
      });
      await client.invalidateQueries({
        queryKey: organizationApplicationDocumentKeys.list(organizationId)
      });
      uploadTasks.current.delete(attachment.id);
      setAttachments((current) =>
        current.filter((item) => item.id !== attachment.id)
      );
      return true;
    } catch (error) {
      update({
        status: "failed",
        error: error.message || "Upload failed. Try again."
      });
      return false;
    }
  }

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    clearErrors,
    subscribe,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(
      resubmitting
        ? organizationApplicationResubmissionSchema
        : organizationApplicationSchema
    ),
    defaultValues: {
      name: initialValues.name ?? "",
      slug: initialValues.slug ?? "",
      description: initialValues.description ?? "",
      contactEmail: initialValues.contactEmail ?? "",
      contactPhone: initialValues.contactPhone ?? "",
      address: initialValues.address ?? ""
    }
  });

  useEffect(() => {
    if (!application || !existingApplicationId) return;
    reset({
      name: application.organization.name,
      slug: application.organization.slug,
      description: application.organization.description ?? "",
      contactEmail: application.organization.contactEmail ?? "",
      contactPhone: application.organization.contactPhone ?? "",
      address: application.organization.address ?? ""
    });
  }, [application, existingApplicationId, reset]);

  useEffect(() => {
    if (!onDraftChange) return;
    return subscribe({
      formState: { values: true },
      callback: ({ values }) =>
        onDraftChange({
          name: values.name,
          slug: values.slug,
          description: values.description,
          contactEmail: values.contactEmail,
          contactPhone: values.contactPhone,
          address: values.address
        })
    });
  }, [subscribe, onDraftChange]);

  /**
   * Submits organization details.
   *
   * Applicant identity and initial administrator membership are assigned
   * by the authenticated backend, not trusted from client-provided values.
   */
  async function onSubmit(values) {
    setSubmissionError("");

    try {
      const result = resubmitting
        ? await resubmitApplication.mutateAsync({
            organizationId: application.organization.id,
            application: values
          })
        : await submitApplication.mutateAsync(values);

      setSubmittedApplication(result);
      setEditingRejectedApplication(false);
      onCreated?.(result);
      toast.success(
        resubmitting
          ? "Organization application resubmitted."
          : "Organization application submitted."
      );
      // Files cannot be linked until an application exists. Two workers use
      // the existing signed direct-upload flow without delaying creation.
      const queue = [...attachments];
      const results = [];
      let next = 0;
      await Promise.all(
        Array.from({ length: Math.min(2, queue.length) }, async () => {
          while (next < queue.length) {
            const attachment = queue[next++];
            results.push(
              await uploadAttachment(result.organization.id, attachment)
            );
          }
        })
      );
      if (results.every(Boolean)) onSubmitted?.(result);
    } catch (error) {
      const message =
        error?.message ||
        "Unable to submit your organization application. Please try again.";

      setSubmissionError(message);
      toast.error(message);
    }
  }

  const isSubmittingApplication =
    isSubmitting ||
    submitApplication.isPending ||
    resubmitApplication.isPending ||
    isUploadingLogo;

  if (existingApplicationId && !application && !applicationQuery.isError)
    return (
      <section className="space-y-4">
        <PageHeader title="Organization application" />
        <Card>
          {applicationQuery.isPending ? (
            <SectionSkeleton
              label="Loading your application"
              variant="organizationApplicationDetails"
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              This organization application is not available to your account.
            </p>
          )}
        </Card>
      </section>
    );

  if (existingApplicationId && applicationQuery.isError && !application) {
    return (
      <section className="space-y-4">
        <PageHeader title="Organization application" />
        <Card>
          <p role="alert" className="text-destructive text-sm">
            {applicationQuery.error?.message ||
              "Unable to load your application. Try again from My journey."}
          </p>
        </Card>
      </section>
    );
  }

  if (application && !editingRejectedApplication) {
    const { organization, membership } = application;
    const isRejected = organization.status === "rejected";
    const isPending = organization.status === "pending";
    const isApproved = organization.status === "active";

    return (
      <section
        className={
          embedded ? "min-w-0 space-y-5" : "mx-auto w-full max-w-5xl space-y-6"
        }
      >
        <Link
          to="/workspace"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-9 items-center gap-2 rounded-md text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Return to workspace
        </Link>

        <Card className="overflow-hidden p-0">
          <div className="border-border bg-muted/20 border-b px-5 py-9 text-center sm:px-10 sm:py-12">
            <span className="bg-primary/10 text-primary mx-auto grid size-14 place-items-center rounded-2xl">
              <CheckCircle2 size={30} aria-hidden="true" />
            </span>

            <p className="text-primary mt-5 text-xs font-semibold tracking-wider uppercase">
              {isRejected
                ? "Application decision"
                : isApproved
                  ? "Application approved"
                  : "Application received"}
            </p>

            <h1 className="text-foreground mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {isRejected
                ? "Your organization application needs changes"
                : isApproved
                  ? "Your organization is approved"
                  : "Your organization is in review"}
            </h1>

            <p className="text-muted-foreground mx-auto mt-3 max-w-xl text-sm leading-6">
              {isRejected
                ? "A platform administrator reviewed this application. Read the decision history, make the requested corrections, and resubmit it for review."
                : isApproved
                  ? "A platform administrator approved your application. Your organization workspace is active."
                  : "Your application has been successfully submitted. A platform administrator must review and approve it before your organization workspace becomes active."}
            </p>

            <span className="border-warning-border bg-warning-surface text-warning mt-5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium">
              <Clock3 size={13} aria-hidden="true" />
              {isRejected
                ? "Changes requested"
                : isApproved
                  ? "Approved"
                  : "Pending review"}
            </span>
          </div>

          <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_0.85fr]">
            <section className="min-w-0 space-y-6">
              <div>
                <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Application details
                </p>

                <div className="mt-4 flex items-start gap-3">
                  <OrganizationLogo
                    logo={organization.logo}
                    name={organization.name}
                    sizeClassName="size-11 rounded-lg"
                  />

                  <div className="min-w-0">
                    <h2 className="text-foreground text-lg font-semibold break-words">
                      {organization.name}
                    </h2>
                    <p className="text-muted-foreground mt-1 font-mono text-xs break-all">
                      {organization.slug}
                    </p>
                  </div>
                </div>
              </div>

              {organization.status === "pending" ||
              organization.status === "rejected" ||
              organization.status === "active" ? (
                <div className="border-border rounded-lg border p-4">
                  <h3 className="text-foreground text-sm font-semibold">
                    Supporting documents
                  </h3>
                  <p className="text-muted-foreground mt-1 text-xs leading-5">
                    {isPending
                      ? "Add optional supporting evidence while your application is under review."
                      : "Submitted documents are read-only after the application is sent."}
                  </p>
                  <div className="mt-4">
                    {attachments.length > 0 && (
                      <ul
                        className="mb-4 space-y-3"
                        aria-label="Selected document uploads"
                      >
                        {attachments.map((attachment) => (
                          <li
                            key={attachment.id}
                            className="min-w-0 rounded-lg border p-3"
                          >
                            <p className="text-sm font-medium break-all">
                              {attachment.file.name}
                            </p>
                            <p
                              role="status"
                              className="text-muted-foreground mt-1 text-xs"
                            >
                              {attachment.status === "done"
                                ? "Uploaded"
                                : attachment.status === "failed"
                                  ? attachment.error
                                  : attachment.status === "uploading"
                                    ? `Uploading ${attachment.progress}%`
                                    : "Waiting to upload"}
                            </p>
                            {attachment.status === "failed" && (
                              <button
                                type="button"
                                className="text-primary mt-2 text-sm underline"
                                onClick={() =>
                                  uploadAttachment(organization.id, attachment)
                                }
                              >
                                Retry upload
                              </button>
                            )}
                            {attachment.status === "queued" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isSubmittingApplication}
                                aria-label={`Remove ${attachment.file.name}`}
                                onClick={() => {
                                  uploadTasks.current.delete(attachment.id);
                                  setAttachments((current) =>
                                    current.filter(
                                      (item) => item.id !== attachment.id
                                    )
                                  );
                                }}
                              >
                                Remove selected file
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    <ApplicationDocuments
                      organizationId={organization.id}
                      status={organization.status}
                    />
                  </div>
                </div>
              ) : null}

              {organization.reviewHistory?.length ? (
                <section className="border-border rounded-lg border p-4">
                  <h3 className="text-foreground text-sm font-semibold">
                    Application review history
                  </h3>
                  <ol className="mt-3 space-y-3">
                    {organization.reviewHistory.map((entry) => (
                      <li
                        key={entry.id}
                        className="border-border border-l-2 pl-3"
                      >
                        <p className="text-foreground text-sm font-medium capitalize">
                          {entry.action}
                        </p>
                        <p className="text-muted-foreground mt-1 text-xs">
                          {entry.actor?.name || "Organization applicant"} ·{" "}
                          {new Intl.DateTimeFormat(undefined, {
                            dateStyle: "medium",
                            timeStyle: "short"
                          }).format(new Date(entry.occurredAt))}
                        </p>
                        {entry.reason ? (
                          <p className="text-muted-foreground mt-1 text-sm leading-5">
                            {entry.reason}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}

              <div className="divide-border border-border divide-y border-y">
                <div className="flex items-start gap-3 py-4">
                  <Building2
                    size={17}
                    className="text-muted-foreground mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-foreground text-sm font-medium">
                      Organization status
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-5">
                      {isPending
                        ? "Waiting for platform administrator approval."
                        : isRejected
                          ? "Changes are required before the application can be approved."
                          : isApproved
                            ? "The organization is active."
                            : `The organization is ${organization.status}.`}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 py-4">
                  <ShieldCheck
                    size={17}
                    className="text-muted-foreground mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-foreground text-sm font-medium">
                      Initial administrator membership
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-5">
                      {membership.status === "pending"
                        ? "Your administrator membership is pending approval."
                        : membership.status === "rejected"
                          ? "Your administrator membership was rejected with the application."
                          : "Your administrator membership is active."}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <aside className="border-border bg-muted/20 h-fit rounded-xl border p-5">
              <h2 className="text-foreground text-sm font-semibold">
                What happens next?
              </h2>

              <div className="mt-5">
                <ApplicationStep
                  number="1"
                  title="Application submitted"
                  description="Your organization details have been received."
                  completed
                />
                <ApplicationStep
                  number="2"
                  title={isRejected ? "Changes requested" : "Platform review"}
                  description={
                    isRejected
                      ? "Correct your organization details and resubmit for review."
                      : "A platform administrator reviews your application."
                  }
                  completed={isRejected || isApproved}
                />
                <ApplicationStep
                  number="3"
                  title="Workspace access"
                  description="If approved, your organization and administrator membership become active."
                  last
                  completed={isApproved}
                />
              </div>
            </aside>
          </div>

          {isRejected ? (
            <div className="border-border bg-muted/20 flex flex-col gap-3 border-t p-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <p className="text-muted-foreground text-sm">
                Your submitted logo stays unchanged. You can correct the
                organization details and resubmit.
              </p>
              <button
                type="button"
                onClick={() => setEditingRejectedApplication(true)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg px-4 text-sm font-medium"
              >
                Correct and resubmit
              </button>
            </div>
          ) : null}

          <div className="border-border flex flex-col gap-3 border-t p-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <Link
              to="/workspace/journey"
              className="text-primary inline-flex min-h-10 items-center justify-center gap-2 text-sm font-medium hover:underline"
            >
              View my memberships
              <ArrowRight size={16} aria-hidden="true" />
            </Link>

            <Link
              to="/workspace"
              className="border-border text-foreground hover:bg-accent inline-flex min-h-10 items-center justify-center rounded-lg border px-4 text-sm font-medium transition-colors"
            >
              Back to workspace
            </Link>
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section className="page-tone-lavender mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <Link
        to="/workspace"
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-9 items-center gap-2 rounded-md text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to workspace
      </Link>

      <PageHeader
        eyebrow="Organization onboarding"
        title={
          resubmitting
            ? "Correct your organization application"
            : "Create your organization workspace"
        }
        description={
          resubmitting
            ? "Update the requested organization details and resubmit. The verified logo from your original application cannot be replaced."
            : "Bring your team, trainers and learners together in a dedicated capacity-building environment. Submit your organization details for platform review."
        }
        actions={
          user?.platformRole === "platform_admin" ? (
            <Link
              to="/workspace/organization-applications"
              className="border-border bg-card text-foreground hover:bg-accent inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors sm:w-auto"
            >
              <ClipboardCheck size={16} aria-hidden="true" />
              Review applications
            </Link>
          ) : null
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="min-w-0 p-5 sm:p-7">
          <div className="border-border flex items-center gap-3 border-b pb-5">
            <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
              <Building2 size={20} aria-hidden="true" />
            </span>

            <div className="min-w-0">
              <h2 className="text-foreground text-base font-semibold">
                Organization details
              </h2>
              <p className="text-muted-foreground mt-0.5 text-xs">
                {resubmitting
                  ? "Update the details requested by the platform reviewer."
                  : "Tell us about the organization you represent."}
              </p>
            </div>
          </div>

          <form
            onSubmit={(event) => handleSubmit(onSubmit)(event)}
            noValidate
            className="mt-7 space-y-8"
          >
            <section className="space-y-5">
              <div>
                <h3 className="text-foreground text-sm font-semibold">
                  Basic information
                </h3>
                <p className="text-muted-foreground mt-1 text-xs">
                  These details identify your organization on Ascendra.
                </p>
              </div>

              <ApplicationField
                id="organization-name"
                label="Organization name"
                registration={register("name")}
                error={errors.name?.message}
                placeholder="e.g. National Training Institute"
                autoComplete="organization"
                maxLength={150}
                required
              />

              <ApplicationField
                id="organization-slug"
                label="Workspace address"
                registration={register("slug")}
                error={errors.slug?.message}
                placeholder="national-training-institute"
                hint="Use lowercase letters, numbers and single hyphens. This becomes your organization's unique identifier."
                maxLength={160}
                autoCapitalize="none"
                spellCheck={false}
                required
              />

              <ApplicationField
                id="organization-description"
                label="About your organization"
                registration={register("description")}
                error={errors.description?.message}
                placeholder="Describe your organization, its purpose and its capacity-building activities."
                hint="Optional. Maximum 2,000 characters."
                multiline
                maxLength={2000}
              />
            </section>

            <section className="border-border space-y-3 border-t pt-7">
              {resubmitting ? (
                <div className="space-y-2">
                  <p className="text-foreground text-sm font-medium">
                    Submitted organization logo
                  </p>
                  <div className="border-border flex items-center gap-3 rounded-xl border p-3">
                    <OrganizationLogo
                      logo={application.organization.logo}
                      name={application.organization.name}
                      sizeClassName="size-14 rounded-lg"
                    />
                    <p className="text-muted-foreground text-xs leading-5">
                      The logo is locked after initial submission and will
                      remain unchanged during resubmission.
                    </p>
                  </div>
                  <ApplicationDocuments
                    organizationId={application.organization.id}
                    status={application.organization.status}
                  />
                </div>
              ) : (
                <OrganizationLogoUpload
                  error={errors.logo?.message}
                  disabled={isSubmittingApplication}
                  onUploadStateChange={setIsUploadingLogo}
                  onLogoChange={(logo) => {
                    setValue("logo", logo ?? undefined, {
                      shouldDirty: true,
                      shouldValidate: true
                    });
                    clearErrors("logo");
                  }}
                />
              )}
            </section>

            <section className="border-border space-y-5 border-t pt-7">
              <div>
                <h3 className="text-foreground text-sm font-semibold">
                  Contact information
                </h3>
                <p className="text-muted-foreground mt-1 text-xs">
                  Optional details that can help identify and contact your
                  organization.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <ApplicationField
                  id="organization-contact-email"
                  label="Organization email"
                  registration={register("contactEmail")}
                  error={errors.contactEmail?.message}
                  placeholder="contact@example.org"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                />

                <ApplicationField
                  id="organization-contact-phone"
                  label="Contact phone"
                  registration={register("contactPhone")}
                  error={errors.contactPhone?.message}
                  placeholder="Organization phone number"
                  type="tel"
                  autoComplete="tel"
                  maxLength={20}
                />
              </div>

              <ApplicationField
                id="organization-address"
                label="Organization address"
                registration={register("address")}
                error={errors.address?.message}
                placeholder="Street, city, state and country"
                hint="Optional. Maximum 1,000 characters."
                multiline
                maxLength={1000}
                autoComplete="street-address"
              />
            </section>

            <div className="border-border bg-muted/30 flex items-start gap-3 rounded-lg border p-4">
              <Info
                size={17}
                className="text-muted-foreground mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <p className="text-muted-foreground text-xs leading-5">
                {resubmitting
                  ? "Resubmitting returns this application and its administrator membership to platform review. Your submitted logo and existing supporting documents remain unchanged."
                  : "By submitting, you request the creation of an organization workspace. Your account will receive an initial administrator membership, but both the organization and membership remain pending until platform approval."}
              </p>
            </div>

            <section
              className="space-y-3 rounded-xl border p-4"
              aria-label="Organization supporting documents"
            >
              <h3 className="font-semibold">Supporting documents (optional)</h3>
              <p className="text-muted-foreground text-sm leading-6">
                {resubmitting
                  ? "Choose additional registration records, accreditation or authorization letters. Existing documents remain attached and files upload securely after resubmission."
                  : "Choose registration records, accreditation or an authorization letter. Files upload securely after your application is created. You can also attach them later from My journey."}
              </p>
              <label className="block space-y-2 text-sm">
                <span className="font-medium">
                  Select organization documents
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  multiple
                  disabled={isSubmittingApplication}
                  onChange={chooseDocuments}
                  className="border-input bg-background focus-visible:ring-ring block min-h-11 w-full min-w-0 rounded-xl border p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                />
              </label>
              <p className="text-muted-foreground text-xs">
                Up to 10 files, 20 MB each. PDF, Word, JPG or PNG.
              </p>
              <ul className="space-y-2">
                {attachments.map((attachment) => (
                  <li
                    key={attachment.id}
                    className="bg-muted/30 flex min-w-0 items-start justify-between gap-3 rounded-lg p-3"
                  >
                    <span className="min-w-0 text-sm break-all">
                      {attachment.file.name}
                    </span>
                    <button
                      type="button"
                      disabled={isSubmittingApplication}
                      aria-label={`Remove ${attachment.file.name}`}
                      onClick={() =>
                        setAttachments((current) =>
                          current.filter((item) => item.id !== attachment.id)
                        )
                      }
                      className="text-destructive shrink-0 text-sm underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {submissionError ? (
              <div
                role="alert"
                className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm leading-5"
              >
                {submissionError}
              </div>
            ) : null}

            <div className="border-border flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-end">
              <Link
                to="/workspace"
                className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-medium transition-colors sm:w-auto"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={isSubmittingApplication}
                className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 sm:w-auto"
              >
                {isSubmittingApplication ? (
                  <>
                    <span
                      className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    {resubmitting
                      ? "Resubmitting application..."
                      : "Submitting application..."}
                  </>
                ) : (
                  <>
                    {resubmitting
                      ? "Resubmit organization application"
                      : "Submit organization application"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        </Card>

        <aside className="space-y-5">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <h2 className="text-foreground text-sm font-semibold">
                Application review
              </h2>
            </div>

            <p className="text-muted-foreground mt-3 text-sm leading-6">
              Every organization application is reviewed before its workspace
              becomes active. This helps maintain a trusted platform for
              organizations, trainers and learners.
            </p>

            <div className="border-border mt-5 border-t pt-5">
              <ApplicationStep
                number="1"
                title="Submit details"
                description="Provide your organization's information."
                completed
              />
              <ApplicationStep
                number="2"
                title="Platform approval"
                description="Your application is reviewed by a platform administrator."
              />
              <ApplicationStep
                number="3"
                title="Access workspace"
                description="Your organization becomes active after approval."
                last
              />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-foreground text-sm font-semibold">
              Your organization workspace
            </h2>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Once approved, your organization can use Ascendra's training
              management capabilities.
            </p>

            <div className="mt-5 space-y-5">
              <InformationRow
                icon={Building2}
                title="Dedicated workspace"
                description="An organization-specific environment for your activities."
              />
              <InformationRow
                icon={Globe2}
                title="Organization discovery"
                description="An active organization can be discovered by platform users."
              />
              <InformationRow
                icon={BadgeCheck}
                title="Administrator membership"
                description="Your initial administrator membership is created with the application."
              />
            </div>
          </Card>

          <Card className="bg-muted/30 p-5">
            <div className="flex items-center gap-2">
              <Info
                size={16}
                className="text-muted-foreground"
                aria-hidden="true"
              />
              <h2 className="text-foreground text-sm font-semibold">
                Before submitting
              </h2>
            </div>
            <p className="text-muted-foreground mt-2 text-xs leading-5">
              Make sure the organization name and workspace address are
              accurate. The workspace address must be unique.
            </p>
          </Card>
        </aside>
      </div>
    </section>
  );
}
