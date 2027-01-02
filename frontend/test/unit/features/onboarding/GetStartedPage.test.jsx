import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { GetStartedPage } from "@/features/onboarding/pages/GetStartedPage.jsx";
import { useAuthStore } from "@/stores/auth.store.js";

beforeEach(() => {
  useAuthStore.setState({ user: null, status: "anonymous" });
});

afterEach(cleanup);

describe("GetStartedPage", () => {
  it("keeps section links out of the header while retaining the primary action", () => {
    render(
      <MemoryRouter initialEntries={["/get-started"]}>
        <GetStartedPage />
      </MemoryRouter>
    );

    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("navigation", { name: "Main navigation" })
    ).toBeEmptyDOMElement();
    expect(
      within(header).queryByRole("link", { name: "Join an organisation" })
    ).not.toBeInTheDocument();
    expect(
      within(header).queryByRole("link", { name: "Approval process" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Choose a path" })
    ).toBeInTheDocument();
  });
});
