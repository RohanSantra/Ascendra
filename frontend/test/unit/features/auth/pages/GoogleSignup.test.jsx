import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { SignInPage } from "@/features/auth/pages/SignInPage.jsx";
import { RegisterPage } from "@/features/auth/pages/RegisterPage.jsx";
import {
  loginWithGoogle,
  verifyRegistration
} from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";

vi.mock("@/features/auth/api/auth.api.js", () => ({
  loginWithGoogle: vi.fn(),
  verifyRegistration: vi.fn()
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
  });
});
