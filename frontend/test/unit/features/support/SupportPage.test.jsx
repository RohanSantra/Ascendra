import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { useAuthStore } from "@/stores/auth.store.js";
import { SupportPage } from "@/features/support/SupportPage.jsx";

const mocks = vi.hoisted(() => ({
  membership: {},
  get: vi.fn()
}));

vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({
    useCurrentOrganizationMembership: () => mocks.membership
  })
);

vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: {
    get: (...args) => mocks.get(...args),
    post: vi.fn(),
    patch: vi.fn()
  }
}));

beforeEach(() => {
  mocks.get.mockReset();
  mocks.get.mockResolvedValue({
    data: {
      data: [],
      meta: { page: 1, limit: 15, total: 0, totalPages: 0 }
    }
  });
});

afterEach(cleanup);

function setup(membership, user, path = "/workspace/support") {
  mocks.membership = membership;
  useAuthStore.setState({ user });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SupportPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("support workspace role defaults", () => {
  it("opens platform administrators on the support inbox without a create action", async () => {
    setup(
      {
        organizationId: null,
        role: null,
        isPlatformAdmin: true,
        isPending: false
      },
      { id: "platform-admin", platformRole: "platform_admin" }
    );

    expect(
      screen.queryByRole("button", { name: "Report a problem" })
    ).not.toBeInTheDocument();

    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        "/support/cases",
        expect.objectContaining({
          params: expect.objectContaining({
            scope: "platform",
            queue: "inbox"
          })
        })
      )
    );
  });

  it("keeps report creation available to organization requesters", () => {
    setup(
      {
        organizationId: "org-a",
        role: "trainee",
        isPlatformAdmin: false,
        isPending: false
      },
      { id: "trainee" }
    );

    expect(
      screen.getByRole("button", { name: "Report a problem" })
    ).toBeInTheDocument();
  });
});
