import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { PlatformOrganizationsPage } from "@/features/platform/PlatformOrganizationsPage.jsx";
import { OrganizationApplicationsPage } from "@/features/organizations/pages/OrganizationApplicationsPage.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { suspendOrganization } from "@/features/organizations/api/organizations.api.js";

const mocks = vi.hoisted(() => ({ pending: vi.fn() }));
vi.mock("@/features/organizations/api/organizations.api.js", () => ({
  suspendOrganization: vi.fn().mockResolvedValue({}),
  reactivateOrganization: vi.fn().mockResolvedValue({})
}));
const records = [
  "pending",
  "active",
  "suspended",
  "rejected",
  "deactivated"
].map((status, index) => ({
  id: String(index + 1).padStart(24, "0"),
  name: `${status} organization`,
  slug: `${status}-organization`,
  status,
  createdAt: "2026-11-24T00:00:00Z",
  statusChangeReason: `Reason for ${status}`,
  description: `${status} description`
}));
vi.mock(
  "@/features/organizations/hooks/useOrganizationApplications.js",
  () => ({
    organizationKeys: { all: ["organizations"] },
    usePlatformOrganizations: () => ({
      data: { organizations: records },
      refetch: vi.fn()
    }),
    usePendingOrganizationApplications: (...args) => mocks.pending(...args),
    useApproveOrganizationApplication: () => ({ mutateAsync: vi.fn() }),
    useRejectOrganizationApplication: () => ({ mutateAsync: vi.fn() })
  })
);
vi.mock(
  "@/features/organizations/api/organizationApplicationDocuments.api.js",
  () => ({
    organizationApplicationDocumentKeys: {
      list: (organizationId) => [
        "organization-application-documents",
        organizationId
      ]
    },
    listOrganizationApplicationDocuments: async () => []
  })
);
beforeEach(() => {
  useAuthStore.setState({ user: { platformRole: "platform_admin" } });
  mocks.pending.mockImplementation(() => ({
    data: { applications: [records[0]] },
    refetch: vi.fn()
  }));
});
afterEach(cleanup);

function setup(path = "/workspace/platform-organizations") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/workspace/platform-organizations"
            element={<PlatformOrganizationsPage />}
          />
          <Route
            path="/workspace/organization-applications"
            element={<OrganizationApplicationsPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function organizationRow(status) {
  return screen.getByRole("row", {
    name: new RegExp(`^${status} organization`)
  });
}

async function selectOrganizationAction(status, label) {
  const row = organizationRow(status);
  await userEvent.click(
    within(row).getByRole("button", {
      name: /Actions for Platform organization directory row/
    })
  );
  await userEvent.click(screen.getByRole("menuitem", { name: label }));
}

describe("platform organization status actions", () => {
  it("keeps status changes behind a reason and explicit confirmation", async () => {
    setup();
    const user = userEvent.setup();
    await selectOrganizationAction("active", "Manage organization");
    expect(
      screen.getByRole("button", { name: "Review status change" })
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for this action"), {
      target: { value: "Confirmed policy breach" }
    });
    await user.click(
      screen.getByRole("button", { name: "Review status change" })
    );
    const confirmation = screen.getByRole("alertdialog", {
      name: "Suspend organization?"
    });
    expect(suspendOrganization).not.toHaveBeenCalled();
    await user.click(
      within(confirmation).getByRole("button", {
        name: "Confirm status change"
      })
    );
    await vi.waitFor(() =>
      expect(suspendOrganization).toHaveBeenCalledWith({
        organizationId: records[1].id,
        reason: "Confirmed policy breach"
      })
    );
  }, 10_000);
  it("opens the exact pending application in the review page", async () => {
    setup();
    await selectOrganizationAction("pending", "Review application");
    expect(await screen.findByText("Application details")).toBeInTheDocument();
    expect(mocks.pending).toHaveBeenLastCalledWith(
      expect.objectContaining({ applicationId: records[0].id, page: 1 }),
      expect.objectContaining({ enabled: true })
    );
    expect(screen.getByText("pending organization")).toBeInTheDocument();
  });

  it.each([
    ["active", "Manage organization", "Suspend organization"],
    ["suspended", "Review suspension", "Reactivate organization"]
  ])(
    "offers only the supported transition for %s",
    async (status, label, option) => {
      setup();
      await selectOrganizationAction(status, label);
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getAllByRole("option")).toHaveLength(1);
      expect(
        within(dialog).getByRole("option", { name: option })
      ).toBeInTheDocument();
      expect(
        within(dialog).getByLabelText("Organization identifier")
      ).toHaveAttribute("readonly");
      expect(
        within(dialog).getByText(`Reason for ${status}`)
      ).toBeInTheDocument();
    }
  );

  it.each([
    ["rejected", "View rejection"],
    ["deactivated", "View details"]
  ])("shows %s details without lifecycle mutations", async (status, label) => {
    setup();
    await selectOrganizationAction(status, label);
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(`Reason for ${status}`)
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Review status change" })
    ).not.toBeInTheDocument();
  });

  it("handles an application that has already been reviewed", () => {
    mocks.pending.mockReturnValue({ data: { applications: [] } });
    setup(
      `/workspace/organization-applications?applicationId=${records[0].id}`
    );
    expect(
      screen.getByText("Application no longer pending")
    ).toBeInTheDocument();
  });

  it("rejects malformed application links before fetching", () => {
    setup("/workspace/organization-applications?applicationId=invalid");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Application link unavailable"
    );
    expect(mocks.pending).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ applicationId: "invalid" }),
      { enabled: false }
    );
  });
});
