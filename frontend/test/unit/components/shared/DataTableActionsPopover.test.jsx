import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTableActionsPopover } from "@/components/shared/DataTableActionsPopover.jsx";

describe("DataTableActionsPopover", () => {
  it("stacks multiple controls from a table cell into menu rows", async () => {
    const onView = vi.fn();
    const onRemove = vi.fn();
    const user = userEvent.setup();

    render(
      <DataTableActionsPopover label="Actions for document">
        <div className="flex gap-2">
          <button type="button" onClick={onView}>
            View
          </button>
          <button type="button" onClick={onRemove}>
            Remove
          </button>
        </div>
      </DataTableActionsPopover>
    );

    await user.click(
      screen.getByRole("button", { name: "Actions for document" })
    );

    const menuGroup = screen.getByRole("group");
    const menuItems = within(menuGroup).getAllByRole("menuitem");

    expect(menuGroup.firstElementChild).toHaveClass(
      "data-table-action-menu-group"
    );
    expect(menuItems).toHaveLength(2);
    await user.click(
      within(menuGroup).getByRole("menuitem", { name: "Remove" })
    );
    expect(onRemove).toHaveBeenCalledOnce();
    expect(onView).not.toHaveBeenCalled();
  });
});
