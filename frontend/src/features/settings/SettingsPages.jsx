import { useMemo, useState } from "react";
import {
  Bell,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileText,
  Globe,
  LockKeyhole,
  Mail,
  MessageSquare,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  UserRound
} from "@/components/ui/icons.jsx";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { apiClient } from "@/lib/api/apiClient.js";
import { demoQueryKeys } from "@/features/demo/api/demo.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";

import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";

const field =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50";

const textareaField = `${field} min-h-32 resize-y leading-6`;

const ISSUE_CATEGORIES = [
  {
    title: "Platform and technical",
    description: "Technical problems and platform functionality.",
    values: [
      "technical",
      "authentication",
      "upload_download",
      "video",
      "course",
      "assessment",
      "enrollment"
    ]
  },
  {
    title: "Access and administration",
    description: "Organization access and permission-related issues.",
    values: ["organization_access", "permissions"]
  },
  {
    title: "Safety and compliance",
    description: "Protected categories that remain available.",
    values: ["security", "privacy", "data_exposure", "misconduct"]
  },
  {
    title: "Feedback",
    description: "General complaints, suggestions, and other requests.",
    values: ["complaint", "suggestion", "other"]
  }
];

const REQUIRED_ISSUE_CATEGORIES = [
  "security",
  "privacy",
  "data_exposure",
  "misconduct"
];

const PREFERENCE_GROUPS = [
  {
    title: "Platform notifications",
    description: "How notifications are delivered to your account.",
    icon: Bell,
    items: [
      {
        key: "inApp",
        label: "In-app notifications",
        description: "Receive updates in the Ascendra notification center."
      },
      {
        key: "email",
        label: "Email notifications",
        description: "Receive supported updates in your registered email inbox."
      }
    ]
  },
  {
    title: "Learning and support",
    description: "Updates related to your learning and requests.",
    icon: MessageSquare,
    items: [
      {
        key: "learning",
        label: "Learning and assessment reminders",
        description: "Receive learning activity and assessment reminders."
      },
      {
        key: "support",
        label: "Support case updates",
        description: "Receive updates when your support cases change."
      }
    ]
  },
  {
    title: "Organization updates",
    description: "Keep up with relevant platform announcements.",
    icon: Building2,
    items: [
      {
        key: "announcements",
        label: "Announcements",
        description:
          "Receive announcements relevant to your account and organization."
      }
    ]
  }
];

/**
 * Compare form values without depending on object reference identity.
 *
 * The settings payloads contain only serializable primitive values
 * and arrays, so JSON comparison is sufficient for dirty tracking.
 *
 * @param {object} current
 * @param {object} initial
 * @returns {boolean}
 */
function hasFormChanges(current, initial) {
  return JSON.stringify(current) !== JSON.stringify(initial);
}

/**
 * Format issue category identifiers for display.
 *
 * @param {string} value
 * @returns {string}
 */
