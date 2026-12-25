/**
 * @file auth.validation.js
 * @module auth/auth.validation.js
 * @description Defines request shapes, limits and defaults for account registration, authentication and session renewal.
 */

import { z } from "zod";

const newPasswordSchema = z
    .string()
    .min(15, "Password must contain at least 15 characters.")
    .max(128)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes."
    });

/**
 * @name registerSchema
 * @description Validates global user account registration details.
 */
export const registerSchema = z.object({
    body: z
        .object({
            firstName: z.string().trim().min(2).max(60),
            lastName: z.string().trim().min(1).max(60),
            email: z
                .string()
                .trim()
                .email()
                .max(254)
                .transform((value) => value.toLowerCase()),
            password: newPasswordSchema,
            phone: z.string().trim().max(20).optional()
        })
        .strict()
});

/** Public first step: collect account identity details without sending or storing a password. */
export const beginRegistrationSchema = z.object({
    body: z
        .object({
            firstName: z.string().trim().min(2).max(60),
            lastName: z.string().trim().min(1).max(60),
            email: z
                .string()
                .trim()
                .email()
                .max(254)
                .transform((value) => value.toLowerCase()),
            phone: z.string().trim().max(20).optional(),
            captchaToken: z.string().trim().min(1).max(4096).optional()
        })
        .strict()
});

/** Confirms the email OTP and creates the account using the password chosen at verification time. */
export const verifyRegistrationSchema = z.object({
    body: z
        .object({
            challengeId: z.string().regex(/^[a-f0-9]{64}$/i),
            email: z
                .string()
                .trim()
                .email()
                .max(254)
                .transform((value) => value.toLowerCase()),
            code: z.string().regex(/^\d{6}$/),
            firstName: z.string().trim().min(2).max(60).optional(),
            lastName: z.string().trim().min(1).max(60).optional(),
            password: newPasswordSchema.optional(),
            phone: z.string().trim().max(20).optional()
        })
        .strict()
});

/** Validates a bounded resend request using only the opaque challenge identifier. */
export const resendRegistrationCodeSchema = z.object({
    body: z
        .object({
            challengeId: z.string().regex(/^[a-f0-9]{64}$/i)
        })
        .strict()
});

/** Validates the Google-signed credential and the v2 CAPTCHA response. */
export const googleLoginSchema = z.object({
    body: z
        .object({
            credential: z.string().trim().min(100).max(8192),
            captchaToken: z.string().trim().min(1).max(4096).optional()
        })
        .strict()
});

/**
 * Login request validation.
 *
 * @name loginSchema
 */
export const loginSchema = z.object({
    body: z
        .object({
            email: z
                .string()
                .trim()
                .email()
                .max(254)
                .transform((value) => value.toLowerCase()),
            password: z.string().min(1).max(128),
            captchaToken: z.string().trim().min(1).max(4096).optional()
        })
        .strict()
});

/**
 * Refresh-token request validation.
 *
 * @name refreshTokenSchema
 */
export const refreshTokenSchema = z.object({
    body: z.object({}).strict()
});

/**
 * Change-password request validation.
 *
 * @name changePasswordSchema
 */
export const passwordChangeCodeRequestSchema = z.object({
    body: z.object({}).strict()
});

export const passwordChangeCodeSchema = z.object({
    body: z
        .object({
            code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.")
        })
        .strict()
});

export const changePasswordSchema = z.object({
    body: z
        .object({
            currentPassword: z.string().min(1).max(128),
            newPassword: newPasswordSchema
        })
        .strict()
});

/**
 * Forgot-password request validation.
 *
 * @name forgotPasswordSchema
 */
export const forgotPasswordSchema = z.object({
    body: z
        .object({
            email: z
                .string()
                .trim()
                .email()
                .max(254)
                .transform((value) => value.toLowerCase()),
            captchaToken: z.string().trim().min(1).max(4096).optional()
        })
        .strict()
});

/**
 * Reset-password request validation.
 *
 * @name resetPasswordSchema
 */
export const resetPasswordSchema = z.object({
    body: z
        .object({
            token: z.string().regex(/^[a-f0-9]{64}$/i),
            newPassword: newPasswordSchema
        })
        .strict()
});
