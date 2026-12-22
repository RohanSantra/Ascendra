import { useProfessionalReadiness } from "@/features/users/hooks/useProfessionalReadiness.js";
import { ApplicationReadiness } from "@/features/users/components/ApplicationReadiness.jsx";
import { ApplicationRequirementsDialog } from "@/features/users/components/ApplicationRequirementsDialog.jsx";
import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Building2,
  GraduationCap,
  LoaderCircle,
  RefreshCw,
  Search,
  Users
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";

import { useAuthStore } from "@/stores/auth.store.js";

import { useDiscoverableOrganizations } from "@/features/organizations/hooks/useOrganizationApplications.js";
import {
  useMyMemberships,
  useRequestOrganizationMembership
} from "@/features/memberships/hooks/useMyMemberships.js";

/** Number of organisations displayed per discovery page. */
const PAGE_SIZE = 12;

/** Available membership roles for individual onboarding. */
const INDIVIDUAL_ROLES = [
  {
    value: "trainee",
    title: "Join as a learner",
    description:
      "Participate in learning programmes, complete activities, and develop your skills.",
    icon: GraduationCap
  },
  {
    value: "trainer",
    title: "Join as a trainer",
    description:
      "Contribute your expertise and support learning and capacity-building programmes.",
    icon: Users
  }
];

/**
 * Returns the membership for an organisation, if one exists.
 *
 * Membership status is read from the backend response. It is never
 * inferred from local onboarding progress.
 *
 * @param {Array} memberships User membership summaries.
 * @param {string} organizationId Organisation identifier.
 * @returns {object | undefined}
 */
function findOrganizationMembership(memberships, organizationId) {
  return memberships.find(
    (membership) => membership.organization?.id === organizationId
  );
}

/**
 * Returns a presentation label for a backend membership status.
 *
 * @param {string} status Backend membership status.
 * @returns {string}
 */
function getMembershipLabel(status) {
  const labels = {
    pending: "Pending approval",
    approved: "Approved",
    rejected: "Previously rejected",
    suspended: "Suspended"
  };

  return labels[status] ?? "Unknown status";
}

/**
 * Returns a semantic badge tone for a backend membership status.
 *
 * @param {string} status Backend membership status.
 * @returns {"neutral"|"success"|"warning"|"danger"}
 */
function getMembershipTone(status) {
  const tones = {
    pending: "warning",
    approved: "success",
    rejected: "danger",
    suspended: "neutral"
  };

  return tones[status] ?? "neutral";
}

/**
 * Individual onboarding organisation selection and membership request.
 *
 * The component uses the existing organisation discovery and membership
 * APIs. The backend remains responsible for eligibility, duplicate request
 * handling, membership creation, and trainer profile creation.
 *
 * This component does not create user accounts. Visitors must register
 * or sign in before requesting organisation membership.
 *
 * @param {object} props Component properties.
 * @param {"trainee"|"trainer"} [props.initialRole] Initial role selection.
 * @param {string} [props.initialOrganizationId] Initial organisation selection.
 * @param {(draft: object) => void} [props.onDraftChange] Safe draft callback.
 * @param {(membership: object) => void} [props.onRequestSubmitted]
 *   Called after the backend confirms a membership request.
 * @param {string} [props.className] Optional additional classes.
 */
