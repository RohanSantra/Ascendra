import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOnboardingProgress } from "@/features/onboarding/hooks/useOnboardingProgress.js";
import {
  readOnboardingProgress,
  writeOnboardingProgress
} from "@/features/onboarding/utils/onboardingProgress.js";

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ user: { id: "a" }, status: "authenticated" });
});
describe("local onboarding progress", () => {
  it("restores a local draft without querying or deriving backend status", () => {
    writeOnboardingProgress(
      {
        path: "individual",
        step: 1,
        draft: { selectedOrganizationId: "org-a", role: "trainer" }
      },
      "a"
    );
    const { result } = renderHook(() => useOnboardingProgress());
    expect(result.current).toMatchObject({
      path: "individual",
      step: 1,
      draft: { selectedOrganizationId: "org-a" }
    });
    expect(result.current).not.toHaveProperty("status");
  });
  it("does not persist approval claims or submission flags even in local state", () => {
    const { result } = renderHook(() => useOnboardingProgress());
    act(() =>
      result.current.updateDraft({
        role: "trainer",
        membershipRequestSubmitted: true,
        status: "approved",
        trainerProfileUpdated: true
      })
    );
    expect(result.current.draft).toEqual({ role: "trainer" });
  });
  it("can discard a local journey without any backend dependency", () => {
    writeOnboardingProgress(
      {
        path: "organization",
        step: 1,
        draft: { selectedOrganizationId: "submitted-org" }
      },
      "a"
    );
    const { result } = renderHook(() => useOnboardingProgress());
    act(() => {
      expect(result.current.discardDraft()).toBe(true);
    });
    expect(result.current.path).toBeNull();
    expect(readOnboardingProgress("a")).toBeNull();
  });
  it("an explicit organization journey does not inherit another organization’s draft", () => {
    writeOnboardingProgress(
      {
        path: "individual",
        step: 2,
        draft: { selectedOrganizationId: "org-a", role: "trainer" }
      },
      "a"
    );
    const { result, rerender } = renderHook(
      ({ id }) =>
        useOnboardingProgress({ organizationId: id, path: "individual" }),
      { initialProps: { id: "org-a" } }
    );
    expect(result.current.step).toBe(2);
    rerender({ id: "org-b" });
    expect(result.current).toMatchObject({
      step: 1,
      draft: { selectedOrganizationId: "org-b" }
    });
    expect(result.current.draft).not.toHaveProperty("role");
  });
  it("switching accounts never carries the previous account’s draft", () => {
    const { result } = renderHook(() => useOnboardingProgress());
    act(() => result.current.updateDraft({ selectedOrganizationId: "org-a" }));
    act(() => useAuthStore.setState({ user: { id: "b" } }));
    expect(result.current.draft).toEqual({});
  });
});
