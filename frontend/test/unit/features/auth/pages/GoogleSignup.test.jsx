import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { SignInPage } from "@/features/auth/pages/SignInPage.jsx";
import { RegisterPage } from "@/features/auth/pages/RegisterPage.jsx";
import {
  login,
  loginWithGoogle,
  verifyRegistration
} from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { toast } from "sonner";

vi.mock("@/features/auth/api/auth.api.js", () => ({
  login: vi.fn(),
  loginWithGoogle: vi.fn(),
  verifyRegistration: vi.fn()
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn() }
}));
vi.mock("@/features/auth/components/GoogleSignInButton.jsx", () => ({
  GoogleSignInButton: ({ onCredential, disabled }) => (
    <button
      disabled={disabled}
      onClick={() => onCredential("test-google-credential")}
    >
      Continue with Google
    </button>
  )
}));
vi.mock("@/features/auth/components/AuthCaptcha.jsx", () => ({
  AuthCaptcha: ({ onToken }) => (
    <button type="button" onClick={() => onToken("test-captcha-response")}>
      Complete verification
    </button>
  )
}));

describe("First-time Google sign-in", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "local-test-client");
    vi.stubEnv("VITE_RECAPTCHA_V2_SITE_KEY", "local-test-site");
    useAuthStore.getState().clearSession();
    loginWithGoogle.mockResolvedValue({
      verification: {
        challengeId: "a".repeat(64),
        email: "learner@example.com"
      }
    });
    login.mockResolvedValue({
      user: { id: "account-2", firstName: "Taylor" },
      accessToken: "test-session"
    });
    verifyRegistration.mockResolvedValue({
      user: { id: "account-1", hasPassword: false },
      accessToken: "test-session"
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it.each([
    ["/sign-in", SignInPage],
    ["/register", RegisterPage]
  ])("requires CAPTCHA and an email code from %s", async (path, Page) => {
    render(
      <MemoryRouter initialEntries={[`${path}?path=individual`]}>
        <Routes>
          <Route path={path} element={<Page />} />
          <Route path="/workspace" element={<h1>Workspace</h1>} />
        </Routes>
      </MemoryRouter>
    );
    const googleButton = screen.getByRole("button", {
      name: "Continue with Google"
    });
    expect(googleButton).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Complete verification" })
    );
    fireEvent.click(googleButton);
    const code = await screen.findByLabelText("Email verification code");
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
    expect(
      screen.queryByLabelText("Confirm your password")
    ).not.toBeInTheDocument();
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Verify and create account" })
    );
    expect(
      await screen.findByRole("heading", { name: "Workspace" })
    ).toBeVisible();
    expect(loginWithGoogle).toHaveBeenCalledWith({
      credential: "test-google-credential",
      captchaToken: "test-captcha-response"
    });
    expect(verifyRegistration).toHaveBeenCalledWith({
      challengeId: "a".repeat(64),
      email: "learner@example.com",
      code: "123456"
    });
    expect(toast.success).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith("Welcome, there!");
  });
});

describe("Successful email sign-in feedback", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "local-test-client");
    vi.stubEnv("VITE_RECAPTCHA_V2_SITE_KEY", "local-test-site");
    useAuthStore.getState().clearSession();
    login.mockResolvedValue({
      user: { id: "account-2", firstName: "Taylor" },
      accessToken: "test-session"
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("welcomes the user after an interactive sign-in", async () => {
    render(
      <MemoryRouter initialEntries={["/sign-in"]}>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/workspace" element={<h1>Workspace</h1>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "taylor@example.com" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "valid-password" }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Complete verification" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { name: "Workspace" })
    ).toBeVisible();
    expect(toast.success).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith("Welcome back, Taylor!");
  });

  it("shows mapped credential errors without exposing server messages", async () => {
    login.mockRejectedValue({
      code: "INVALID_CREDENTIALS",
      message: "private authentication diagnostics"
    });
    render(
      <MemoryRouter initialEntries={["/sign-in"]}>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/workspace" element={<h1>Workspace</h1>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "taylor@example.com" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "invalid-password" }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Complete verification" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("The email address or password is incorrect.")
    ).toBeVisible();
    expect(
      screen.queryByText("private authentication diagnostics")
    ).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
