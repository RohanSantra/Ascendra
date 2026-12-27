import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import {
  register as registerAccount,
  verifyRegistration
} from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { RegisterPage } from "@/features/auth/pages/RegisterPage.jsx";

vi.mock("@/features/auth/api/auth.api.js", () => ({
  register: vi.fn(),
  loginWithGoogle: vi.fn(),
  startGoogleSignIn: vi.fn().mockResolvedValue("test-only-nonce"),
  resendRegistrationCode: vi.fn(),
  verifyRegistration: vi.fn()
}));
function Destination() {
  const location = useLocation();
  return <pre data-testid="destination">{JSON.stringify(location)}</pre>;
}
function setup(entry = "/register") {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>
  );
  for (const [label, value] of Object.entries({
    "First name": "Sample",
    "Last name": "User",
    "Email address": "sample@example.com",
    Password: "secure-long-passphrase",
    "Confirm password": "secure-long-passphrase"
  })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}
const submit = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "Verify email and create account" })
  );
beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.getState().clearSession();
  registerAccount.mockResolvedValue({
    challengeId: "a".repeat(64),
    email: "sample@example.com",
    resendAllowedAt: new Date(Date.now() + 60_000).toISOString()
  });
});
afterEach(cleanup);
describe("RegisterPage account handoff", () => {
  it("verifies the email code and opens the workspace with the returned session", async () => {
    const session = {
      user: { id: "user", firstName: "Sample" },
      accessToken: "test-token"
    };
    verifyRegistration.mockResolvedValue(session);
    setup();
    submit();
    const codeField = await screen.findByLabelText("Email verification code");
    fireEvent.change(codeField, { target: { value: "123456" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Verify and create account" })
    );
    const destination = JSON.parse(
      (await screen.findByTestId("destination")).textContent
    );
    expect(destination).toMatchObject({
      pathname: "/workspace",
      search: ""
    });
    expect(registerAccount).toHaveBeenCalledExactlyOnceWith({
      firstName: "Sample",
      lastName: "User",
      email: "sample@example.com",
      phone: ""
    });
    expect(verifyRegistration).toHaveBeenCalledExactlyOnceWith({
      challengeId: "a".repeat(64),
      email: "sample@example.com",
      code: "123456",
      firstName: "Sample",
      lastName: "User",
      password: "secure-long-passphrase",
      phone: ""
    });
    expect(useAuthStore.getState()).toMatchObject({
      ...session,
      status: "authenticated"
    });
  });
  it("preserves a protected invitation destination through email verification", async () => {
    verifyRegistration.mockResolvedValue({
      user: { id: "user" },
      accessToken: "test-token"
    });
    setup({
      pathname: "/register",
      search: "",
      state: {
        from: {
          pathname: "/accept-invitation",
          search: "?token=invitation",
          hash: "#accept"
        }
      }
    });
    submit();
    fireEvent.change(await screen.findByLabelText("Email verification code"), {
      target: { value: "123456" }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Verify and create account" })
    );
    expect(
      JSON.parse((await screen.findByTestId("destination")).textContent)
    ).toMatchObject({
      pathname: "/accept-invitation",
      search: "?token=invitation",
      hash: "#accept"
    });
  });
  it("keeps the verification step open when account completion fails", async () => {
    verifyRegistration.mockRejectedValue({
      code: "UNKNOWN_ERROR",
      cause: { code: "ERR_NETWORK" },
      message: "private connection diagnostics"
    });
    setup("/register");
    submit();
    fireEvent.change(await screen.findByLabelText("Email verification code"), {
      target: { value: "123456" }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Verify and create account" })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to reach Ascendra. Check your connection and try again."
    );
    expect(
      screen.getByLabelText("Email verification code")
    ).toBeInTheDocument();
    expect(registerAccount).toHaveBeenCalledTimes(1);
    expect(verifyRegistration).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe("anonymous");
  });
  it("keeps duplicate-account errors actionable and does not attempt sign-in with a failed registration", async () => {
    registerAccount.mockRejectedValue({
      code: "USER_EMAIL_ALREADY_EXISTS",
      message: "An account with this email address already exists."
    });
    setup();
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with this email may already exist. Try signing in or resetting your password."
    );
    expect(verifyRegistration).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("link", { name: "Sign in", exact: true }));
    expect(
      JSON.parse((await screen.findByTestId("destination")).textContent)
    ).toMatchObject({
      pathname: "/sign-in",
      state: { email: "sample@example.com" }
    });
  });
});
