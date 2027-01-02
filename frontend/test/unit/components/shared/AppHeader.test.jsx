import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { MemoryRouter } from "react-router";

const mocks = vi.hoisted(() => ({
  user: { isDemoSession: false },
  getDemoConfiguration: vi.fn()
}));

vi.mock("@/features/demo/api/demo.api.js", () => ({
  getDemoConfiguration: mocks.getDemoConfiguration
}));
vi.mock("@/stores/auth.store.js", () => ({
  useAuthStore: (selector) => selector({ user: mocks.user })
}));
vi.mock("@/stores/organization.store.js", () => ({
  useOrganizationStore: (selector) => selector({ selectedOrganizationId: null })
}));
vi.mock("@/stores/workspaceScope.store.js", () => ({
  useWorkspaceScope: () => ({ isPlatformWorkspace: false })
}));
vi.mock("@/app/router/pageNavigationContext.js", () => ({
  getWorkspacePageNavigationContext: () => ({
    backPath: null,
    nested: false,
    home: "/workspace",
    scope: "Workspace",
    title: "Dashboard"
  })
}));
vi.mock("@/features/navigation/components/WorkspaceSearchTrigger.jsx", () => ({
  WorkspaceSearchTrigger: () => null
}));
vi.mock("@/components/shared/AccountMenu.jsx", () => ({
  AccountMenu: () => null
}));
vi.mock("@/components/shared/ThemeToggle.jsx", () => ({
  ThemeToggle: () => null
}));
vi.mock("@/components/shared/NotificationDropdown.jsx", () => ({
  NotificationDropdown: () => null
}));
vi.mock("@/components/shared/OrganizationSwitcher.jsx", () => ({
  OrganizationSwitcher: () => null
}));

import { AppHeader } from "@/components/shared/AppHeader.jsx";

afterEach(cleanup);

describe("workspace demo header action", () => {
  beforeEach(() => {
    mocks.user = { isDemoSession: false };
    mocks.getDemoConfiguration.mockReset();
    mocks.getDemoConfiguration.mockResolvedValue({
      enabled: true,
      entryPoints: { workspace: true }
    });
  });

  it("shows one configured demo entry in the shared workspace header", async () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    const link = await screen.findByRole("link", { name: "Explore demo" });
    expect(link).toHaveAttribute("href", "/demo");
    expect(document.querySelectorAll('a[href="/demo"]')).toHaveLength(1);
  });

  it("keeps the page title readable when header space is constrained", () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(breadcrumb).getByText("Dashboard")).toHaveClass(
      "truncate",
      "whitespace-nowrap"
    );
    expect(breadcrumb).toHaveClass("md:min-w-[8rem]");
    expect(breadcrumb.querySelector('a[href="/workspace"]')).toHaveClass(
      "min-[1680px]:inline"
    );
  });

  it("uses the global switch action for demo sessions without repeating it in pages", () => {
    mocks.user = { isDemoSession: true, demoRole: "trainer" };

    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("link", { name: "Switch demo account" })
    ).toHaveAttribute("href", "/demo");
    expect(mocks.getDemoConfiguration).not.toHaveBeenCalled();
  });

  it("measures the platform demo header without throwing", () => {
    mocks.user = { isDemoSession: true, demoRole: "platform_admin" };

    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("banner", { name: "Demo platform workspace header" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Switch demo account" })
    ).toHaveAttribute("href", "/demo");
  });

  it("hides the action when the workspace entry point is disabled", async () => {
    mocks.getDemoConfiguration.mockImplementation(async () => ({
      enabled: true,
      entryPoints: { workspace: false }
    }));

    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(mocks.getDemoConfiguration).toHaveBeenCalledOnce()
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Explore demo" })
      ).not.toBeInTheDocument()
    );
  });
});
