import { afterEach, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider, Link } from "react-router";
import { StudyNavigationGuard } from "@/features/enrollments/components/StudyNavigationGuard.jsx";

afterEach(cleanup);
function setup(save) {
  const router = createMemoryRouter(
    [
      {
        path: "/study",
        element: (
          <>
            <StudyNavigationGuard flush={{ current: save }} />
            <Link to="/next">Next destination</Link>
          </>
        )
      },
      { path: "/next", element: <p>Navigation completed</p> }
    ],
    { initialEntries: ["/study"] }
  );
  render(<RouterProvider router={router} />);
  return router;
}
it("waits for the final checkpoint before changing the route", async () => {
  let resolve;
  const save = vi.fn(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const router = setup(save);
  fireEvent.click(screen.getByText("Next destination"));
  await act(async () => {});
  expect(save).toHaveBeenCalledTimes(1);
  expect(router.state.location.pathname).toBe("/study");
  await act(async () => resolve());
  await screen.findByText("Navigation completed");
});
it("retains the page on save failure and can retry the checkpoint", async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce(undefined);
  setup(save);
  fireEvent.click(screen.getByText("Next destination"));
  await screen.findByRole("alertdialog");
  expect(screen.queryByText("Navigation completed")).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Retry and leave" })
  );
  await screen.findByText("Navigation completed");
  expect(save).toHaveBeenCalledTimes(2);
});
it("leaves after an explicit choice to use the previous saved checkpoint", async () => {
  setup(vi.fn().mockRejectedValue(new Error("Offline")));
  fireEvent.click(screen.getByText("Next destination"));
  await screen.findByRole("alertdialog");
  fireEvent.click(
    screen.getByRole("button", { name: "Leave without saving" })
  );
  await screen.findByText("Navigation completed");
});
