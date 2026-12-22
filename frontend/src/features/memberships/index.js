/**
 * Public exports for the memberships feature.
 *
 * Exposes membership data, request operations and user-facing pages.
 */

export {
  approveOrganizationMembership,
  getMyMemberships,
  getPendingMemberships,
  getOrganizationMembers,
  rejectOrganizationMembership,
  requestOrganizationMembership,
  suspendOrganizationMembership,
  endOrganizationMembership
} from "./api/memberships.api.js";

export {
  membershipQueryKeys,
  useApproveOrganizationMembership,
  useMyMemberships,
  usePendingMemberships,
  useOrganizationMembers,
  useRejectOrganizationMembership,
  useRequestOrganizationMembership,
  useSuspendOrganizationMembership,
  useEndOrganizationMembership
} from "./hooks/useMyMemberships.js";

export { OrganizationMembersPage } from "./pages/OrganizationMembersPage.jsx";

export { useCurrentOrganizationMembership } from "./hooks/useCurrentOrganizationMembership.js";
export { useMembershipOverview } from "./hooks/useMembershipOverview.js";
export {
  resolveMembershipStatus,
  canEnterOrganization
} from "./utils/membershipStatus.js";

export {
  membershipRequestSchema,
  pendingMembershipQuerySchema,
  rejectMembershipSchema
} from "./schemas/membership.schema.js";

export { MyMembershipsPage } from "./pages/MyMembershipsPage.jsx";
export { MembershipRequestsPage } from "./pages/MembershipRequestsPage.jsx";
