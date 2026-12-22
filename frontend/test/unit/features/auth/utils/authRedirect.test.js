import { describe, expect, it } from "vitest";

import { getSafeAuthDestination } from "@/features/auth/utils/authRedirect.js";

describe("getSafeAuthDestination", () => {
  it("preserves invitation and onboarding destinations with query strings", () => {
    expect(
      getSafeAuthDestination({
        pathname: "/accept-invitation",
        search: "?token=invite",
        hash: "#accept"
      })
    ).toEqual({
      pathname: "/accept-invitation",
      search: "?token=invite",
      hash: "#accept"
    });
    expect(getSafeAuthDestination({ pathname: "/get-started" })).toEqual({
      pathname: "/get-started",
      search: "",
      hash: ""
    });
  });

  it("rejects external and unsupported destinations", () => {
    expect(getSafeAuthDestination({ pathname: "//example.com" })).toBeNull();
    expect(getSafeAuthDestination({ pathname: "/forgot-password" })).toBeNull();
  });
});
