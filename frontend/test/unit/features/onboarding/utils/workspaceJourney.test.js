import { describe, expect, it } from "vitest";
import {
  applyUrl,
  describeJourney,
  getAccountJourney,
  journeyUrl
} from "@/features/onboarding/utils/workspaceJourney.js";
describe("account journey policy", () => {
  const member = (status, orgStatus = "active", extra = {}) => ({
    status,
    organization: { id: "org", status: orgStatus },
    ...extra
  });
  it("permits an application before approval, including when other requests are pending", () => {
    expect(getAccountJourney()).toMatchObject({
      canApply: true,
      active: [],
      pending: []
    });
    expect(
      getAccountJourney([member("pending"), member("pending")])
    ).toMatchObject({
      canApply: true,
      pending: [expect.any(Object), expect.any(Object)]
    });
  });
  it("blocks another application for approved membership even if its organisation is unavailable", () => {
    expect(getAccountJourney([member("approved")])).toMatchObject({
      canApply: false,
      active: [expect.any(Object)]
    });
    expect(getAccountJourney([member("approved", "suspended")])).toMatchObject({
      canApply: false,
      active: []
    });
  });
  it("keeps ended, rejected and suspended records as history without granting access", () => {
    const records = [
      member("approved", "active", { endedAt: "2026-11-01" }),
      member("rejected"),
      member("suspended")
    ];
    expect(getAccountJourney(records)).toMatchObject({
      canApply: true,
      active: [],
      approved: []
    });
  });
  it("distinguishes organisation, membership and trainer decisions", () => {
    expect(describeJourney({ kind: "membership-approved" }).title).toBe(
      "Membership approved"
    );
    expect(
      describeJourney({ kind: "trainer-eligibility-pending" }).description
    ).toContain("membership is approved");
    expect(
      describeJourney({ kind: "organization-application-pending" }).title
    ).toBe("Organisation review");
    expect(describeJourney({ kind: "trainer-status-error" }).tone).toBe(
      "warning"
    );
  });
  it("builds canonical account destinations with escaped parameters", () => {
    expect(applyUrl("individual", "org")).toBe(
      "/workspace/apply?path=individual&organizationId=org"
    );
    expect(applyUrl("unknown")).toBe("/workspace/apply");
    expect(journeyUrl("a&b")).toBe("/workspace/journey?organizationId=a%26b");
  });
});
