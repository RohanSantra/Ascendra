import { describe, expect, it } from "vitest";
import {
  getAuthErrorMessage,
  getAuthWelcomeMessage
} from "@/features/auth/utils/authFeedback.js";

describe("authentication feedback", () => {
  it.each([
    ["INVALID_CREDENTIALS", "The email address or password is incorrect."],
    ["CAPTCHA_FAILED", /security check is incomplete or expired/i],
    ["CAPTCHA_UNAVAILABLE", /temporarily unavailable/i],
    ["RATE_LIMIT_EXCEEDED", /too many attempts/i],
    ["ACCOUNT_SUSPENDED", /currently unavailable/i],
    ["GOOGLE_AUTH_FAILED", /Google sign-in could not be verified/i],
    ["INVALID_REGISTRATION_CODE", /verification code is invalid or expired/i],
    ["SESSION_EXPIRED", /session has expired/i],
    ["USER_EMAIL_ALREADY_EXISTS", /try signing in or resetting your password/i]
  ])("maps %s to safe user-facing feedback", (code, message) => {
    expect(
      getAuthErrorMessage(
        { code, message: "database password and internal diagnostic" },
        "signIn"
      )
    ).toMatch(message);
  });

  it("does not expose unknown backend or technical error messages", () => {
    expect(
      getAuthErrorMessage(
        {
          code: "INTERNAL_SERVER_ERROR",
          message: "mongodb://internal-host:27017/private"
        },
        "registration"
      )
    ).toBe("We couldn't start registration. Please try again.");
  });

  it("maps network and timeout failures to actionable messages", () => {
    expect(
      getAuthErrorMessage({
        code: "UNKNOWN_ERROR",
        cause: { code: "ERR_NETWORK" }
      })
    ).toMatch(/check your connection/i);
    expect(
      getAuthErrorMessage({
        status: 504,
        message: "upstream host details"
      })
    ).toMatch(/timed out/i);
    expect(getAuthErrorMessage({ status: 503 }, "verification")).toMatch(
      /account verification is temporarily unavailable/i
    );
  });

  it("uses a safe fallback name and distinguishes sign-in from registration", () => {
    expect(getAuthWelcomeMessage({ firstName: "  Sam  " })).toBe(
      "Welcome, Sam!"
    );
    expect(getAuthWelcomeMessage({ firstName: "Lee" }, true)).toBe(
      "Welcome back, Lee!"
    );
    expect(getAuthWelcomeMessage({})).toBe("Welcome, there!");
  });
});
