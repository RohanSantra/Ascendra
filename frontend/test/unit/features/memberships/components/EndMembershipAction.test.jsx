import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EndMembershipAction } from "@/features/memberships/components/EndMembershipAction.jsx";
import { useAuthStore } from "@/stores/auth.store.js";

const state = vi.hoisted(() => ({ role: "admin", mutate: vi.fn() }));
vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({ useCurrentOrganizationMembership: () => ({ role: state.role }) })
);
vi.mock("@/features/memberships/hooks/useMyMemberships.js", () => ({
  useEndOrganizationMembership: () => ({
    mutateAsync: state.mutate,
    isPending: false
  })
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const member = {
  id: "membership",
  user: { id: "member", name: "Aarav Sharma" },
  role: "trainee",
  status: "approved",
  endedAt: null
};
beforeEach(() => {
  state.role = "admin";
  state.mutate.mockReset().mockResolvedValue({});
  useAuthStore
    .getState()
    .setSession({ user: { id: "admin" }, accessToken: "test" });
});
afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
});

describe("formal membership ending", () => {
  it.each(["trainer", "trainee", null])(
    "hides the operation for %s",
    (role) => {
      state.role = role;
      render(<EndMembershipAction organizationId="org" member={member} />);
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    }
  );
  it("hides ended and own memberships", () => {
    const { rerender } = render(
      <EndMembershipAction
        organizationId="org"
        member={{ ...member, endedAt: "2026-11-21" }}
      />
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    rerender(
      <EndMembershipAction
        organizationId="org"
        member={{ ...member, user: { id: "admin" } }}
      />
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
  it("requires a reason and a separate confirmation, and prevents duplicate submissions", async () => {
    let finish;
    state.mutate.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    render(<EndMembershipAction organizationId="org" member={member} />);
    fireEvent.click(
      screen.getByRole("button", { name: "End membership", exact: true })
    );
    expect(
      screen.getByRole("button", { name: "Review ending membership" })
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for ending membership"), {
      target: { value: "The training engagement is complete." }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Review ending membership" })
    );
    expect(state.mutate).not.toHaveBeenCalled();
    const confirmation = screen.getByRole("alertdialog");
    const confirm = within(confirmation).getByRole("button", {
      name: "Confirm end membership"
    });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(state.mutate).toHaveBeenCalledTimes(1);
    expect(state.mutate).toHaveBeenCalledWith({
      organizationId: "org",
      membershipId: "membership",
      reason: "The training engagement is complete."
    });
    finish({});
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
  });
  it("preserves the reason and displays failed requests for retry", async () => {
    state.mutate.mockRejectedValueOnce(
      new Error("Membership changed. Reload before retrying.")
    );
    render(<EndMembershipAction organizationId="org" member={member} />);
    fireEvent.click(
      screen.getByRole("button", { name: "End membership", exact: true })
    );
    fireEvent.change(screen.getByLabelText("Reason for ending membership"), {
      target: { value: "The training engagement is complete." }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Review ending membership" })
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Confirm end membership"
      })
    );
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Membership changed")
    );
    expect(screen.getByLabelText("Reason for ending membership")).toHaveValue(
      "The training engagement is complete."
    );
  });
});
