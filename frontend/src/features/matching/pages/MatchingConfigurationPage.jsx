import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";

import {
  useActiveMatchingConfig,
  useActivateMatchingConfigVersion,
  useCreateInitialMatchingConfig,
  useCreateMatchingConfigVersion,
  useMatchingConfigVersions
} from "@/features/matching/hooks/useMatching.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { requestConfirmation } from "@/lib/ui/confirmationQueue.js";

const defaultWeights = {
  competency: 0.3,
  skills: 0.25,
  qualification: 0.15,
  experience: 0.15,
  teaching: 0.1,
  certification: 0.05
};

const weightLabels = {
  competency: "Competency",
  skills: "Skills",
  qualification: "Qualifications",
  experience: "Professional experience",
  teaching: "Teaching experience",
  certification: "Certifications"
};

/**
 * Formats configuration timestamps consistently.
 */
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

/**
 * Formats normalized configuration values as percentages.
 */
function formatPercentage(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? `${(value * 100).toFixed(1)}%`
    : "—";
}

/**
 * Returns a form-safe representation of an existing configuration.
 */
function getInitialFormValues(config) {
  return {
    weights: { ...(config?.weights ?? defaultWeights) },
    thresholds: {
      strong: config?.thresholds?.strong ?? 0.8,
      partial: config?.thresholds?.partial ?? 0.5
    },
    defaultResultLimit: config?.defaultResultLimit ?? 20,
    algorithmVersion: config?.algorithmVersion ?? "1.0.0"
  };
}

/**
 * Displays an individual scoring factor with its proportional weight.
 */
