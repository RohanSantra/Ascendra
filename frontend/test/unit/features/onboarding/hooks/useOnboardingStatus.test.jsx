import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/stores/auth.store.js";

const { useMyMemberships, useMyTrainerProfile } = vi.hoisted(() => ({
  useMyMemberships: vi.fn(),
  useMyTrainerProfile: vi.fn()
}));

vi.mock("@/features/memberships/hooks/useMyMemberships.js", () => ({
  useMyMemberships
}));

vi.mock("@/features/trainerProfiles/hooks/useTrainerProfile.js", () => ({
  useMyTrainerProfile
}));

import { useOnboardingStatus } from "@/features/onboarding/hooks/useOnboardingStatus.js";

const memberships = [
  {
    role: "trainee",
    status: "approved",
    organization: { id: "org-approved", status: "active", name: "Approved" }
  },
  {
    role: "trainer",
    status: "pending",
    organization: { id: "org-pending", status: "active", name: "Pending" }
  }
];

describe("useOnboardingStatus", () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: "user-1" },
      accessToken: "test-token",
      status: "authenticated"
    });
    useMyMemberships.mockReturnValue({
      data: memberships,
      isPending: false,
      isLoading: false,
      isError: false,
      refetch: vi.fn()
    });
    useMyTrainerProfile.mockReturnValue({
      data: null,
      isPending: false,
      isError: false,
      refetch: vi.fn()
    });
  });

  it("uses the selected organisation instead of an unrelated membership", () => {
    const { result } = renderHook(() => useOnboardingStatus("org-pending"));

    expect(result.current.kind).toBe("membership-pending");
    expect(result.current.membership.organization.id).toBe("org-pending");
  });

  it("does not choose a global status when no organisation is selected", () => {
    const { result } = renderHook(() => useOnboardingStatus());

    expect(result.current.kind).toBe("organization-not-selected");
    expect(result.current.membership).toBeNull();
    expect(result.current.memberships).toHaveLength(2);
  });

  it("does not fall back to an unrelated approved membership for an unknown selection", () => {
    const { result } = renderHook(() => useOnboardingStatus("org-other"));
    expect(result.current.kind).toBe("membership-not-requested");
    expect(result.current.membership).toBeNull();
  });

  it("does not treat an individual membership as an organization application", () => {
    const { result } = renderHook(() =>
      useOnboardingStatus("org-approved", { path: "organization" })
    );
    expect(result.current.membership).toBeNull();
    expect(result.current.kind).toBe("membership-not-requested");
  });
});
