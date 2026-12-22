import { z } from "zod";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const certificateRecordSchema = z
  .object({
    id: objectIdSchema,
    _id: objectIdSchema.optional(),
    organizationName: z.string().trim().min(1),
    recipientName: z.string().trim().min(1),
    recipientPublicName: z.string().trim().min(1).optional(),
    courseTitle: z.string().trim().min(1),
    number: z.string().trim().min(1),
    // Older demo certificates used 24 uppercase hex characters. Preserve their
    // public links while accepting the canonical 40-character issuance format.
    verificationRef: z.string().regex(/^(?:[a-f0-9]{40}|[A-F0-9]{24})$/),
    issuedAt: z.string().min(1),
    status: z.enum(["issued", "revoked"]),
    revokedAt: z.string().min(1).nullable().optional(),
    revocationReason: z.string().nullable().optional()
  })
  .passthrough();

export const certificateListFiltersSchema = z
  .object({
    organizationId: objectIdSchema,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    courseId: objectIdSchema.optional(),
    status: z.enum(["issued", "revoked"]).optional()
  })
  .strict();

export const issueCertificateInputSchema = z
  .object({
    organizationId: objectIdSchema,
    courseId: objectIdSchema,
    traineeId: objectIdSchema.optional()
  })
  .strict();

export const revokeCertificateInputSchema = z
  .object({
    organizationId: objectIdSchema,
    certificateId: objectIdSchema,
    reason: z.string().trim().min(10).max(1000)
  })
  .strict();

export const certificateVerificationSchema = z
  .object({
    number: z.string().trim().min(1),
    recipientPublicName: z.string().trim().min(1),
    courseTitle: z.string().trim().min(1),
    organizationName: z.string().trim().min(1),
    issuedAt: z.string().min(1),
    status: z.enum(["issued", "revoked"]),
    revokedAt: z.string().min(1).nullable().optional()
  })
  .passthrough();

export const certificatePaginationSchema = z
  .object({
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative()
  })
  .passthrough();
