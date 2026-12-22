/** Account navigation uses backend membership records; local drafts never grant access. */
export const JOURNEY_PATHS = ["individual", "organization"];
export const validJourneyPath = (value) =>
  JOURNEY_PATHS.includes(value) ? value : null;
export const applyUrl = (path, organizationId) => {
  const params = new URLSearchParams();
  if (validJourneyPath(path)) params.set("path", path);
  if (organizationId) params.set("organizationId", organizationId);
  return `/workspace/apply${params.size ? `?${params}` : ""}`;
};
export const journeyUrl = (organizationId) =>
  `/workspace/journey${organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ""}`;

/** An approved membership in an inactive organisation still blocks a second approved membership. */
export function getAccountJourney(memberships = []) {
  const approved = memberships.filter(
    (item) => item.status === "approved" && !item.endedAt
  );
  const active = approved.filter(
    (item) => item.organization?.status === "active"
  );
  const pending = memberships.filter(
    (item) =>
      item.status === "pending" &&
      !item.endedAt &&
      item.organization?.status !== "rejected"
  );
  return {
    approved,
    active,
    pending,
    canApply: approved.length === 0
  };
}

/** Friendly, independent membership, organisation and trainer-review states. */
export function describeJourney(entry) {
  const states = {
    "organization-application-pending": [
      "Organisation review",
      "warning",
      "Your organisation application is with the platform team. Organisation management opens after approval."
    ],
    "organization-application-rejected": [
      "Application not approved",
      "danger",
      "Review the decision below before deciding what to do next."
    ],
    "membership-pending": [
      "Membership review",
      "warning",
      "Your request is with the organisation administrator. Your account and application stay available while you wait."
    ],
    "membership-rejected": [
      "Request not approved",
      "danger",
      "Review the organisation's decision. You can prepare a new request when you are ready."
    ],
    "membership-suspended": [
      "Membership suspended",
      "danger",
      "Contact your organisation administrator to discuss restoring access."
    ],
    "membership-ended": [
      "Membership ended",
      "neutral",
      "This membership is part of your history. You may apply again if you have no other approved membership."
    ],
    "organization-unavailable": [
      "Organisation access unavailable",
      "warning",
      "Your organisation is not currently available. Your account and membership history remain accessible."
    ],
    "organization-approved": [
      "Organisation approved",
      "success",
      "Your organisation workspace is ready. You can manage people, courses and training."
    ],
    "membership-approved": [
      "Membership approved",
      "success",
      "You can enter your learning workspace and access your assigned training."
    ],
    "trainer-eligible": [
      "Trainer verified",
      "success",
      "Your membership and trainer eligibility are approved."
    ],
    "trainer-eligibility-pending": [
      "Trainer verification",
      "warning",
      "Your membership is approved. Complete your trainer profile and follow the separate eligibility review."
    ],
    "trainer-eligibility-rejected": [
      "Trainer verification not approved",
      "danger",
      "Your membership and trainer eligibility are separate. Review your trainer profile and the decision."
    ],
    "trainer-eligibility-suspended": [
      "Trainer eligibility suspended",
      "danger",
      "Your organisation can explain what is needed to restore trainer eligibility."
    ],
    "trainer-status-loading": [
      "Checking trainer verification",
      "neutral",
      "Loading your organisation's latest trainer decision."
    ],
    "trainer-status-error": [
      "Trainer status unavailable",
      "warning",
      "Your membership is available, but trainer verification could not be checked. Retry the status check."
    ]
  };
  const [title, tone, description] = states[entry.kind] ?? [
    "Status unavailable",
    "neutral",
    "Refresh your journey to check its latest status."
  ];
  return { title, tone, description };
}
