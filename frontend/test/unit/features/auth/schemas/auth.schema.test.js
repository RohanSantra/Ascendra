import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
  signInSchema
} from "@/features/auth/schemas/auth.schema.js";

describe("Authentication validation schemas", () => {
  describe("signInSchema", () => {
    it("accepts valid credentials and normalises the email", () => {
      const result = signInSchema.safeParse({
        email: "  USER@EXAMPLE.COM ",
        password: "password123"
      });

      expect(result.success).toBe(true);
      expect(result.data.email).toBe("user@example.com");
    });

    it("rejects invalid email addresses", () => {
      const result = signInSchema.safeParse({
        email: "invalid-email",
        password: "password123"
      });

      expect(result.success).toBe(false);
    });

    it("rejects empty passwords", () => {
      const result = signInSchema.safeParse({
        email: "user@example.com",
        password: ""
      });

      expect(result.success).toBe(false);
    });
  });

  describe("registerSchema", () => {
    const validRegistration = {
      firstName: "Alex",
      lastName: "Morgan",
      email: "alex@example.com",
      password: "Long-Unique-Passphrase-2026",
      confirmPassword: "Long-Unique-Passphrase-2026",
      phone: "9876543210"
    };

    it("accepts valid registration details", () => {
      const result = registerSchema.safeParse(validRegistration);

      expect(result.success).toBe(true);
      expect(result.data.email).toBe("alex@example.com");
    });

    it("normalises the email address", () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        email: " ALEX@EXAMPLE.COM "
      });

      expect(result.success).toBe(true);
      expect(result.data.email).toBe("alex@example.com");
    });

    it("rejects first names shorter than the backend minimum", () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        firstName: "A"
      });

      expect(result.success).toBe(false);
    });

    it("accepts an omitted optional phone number", () => {
      const payload = { ...validRegistration };
      delete payload.phone;

      const result = registerSchema.safeParse(payload);

      expect(result.success).toBe(true);
    });

    it("rejects passwords shorter than fifteen characters", () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        password: "short"
      });

      expect(result.success).toBe(false);
    });

    it("rejects registration when the password confirmation differs", () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        confirmPassword: "Another-Unique-Passphrase-2026"
      });
      expect(result.success).toBe(false);
    });

    it("rejects a password that exceeds bcrypt's UTF-8 byte limit", () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        password: "😀".repeat(19)
      });

      expect(result.success).toBe(false);
    });
  });

  describe("forgotPasswordSchema", () => {
    it("accepts and normalises a valid email address", () => {
      const result = forgotPasswordSchema.safeParse({
        email: " USER@EXAMPLE.COM "
      });

      expect(result.success).toBe(true);
      expect(result.data.email).toBe("user@example.com");
    });
  });

  describe("resetPasswordSchema", () => {
    it("accepts a valid reset token and password", () => {
      const result = resetPasswordSchema.safeParse({
        token: "a".repeat(64),
        newPassword: "Long-Unique-Passphrase-2026",
        confirmPassword: "Long-Unique-Passphrase-2026"
      });

      expect(result.success).toBe(true);
    });

    it("rejects tokens that are not 64 hexadecimal characters", () => {
      const result = resetPasswordSchema.safeParse({
        token: "invalid-token",
        newPassword: "Long-Unique-Passphrase-2026",
        confirmPassword: "Long-Unique-Passphrase-2026"
      });

      expect(result.success).toBe(false);
    });
  });

  describe("changePasswordSchema", () => {
    it("accepts valid current and new passwords", () => {
      const result = changePasswordSchema.safeParse({
        currentPassword: "oldpassword123",
        newPassword: "Long-Unique-Passphrase-2026",
        confirmNewPassword: "Long-Unique-Passphrase-2026"
      });

      expect(result.success).toBe(true);
    });

    it("rejects a new password shorter than fifteen characters", () => {
      const result = changePasswordSchema.safeParse({
        currentPassword: "oldpassword123",
        newPassword: "short",
        confirmNewPassword: "short"
      });

      expect(result.success).toBe(false);
    });

    it("rejects a mismatched password confirmation", () => {
      const result = changePasswordSchema.safeParse({
        currentPassword: "oldpassword123",
        newPassword: "Long-Unique-Passphrase-2026",
        confirmNewPassword: "Different-Unique-Passphrase-2026"
      });
      expect(result.success).toBe(false);
    });
  });
});
