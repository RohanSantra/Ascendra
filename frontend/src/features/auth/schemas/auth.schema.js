import { z } from "zod";

/**
 * Shared email validation.
 *
 * The backend trims and lowercases email addresses before processing them.
 */
const emailSchema = z
  .string()
  .trim()
  .min(1, "Email address is required.")
  .email("Enter a valid email address.")
  .max(254, "Email address is too long.")
  .transform((value) => value.toLowerCase());

const newPasswordSchema = z
  .string()
  .min(15, "Use at least 15 characters for a stronger password.")
  .max(72, "Password must not exceed 72 characters.")
  .refine((value) => new TextEncoder().encode(value).length <= 72, {
    message: "Password must not exceed 72 UTF-8 bytes."
  });

/**
 * Sign-in validation.
 */
export const signInSchema = z
  .object({
    email: emailSchema,

    password: z
      .string()
      .min(1, "Password is required.")
      .max(128, "Password must not exceed 128 characters."),

    captchaToken: z.string().min(1).max(4096).optional()
  })
  .strict();

/**
 * Account registration validation.
 *
 * Password complexity beyond the backend's length requirements is
 * deliberately not invented here.
 */
const registrationDetailsShape = {
  firstName: z
    .string()
    .trim()
    .min(2, "First name must contain at least 2 characters.")
    .max(60, "First name must not exceed 60 characters."),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required.")
    .max(60, "Last name must not exceed 60 characters."),
  email: emailSchema,
  captchaToken: z.string().min(1).max(4096).optional(),
  phone: z
    .string()
    .trim()
    .max(20, "Phone number must not exceed 20 characters.")
    .optional()
    .or(z.literal(""))
};

export const registerRequestSchema = z
  .object(registrationDetailsShape)
  .strict();

export const registerSchema = z
  .object({
    ...registrationDetailsShape,
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password.")
  })
  .strict()
  .refine(({ password, confirmPassword }) => password === confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

export const verifyRegistrationSchema = z
  .object({
    challengeId: z.string().regex(/^[a-fA-F0-9]{64}$/),
    email: emailSchema,
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
    firstName: z.string().trim().min(2).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    password: newPasswordSchema.optional(),
    phone: z.string().trim().max(20).optional().or(z.literal(""))
  })
  .strict();

export const googleLoginSchema = z
  .object({
    credential: z.string().min(100).max(8192),
    captchaToken: z.string().min(1).max(4096).optional()
  })
  .strict();

/**
 * Forgot-password validation.
 */
export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
    captchaToken: z.string().min(1).max(4096).optional()
  })
  .strict();

/**
 * Password-reset validation.
 */
export const passwordResetTokenSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{64}$/, "The password reset token is invalid.");

export const resetPasswordSchema = z
  .object({
    token: passwordResetTokenSchema,

    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password.")
  })
  .strict()
  .refine(
    ({ newPassword, confirmPassword }) => newPassword === confirmPassword,
    {
      message: "Passwords do not match.",
      path: ["confirmPassword"]
    }
  );

/**
 * Change-password validation.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required.")
      .max(128, "Current password must not exceed 128 characters."),

    newPassword: newPasswordSchema,
    confirmNewPassword: z.string().min(1, "Confirm your new password.")
  })
  .strict()
  .refine(
    ({ newPassword, confirmNewPassword }) => newPassword === confirmNewPassword,
    {
      message: "Passwords do not match.",
      path: ["confirmNewPassword"]
    }
  )
  .refine(
    ({ currentPassword, newPassword }) => currentPassword !== newPassword,
    {
      message: "New password must be different from the current password.",
      path: ["newPassword"]
    }
  );
