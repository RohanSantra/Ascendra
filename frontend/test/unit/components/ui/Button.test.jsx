import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/Button.jsx";

afterEach(cleanup);
describe("Button pending feedback", () => {
  it("prevents duplicate submissions while an action is pending", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button loading onClick={onClick}>
        Save changes
      </Button>
    );
    const button = screen.getByRole("button", { name: "Save changes" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    rerender(<Button onClick={onClick}>Save changes</Button>);
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("preserves link composition", () => {
    render(
      <Button asChild>
        <a href="/workspace">Workspace</a>
      </Button>
    );
    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute(
      "href",
      "/workspace"
    );
  });

  it("makes a disabled composed link inert and removes it from tab order", () => {
    const onClick = vi.fn();
    render(
      <Button asChild disabled>
        <a href="/workspace" onClick={onClick}>
          Workspace
        </a>
      </Button>
    );

    const link = screen.getByRole("link", { name: "Workspace" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("tabindex", "-1");
    fireEvent.click(link);
    fireEvent.keyDown(link, { key: "Enter" });
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps compact buttons large enough for touch interaction", () => {
    render(<Button size="sm">Open details</Button>);
    expect(screen.getByRole("button", { name: "Open details" })).toHaveClass(
      "min-h-10"
    );
  });
});
