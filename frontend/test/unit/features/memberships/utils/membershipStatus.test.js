import { describe, expect, it } from "vitest";
import { resolveMembershipStatus } from "@/features/memberships/utils/membershipStatus.js";

const member = (id, status, role = "trainee", orgStatus = "active") => ({
  id,
  role,
  status,
  organization: { id, status: orgStatus }
});
describe("independent organization membership statuses", () => {
  it("keeps pending, approved, rejected and suspended records independent regardless of order", () => {
    const records = [
      member("a", "approved"),
      member("b", "pending"),
      member("c", "rejected"),
      member("d", "suspended")
    ];
    for (const order of [records, records.toReversed()]) {
      const results = Object.fromEntries(
        order.map((record) => [record.id, resolveMembershipStatus(record).kind])
      );
      expect(results).toEqual({
        a: "membership-approved",
        b: "membership-pending",
        c: "membership-rejected",
        d: "membership-suspended"
      });
    }
  });
  it("separates organization approval from membership approval", () => {
    const result = resolveMembershipStatus(
      member("a", "approved", "admin", "suspended")
    );
    expect(result).toMatchObject({
      membershipStatus: "approved",
      organizationStatus: "suspended",
      canEnterWorkspace: false
    });
  });
  it("does not let a trainer lookup failure affect another trainer organization", () => {
    expect(
      resolveMembershipStatus(member("a", "approved", "trainer"), {
        isError: true
      }).kind
    ).toBe("trainer-status-error");
    expect(
      resolveMembershipStatus(member("b", "approved", "trainer"), {
        data: { approval: { status: "approved" } }
      }).kind
    ).toBe("trainer-eligible");
    expect(
      resolveMembershipStatus(member("c", "approved", "trainer"), {
        data: { approval: { status: "pending" } }
      }).kind
    ).toBe("trainer-eligibility-pending");
  });
  it("retains a pending organization application beside unrelated active membership", () => {
    expect(
      resolveMembershipStatus(member("a", "pending", "admin", "pending")).kind
    ).toBe("organization-application-pending");
    expect(resolveMembershipStatus(member("b", "approved")).kind).toBe(
      "membership-approved"
    );
  });
  it.each(["suspended", "approved"])(
    "marks formally ended %s records as reapplication-only",
    (status) => {
      expect(
        resolveMembershipStatus({
          ...member("a", status),
          endedAt: "2026-11-21T00:00:00Z"
        })
      ).toMatchObject({
        membershipStatus: "ended",
        kind: "membership-ended",
        nextAction: "reapply",
        canEnterWorkspace: false
      });
    }
  );
});
