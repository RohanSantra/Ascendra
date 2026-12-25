import { afterEach, describe, it, expect } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider, Link } from "react-router";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";

afterEach(cleanup);
function setup(dirty = true) {
  const router = createMemoryRouter(
    [
      {
        path: "/edit",
        element: (
          <>
            <UnsavedChangesGuard dirty={dirty} />
            <input aria-label="Draft title" defaultValue="Retained edits" />
            <Link to="/other">Other page</Link>
          </>
        )
      },
      { path: "/other", element: <p>Destination reached</p> }
    ],
    { initialEntries: ["/edit"] }
  );
  render(<RouterProvider router={router} />);
  return router;
}
describe("UnsavedChangesGuard", () => {
  it("blocks leaving, retains a canceled draft and leaves only after explicit discard", async () => {
    const router = setup();
    fireEvent.click(screen.getByText("Other page"));
    await screen.findByRole("alertdialog");
    expect(router.state.location.pathname).toBe("/edit");
    fireEvent.click(
      screen.getByRole("button", { name: "Stay here", exact: true })
    );
    expect(screen.getByLabelText("Draft title")).toHaveValue("Retained edits");
    fireEvent.click(screen.getByText("Other page"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Discard and leave" })
    );
    await screen.findByText("Destination reached");
    expect(useDraftNavigationStore.getState().dirty).toBe(false);
  });
  it("protects refresh while dirty and clears the organization-switch hint on unmount", async () => {
    setup();
    await waitFor(() =>
      expect(useDraftNavigationStore.getState().dirty).toBe(true)
    );
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    cleanup();
    expect(useDraftNavigationStore.getState().dirty).toBe(false);
  });
  it("allows ordinary navigation for a saved draft", async () => {
    setup(false);
    fireEvent.click(screen.getByText("Other page"));
    await screen.findByText("Destination reached");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
