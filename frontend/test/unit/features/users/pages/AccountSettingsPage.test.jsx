import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { AccountSettingsPage } from "@/features/users/pages/AccountSettingsPage.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { useThemeStore } from "@/stores/theme.store.js";
import { apiClient } from "@/lib/api/apiClient.js";
const mocks = vi.hoisted(() => ({ signOut: vi.fn(), signOutAll: vi.fn() }));
vi.mock("@/features/auth/hooks/useAuthActions.js", () => ({
  useAuthActions: () => mocks
}));
vi.mock("@/components/shared/ProfilePicture.jsx", () => ({
  ProfileAvatar: () => <span>AT</span>,
  ProfilePictureSettings: () => <p>Fast profile upload</p>
}));
vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: { get: vi.fn(), put: vi.fn() }
}));
const preferences = {
  inApp: true,
  email: true,
  learning: true,
  support: true,
  announcements: true
};
beforeEach(() => {
  useAuthStore.setState({
    user: {
      id: "user-a",
      email: "ada@example.test",
      firstName: "Ada",
      lastName: "Trainer",
      platformRole: "user",
      status: "active"
    }
  });
  useThemeStore.getState().setTheme("system");
  mocks.signOut.mockReset().mockResolvedValue(undefined);
  mocks.signOutAll.mockReset().mockResolvedValue(undefined);
  apiClient.get.mockReset().mockResolvedValue({ data: { data: preferences } });
  apiClient.put.mockReset().mockResolvedValue({ data: { data: preferences } });
});
afterEach(cleanup);
function setup(section = "overview") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[`/workspace/account-settings?section=${section}`]}
      >
        <Routes>
          <Route
            path="/workspace/account-settings"
            element={<AccountSettingsPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
describe("account settings hub", () => {
  it("shows real account details and linked section navigation", async () => {
    setup();
    const nav = screen.getByRole("navigation", {
      name: "Account settings sections"
    });
    expect(
      within(nav).getByRole("link", { name: /Account overview/ })
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Not provided")).toBeInTheDocument();
    await userEvent.click(
      within(nav).getByRole("link", { name: /Profile & documents/ })
    );
    expect(
      screen.getByRole("link", { name: "Manage documents" })
    ).toHaveAttribute("href", "/workspace/professional-profile");
    expect(screen.queryByText("Account details")).not.toBeInTheDocument();
  });
  it("opens directly at appearance and persists a theme choice", async () => {
    setup("appearance");
    await userEvent.click(screen.getByRole("button", { name: /Dark/ }));
    expect(useThemeStore.getState().theme).toBe("dark");
    expect(screen.getByRole("button", { name: /Dark/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
  it("loads and saves real notification preferences without a second page header", async () => {
    setup("notifications");
    const email = await screen.findByRole("checkbox", {
      name: /^Email notifications/
    });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    await userEvent.click(email);
    await userEvent.click(
      screen.getByRole("button", { name: "Save preferences" })
    );
    await vi.waitFor(() =>
      expect(apiClient.put).toHaveBeenCalledWith(
        "/account/notification-preferences",
        { ...preferences, email: false }
      )
    );
  });
  it("confirms before signing out every session", async () => {
    setup("security");
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out everywhere" })
    );
    expect(mocks.signOutAll).not.toHaveBeenCalled();
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Sign out all sessions"
      })
    );
    await vi.waitFor(() => expect(mocks.signOutAll).toHaveBeenCalledTimes(1));
  });
  it("offers a sign-out action for this browser", async () => {
    setup("security");
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out this browser" })
    );
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
  it("opens profile-picture controls in a secondary panel", async () => {
    setup();
    await userEvent.click(
      screen.getByRole("button", { name: "Change profile picture" })
    );
    expect(
      within(screen.getByRole("dialog")).getByText("Fast profile upload")
    ).toBeInTheDocument();
  });
  it("keeps platform accounts out of tenant-only settings", () => {
    useAuthStore.setState({
      user: { id: "admin", platformRole: "platform_admin", status: "active" }
    });
    setup("profile");
    const nav = screen.getByRole("navigation", {
      name: "Account settings sections"
    });
    expect(
      within(nav).queryByRole("link", { name: /Profile & documents/ })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "View memberships" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Account details")).toBeInTheDocument();
  });
});
