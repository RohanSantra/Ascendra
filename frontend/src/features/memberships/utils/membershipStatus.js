const TRAINER_STATES = new Set([
  "pending",
  "approved",
  "rejected",
  "suspended"
]);

export function canEnterOrganization(membership) {
  return (
    membership?.status === "approved" &&
    !membership.endedAt &&
    membership.organization?.status === "active"
  );
}

/** Resolve one record only. No status in another organization can override it. */
export function resolveMembershipStatus(membership, trainerQuery) {
  const organization = membership.organization;
  const base = {
    membership,
    organization,
    membershipStatus: membership.endedAt ? "ended" : membership.status,
    organizationStatus: organization?.status ?? "unavailable",
    path: membership.role === "admin" ? "organization" : "individual",
    trainerProfile: null,
    trainerStatus: null,
    canEnterWorkspace: canEnterOrganization(membership)
  };
  const result = (kind, nextAction, extra = {}) => ({
    ...base,
    kind,
    nextAction,
    ...extra
  });
  if (!organization)
    return result("organization-unavailable", "contact-organization");
  if (membership.role === "admin" && organization.status === "pending")
    return result(
      "organization-application-pending",
      "wait-for-organization-review"
    );
  if (membership.role === "admin" && organization.status === "rejected")
    return result("organization-application-rejected", "review-rejection");
  if (["suspended", "deactivated"].includes(organization.status))
    return result("organization-unavailable", "contact-organization");
  if (membership.endedAt) return result("membership-ended", "reapply");
  if (membership.status === "pending")
    return result("membership-pending", "wait-for-membership-review");
  if (membership.status === "rejected")
    return result("membership-rejected", "review-rejection");
  if (membership.status === "suspended")
    return result("membership-suspended", "contact-organization");
  if (!canEnterOrganization(membership))
    return result("organization-unavailable", "contact-organization");
  if (membership.role === "admin")
    return result("organization-approved", "enter-workspace");
  if (membership.role !== "trainer")
    return result("membership-approved", "enter-workspace");
  if (!trainerQuery || trainerQuery.isPending)
    return result("trainer-status-loading", null);
  const trainerStatus = trainerQuery.data?.approval?.status;
  if (trainerQuery.isError || !TRAINER_STATES.has(trainerStatus))
    return result("trainer-status-error", "retry");
  const kind =
    trainerStatus === "approved"
      ? "trainer-eligible"
      : `trainer-eligibility-${trainerStatus}`;
  return result(
    kind,
    trainerStatus === "approved"
      ? "enter-workspace"
      : trainerStatus === "pending"
        ? "wait-for-trainer-review"
        : trainerStatus === "suspended"
          ? "contact-organization"
          : "review-rejection",
    { trainerProfile: trainerQuery.data, trainerStatus }
  );
}
