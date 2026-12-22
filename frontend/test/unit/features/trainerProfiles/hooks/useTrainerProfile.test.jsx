import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store.js";
import { useMyTrainerProfiles } from "@/features/trainerProfiles/hooks/useTrainerProfile.js";
import { getMyTrainerProfile } from "@/features/trainerProfiles/api/trainerProfiles.api.js";
vi.mock("@/features/trainerProfiles/api/trainerProfiles.api.js", () => ({
  getMyTrainerProfile: vi.fn(),
  updateMyProfessionalDetails: vi.fn(),
  updateMyTrainerAvailability: vi.fn()
}));
afterEach(cleanup);
const membership = (id, role = "trainer", status = "approved") => ({
  role,
  status,
  organization: { id, status: "active" }
});
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ status: "authenticated", user: { id: "a" } });
});
describe("per-organization trainer profile queries", () => {
  it("loads all accessible trainer organizations with independent results and errors", async () => {
    getMyTrainerProfile.mockImplementation(async (id) => {
      if (id === "broken") throw new Error("Unavailable");
      return { approval: { status: id === "one" ? "approved" : "pending" } };
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    const wrapper = ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () =>
        useMyTrainerProfiles([
          membership("one"),
          membership("two"),
          membership("broken"),
          membership("pending", "trainer", "pending"),
          membership("trainee", "trainee")
        ]),
      { wrapper }
    );
    await waitFor(() => expect(result.current.broken.isError).toBe(true));
    expect(result.current.one.data.approval.status).toBe("approved");
    expect(result.current.two.data.approval.status).toBe("pending");
    expect(Object.keys(result.current)).toEqual(["one", "two", "broken"]);
    expect(getMyTrainerProfile).toHaveBeenCalledTimes(3);
    client.clear();
  });
});