function WeightDisplay({ factor, weight }) {
  const label = weightLabels[factor] ?? factor;
  const percentage =
    typeof weight === "number" && Number.isFinite(weight)
      ? Math.max(0, Math.min(100, weight * 100))
      : 0;

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-foreground min-w-0 truncate text-sm font-medium">
          {label}
        </p>
        <span className="text-foreground shrink-0 text-sm font-semibold tabular-nums">
          {formatPercentage(weight)}
        </span>
      </div>

      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="meter"
        aria-label={`${label} weight`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
      >
        <div
          className="bg-primary h-full rounded-full transition-[width]"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Provides a scoring-weight editor shared by initial and subsequent
 * configuration versions.
 */
function WeightEditor({ weights, onChange }) {
  return (
    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      {Object.entries(weightLabels).map(([key, label]) => {
        const value = weights[key] ?? "";

        return (
          <div key={key} className="min-w-0 space-y-2">
            <label
              htmlFor={`matching-weight-${key}`}
              className="text-foreground text-sm font-medium"
            >
              {label}
            </label>

            <div className="flex items-center gap-3">
              <input
                id={`matching-weight-${key}`}
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={value}
                onChange={(event) => onChange(key, event.target.value)}
                className="border-input bg-background text-foreground focus-visible:ring-ring w-full min-w-0 rounded-lg border px-3 py-2.5 text-sm transition-shadow outline-none focus-visible:ring-2"
              />

              <span className="text-muted-foreground w-14 shrink-0 text-right text-sm font-semibold tabular-nums">
                {(Number(value || 0) * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Displays a configuration version and its activation state.
 * Configuration versions remain immutable.
 */
function ConfigurationVersionCard({ configuration, onActivate, isActivating }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <div className="border-border bg-muted/40 flex size-10 shrink-0 items-center justify-center rounded-xl border">
            <span className="text-foreground text-sm font-semibold">
              v{configuration.version}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-foreground font-semibold">
                Configuration version {configuration.version}
              </h3>
              {configuration.isActive && <Badge tone="success">Active</Badge>}
            </div>

            <p className="text-muted-foreground mt-1 text-xs">
              Created {formatDate(configuration.createdAt)}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              Algorithm {configuration.algorithmVersion ?? "—"}
            </p>
          </div>
        </div>

        {!configuration.isActive && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isActivating}
            loading={isActivating}
            onClick={() => onActivate(configuration)}
          >
            {isActivating ? "Activating…" : "Activate version"}
          </Button>
        )}
      </div>

      <div className="border-border border-t p-4 sm:p-5">
        <p className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
          Scoring weights
        </p>

        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(configuration.weights ?? {}).map(
            ([factor, weight]) => (
              <WeightDisplay key={factor} factor={factor} weight={weight} />
            )
          )}
        </div>

        <dl className="divide-border border-border mt-4 grid grid-cols-1 divide-y rounded-xl border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-3 sm:p-4">
            <dt className="text-muted-foreground text-xs">Strong threshold</dt>
            <dd className="text-foreground mt-1 text-sm font-semibold tabular-nums">
              {formatPercentage(configuration.thresholds?.strong)}
            </dd>
          </div>
          <div className="p-3 sm:p-4">
            <dt className="text-muted-foreground text-xs">Partial threshold</dt>
            <dd className="text-foreground mt-1 text-sm font-semibold tabular-nums">
              {formatPercentage(configuration.thresholds?.partial)}
            </dd>
          </div>
          <div className="p-3 sm:p-4">
            <dt className="text-muted-foreground text-xs">Result limit</dt>
            <dd className="text-foreground mt-1 text-sm font-semibold tabular-nums">
              {configuration.defaultResultLimit ?? "—"}
            </dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}

/**
 * Displays a compact section heading with supporting description.
 */
function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && (
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            {eyebrow}
          </p>
        )}
        <h2 className="text-foreground mt-1 font-semibold">{title}</h2>
        {description && (
          <p className="text-muted-foreground mt-1 text-sm">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/**
 * Allows organization administrators to initialize and version
 * the trainer-matching scoring configuration.
 *
 * Existing configuration versions are never edited in place.
 */
export function MatchingConfigurationPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganization?.id
  );

  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [weights, setWeights] = useState(defaultWeights);
  const [thresholds, setThresholds] = useState({
    strong: 0.8,
    partial: 0.5
  });
  const [defaultResultLimit, setDefaultResultLimit] = useState(20);
  const [algorithmVersion, setAlgorithmVersion] = useState("1.0.0");

  const activeQuery = useActiveMatchingConfig(organizationId);
  const versionsQuery = useMatchingConfigVersions(organizationId, {
    page,
    limit: 10
  });

  const createInitialMutation = useCreateInitialMatchingConfig();
  const createVersionMutation = useCreateMatchingConfigVersion();
  const activateMutation = useActivateMatchingConfigVersion();

  const activeConfig = activeQuery.data;
  const versions = versionsQuery.data?.items ?? [];
  const pagination = versionsQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);

  const isInitialSetup =
    activeQuery.isError && activeQuery.error?.status === 404;

  const isSaving =
    createInitialMutation.isPending || createVersionMutation.isPending;

  /**
   * Initializes the editor from the current active version.
   */
  function openForm() {
    const initial = getInitialFormValues(activeConfig);

    setWeights(initial.weights);
    setThresholds(initial.thresholds);
    setDefaultResultLimit(initial.defaultResultLimit);
    setAlgorithmVersion(initial.algorithmVersion);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
  }

  function updateWeight(key, value) {
    setWeights((current) => ({
      ...current,
      [key]: value === "" ? "" : Number(value)
    }));
  }

  function updateThreshold(key, value) {
    setThresholds((current) => ({
      ...current,
      [key]: value === "" ? "" : Number(value)
    }));
  }

  /**
   * Validates configuration values before sending them to the API.
   * The matching engine normalizes weights across applicable factors.
   */
  function validateConfiguration() {
    const numericWeights = Object.values(weights).map(Number);
    const strong = Number(thresholds.strong);
    const partial = Number(thresholds.partial);
    const limit = Number(defaultResultLimit);

    if (
      numericWeights.some(
        (weight) => !Number.isFinite(weight) || weight < 0 || weight > 1
      ) ||
      !numericWeights.some((weight) => weight > 0)
    ) {
      toast.error(
        "Provide valid weights between 0 and 1, with at least one positive weight."
      );
      return false;
    }

    if (
      !Number.isFinite(strong) ||
      !Number.isFinite(partial) ||
      strong < 0 ||
      strong > 1 ||
      partial < 0 ||
      partial > 1 ||
      partial > strong
    ) {
      toast.error(
        "Thresholds must be between 0 and 1, with strong at least partial."
      );
      return false;
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      toast.error("The result limit must be between 1 and 100.");
      return false;
    }

    if (!algorithmVersion.trim() || algorithmVersion.trim().length > 50) {
      toast.error("Provide a valid algorithm version.");
      return false;
    }

    return true;
  }

  /**
   * Creates the initial configuration or a new immutable version.
   */
  async function handleSave(event) {
    event.preventDefault();

    if (!validateConfiguration()) return;

    const payload = {
      weights: Object.fromEntries(
        Object.entries(weights).map(([key, value]) => [key, Number(value)])
      ),
      thresholds: {
        strong: Number(thresholds.strong),
        partial: Number(thresholds.partial)
      },
      defaultResultLimit: Number(defaultResultLimit),
      algorithmVersion: algorithmVersion.trim()
    };

    try {
      if (isInitialSetup) {
        await createInitialMutation.mutateAsync({
          organizationId,
          payload
        });

        toast.success("Initial matching configuration created and activated.");
      } else {
        await createVersionMutation.mutateAsync({
          organizationId,
          payload
        });

        toast.success(
          "New configuration version created. Activate it when ready."
        );
      }

      closeForm();
    } catch (error) {
      toast.error(error?.message || "Unable to save matching configuration.");
    }
  }

  /**
   * Activates an immutable configuration version after confirmation.
   */
  async function handleActivate(configuration) {
    const confirmed = await requestConfirmation({
      title: `Activate version ${configuration.version}?`,
      description:
        "This will deactivate the currently active matching configuration version.",
      confirmLabel: "Activate version"
    });

    if (!confirmed) return;

    try {
      await activateMutation.mutateAsync({
        organizationId,
        configId: configuration.id
      });

      toast.success(
        `Configuration version ${configuration.version} activated.`
      );
    } catch (error) {
      toast.error(
        error?.message || "Unable to activate this configuration version."
      );
    }
  }

  if (!organizationId) {
    return (
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Matching engine"
          title="Matching configuration"
          description="Manage scoring weights, classification thresholds and versioned settings."
        />
        <Card>
          <div className="py-8 text-center">
            <p className="text-foreground font-medium">
              Select an organization
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              Choose an organization to manage its matching configuration.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Matching engine"
        title="Matching configuration"
        description="Control how the trainer-matching engine evaluates candidates, classifies results and retains recommendations."
      />

      {activeQuery.isLoading && (
        <Card>
          <div className="space-y-3">
            <div className="bg-muted h-4 w-40 animate-pulse rounded" />
            <div className="bg-muted h-3 w-64 max-w-full animate-pulse rounded" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="bg-muted/50 h-16 animate-pulse rounded-lg"
                />
              ))}
            </div>
          </div>
        </Card>
      )}

      {activeQuery.isError && !isInitialSetup && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-foreground font-semibold">
                Unable to load active configuration
              </p>
              <p className="text-destructive mt-1 text-sm" role="alert">
                {activeQuery.error?.message ?? "An unexpected error occurred."}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => activeQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        </Card>
      )}

      {isInitialSetup && !formOpen && (
        <Card className="overflow-hidden p-0">
          <div className="border-border bg-muted/20 border-b p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warning">Setup required</Badge>
              <span className="text-muted-foreground text-xs">
                Initial configuration
              </span>
            </div>
            <h2 className="text-foreground mt-3 text-lg font-semibold">
              Initialize the matching engine
            </h2>
            <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
              This organization does not have a matching configuration yet.
              Define its scoring weights and thresholds before executing trainer
              matching.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <p className="text-muted-foreground text-xs">
              The first configuration will be activated automatically.
            </p>
            <Button
              type="button"
              onClick={openForm}
              className="w-full sm:w-auto"
            >
              Initialize configuration
            </Button>
          </div>
        </Card>
      )}

      {activeConfig && (
        <section className="space-y-4">
          <SectionHeading
            eyebrow="Currently in use"
            title="Active configuration"
            description="These settings are used by future matching executions."
            action={
              !formOpen ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={openForm}
                  className="w-full sm:w-auto"
                >
                  Create new version
                </Button>
              ) : null
            }
          />

          <Card className="overflow-hidden p-0">
            <div className="border-border bg-muted/20 flex flex-wrap items-start justify-between gap-3 border-b p-5 sm:p-6">
              <div className="flex min-w-0 items-start gap-3">
                <div className="border-primary/20 bg-primary/10 flex size-11 shrink-0 items-center justify-center rounded-xl border">
                  <span className="text-primary text-sm font-bold">
                    v{activeConfig.version}
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-foreground font-semibold">
                      Version {activeConfig.version}
                    </h2>
                    <Badge tone="success">Active</Badge>
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Algorithm {activeConfig.algorithmVersion ?? "—"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Created {formatDate(activeConfig.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-foreground text-sm font-semibold">
                    Scoring distribution
                  </h3>
                  <span className="text-muted-foreground text-xs">
                    Relative factor weights
                  </span>
                </div>

                <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(activeConfig.weights ?? {}).map(
                    ([factor, weight]) => (
                      <WeightDisplay
                        key={factor}
                        factor={factor}
                        weight={weight}
                      />
                    )
                  )}
                </div>
              </div>

              <div className="border-border border-t pt-5">
                <h3 className="text-foreground mb-3 text-sm font-semibold">
                  Matching rules
                </h3>

                <dl className="divide-border border-border grid grid-cols-1 divide-y rounded-xl border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  <div className="p-4">
                    <dt className="text-muted-foreground text-xs">
                      Strong match threshold
                    </dt>
                    <dd className="text-foreground mt-2 text-xl font-semibold tabular-nums">
                      {formatPercentage(activeConfig.thresholds?.strong)}
                    </dd>
                  </div>

                  <div className="p-4">
                    <dt className="text-muted-foreground text-xs">
                      Partial match threshold
                    </dt>
                    <dd className="text-foreground mt-2 text-xl font-semibold tabular-nums">
                      {formatPercentage(activeConfig.thresholds?.partial)}
                    </dd>
                  </div>

                  <div className="p-4">
                    <dt className="text-muted-foreground text-xs">
                      Maximum results retained
                    </dt>
                    <dd className="text-foreground mt-2 text-xl font-semibold tabular-nums">
                      {activeConfig.defaultResultLimit ?? "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </Card>
        </section>
      )}

      {formOpen && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) closeForm();
          }}
          title="Matching configuration"
          description={
            isInitialSetup
              ? "Define the initial scoring rules for this organization."
              : "Create a new immutable configuration version."
          }
          busy={isSaving}
          protectChanges
          size="lg"
        >
          <form className="space-y-6" onSubmit={handleSave}>
            <div className="border-border bg-muted/20 rounded-xl border p-4">
              <div className="flex items-center gap-2">
                <Badge tone={isInitialSetup ? "warning" : "info"}>
                  {isInitialSetup ? "Initial setup" : "New version"}
                </Badge>
                <span className="text-muted-foreground text-xs">
                  Configuration editor
                </span>
              </div>
              <p className="text-muted-foreground mt-2 text-sm leading-6">
                {isInitialSetup
                  ? "This configuration will become active immediately after creation."
                  : "A new version will be created without changing the currently active configuration. You can activate it separately."}
              </p>
            </div>

            <section className="space-y-3">
              <div>
                <h3 className="text-foreground font-semibold">
                  Scoring weights
                </h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Set the relative importance of each evaluation factor. Weights
                  are normalized by the matching engine across applicable
                  factors and do not need to total exactly 1.
                </p>
              </div>

              <WeightEditor weights={weights} onChange={updateWeight} />
            </section>

            <section className="border-border space-y-4 border-t pt-5">
              <div>
                <h3 className="text-foreground font-semibold">
                  Classification thresholds
                </h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Define the minimum scores for strong and partial matches.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label
                    htmlFor="strong-threshold"
                    className="text-foreground text-sm font-medium"
                  >
                    Strong match threshold
                  </label>
                  <input
                    id="strong-threshold"
                    type="number"
                    min="0"
                    max="1"
                    step="0.01"
                    value={thresholds.strong}
                    onChange={(event) =>
                      updateThreshold("strong", event.target.value)
                    }
                    className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus-visible:ring-2"
                  />
                  <p className="text-muted-foreground text-xs">
                    Current value: {formatPercentage(Number(thresholds.strong))}
                  </p>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="partial-threshold"
                    className="text-foreground text-sm font-medium"
                  >
                    Partial match threshold
                  </label>
                  <input
                    id="partial-threshold"
                    type="number"
                    min="0"
                    max="1"
                    step="0.01"
                    value={thresholds.partial}
                    onChange={(event) =>
                      updateThreshold("partial", event.target.value)
                    }
                    className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus-visible:ring-2"
                  />
                  <p className="text-muted-foreground text-xs">
                    Current value:{" "}
                    {formatPercentage(Number(thresholds.partial))}
                  </p>
                </div>
              </div>
            </section>

            <section className="border-border space-y-4 border-t pt-5">
              <div>
                <h3 className="text-foreground font-semibold">
                  Execution settings
                </h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Configure the result limit and algorithm identifier.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label
                    htmlFor="result-limit"
                    className="text-foreground text-sm font-medium"
                  >
                    Maximum results retained
                  </label>
                  <input
                    id="result-limit"
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    value={defaultResultLimit}
                    onChange={(event) =>
                      setDefaultResultLimit(event.target.value)
                    }
                    className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus-visible:ring-2"
                  />
                  <p className="text-muted-foreground text-xs">
                    Choose a value between 1 and 100.
                  </p>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="algorithm-version"
                    className="text-foreground text-sm font-medium"
                  >
                    Algorithm version
                  </label>
                  <input
                    id="algorithm-version"
                    type="text"
                    maxLength={50}
                    value={algorithmVersion}
                    onChange={(event) =>
                      setAlgorithmVersion(event.target.value)
                    }
                    className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus-visible:ring-2"
                    placeholder="e.g. 1.0.0"
                  />
                  <p className="text-muted-foreground text-xs">
                    Maximum 50 characters.
                  </p>
                </div>
              </div>
            </section>

            <div className="border-border grid gap-2 border-t pt-5 sm:flex sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={isSaving}
                onClick={closeForm}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="w-full sm:w-auto"
                disabled={isSaving}
                loading={isSaving}
              >
                {isSaving
                  ? "Saving…"
                  : isInitialSetup
                    ? "Create and activate"
                    : "Create new version"}
              </Button>
            </div>
          </form>
        </ResponsivePanel>
      )}

      <section className="space-y-4">
        <SectionHeading
          eyebrow="Version control"
          title="Configuration history"
          description="Review previous scoring configurations and activate a version when required."
        />

        {versionsQuery.isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index}>
                <div className="space-y-3">
                  <div className="bg-muted h-4 w-48 animate-pulse rounded" />
                  <div className="bg-muted h-3 w-32 animate-pulse rounded" />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {Array.from({ length: 3 }).map((__, itemIndex) => (
                      <div
                        key={itemIndex}
                        className="bg-muted/50 h-12 animate-pulse rounded-lg"
                      />
                    ))}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {versionsQuery.isError && (
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-foreground font-semibold">
                  Unable to load configuration history
                </p>
                <p className="text-destructive mt-1 text-sm" role="alert">
                  {versionsQuery.error?.message ??
                    "An unexpected error occurred."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => versionsQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          </Card>
        )}

        {!versionsQuery.isLoading &&
          !versionsQuery.isError &&
          versions.length === 0 && (
            <Card>
              <div className="py-8 text-center">
                <p className="text-foreground font-medium">
                  No configuration versions found
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  Created configurations will appear here.
                </p>
              </div>
            </Card>
          )}

        {versions.length > 0 && (
          <>
            <div className="space-y-3">
              {versions.map((configuration) => (
                <ConfigurationVersionCard
                  key={configuration.id}
                  configuration={configuration}
                  onActivate={handleActivate}
                  isActivating={
                    activateMutation.isPending &&
                    activateMutation.variables?.configId === configuration.id
                  }
                />
              ))}
            </div>

            <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <p className="text-muted-foreground text-xs tabular-nums">
                Page {page} of {totalPages}
                {pagination?.totalItems != null &&
                  ` · ${pagination.totalItems} versions`}
              </p>

              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || versionsQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || versionsQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
