import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api/apiClient.js";

import {
  changePassword,
  forgotPassword,
  getCurrentUser,
  login,
  logout,
  logoutAll,
  refreshSession,
  register,
  resendRegistrationCode,
  resetPassword,
  verifyRegistration
} from "@/features/auth/api/auth.api.js";

vi.mock("@/lib/api/apiClient.js", () => ({
  apiClient: {
    post: vi.fn(),
    get: vi.fn(),
    patch: vi.fn()
  }
}));

describe("Authentication API adapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts a global account registration without sending the password", async () => {
    const challenge = {
      challengeId: "a".repeat(64),
      email: "user@example.com"
    };

    apiClient.post.mockResolvedValue({
      data: {
        data: challenge
      }
    });

    const result = await register({
      firstName: "Alex",
      lastName: "Morgan",
      email: "user@example.com",
      phone: ""
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/auth/register",
      expect.objectContaining({
        email: "user@example.com"
      })
    );
    expect(apiClient.post.mock.calls[0][1]).not.toHaveProperty("password");
    expect(apiClient.post.mock.calls[0][1]).not.toHaveProperty(
      "confirmPassword"
    );

    expect(result).toEqual(challenge);
  });

  it("authenticates a user", async () => {
    const session = {
      user: { id: "user-1" },
      accessToken: "access-token"
    };

    apiClient.post.mockResolvedValue({
      data: { data: session }
    });

    const result = await login({
      email: "user@example.com",
      password: "password123"
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/auth/login",
      expect.any(Object)
    );

    expect(result).toEqual(session);
  });

  it("rejects an invalid login response", async () => {
    apiClient.post.mockResolvedValue({
      data: { data: { user: { id: "user-1" } } }
    });

    await expect(
      login({
        email: "user@example.com",
        password: "password123"
      })
    ).rejects.toThrow("invalid login response");
  });

  it("refreshes the current session", async () => {
    const session = {
      user: { id: "user-1" },
      accessToken: "new-access-token"
    };

    apiClient.post.mockResolvedValue({
      data: { data: session }
    });

    await expect(refreshSession()).resolves.toEqual(session);

    expect(apiClient.post).toHaveBeenCalledWith("/auth/refresh");
  });

  it("logs out the current session", async () => {
    apiClient.post.mockResolvedValue({
      data: { data: null }
    });

    await logout();

    expect(apiClient.post).toHaveBeenCalledWith("/auth/logout");
  });

  it("revokes all active sessions", async () => {
    apiClient.post.mockResolvedValue({
      data: {
        data: { revokedSessions: 3 }
      }
    });

    await expect(logoutAll()).resolves.toEqual({
      revokedSessions: 3
    });

    expect(apiClient.post).toHaveBeenCalledWith("/auth/logout-all");
  });

  it("rejects an invalid logout-all response", async () => {
    apiClient.post.mockResolvedValue({
      data: { data: {} }
    });

    await expect(logoutAll()).rejects.toThrow("invalid logout response");
  });

  it("retrieves the current user", async () => {
    const user = { id: "user-1" };

    apiClient.get.mockResolvedValue({
      data: { data: { user } }
    });

    await expect(getCurrentUser()).resolves.toEqual(user);

    expect(apiClient.get).toHaveBeenCalledWith("/auth/me");
  });

  it("changes the account password", async () => {
    apiClient.patch.mockResolvedValue({
      data: { data: null }
    });

    await changePassword({
      currentPassword: "oldpassword123",
      newPassword: "Long-Unique-Passphrase-2026",
      confirmNewPassword: "Long-Unique-Passphrase-2026"
    });

    expect(apiClient.patch).toHaveBeenCalledWith("/auth/change-password", {
      currentPassword: "oldpassword123",
      newPassword: "Long-Unique-Passphrase-2026"
    });
  });

  it("requests a password-reset email", async () => {
    apiClient.post.mockResolvedValue({
      data: { data: null }
    });

    await forgotPassword({
      email: "user@example.com"
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/auth/forgot-password",
      expect.any(Object)
    );
  });

  it("resets the account password", async () => {
    apiClient.post.mockResolvedValue({
      data: { data: null }
    });

    await resetPassword({
      token: "a".repeat(64),
      newPassword: "Long-Unique-Passphrase-2026",
      confirmPassword: "Long-Unique-Passphrase-2026"
    });

    expect(apiClient.post).toHaveBeenCalledWith("/auth/reset-password", {
      token: "a".repeat(64),
      newPassword: "Long-Unique-Passphrase-2026"
    });
  });

  it("verifies registration with the code and returns an authenticated session", async () => {
    const session = { user: { id: "user-1" }, accessToken: "access-token" };
    apiClient.post.mockResolvedValue({ data: { data: session } });
    const payload = {
      challengeId: "a".repeat(64),
      email: "user@example.com",
      code: "123456",
      firstName: "Alex",
      lastName: "Morgan",
      password: "Long-Unique-Passphrase-2026",
      phone: ""
    };
    await expect(verifyRegistration(payload)).resolves.toEqual(session);
    expect(apiClient.post).toHaveBeenCalledWith(
      "/auth/register/verify",
      payload
    );
  });

  it("resends a registration code using only the opaque challenge id", async () => {
    apiClient.post.mockResolvedValue({ data: { data: { sent: true } } });
    await expect(resendRegistrationCode("a".repeat(64))).resolves.toEqual({
      sent: true
    });
    expect(apiClient.post).toHaveBeenCalledWith("/auth/register/resend", {
      challengeId: "a".repeat(64)
    });
  });
});
