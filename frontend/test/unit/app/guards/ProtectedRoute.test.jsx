import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

import { useAuthStore } from "@/stores/auth.store.js";
import { ProtectedRoute } from "@/app/guards/ProtectedRoute.jsx";

function SignInLocation() {
  const location = useLocation();
  const from = location.state?.from;

  return (
    <p>
      Redirected from {from.pathname}
      {from.search}
      {from.hash}
    </p>
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      accessToken: null,
      status: "anonymous"
    });
  });

  it("preserves the protected path, query and fragment", () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/workspace/courses",
            search: "?page=2",
            hash: "#current"
          }
        ]}
      >
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route
              path="/workspace/courses"
              element={<p>Protected content</p>}
            />
          </Route>
          <Route path="/sign-in" element={<SignInLocation />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      screen.getByText("Redirected from /workspace/courses?page=2#current")
    ).toBeInTheDocument();
  });
});
