import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";

afterEach(cleanup);

function Harness({ busy = false, protectChanges = false, submit = () => {} }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>New activity</button>
      <ResponsivePanel
        open={open}
        onOpenChange={setOpen}
        title="New activity"
        description="Create an activity for your organization."
        busy={busy}
        protectChanges={protectChanges}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label>
            Activity title
            <input name="title" />
          </label>
          <button type="submit">Save activity</button>
        </form>
      </ResponsivePanel>
    </>
  );
}

describe("responsive secondary panels", () => {
  it("moves focus inside and restores the trigger when Escape closes the panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "New activity" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "New activity" })).toBeVisible();
    await user.tab();
    expect(screen.getByLabelText("Activity title")).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(trigger).toHaveFocus();
  });

  it("preserves edited fields when the user backs out of a close confirmation", async () => {
    const user = userEvent.setup();
    render(<Harness protectChanges />);
    await user.click(screen.getByRole("button", { name: "New activity" }));
    await user.type(screen.getByLabelText("Activity title"), "Draft activity");
    await user.click(screen.getByRole("button", { name: "Close panel" }));
    expect(
      screen.getByRole("alertdialog", { name: "Close without saving?" })
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Back", exact: true }));
    expect(screen.getByLabelText("Activity title")).toHaveValue(
      "Draft activity"
    );
    await user.keyboard("{Escape}");
    await user.click(
      screen.getByRole("button", { name: "Close without saving", exact: true })
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("prevents Escape dismissal while saving without suppressing form submission", async () => {
    const user = userEvent.setup(),
      submit = vi.fn();
    render(<Harness busy submit={submit} />);
    await user.click(screen.getByRole("button", { name: "New activity" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "New activity" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Close panel" })).toBeDisabled();
    fireEvent.submit(
      screen.getByRole("button", { name: "Save activity" }).closest("form")
    );
    expect(submit).toHaveBeenCalledOnce();
  });
});
