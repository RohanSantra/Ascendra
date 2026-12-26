import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { LandingPage } from "@/features/landing/pages/LandingPage.jsx";

describe("LandingPage", () => {
  it("renders the product value proposition", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", {
        name: /build skills.*unlock potential.*move forward/i
      })
    ).toBeInTheDocument();
  }, 10_000);
});
