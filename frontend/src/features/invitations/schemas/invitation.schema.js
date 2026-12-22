import { z } from "zod";

/**
 * Validates invitation listing filters and pagination.
 */
export const listOrganizationInvitationsQuerySchema = z
  .object({
    status: z.enum(["pending", "accepted", "revoked", "expired"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .strict();

/**
 * Validates administrator-created organization invitations.
 */
export const createInvitationSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254, "Email address cannot exceed 254 characters.")
      .toLowerCase(),

    role: z.enum(["trainer", "trainee"], {
      message: "Select a valid invitation role."
    }),

    expiresInDays: z.coerce
      .number()
      .int("Expiry must be a whole number of days.")
      .min(1, "Invitation must remain valid for at least 1 day.")
      .max(30, "Invitation cannot remain valid for more than 30 days.")
      .default(7)
  })
  .strict();

/**
 * Validates the invitation token received from the email link.
 */
export const acceptInvitationSchema = z
  .object({
    token: z
      .string()
      .regex(/^[a-f0-9]{64}$/i, "The invitation token is invalid.")
  })
  .strict();
