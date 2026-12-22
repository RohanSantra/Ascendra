import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkspaceNavigation } from "@/components/shared/WorkspaceNavigation.jsx";
import { AuditLogsPage } from "@/features/auditLogs/index.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

const access = vi.hoisted(() => ({ current: {} }));
vi.mock("@/features/notifications/hooks/useNotifications.js", () => ({
  useUnreadNotificationCount: () => ({ data: 0, isError: false })
}));
vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({
    useCurrentOrganizationMembership: () => access.current
  })
);

afterEach(() => {
  cleanup();
  useOrganizationStore.getState().clearSelectedOrganization();
});

beforeEach(() => {
  access.current = {
    role: "admin",
    membership: { role: "admin" },
    isPlatformAdmin: true
  };
});

describe("WorkspaceNavigation audit logs", () => {
  it("finds pages inside closed sections and searches section names", () => {
    render(
      <MemoryRouter>
        <WorkspaceNavigation />
      </MemoryRouter>
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Communication & governance" })
    );
    expect(
      screen.queryByRole("link", { name: "Audit logs" })
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search workspace navigation"), {
      target: { value: "audit" }
    });
    expect(screen.getByRole("link", { name: "Audit logs" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Search workspace navigation"), {
      target: { value: "Course studio" }
    });
    expect(
      screen.getByRole("link", { name: "Curriculum builder" })
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText("Search workspace navigation"), {
      target: { value: "no-such-destination" }
    });
    expect(screen.getByRole("status")).toHaveTextContent("No matching pages");
  });

  it.each([{ collapsed: false }, { collapsed: true }, { mobile: true }])(
    "renders every admin destination and marks audit logs active with %j",
    (props) => {
      render(
        <MemoryRouter initialEntries={["/workspace/audit-logs"]}>
          <WorkspaceNavigation {...props} />
        </MemoryRouter>
      );
      const link = screen.getByRole("link", { name: "Audit logs" });
      expect(link).toHaveAttribute("href", "/workspace/audit-logs");
      expect(link).toHaveAttribute("aria-current", "page");
      expect(link.querySelector("svg")).toBeInTheDocument();
    }
  );

  it("opens the audit page from the mobile menu and closes the drawer", () => {
    useOrganizationStore.getState().setSelectedOrganizationId("organization-1");
    const onNavigate = vi.fn();
    render(
      <MemoryRouter initialEntries={["/workspace"]}>
        <WorkspaceNavigation mobile onNavigate={onNavigate} />
        <Routes>
          <Route path="/workspace" element={<p>Overview</p>} />
          <Route path="/workspace/audit-logs" element={<AuditLogsPage />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("link", { name: "Audit logs" }));
    expect(onNavigate).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("heading", { name: "Audit logs" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Select an organi[sz]ation/ })
    ).toBeInTheDocument();
  });

  it.each(["trainer", "trainee", null])("hides audit logs for %s", (role) => {
    access.current = {
      role,
      membership: role ? { role } : null,
      isPlatformAdmin: true
    };
    render(
      <MemoryRouter>
        <WorkspaceNavigation />
      </MemoryRouter>
    );
    expect(
      screen.queryByRole("link", { name: "Audit logs" })
    ).not.toBeInTheDocument();
  });

  it("asks for organization selection when none is selected", () => {
    render(<AuditLogsPage />);
    expect(
      screen.getByRole("heading", { name: /Select an organi[sz]ation/ })
    ).toBeInTheDocument();
  });
});
