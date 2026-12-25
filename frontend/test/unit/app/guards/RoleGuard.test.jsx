import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

import { useAuthStore } from "@/stores/auth.store.js";
import { RoleGuard } from "@/app/guards/RoleGuard.jsx";

const access = vi.hoisted(() => ({
  current: {
    membership: null,
    memberships: [],
    isPlatformAdmin: false,
    isPending: false,
    isError: false
  }
}));

vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({
    useCurrentOrganizationMembership: () => access.current
  })
);

function renderGuard(element) {
  return render(
    <MemoryRouter initialEntries={["/workspace/restricted"]}>
      <Routes>
        <Route path="/workspace" element={<p>Workspace overview</p>} />
        <Route
          path="/workspace/memberships"
          element={<p>Memberships page</p>}
        />
        <Route path="/workspace/restricted" element={element} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(cleanup);

describe("RoleGuard", () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: "user-1" },
      accessToken: "test-token",
      status: "authenticated"
    });
    access.current = {
      membership: {
        role: "trainer",
        status: "approved",
        organization: { status: "active" }
      },
      memberships: [],
      isPlatformAdmin: false,
      isPending: false,
      isError: false
    };
  });

  it("allows only the matching active organization role", () => {
    renderGuard(
      <RoleGuard allowedRoles={["trainer"]}>
        <p>Trainer page</p>
      </RoleGuard>
    );

    expect(screen.getByText("Trainer page")).toBeInTheDocument();
  });

  it("redirects a trainer away from an administrator-only page", () => {
    renderGuard(
      <RoleGuard allowedRoles={["admin"]}>
        <p>Administrator page</p>
      </RoleGuard>
    );

    expect(screen.getByText("Workspace overview")).toBeInTheDocument();
    expect(screen.queryByText("Administrator page")).not.toBeInTheDocument();
  });

  it("allows a platform administrator without organization membership on platform pages", () => {
    access.current = {
      membership: null,
      memberships: [],
      isPlatformAdmin: true,
      isPending: true,
      isError: false
    };

    renderGuard(
      <RoleGuard platformAdminOnly>
        <p>Platform page</p>
      </RoleGuard>
    );

    expect(screen.getByText("Platform page")).toBeInTheDocument();
  });

  it("allows platform administrators on explicitly shared organization routes", () => {
    access.current = {
      membership: null,
      memberships: [],
      isPlatformAdmin: true,
      isPending: true,
      isError: false
    };

    renderGuard(
      <RoleGuard allowedRoles={["admin"]} allowPlatformAdmin>
        <p>Shared operations page</p>
      </RoleGuard>
    );

    expect(screen.getByText("Shared operations page")).toBeInTheDocument();
  });

  it("does not grant organization access when no active membership is selected", () => {
    access.current = {
      membership: null,
      memberships: [],
      isPlatformAdmin: false,
      isPending: false,
      isError: false
    };

    renderGuard(
      <RoleGuard allowedRoles={["trainee"]}>
        <p>Trainee page</p>
      </RoleGuard>
    );

    expect(screen.getByText("Workspace overview")).toBeInTheDocument();
    expect(screen.queryByText("Trainee page")).not.toBeInTheDocument();
  });
});
