import { z } from "zod";

/** Validates MongoDB ObjectId values. */
export const membershipObjectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid membership identifier.");

const dateTimeSchema = z.string().datetime({ offset: true });

/** Validates a request to join an organization. */
export const membershipRequestSchema = z
  .object({
    orgId: membershipObjectIdSchema,
    role: z.enum(["trainer", "trainee"])
  })
  .strict();

/** Validates pagination for pending membership requests. */
export const pendingMembershipQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .strict();

/** Validates the reason required when an administrator rejects a request. */
export const rejectMembershipSchema = z
  .object({
    reason: z.string().trim().min(3).max(1000)
  })
  .strict();

/** Membership roles supported by the backend. */
export const MEMBERSHIP_ROLES = ["admin", "trainer", "trainee"];

/** Membership lifecycle states supported by the backend. */
export const MEMBERSHIP_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "suspended"
];

export const organizationMembersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum([...MEMBERSHIP_STATUSES, "ended"]).default("approved"),
    role: z.enum(MEMBERSHIP_ROLES).optional(),
    search: z.string().trim().max(100).optional()
  })
  .strict();

/** Organization states included in the user's membership summary. */
const organizationStatusSchema = z.enum([
  "pending",
  "active",
  "rejected",
  "suspended",
  "deactivated"
]);

const organizationLogoSchema = z
  .object({
    url: z.string().url(),
    originalName: z.string().min(1).max(255),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    size: z
      .number()
      .int()
      .min(1)
      .max(5 * 1024 * 1024),
    uploadedAt: dateTimeSchema
  })
  .strict();

/**
 * Validates the populated organization projection returned by
 * GET /memberships/me.
 */
const membershipOrganizationSchema = z
  .object({
    id: membershipObjectIdSchema,
    name: z.string(),
    slug: z.string(),
    description: z.string().nullable(),
    logo: organizationLogoSchema.nullable().optional(),
    status: organizationStatusSchema
  })
  .strict();

/**
 * Validates one membership summary returned by GET /memberships/me.
 *
 * This is intentionally separate from the full mutation representation.
 */
export const myMembershipRecordSchema = z
  .object({
    id: membershipObjectIdSchema,
    role: z.enum(MEMBERSHIP_ROLES),
    status: z.enum(MEMBERSHIP_STATUSES),
    joinedAt: dateTimeSchema.nullable(),
    requestedAt: dateTimeSchema,
    rejectionReason: z.string().nullable(),
    endedAt: dateTimeSchema.nullable(),
    endedBy: membershipObjectIdSchema.nullable(),
    endReason: z.string().nullable(),
    organization: membershipOrganizationSchema.nullable()
  })
  .strict();

/** Validates the populated user projection in pending membership records. */
const membershipApplicantSchema = z
  .object({
    id: membershipObjectIdSchema,
    firstName: z.string(),
    lastName: z.string(),
    email: z.string().email(),
    phone: z.string().nullable()
  })
  .strict();

/**
 * Validates one item returned by GET /memberships/pending.
 */
export const pendingMembershipRecordSchema = z
  .object({
    id: membershipObjectIdSchema,
    role: z.enum(["trainer", "trainee"]),
    status: z.literal("pending"),
    createdAt: dateTimeSchema,
    user: membershipApplicantSchema.nullable()
  })
  .strict();

export const organizationMemberRecordSchema = z
  .object({
    id: membershipObjectIdSchema,
    role: z.enum(MEMBERSHIP_ROLES),
    status: z.enum(MEMBERSHIP_STATUSES),
    joinedAt: dateTimeSchema.nullable(),
    endedAt: dateTimeSchema.nullable().optional(),
    createdAt: dateTimeSchema,
    user: membershipApplicantSchema.nullable()
  })
  .strict();

/**
 * Validates the serialized membership returned by request, approval,
 * rejection and suspension operations.
 *
 * The backend service serializes ObjectId references as strings and
 * MongoDB Date values as ISO timestamps in the JSON response.
 */
export const membershipMutationRecordSchema = z
  .object({
    id: membershipObjectIdSchema,
    orgId: membershipObjectIdSchema,
    userId: membershipObjectIdSchema,

    role: z.enum(MEMBERSHIP_ROLES),
    status: z.enum(MEMBERSHIP_STATUSES),

    joinedAt: dateTimeSchema.nullable(),

    approvedBy: membershipObjectIdSchema.nullable(),
    approvedAt: dateTimeSchema.nullable(),

    rejectedBy: membershipObjectIdSchema.nullable(),
    rejectedAt: dateTimeSchema.nullable(),
    rejectionReason: z.string().nullable(),

    suspendedBy: membershipObjectIdSchema.nullable(),
    suspendedAt: dateTimeSchema.nullable(),
    endedBy: membershipObjectIdSchema.nullable(),
    endedAt: dateTimeSchema.nullable(),
    endReason: z.string().nullable(),

    createdAt: dateTimeSchema,
    updatedAt: dateTimeSchema
  })
  .strict();

/** Validates pagination returned by GET /memberships/pending. */
export const pendingMembershipPaginationSchema = z
  .object({
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative()
  })
  .strict();

export const organizationMembersPaginationSchema =
  pendingMembershipPaginationSchema;
