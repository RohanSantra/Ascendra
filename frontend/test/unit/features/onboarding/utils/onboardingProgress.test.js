import { beforeEach, describe, expect, it } from "vitest";

import {
  claimAnonymousOnboardingProgress,
  getOnboardingStorageKey,
  readOnboardingProgress,
  writeOnboardingProgress
} from "@/features/onboarding/utils/onboardingProgress.js";

describe("onboarding progress persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("restores the canonical step and only allow-listed draft values", () => {
    writeOnboardingProgress(
      {
        path: "organization",
        step: 1,
        draft: {
          role: "trainer",
          selectedOrganizationId: "org-1",
          password: "must-not-persist",
          organization: {
            name: "Example",
            contactEmail: "contact@example.com",
            accessToken: "must-not-persist"
          }
        }
      },
      "user-1"
    );

    expect(readOnboardingProgress("user-1")).toMatchObject({
      path: "organization",
      step: 1,
      draft: {
        role: "trainer",
        selectedOrganizationId: "org-1",
        organization: {
          name: "Example",
          contactEmail: "contact@example.com"
        }
      }
    });
    expect(
      localStorage.getItem(getOnboardingStorageKey("user-1"))
    ).not.toContain("must-not-persist");
  });

  it("claims anonymous progress without replacing an account's existing journey", () => {
    writeOnboardingProgress({
      path: "organization",
      step: 1,
      draft: {
        organization: { name: "Anonymous organization" }
      }
    });
    writeOnboardingProgress(
      {
        path: "individual",
        step: 2,
        draft: { role: "trainer" }
      },
      "user-1"
    );

    const claimed = claimAnonymousOnboardingProgress("user-1");

    expect(claimed).toMatchObject({
      path: "individual",
      step: 2,
      draft: {
        role: "trainer",
        organization: { name: "Anonymous organization" }
      }
    });
    expect(readOnboardingProgress()).toBeNull();
    expect(readOnboardingProgress("user-1")).toMatchObject({
      path: claimed.path,
      step: claimed.step,
      draft: claimed.draft
    });
  });
});