export function IndividualOnboarding({
  initialRole = "trainee",
  initialOrganizationId = "",
  onDraftChange,
  onRequestSubmitted,
  className = ""
}) {
  const authStatus = useAuthStore((state) => state.status);
  const isAuthenticated = authStatus === "authenticated";
  const readiness = useProfessionalReadiness();
  const [requirementsOpen, setRequirementsOpen] = useState(false);

  const [role, setRole] = useState(
    ["trainee", "trainer"].includes(initialRole) ? initialRole : "trainee"
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(
    initialOrganizationId
  );
  const [feedback, setFeedback] = useState(null);

  const deferredSearch = useDeferredValue(search.trim());

  const {
    data: organizationData,
    isPending: organizationsPending,
    isError: organizationsError,
    error: organizationError,
    isFetching: organizationsFetching,
    refetch: refetchOrganizations
  } = useDiscoverableOrganizations({
    page,
    limit: PAGE_SIZE,
    search: deferredSearch
  });

  const {
    data: memberships = [],
    isPending: membershipsPending,
    isError: membershipsError,
    refetch: refetchMemberships
  } = useMyMemberships({
    enabled: isAuthenticated
  });

  const requestMembership = useRequestOrganizationMembership();

  const organizations = organizationData?.organizations ?? [];
  const pagination = organizationData?.pagination;

  const totalPages = Math.max(1, Number(pagination?.totalPages ?? 1));

  /**
   * Updates the parent wizard draft without persisting secrets or
   * server-authoritative approval information.
   */
  function publishDraft(nextValues) {
    onDraftChange?.({
      role,
      selectedOrganizationId,
      ...nextValues
    });
  }

  function handleRoleChange(nextRole) {
    if (!["trainee", "trainer"].includes(nextRole)) {
      return;
    }

    setRole(nextRole);
    setFeedback(null);
    publishDraft({ role: nextRole });
  }

  function handleOrganizationSelect(organizationId) {
    setSelectedOrganizationId(organizationId);
    setFeedback(null);
    publishDraft({ selectedOrganizationId: organizationId });
  }

  function handleSearchChange(event) {
    setSearch(event.target.value);
    setPage(1);
    setFeedback(null);
  }

  /**
   * Sends the selected role and organisation to the existing backend.
   *
   * Only the organisation ID and permitted membership role are sent.
   * User identity, approval state, and trainer profile data are assigned
   * or managed by the backend.
   */
  async function handleMembershipRequest() {
    if (!isAuthenticated) {
      setFeedback({
        type: "error",
        message: "Sign in before requesting organisation membership."
      });
      return;
    }

    if (!selectedOrganizationId) {
      setFeedback({
        type: "error",
        message: "Select an organisation before continuing."
      });
      return;
    }

    const selectedOrganization = organizations.find(
      (organization) => organization.id === selectedOrganizationId
    );

    if (!selectedOrganization) {
      setFeedback({
        type: "error",
        message:
          "The selected organisation is not available on this page. Search for it again and select it before continuing."
      });
      return;
    }

    if (!readiness.ready) {
      setRequirementsOpen(true);
      return;
    }

    try {
      setFeedback(null);

      const membership = await requestMembership.mutateAsync({
        orgId: selectedOrganizationId,
        role
      });

      setFeedback({
        type: "success",
        message:
          "Your membership request has been submitted. It is now awaiting organisation administrator approval."
      });

      onRequestSubmitted?.(membership);

      await refetchMemberships();
    } catch (error) {
      if (error?.code === "PROFESSIONAL_DOCUMENTS_REQUIRED") {
        void readiness.refetch();
        setRequirementsOpen(true);
        return;
      }
      setFeedback({
        type: "error",
        message:
          error?.message ||
          "We couldn't submit your membership request. Please try again."
      });
    }
  }

  const selectedOrganization = organizations.find(
    (organization) => organization.id === selectedOrganizationId
  );

  const selectedMembership = selectedOrganization
    ? findOrganizationMembership(memberships, selectedOrganization.id)
    : undefined;

  const canSubmit =
    isAuthenticated &&
    Boolean(selectedOrganization) &&
    !membershipsPending &&
    !membershipsError &&
    !requestMembership.isPending &&
    !(
      selectedMembership &&
      !selectedMembership.endedAt &&
      ["pending", "approved", "suspended"].includes(selectedMembership.status)
    );

  return (
    <section
      aria-labelledby="individual-onboarding-title"
      className={`w-full space-y-7 ${className}`}
    >
      <ApplicationRequirementsDialog
        open={requirementsOpen}
        onOpenChange={setRequirementsOpen}
        query={readiness}
      />
      <header>
        <p className="text-primary mb-3 text-xs font-semibold tracking-[0.12em] uppercase">
          Individual onboarding
        </p>

        <h2
          id="individual-onboarding-title"
          className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          Find your organisation
        </h2>

        <p className="text-muted-foreground mt-3 max-w-2xl text-sm leading-6 sm:text-base">
          Choose how you want to participate, find an active organisation, and
          send a membership request to its administrators.
        </p>
      </header>

      <div className="space-y-3">
        <div>
          <h3 className="text-foreground text-sm font-semibold">
            How would you like to participate?
          </h3>

          <p className="text-muted-foreground mt-1 text-xs leading-5">
            Your selection determines the membership role requested.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {INDIVIDUAL_ROLES.map((option) => {
            const Icon = option.icon;
            const isSelected = role === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleRoleChange(option.value)}
                aria-pressed={isSelected}
                className={[
                  "flex min-h-36 items-start gap-3 rounded-xl border p-4 text-left transition-colors",
                  "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "border-border bg-card hover:border-primary/50 hover:bg-accent/30"
                ].join(" ")}
              >
                <span
                  className={[
                    "flex size-10 shrink-0 items-center justify-center rounded-lg",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  ].join(" ")}
                  aria-hidden="true"
                >
                  <Icon size={20} strokeWidth={1.8} />
                </span>

                <span className="min-w-0">
                  <span className="text-foreground block text-sm font-semibold">
                    {option.title}
                  </span>

                  <span className="text-muted-foreground mt-2 block text-xs leading-5">
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-foreground text-sm font-semibold">
              Discover organisations
            </h3>

            <p className="text-muted-foreground mt-1 text-xs leading-5">
              Only active organisations available through Ascendra discovery are
              listed here.
            </p>
          </div>

          <span className="text-muted-foreground text-xs">
            {pagination?.total ?? 0} organisations
          </span>
        </div>

        <div className="relative">
          <Search
            size={17}
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            aria-hidden="true"
          />

          <label htmlFor="individual-organization-search" className="sr-only">
            Search organisations
          </label>

          <input
            id="individual-organization-search"
            type="search"
            value={search}
            onChange={handleSearchChange}
            placeholder="Search by organisation name..."
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-12 w-full rounded-xl border pr-4 pl-10 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
          />
        </div>

        {organizationsPending ? (
          <div
            className="border-border flex min-h-40 items-center justify-center gap-3 rounded-xl border"
            role="status"
          >
            <LoaderCircle
              size={19}
              className="text-primary animate-spin"
              aria-hidden="true"
            />
            <span className="text-muted-foreground text-sm">
              Loading organisations...
            </span>
          </div>
        ) : null}

        {organizationsError ? (
          <Card className="space-y-3">
            <p className="text-destructive text-sm font-medium" role="alert">
              {organizationError?.message ||
                "Unable to load organisations right now."}
            </p>

            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchOrganizations()}
              disabled={organizationsFetching}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </Button>
          </Card>
        ) : null}

        {!organizationsPending &&
        !organizationsError &&
        organizations.length === 0 ? (
          <Card className="py-10 text-center">
            <Building2
              size={26}
              className="text-muted-foreground mx-auto"
              aria-hidden="true"
            />

            <h4 className="text-foreground mt-3 text-sm font-semibold">
              No organisations found
            </h4>

            <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-xs leading-5">
              {deferredSearch
                ? "Try another search term to find an organisation."
                : "There are currently no organisations available for discovery."}
            </p>
          </Card>
        ) : null}

        {!organizationsPending &&
        !organizationsError &&
        organizations.length > 0 ? (
          <div className="space-y-3" aria-live="polite">
            {organizations.map((organization) => {
              const isSelected = selectedOrganizationId === organization.id;

              const membership = isAuthenticated
                ? findOrganizationMembership(memberships, organization.id)
                : undefined;

              const hasExistingRequest =
                membership &&
                !membership.endedAt &&
                ["pending", "approved", "suspended"].includes(
                  membership.status
                );

              return (
                <button
                  key={organization.id}
                  type="button"
                  disabled={Boolean(hasExistingRequest)}
                  onClick={() => handleOrganizationSelect(organization.id)}
                  aria-pressed={isSelected}
                  className={[
                    "flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors",
                    "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                    "disabled:cursor-default",
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:border-primary/50",
                    hasExistingRequest ? "opacity-80" : ""
                  ].join(" ")}
                >
                  <span
                    className={[
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    ].join(" ")}
                    aria-hidden="true"
                  >
                    <Building2 size={19} strokeWidth={1.8} />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-foreground text-sm font-semibold">
                        {organization.name}
                      </span>

                      {membership ? (
                        <Badge tone={getMembershipTone(membership.status)}>
                          {membership.endedAt
                            ? "Ended / may reapply"
                            : getMembershipLabel(membership.status)}
                        </Badge>
                      ) : null}

                      {isSelected && !membership ? (
                        <Badge tone="success">Selected</Badge>
                      ) : null}
                    </span>

                    {organization.description ? (
                      <span className="text-muted-foreground mt-1 block text-xs leading-5">
                        {organization.description}
                      </span>
                    ) : (
                      <span className="text-muted-foreground mt-1 block text-xs">
                        Active organisation
                      </span>
                    )}

                    {membership?.status === "rejected" ? (
                      <span className="text-muted-foreground mt-2 block text-xs leading-5">
                        You may submit a new request. The organisation's
                        administrators will review it.
                      </span>
                    ) : null}
                  </span>

                  <ArrowRight
                    size={17}
                    className={[
                      "mt-1 shrink-0",
                      isSelected ? "text-primary" : "text-muted-foreground"
                    ].join(" ")}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        ) : null}

        {totalPages > 1 && !organizationsPending ? (
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || organizationsFetching}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </Button>

            <span className="text-muted-foreground text-xs tabular-nums">
              Page {page} of {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || organizationsFetching}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        ) : null}
      </div>

      {!isAuthenticated ? (
        <Card className="space-y-3">
          <h3 className="text-foreground text-sm font-semibold">
            Sign in to request membership
          </h3>

          <p className="text-muted-foreground text-xs leading-5">
            You can explore organisations, but an authenticated account is
            required before you can submit a membership request.
          </p>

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

      {isAuthenticated && <ApplicationReadiness />}
      {isAuthenticated && membershipsPending ? (
        <p className="text-muted-foreground text-xs" role="status">
          Checking your existing organisation memberships...
        </p>
      ) : null}

      {isAuthenticated && membershipsError ? (
        <Card className="space-y-3">
          <p className="text-destructive text-sm" role="alert">
            Your existing membership status could not be verified. We cannot
            safely submit another request until it is available.
          </p>

          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchMemberships()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Retry membership check
          </Button>
        </Card>
      ) : null}

      {selectedOrganization ? (
        <Card className="space-y-4">
          <div>
            <p className="text-muted-foreground text-xs font-medium">
              Selected organisation
            </p>

            <p className="text-foreground mt-1 text-sm font-semibold">
              {selectedOrganization.name}
            </p>

            <p className="text-muted-foreground mt-1 text-xs">
              Requested role: {role === "trainer" ? "Trainer" : "Learner"}
            </p>
          </div>

          {selectedMembership &&
          !selectedMembership.endedAt &&
          ["pending", "approved", "suspended"].includes(
            selectedMembership.status
          ) ? (
            <div className="border-border border-t pt-3">
              <Badge tone={getMembershipTone(selectedMembership.status)}>
                {getMembershipLabel(selectedMembership.status)}
              </Badge>

              <p className="text-muted-foreground mt-2 text-xs leading-5">
                {selectedMembership.status === "pending"
                  ? "Your request is awaiting organisation administrator approval."
                  : selectedMembership.status === "approved"
                    ? "You already have an approved membership in this organisation."
                    : "Your membership is suspended. Contact an organisation administrator for assistance."}
              </p>
            </div>
          ) : null}

          {selectedMembership?.status === "rejected" &&
          selectedMembership.rejectionReason ? (
            <div className="border-border border-t pt-3">
              <p className="text-muted-foreground text-xs font-medium">
                Previous review feedback
              </p>

              <p className="text-muted-foreground mt-1 text-sm leading-5">
                {selectedMembership.rejectionReason}
              </p>
            </div>
          ) : null}

          <Button
            className="w-full"
            onClick={handleMembershipRequest}
            disabled={!canSubmit}
          >
            {requestMembership.isPending ? (
              <>
                <LoaderCircle
                  size={16}
                  className="animate-spin"
                  aria-hidden="true"
                />
                Submitting request...
              </>
            ) : (
              <>
                Submit membership request
                <ArrowRight size={16} aria-hidden="true" />
              </>
            )}
          </Button>

          <p className="text-muted-foreground text-xs leading-5">
            Your request will be reviewed by the selected organisation's
            administrators. Trainer eligibility, where applicable, is reviewed
            separately.
          </p>
        </Card>
      ) : null}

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
    </section>
  );
}
