import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrganizationDiscoveryPage } from "@/features/organizations/pages/OrganizationDiscoveryPage.jsx";
import { IndividualOnboarding } from "@/features/onboarding/components/IndividualOnboarding.jsx";
import { useAuthStore } from "@/stores/auth.store.js";

const state = vi.hoisted(() => ({
  readiness: {},
  mutate: vi.fn(),
  refetch: vi.fn()
}));
const organization = {
  id: "bbbbbbbbbbbbbbbbbbbbbbbb",
  name: "Learning organization",
  slug: "learning-organization",
  createdAt: "2026-11-20T10:00:00.000Z"
};
vi.mock("@/features/users/hooks/useProfessionalReadiness.js", () => ({
  useProfessionalReadiness: () => state.readiness
}));
vi.mock("@/features/memberships/hooks/useMyMemberships.js", () => ({
  useMyMemberships: () => ({
    data: [],
    isPending: false,
    isError: false,
    refetch: state.refetch
  }),
  useRequestOrganizationMembership: () => ({
    mutateAsync: state.mutate,
    isPending: false
  })
}));
vi.mock(
  "@/features/organizations/hooks/useOrganizationApplications.js",
  () => ({
    useDiscoverableOrganizations: () => ({
      data: {
        organizations: [
          {
            id: "bbbbbbbbbbbbbbbbbbbbbbbb",
            name: "Learning organization",
            slug: "learning-organization",
            createdAt: "2026-11-20T10:00:00.000Z"
          }
        ],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 }
      },
      isPending: false,
      isError: false
    })
  })
);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
  state.mutate.mockReset().mockResolvedValue({});
  state.refetch.mockResolvedValue({});
  state.readiness = {
    ready: false,
    data: [],
    isPending: false,
    isFetching: false,
    isError: false,
    refetch: state.refetch
  };
  useAuthStore.getState().setSession({
    user: { id: "aaaaaaaaaaaaaaaaaaaaaaaa" },
    accessToken: "test-only"
  });
});
afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
});

describe("application prerequisite guidance", () => {
  it.each(["missing", "loading", "error"])(
    "keeps join enabled and explains %s document checks without applying",
    (status) => {
      state.readiness.isPending = status === "loading";
      state.readiness.isError = status === "error";
      render(
        <MemoryRouter>
          <OrganizationDiscoveryPage />
        </MemoryRouter>
      );
      const button = screen.getByRole("button", {
        name: "Request to join",
        exact: true
      });
      expect(button).toBeEnabled();
      fireEvent.click(button);
      const dialog = screen.getByRole("dialog", {
        name: "Complete your profile before applying"
      });
      expect(
        within(dialog).getByRole("link", {
          name: "Complete professional profile"
        })
      ).toHaveAttribute("href", "/workspace/professional-profile");
      if (status === "missing")
        expect(within(dialog).getAllByText("Upload required")).toHaveLength(2);
      if (status === "loading")
        expect(within(dialog).getByRole("status")).toHaveTextContent(
          "No application has been submitted"
        );
      if (status === "error") {
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Check documents again" })
        );
        expect(state.refetch).toHaveBeenCalledOnce();
      }
      expect(state.mutate).not.toHaveBeenCalled();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Back to application" })
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }
  );

  it("shows exactly the missing document when a resume is already uploaded", () => {
    state.readiness.data = [{ type: "resume" }];
    render(
      <MemoryRouter>
        <OrganizationDiscoveryPage />
      </MemoryRouter>
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Request to join", exact: true })
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByText("Uploaded")).toHaveLength(1);
    expect(within(dialog).getAllByText("Upload required")).toHaveLength(1);
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it("submits normally when the required documents are ready", async () => {
    state.readiness = {
      ...state.readiness,
      ready: true,
      data: [{ type: "resume" }, { type: "certificate" }]
    };
    render(
      <MemoryRouter>
        <OrganizationDiscoveryPage />
      </MemoryRouter>
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Request to join", exact: true })
    );
    await waitFor(() =>
      expect(state.mutate).toHaveBeenCalledWith({
        orgId: organization.id,
        role: "trainee"
      })
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("also explains missing documents from the onboarding submit button", () => {
    render(
      <MemoryRouter>
        <IndividualOnboarding initialOrganizationId={organization.id} />
      </MemoryRouter>
    );
    const button = screen.getByRole("button", {
      name: "Submit membership request"
    });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(
      screen.getByRole("dialog", {
        name: "Complete your profile before applying"
      })
    ).toBeVisible();
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it("opens the guidance if the server rejects a stale document check", async () => {
    state.readiness.ready = true;
    state.mutate.mockRejectedValueOnce({
      code: "PROFESSIONAL_DOCUMENTS_REQUIRED"
    });
    render(
      <MemoryRouter>
        <OrganizationDiscoveryPage />
      </MemoryRouter>
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Request to join", exact: true })
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toBeVisible());
    expect(state.refetch).toHaveBeenCalledOnce();
  });
});