function formatCategory(value) {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Shared section heading for settings groups.
 *
 * @param {object} props
 * @param {React.ElementType} props.icon
 * @param {string} props.title
 * @param {string} props.description
 */
function SettingsSectionHeading({ icon: Icon, title, description }) {
  return (
    <div className="section-heading flex items-start gap-3">
      <div className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon size={17} aria-hidden="true" />
      </div>

      <div className="min-w-0">
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>

        <p className="text-muted-foreground mt-1 text-xs leading-5">
          {description}
        </p>
      </div>
    </div>
  );
}

/**
 * Reusable settings field with a visible label and optional hint.
 *
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label
 * @param {string} props.value
 * @param {(value: string) => void} props.onChange
 * @param {boolean} props.disabled
 * @param {string} [props.type]
 * @param {string} [props.placeholder]
 * @param {string} [props.hint]
 * @param {number} [props.maxLength]
 * @param {boolean} [props.multiline]
 */
function SettingsField({
  id,
  label,
  value,
  onChange,
  disabled,
  type = "text",
  placeholder,
  hint,
  maxLength = 254,
  multiline = false
}) {
  const Component = multiline ? "textarea" : "input";

  return (
    <label htmlFor={id} className="block min-w-0 space-y-1.5">
      <span className="text-foreground text-sm font-medium">{label}</span>

      <Component
        id={id}
        type={multiline ? undefined : type}
        value={value ?? ""}
        disabled={disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={multiline ? textareaField : field}
      />

      {hint ? (
        <span className="text-muted-foreground block text-xs leading-5">
          {hint}
        </span>
      ) : null}

      {multiline ? (
        <span className="text-muted-foreground block text-right text-xs tabular-nums">
          {(value ?? "").length}/{maxLength}
        </span>
      ) : null}
    </label>
  );
}

/**
 * Display a provider configuration status.
 *
 * These indicators report server configuration only. They do not
 * claim that a provider has successfully delivered a message or file.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {boolean} props.configured
 */
function ConfigurationStatus({ label, configured }) {
  return (
    <div className="border-border bg-background flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className={`grid size-8 shrink-0 place-items-center rounded-md ${
            configured
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {configured ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <CircleAlert size={16} aria-hidden="true" />
          )}
        </div>

        <span className="text-foreground text-sm font-medium">{label}</span>
      </div>

      <Badge tone={configured ? "success" : "warning"}>
        {configured ? "Configured" : "Not configured"}
      </Badge>
    </div>
  );
}

/**
 * Reusable setting toggle with supporting description.
 *
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label
 * @param {string} props.description
 * @param {boolean} props.checked
 * @param {(checked: boolean) => void} props.onChange
 * @param {boolean} [props.disabled]
 */
function SettingToggle({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false
}) {
  return (
    <label
      htmlFor={id}
      className={`border-border flex cursor-pointer items-start justify-between gap-4 rounded-xl border p-4 transition-colors ${
        disabled ? "cursor-not-allowed opacity-70" : "hover:bg-muted/30"
      }`}
    >
      <div className="min-w-0">
        <span className="text-foreground block text-sm font-medium">
          {label}
        </span>

        <span className="text-muted-foreground mt-1 block text-xs leading-5">
          {description}
        </span>
      </div>

      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="border-input accent-primary focus-visible:ring-ring mt-0.5 size-5 shrink-0 cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed"
      />
    </label>
  );
}

/**
 * Page-level settings save action.
 *
 * @param {object} props
 * @param {boolean} props.editable
 * @param {boolean} props.dirty
 * @param {boolean} props.pending
 * @param {() => void} props.onSubmit
 * @param {string} [props.label]
 */
function SettingsSaveBar({
  editable,
  dirty,
  pending,
  onSubmit,
  label = "Review settings change"
}) {
  return (
    <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-muted-foreground flex items-start gap-2 text-xs leading-5">
        <ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" />

        <p>
          Changes are applied to the selected settings scope and recorded
          according to platform audit policy.
        </p>
      </div>

      <Button
        type="button"
        onClick={onSubmit}
        disabled={!editable || !dirty || pending}
        loading={pending}
        className="w-full sm:w-auto"
      >
        <Save size={15} aria-hidden="true" />
        {label}
      </Button>
    </div>
  );
}

/**
 * Platform or organization settings page.
 *
 * API:
 * - GET /settings/platform
 * - GET /settings/organization
 * - PUT /settings/platform
 * - PUT /settings/organization
 *
 * Security:
 * - Platform settings are editable only with manage_settings permission.
 * - Organization settings use the current organization membership scope.
 * - Revision is sent with updates to preserve optimistic concurrency.
 * - Provider credentials remain server-side.
 */
export function SettingsPage({ platform = false }) {
  const { organizationId } = useCurrentOrganizationMembership();
  const user = useAuthStore((state) => state.user);

  const scope = platform ? "platform" : "organization";

  const canManagePlatformSettings =
    user?.platformPermissions?.includes("manage_settings") ?? false;

  const query = useQuery({
    queryKey: ["settings", scope, platform ? null : organizationId, user?.id],
    queryFn: async () =>
      (
        await apiClient.get(`/settings/${scope}`, {
          organizationId: platform ? null : organizationId
        })
      ).data.data,
    enabled: platform || Boolean(organizationId)
  });

  const editable = !platform || canManagePlatformSettings;

  return (
    <div className="w-full min-w-0 space-y-6 pb-10">
      <PageHeader
        eyebrow={
          platform ? "Platform administration" : "Organization administration"
        }
        title={platform ? "Platform settings" : "Organization settings"}
        description={
          platform
            ? "Manage platform-wide support reporting and organization application policy."
            : "Maintain your organization's profile, contact information, and regional settings."
        }
      />

      <QueryState
        query={query}
        label="Loading organization settings"
        variant="organizationSettingsForm"
      >
        <SettingsForm
          key={`${scope}:${organizationId}:${query.data?.revision}`}
          initial={query.data}
          platform={platform}
          organizationId={organizationId}
          editable={editable}
        />
      </QueryState>
    </div>
  );
}

/**
 * Platform and organization settings editor.
 *
 * Form state is initialized from the server response. The original
 * revision is retained and sent unchanged during the update request.
 *
 * @param {object} props
 * @param {object} props.initial
 * @param {boolean} props.platform
 * @param {string | undefined} props.organizationId
 * @param {boolean} props.editable
 */
function SettingsForm({ initial, platform, organizationId, editable }) {
  const [data, setData] = useState(() =>
    platform
      ? {
          supportEmail: initial.supportEmail ?? "",
          issueCategories: initial.issueCategories ?? [],
          allowOrganizationApplications: Boolean(
            initial.allowOrganizationApplications
          ),
          demoAccess: {
            enabled: Boolean(initial.demoAccess?.enabled),
            roles: {
              platform_admin: Boolean(
                initial.demoAccess?.roles?.platform_admin
              ),
              organization_admin: Boolean(
                initial.demoAccess?.roles?.organization_admin
              ),
              trainer: Boolean(initial.demoAccess?.roles?.trainer),
              trainee: Boolean(initial.demoAccess?.roles?.trainee)
            },
            entryPoints: {
              landing: Boolean(initial.demoAccess?.entryPoints?.landing),
              login: Boolean(initial.demoAccess?.entryPoints?.login),
              registration: Boolean(
                initial.demoAccess?.entryPoints?.registration
              ),
              workspace: Boolean(initial.demoAccess?.entryPoints?.workspace)
            }
          }
        }
      : {
          name: initial.name ?? "",
          description: initial.description ?? "",
          contactEmail: initial.contactEmail ?? "",
          contactPhone: initial.contactPhone ?? "",
          timezone: initial.timezone ?? ""
        }
  );

  const [confirm, setConfirm] = useState(false);
  const client = useQueryClient();

  const originalData = useMemo(
    () =>
      platform
        ? {
            supportEmail: initial.supportEmail ?? "",
            issueCategories: initial.issueCategories ?? [],
            allowOrganizationApplications: Boolean(
              initial.allowOrganizationApplications
            ),
            demoAccess: {
              enabled: Boolean(initial.demoAccess?.enabled),
              roles: {
                platform_admin: Boolean(
                  initial.demoAccess?.roles?.platform_admin
                ),
                organization_admin: Boolean(
                  initial.demoAccess?.roles?.organization_admin
                ),
                trainer: Boolean(initial.demoAccess?.roles?.trainer),
                trainee: Boolean(initial.demoAccess?.roles?.trainee)
              },
              entryPoints: {
                landing: Boolean(initial.demoAccess?.entryPoints?.landing),
                login: Boolean(initial.demoAccess?.entryPoints?.login),
                registration: Boolean(
                  initial.demoAccess?.entryPoints?.registration
                ),
                workspace: Boolean(initial.demoAccess?.entryPoints?.workspace)
              }
            }
          }
        : {
            name: initial.name ?? "",
            description: initial.description ?? "",
            contactEmail: initial.contactEmail ?? "",
            contactPhone: initial.contactPhone ?? "",
            timezone: initial.timezone ?? ""
          },
    [initial, platform]
  );

  const dirty = hasFormChanges(data, originalData);

  const mutation = useMutation({
    mutationFn: () =>
      apiClient.put(
        `/settings/${platform ? "platform" : "organization"}`,
        {
          ...data,
          expectedRevision: initial.revision
        },
        {
          organizationId: platform ? null : organizationId
        }
      ),

    onSuccess: async () => {
      setConfirm(false);

      await Promise.all([
        client.invalidateQueries({
          queryKey: ["settings"]
        }),
        client.invalidateQueries({
          queryKey: ["memberships"]
        }),
        ...(platform
          ? [
              client.invalidateQueries({
                queryKey: demoQueryKeys.all
              })
            ]
          : [])
      ]);

      toast.success("Settings saved successfully.");
    },

    onError: (error) => {
      toast.error(
        error?.response?.data?.message ??
          error.message ??
          "Unable to save settings."
      );
    }
  });

  /**
   * Update a single field without discarding other form values.
   *
   * @param {string} name
   * @param {unknown} value
   */
  function updateField(name, value) {
    setData((current) => ({
      ...current,
      [name]: value
    }));
  }

  function updateDemoAccess(section, key, checked) {
    setData((current) => ({
      ...current,
      demoAccess: {
        ...current.demoAccess,
        [section]:
          key === "enabled"
            ? checked
            : { ...current.demoAccess[section], [key]: checked }
      }
    }));
  }

  /**
   * Add or remove an issue category.
   *
   * Protected categories are not editable through this form.
   *
   * @param {string} category
   * @param {boolean} checked
   */
  function updateIssueCategory(category, checked) {
    if (REQUIRED_ISSUE_CATEGORIES.includes(category)) {
      return;
    }

    setData((current) => ({
      ...current,
      issueCategories: checked
        ? [...current.issueCategories, category]
        : current.issueCategories.filter((value) => value !== category)
    }));
  }

  /**
   * Open confirmation only when the form is editable and changed.
   */
  function handleReviewChanges() {
    if (!editable || !dirty || mutation.isPending) {
      return;
    }

    setConfirm(true);
  }

  const categoryCount = (data.issueCategories ?? []).length;

  return (
    <div className="space-y-5">
      {/* Permission notice */}
      {!editable ? (
        <div className="border-border bg-muted/30 flex items-start gap-3 rounded-lg border p-4">
          <LockKeyhole
            size={18}
            className="text-muted-foreground mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <div>
            <h2 className="text-foreground text-sm font-semibold">
              Read-only access
            </h2>

            <p className="text-muted-foreground mt-1 text-sm leading-5">
              Your platform account can view these settings, but editing
              requires the explicit manage_settings permission.
            </p>
          </div>
        </div>
      ) : null}

      {platform ? (
        <>
          {/* Provider configuration */}
          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Settings2}
              title="Service configuration"
              description="Review the configuration status of services used by the platform."
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <ConfigurationStatus
                label="Email service"
                configured={Boolean(initial.emailConfigured)}
              />

              <ConfigurationStatus
                label="Media service"
                configured={Boolean(initial.mediaConfigured)}
              />
            </div>

            <div className="bg-muted/30 flex items-start gap-2 rounded-md p-3">
              <CircleAlert
                size={15}
                className="text-muted-foreground mt-0.5 shrink-0"
                aria-hidden="true"
              />

              <p className="text-muted-foreground text-xs leading-5">
                These indicators report whether provider configuration exists.
                They do not confirm successful provider delivery. Provider
                credentials are managed through server configuration and are not
                exposed here.
              </p>
            </div>
          </Card>

          {/* Platform support */}
          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Mail}
              title="Support contact"
              description="Set the contact address used for platform support communications."
            />

            <SettingsField
              id="platform-support-email"
              label="Support contact email"
              type="email"
              value={data.supportEmail}
              disabled={!editable || mutation.isPending}
              placeholder="support@example.com"
              onChange={(value) => updateField("supportEmail", value)}
            />
          </Card>

          {/* Organization application policy */}
          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Building2}
              title="Organization applications"
              description="Control whether new organizations can submit applications to the platform."
            />

            <SettingToggle
              id="allow-organization-applications"
              label="Allow new organization applications"
              description="When enabled, eligible organizations can submit new applications for platform review."
              checked={data.allowOrganizationApplications}
              disabled={!editable || mutation.isPending}
              onChange={(checked) =>
                updateField("allowOrganizationApplications", checked)
              }
            />
          </Card>

          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={ShieldCheck}
              title="Demo access"
              description="Control public demo workspaces and where visitors can find them. All changes apply immediately to new requests and session refreshes."
            />

            <SettingToggle
              id="demo-access-enabled"
              label="Enable demo workspaces"
              description="Master switch for public demo discovery and one-click demo sessions. Turning this off blocks demo access across the platform."
              checked={data.demoAccess.enabled}
              disabled={!editable || mutation.isPending}
              onChange={(checked) =>
                updateDemoAccess("enabled", "enabled", checked)
              }
            />

            <fieldset className="space-y-3">
              <legend className="text-foreground text-sm font-semibold">
                Available demo roles
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <SettingToggle
                  id="demo-role-organization-admin"
                  label="Organization administrator"
                  description="Explore organization setup, membership and course oversight."
                  checked={data.demoAccess.roles.organization_admin}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("roles", "organization_admin", checked)
                  }
                />
                <SettingToggle
                  id="demo-role-trainer"
                  label="Trainer"
                  description="Explore approved trainer profiles, assignments and courses."
                  checked={data.demoAccess.roles.trainer}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("roles", "trainer", checked)
                  }
                />
                <SettingToggle
                  id="demo-role-trainee"
                  label="Trainee"
                  description="Explore course learning, assessments, progress and certificates."
                  checked={data.demoAccess.roles.trainee}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("roles", "trainee", checked)
                  }
                />
                <SettingToggle
                  id="demo-role-platform-admin"
                  label="Platform administrator demo"
                  description="Use only the separately seeded, permission-free demo administrator account."
                  checked={data.demoAccess.roles.platform_admin}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("roles", "platform_admin", checked)
                  }
                />
              </div>
            </fieldset>

            <div className="border-warning/30 bg-warning/5 text-foreground flex items-start gap-2 rounded-xl border p-3">
              <ShieldCheck
                size={16}
                className="text-warning mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <p className="text-muted-foreground text-xs leading-5">
                Platform administrator demos use a permission-free preview
                identity. The explorer never selects operational or bootstrap
                administrators.
              </p>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-foreground text-sm font-semibold">
                Demo entry points
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <SettingToggle
                  id="demo-entry-landing"
                  label="Landing page"
                  description="Show the Explore demo action in public navigation."
                  checked={data.demoAccess.entryPoints.landing}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("entryPoints", "landing", checked)
                  }
                />
                <SettingToggle
                  id="demo-entry-login"
                  label="Login page"
                  description="Show the demo entry beside account sign-in."
                  checked={data.demoAccess.entryPoints.login}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("entryPoints", "login", checked)
                  }
                />
                <SettingToggle
                  id="demo-entry-registration"
                  label="Registration page"
                  description="Offer demo exploration alongside account creation."
                  checked={data.demoAccess.entryPoints.registration}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("entryPoints", "registration", checked)
                  }
                />
                <SettingToggle
                  id="demo-entry-workspace"
                  label="Workspace dashboard"
                  description="Show the account switcher and demo entry in workspace navigation."
                  checked={data.demoAccess.entryPoints.workspace}
                  disabled={!editable || mutation.isPending}
                  onChange={(checked) =>
                    updateDemoAccess("entryPoints", "workspace", checked)
                  }
                />
              </div>
            </fieldset>
          </Card>

          {/* Issue categories */}
          <Card className="space-y-5 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <SettingsSectionHeading
                icon={SlidersHorizontal}
                title="Support issue categories"
                description="Choose which categories are available when users submit support cases."
              />

              <Badge tone="neutral">{categoryCount} selected</Badge>
            </div>

            <div className="space-y-5">
              {ISSUE_CATEGORIES.map((group) => (
                <fieldset key={group.title} className="space-y-3">
                  <div>
                    <legend className="text-foreground text-sm font-semibold">
                      {group.title}
                    </legend>

                    <p className="text-muted-foreground mt-1 text-xs">
                      {group.description}
                    </p>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {group.values.map((category) => {
                      const required =
                        REQUIRED_ISSUE_CATEGORIES.includes(category);

                      return (
                        <label
                          key={category}
                          className={`border-border flex min-w-0 items-center justify-between gap-3 rounded-md border px-3 py-2.5 ${
                            required
                              ? "bg-muted/30"
                              : "hover:bg-muted/20 transition-colors"
                          }`}
                        >
                          <span className="text-foreground min-w-0 text-sm">
                            {formatCategory(category)}
                          </span>

                          <span className="flex shrink-0 items-center gap-2">
                            {required ? (
                              <span className="text-muted-foreground text-xs font-medium">
                                Required
                              </span>
                            ) : null}

                            <input
                              type="checkbox"
                              checked={data.issueCategories.includes(category)}
                              disabled={
                                !editable || mutation.isPending || required
                              }
                              onChange={(event) =>
                                updateIssueCategory(
                                  category,
                                  event.target.checked
                                )
                              }
                              className="border-input accent-primary focus-visible:ring-ring size-4 cursor-pointer rounded focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed"
                            />
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>

            <div className="border-border flex items-start gap-2 border-t pt-4">
              <ShieldCheck
                size={15}
                className="text-muted-foreground mt-0.5 shrink-0"
                aria-hidden="true"
              />

              <p className="text-muted-foreground text-xs leading-5">
                Security, privacy, data exposure, and misconduct categories are
                protected and cannot be disabled here.
              </p>
            </div>
          </Card>
        </>
      ) : (
        <>
          {/* Organization profile */}
          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Building2}
              title="Organization profile"
              description="Maintain the identity and public-facing description of your organization."
            />

            <div className="grid gap-4">
              <SettingsField
                id="organization-name"
                label="Organization name"
                value={data.name}
                disabled={!editable || mutation.isPending}
                placeholder="Enter organization name"
                onChange={(value) => updateField("name", value)}
              />

              <SettingsField
                id="organization-description"
                label="Organization description"
                value={data.description}
                disabled={!editable || mutation.isPending}
                placeholder="Describe your organization..."
                maxLength={2000}
                multiline
                onChange={(value) => updateField("description", value)}
                hint="Provide a concise overview of your organization."
              />
            </div>
          </Card>

          {/* Contact details */}
          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Mail}
              title="Contact information"
              description="Keep your organization's primary contact details up to date."
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SettingsField
                id="organization-contact-email"
                label="Contact email"
                type="email"
                value={data.contactEmail}
                disabled={!editable || mutation.isPending}
                placeholder="contact@example.com"
                onChange={(value) => updateField("contactEmail", value)}
              />

              <SettingsField
                id="organization-contact-phone"
                label="Contact phone"
                type="tel"
                value={data.contactPhone}
                disabled={!editable || mutation.isPending}
                placeholder="Enter contact number"
                onChange={(value) => updateField("contactPhone", value)}
              />
            </div>
          </Card>

          {/* Regional settings */}
          <Card className="space-y-5 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Globe}
              title="Regional preferences"
              description="Set the timezone used when displaying organization-related dates and times."
            />

            <SettingsField
              id="organization-timezone"
              label="Organization timezone"
              value={data.timezone}
              disabled={!editable || mutation.isPending}
              placeholder="Asia/Kolkata"
              hint="Use a valid IANA timezone identifier, such as Asia/Kolkata or Europe/London."
              onChange={(value) => updateField("timezone", value)}
            />
          </Card>
        </>
      )}

      {/* Save controls */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 pb-2">
          <Badge tone={dirty ? "warning" : "success"}>
            {dirty ? "Unsaved changes" : "All changes saved"}
          </Badge>

          {initial.revision !== undefined ? (
            <span className="text-muted-foreground text-xs">
              Revision {initial.revision}
            </span>
          ) : null}
        </div>

        <SettingsSaveBar
          editable={editable}
          dirty={dirty}
          pending={mutation.isPending}
          onSubmit={handleReviewChanges}
        />
      </Card>

      {/* Confirm before applying settings */}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Save these settings?"
        description="This change applies to the selected scope and will be recorded in the audit history."
        confirmLabel="Save settings"
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate()}
      />
    </div>
  );
}

/**
 * Account notification preferences page.
 *
 * API:
 * - GET /account/notification-preferences
 * - PUT /account/notification-preferences
 *
 * Required security communications are not represented as editable
 * preferences and remain controlled by the platform.
 */
export function NotificationPreferencesPage({ embedded = false }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);

  const query = useQuery({
    queryKey: ["notification-preferences", viewer],
    queryFn: async () =>
      (await apiClient.get("/account/notification-preferences")).data.data,
    enabled: Boolean(viewer)
  });

  return (
    <div
      className={
        embedded ? "min-w-0 space-y-6" : "w-full min-w-0 space-y-6 pb-10"
      }
    >
      {!embedded && (
        <PageHeader
          eyebrow="Account"
          title="Notification preferences"
          description="Choose which learning, support, and announcement updates you receive. Required security communications remain enabled."
        />
      )}

      <QueryState
        query={query}
        label="Loading notification preferences"
        variant="notificationPreferencesForm"
      >
        <PreferenceForm key={JSON.stringify(query.data)} initial={query.data} />
      </QueryState>
    </div>
  );
}

