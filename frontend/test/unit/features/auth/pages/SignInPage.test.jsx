import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";

import { login } from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { SignInPage } from "@/features/auth/pages/SignInPage.jsx";

const demoApi = vi.hoisted(() => ({
  getDemoConfiguration: vi.fn().mockResolvedValue({
    enabled: true,
    entryPoints: { login: true }
  })
}));

vi.mock("@/features/auth/api/auth.api.js", () => ({
  login: vi.fn(),
  startGoogleSignIn: vi.fn().mockResolvedValue("test-only-nonce")
}));

vi.mock("@/features/demo/api/demo.api.js", () => demoApi);

function renderSignInPage(initialEntries = ["/sign-in"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/workspace" element={<p>Workspace reached</p>} />
        <Route path="/workspace/courses" element={<p>Courses reached</p>} />
        <Route path="/accept-invitation" element={<p>Invitation reached</p>} />
        <Route path="/get-started" element={<p>Onboarding reached</p>} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
});

describe("SignInPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuthStore.setState({
      user: null,
      accessToken: null,
      status: "anonymous"
    });
  });

  it("renders the sign-in form", () => {
    renderSignInPage();

    expect(
      screen.getByRole("heading", { name: "Welcome back" })
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("offers a direct path to browse available demo accounts", async () => {
    renderSignInPage();

    const demoLink = await screen.findByRole("link", {
      name: "Browse demo accounts"
    });
    expect(demoLink).toHaveAttribute("href", "/demo");
    expect(
      screen.getByText(
        "Choose any available demo account and jump straight in. No password needed."
      )
    ).toBeInTheDocument();
  });

  it("validates required credentials before submitting", async () => {
    renderSignInPage();

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("Email address is required.")
    ).toBeInTheDocument();

    expect(screen.getByText("Password is required.")).toBeInTheDocument();

    expect(login).not.toHaveBeenCalled();
  });

  it("authenticates the user and redirects to the workspace", async () => {
    const session = {
      user: {
        id: "test-user",
        firstName: "Test",
        lastName: "User",
        email: "test@ascendra.local"
      },
      accessToken: "test-access-token"
    };

    login.mockResolvedValue(session);

    renderSignInPage([
      {
        pathname: "/sign-in",
        state: {
          from: {
            pathname: "/workspace/courses"
          }
        }
      }
    ]);

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "  TEST@ASCENDRA.LOCAL  " }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "test-password" }
    });

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        email: "test@ascendra.local",
        password: "test-password"
      });
    });

    expect(await screen.findByText("Courses reached")).toBeInTheDocument();

    expect(useAuthStore.getState()).toMatchObject({
      user: session.user,
      accessToken: session.accessToken,
      status: "authenticated"
    });
  });

  it("preserves the invitation URL after authentication", async () => {
    login.mockResolvedValue({
      user: {
        id: "test-user",
        firstName: "Test",
        lastName: "User",
        email: "test@ascendra.local"
      },
      accessToken: "test-access-token"
    });

    renderSignInPage([
      {
        pathname: "/sign-in",
        state: {
          from: {
            pathname: "/accept-invitation",
            search: "?token=invitation-token"
          }
        }
      }
    ]);

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "test@ascendra.local" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "test-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Invitation reached")).toBeInTheDocument();
  });

  it("displays an authentication error when login fails", async () => {
    login.mockRejectedValue({
      code: "INVALID_CREDENTIALS",
      message: "Invalid email or password."
    });

    renderSignInPage();

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "test@ascendra.local" }
    });

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "incorrect-password" }
    });

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The email address or password is incorrect."
    );

    expect(useAuthStore.getState().status).toBe("anonymous");
  });
});
