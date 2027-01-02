import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { DemoExplorerPage } from "@/features/demo/pages/DemoExplorerPage.jsx";
import { useAuthStore } from "@/stores/auth.store.js";

const mocks = vi.hoisted(() => ({
  getDemoConfiguration: vi.fn(),
  getDemoAccounts: vi.fn(),
  getRecommendedDemoAccounts: vi.fn(),
  startDemoSession: vi.fn()
}));

vi.mock("@/features/demo/api/demo.api.js", () => mocks);

const account = {
  id: "507f1f77bcf86cd799439011",
  name: "Ari Learner",
  email: "ari@example.test",
  role: "trainee",
  roleLabel: "Trainee",
  recommendation: "Best for exploring courses, progress and certificates.",
  organization: {
    id: "507f1f77bcf86cd799439012",
    name: "Sample Academy",
    slug: "sample-academy"
  }
};

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, status: "anonymous" });
  mocks.getDemoConfiguration.mockResolvedValue({
    enabled: true,
    roles: {
      platform_admin: false,
      organization_admin: false,
      trainer: false,
      trainee: true
    },
    entryPoints: { landing: true },
    organizations: [account.organization]
  });
  mocks.getDemoAccounts.mockResolvedValue({
    items: [account],
    page: 1,
    limit: 12,
    total: 1,
    totalPages: 1
  });
  mocks.getRecommendedDemoAccounts.mockResolvedValue({
    items: [account],
    enabled: true
  });
  mocks.startDemoSession.mockResolvedValue({
    user: {
      id: account.id,
      firstName: "Ari",
      lastName: "Learner",
      email: account.email,
      platformRole: "user",
      isDemoSession: true,
      demoRole: "trainee",
      demoOrganizationId: account.organization.id
    },
    accessToken: "memory-only-demo-access-token"
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderExplorer() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/demo"]}>
        <Routes>
          <Route path="/demo" element={<DemoExplorerPage />} />
          <Route path="/workspace" element={<h1>Demo workspace opened</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("DemoExplorerPage", () => {
  it("shows recommendations and opens a demo account with the returned session", async () => {
    const user = userEvent.setup();
    renderExplorer();

    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("navigation", { name: "Main navigation" })
    ).toBeEmptyDOMElement();
    expect(
      within(header).queryByRole("button", { name: "Platform" })
    ).not.toBeInTheDocument();
    expect(
      within(header).queryByRole("link", { name: "Solutions" })
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        name: "Find a workspace to explore"
      })
    ).toBeInTheDocument();
    expect((await screen.findAllByText("Ari Learner")).length).toBeGreaterThan(
      0
    );
    expect(screen.getAllByText("Sample Academy").length).toBeGreaterThan(0);

    await user.click(
      screen.getAllByRole("button", { name: /Open learner/i })[0]
    );
    expect(
      await screen.findByRole("heading", { name: "Demo workspace opened" })
    ).toBeInTheDocument();
    expect(mocks.startDemoSession).toHaveBeenCalledWith(account.id);
    expect(useAuthStore.getState().user.isDemoSession).toBe(true);
  });

  it("navigates platform administrator demo logins to /workspace/demo-admin", async () => {
    const adminAccount = {
      id: "507f1f77bcf86cd799439022",
      name: "Demo Platform Admin",
      email: "platform-demo@demo.ascendra.invalid",
      role: "platform_admin",
      roleLabel: "Platform administrator",
      recommendation:
        "Best for exploring the platform administration experience.",
      organization: null
    };
    mocks.getDemoConfiguration.mockResolvedValue({
      enabled: true,
      roles: {
        platform_admin: true,
        organization_admin: false,
        trainer: false,
        trainee: false
      },
      entryPoints: { landing: true },
      organizations: []
    });
    mocks.getDemoAccounts.mockResolvedValue({
      items: [adminAccount],
      page: 1,
      limit: 12,
      total: 1,
      totalPages: 1
    });
    mocks.getRecommendedDemoAccounts.mockResolvedValue({
      items: [adminAccount],
      enabled: true
    });
    mocks.startDemoSession.mockResolvedValue({
      user: {
        id: adminAccount.id,
        firstName: "Demo",
        lastName: "Platform Admin",
        email: adminAccount.email,
        platformRole: "platform_admin",
        isDemoSession: true,
        demoRole: "platform_admin",
        demoOrganizationId: null
      },
      accessToken: "memory-only-demo-admin-token"
    });

    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } }
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/demo"]}>
          <Routes>
            <Route path="/demo" element={<DemoExplorerPage />} />
            <Route
              path="/workspace/demo-admin"
              element={<h1>Demo platform admin opened</h1>}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await user.click(
      (await screen.findAllByRole("button", { name: /Open workspace/i }))[0]
    );
    expect(
      await screen.findByRole("heading", { name: "Demo platform admin opened" })
    ).toBeInTheDocument();
  });
});