/**
 * Notification preference editor.
 *
 * The server-provided preference object is preserved so the PUT
 * request retains the existing API payload shape.
 *
 * @param {object} props
 * @param {object} props.initial
 */
function PreferenceForm({ initial }) {
  const [data, setData] = useState(() => ({
    ...initial
  }));

  const client = useQueryClient();

  const dirty = hasFormChanges(data, initial);

  const mutation = useMutation({
    mutationFn: () => apiClient.put("/account/notification-preferences", data),

    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: ["notification-preferences"]
      });

      toast.success("Notification preferences saved.");
    },

    onError: (error) => {
      toast.error(
        error?.response?.data?.message ??
          error.message ??
          "Unable to save notification preferences."
      );
    }
  });

  /**
   * Update one notification preference.
   *
   * @param {string} key
   * @param {boolean} checked
   */
  function updatePreference(key, checked) {
    setData((current) => ({
      ...current,
      [key]: checked
    }));
  }

  return (
    <div className="space-y-5">
      {/* Preference overview */}
      <div className="border-primary/15 bg-primary/[0.035] rounded-lg border p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
            <Bell size={19} aria-hidden="true" />
          </div>

          <div>
            <h2 className="text-foreground text-sm font-semibold">
              Your notification settings
            </h2>

            <p className="text-muted-foreground mt-1 text-sm leading-5">
              Control optional notifications without missing essential account
              and security communications.
            </p>
          </div>
        </div>
      </div>

      {/* Preference groups */}
      {PREFERENCE_GROUPS.map((group) => {
        const Icon = group.icon;

        return (
          <Card key={group.title} className="space-y-4 p-4 sm:p-5">
            <SettingsSectionHeading
              icon={Icon}
              title={group.title}
              description={group.description}
            />

            <div className="space-y-2">
              {group.items.map((item) => (
                <SettingToggle
                  key={item.key}
                  id={`notification-${item.key}`}
                  label={item.label}
                  description={item.description}
                  checked={Boolean(data[item.key])}
                  onChange={(checked) => updatePreference(item.key, checked)}
                  disabled={mutation.isPending}
                />
              ))}
            </div>
          </Card>
        );
      })}

      {/* Security notice */}
      <div className="border-border bg-muted/30 flex items-start gap-3 rounded-lg border p-4">
        <LockKeyhole
          size={17}
          className="text-muted-foreground mt-0.5 shrink-0"
          aria-hidden="true"
        />

        <div>
          <h3 className="text-foreground text-sm font-semibold">
            Essential security communications
          </h3>

          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Important account, authentication, and security-related
            communications remain enabled independently of these optional
            preferences.
          </p>
        </div>
      </div>

      {/* Save preferences */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 pb-2">
          <Badge tone={dirty ? "warning" : "success"}>
            {dirty ? "Unsaved changes" : "Preferences up to date"}
          </Badge>
        </div>

        <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs leading-5">
            Your notification preferences apply to your account.
          </p>

          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={!dirty || mutation.isPending}
            loading={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            <Save size={15} aria-hidden="true" />
            Save preferences
          </Button>
        </div>
      </Card>
    </div>
  );
}
