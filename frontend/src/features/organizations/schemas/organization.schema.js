import { z } from "zod";

/** Validates MongoDB ObjectId values returned by the backend. */
export const organizationObjectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid organization identifier.");

const dateTimeSchema = z.string().datetime({ offset: true });

/**
 * Converts empty optional form values to undefined.
 * The backend accepts omitted optional application fields.
 */
const optionalText = (schema) =>
  z.preprocess(
    (value) => (typeof value === "string" && !value.trim() ? undefined : value),
    schema.optional()
  );

const organizationLogoMimeTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp"
]);

const organizationLogoMetadataSchema = z
  .object({
    intentId: organizationObjectIdSchema,
    publicId: z.string().uuid(),
    resourceType: z.literal("image"),
    originalName: z.string().trim().min(1).max(255),
    mimeType: organizationLogoMimeTypeSchema,
    size: z
      .number()
      .int()
      .min(1)
      .max(5 * 1024 * 1024)
  })
  .strict();

/** Validates organization discovery and pending-application filters. */
export const organizationListingQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).optional()
  })
  .strict();

export const platformOrganizationListingQuerySchema =
  organizationListingQuerySchema
    .extend({
      status: z.preprocess(
        (value) => (value === "" ? undefined : value),
        z
          .enum(["pending", "active", "rejected", "suspended", "deactivated"])
          .optional()
      )
    })
    .strict();

/** Exact pending-application selection for links from the platform directory. */
export const pendingOrganizationListingQuerySchema =
  organizationListingQuerySchema
    .extend({
      applicationId: organizationObjectIdSchema.optional()
    })
    .strict();

/** Validates an organization application request body. */
export const organizationApplicationSchema = z
  .object({
    name: z.string().trim().min(2).max(150),

    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(160)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

    logo: organizationLogoMetadataSchema,

    description: optionalText(z.string().trim().max(2000)),

    contactEmail: optionalText(
      z.string().trim().toLowerCase().email().max(254)
    ),

    contactPhone: optionalText(z.string().trim().min(7).max(20)),

    address: optionalText(z.string().trim().max(1000))
  })
  .strict();

/** Validates editable fields for a rejected application resubmission. */
export const organizationApplicationResubmissionSchema =
  organizationApplicationSchema.omit({ logo: true });

/** Validates rejection, suspension and reactivation request bodies. */
export const organizationReasonSchema = z
  .object({
    reason: z.string().trim().min(3).max(500)
  })
  .strict();

/** Organization lifecycle states defined by the backend model. */
export const ORGANIZATION_STATUSES = [
  "pending",
  "active",
  "rejected",
  "suspended",
  "deactivated"
];

/**
 * Common organization fields used by the frontend.
 *
 * Discovery and pending-application endpoints return different projections.
 * Use their dedicated schemas below when validating those responses.
 */
export const organizationRecordSchema = z
  .object({
    id: organizationObjectIdSchema,
    _id: organizationObjectIdSchema.optional(),

    name: z.string().min(2).max(150),
    slug: z.string().min(1).max(160),

    description: z.string().max(2000).optional(),
    contactEmail: z.string().email().max(254).optional(),
    contactPhone: z.string().min(7).max(20).optional(),
    address: z.string().max(1000).optional(),

    status: z.enum(ORGANIZATION_STATUSES).optional(),

    createdBy: z.unknown().optional(),

    statusChangedAt: dateTimeSchema.nullable().optional(),
    statusChangeReason: z.string().max(500).nullable().optional(),

    createdAt: dateTimeSchema.optional(),
    updatedAt: dateTimeSchema.optional()
  })
  .passthrough();

/**
 * Validates the compact organization projection returned by
 * GET /organizations.
 */
export const discoverableOrganizationSchema = z
  .object({
    id: organizationObjectIdSchema,
    _id: organizationObjectIdSchema.optional(),
    name: z.string().min(2).max(150),
    slug: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    createdAt: dateTimeSchema
  })
  .passthrough();

/**
 * Validates the organization projection returned by
 * GET /organizations/applications/pending.
 */
export const pendingOrganizationApplicationSchema = z
  .object({
    id: organizationObjectIdSchema,
    _id: organizationObjectIdSchema.optional(),
    name: z.string().min(2).max(150),
    slug: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    contactEmail: z.string().email().max(254).optional(),
    contactPhone: z.string().min(7).max(20).optional(),
    address: z.string().max(1000).optional(),
    createdBy: z.unknown(),
    status: z.literal("pending"),
    createdAt: dateTimeSchema
  })
  .passthrough();

/** Validates membership projections returned by application decisions. */
export const organizationApplicationMembershipSchema = z
  .object({
    id: organizationObjectIdSchema,
    _id: organizationObjectIdSchema.optional(),

    user: z.unknown().optional(),

    role: z.enum(["admin", "trainer", "trainee"]),
    status: z.enum(["pending", "approved", "rejected", "suspended"]),

    joinedAt: dateTimeSchema.optional(),
    rejectedAt: dateTimeSchema.optional(),
    rejectionReason: z.string().optional()
  })
  .passthrough();

/** Validates pagination metadata returned through ApiResponse.meta. */
export const organizationPaginationSchema = z
  .object({
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative()
  })
  .passthrough();

/** Validates POST /organizations/applications response data. */
const organizationLogoResponseSchema = z
  .object({
    url: z.string().url(),
    originalName: z.string().min(1).max(255),
    mimeType: organizationLogoMimeTypeSchema,
    size: z
      .number()
      .int()
      .min(1)
      .max(5 * 1024 * 1024),
    uploadedAt: dateTimeSchema
  })
  .strict();

const organizationApplicationReviewEntrySchema = z
  .object({
    id: organizationObjectIdSchema,
    action: z.enum(["submitted", "resubmitted", "approved", "rejected"]),
    reason: z.string().max(500).nullable(),
    occurredAt: dateTimeSchema,
    actor: z
      .object({
        id: organizationObjectIdSchema,
        name: z.string()
      })
      .strict()
      .nullable()
  })
  .strict();

export const organizationApplicationResponseSchema = z
  .object({
    organization: z
      .object({
        id: organizationObjectIdSchema,
        name: z.string().min(2).max(150),
        slug: z.string().min(1).max(160),
        logo: organizationLogoResponseSchema,
        status: z.literal("pending"),
        createdAt: dateTimeSchema,
        reviewHistory: z
          .array(organizationApplicationReviewEntrySchema)
          .optional()
      })
      .strict(),

    membership: z
      .object({
        id: organizationObjectIdSchema,
        role: z.literal("admin"),
        status: z.literal("pending")
      })
      .strict()
  })
  .strict();

/** Validates GET /organizations/applications/:id for its applicant. */
export const organizationApplicationDetailsResponseSchema = z
  .object({
    organization: z
      .object({
        id: organizationObjectIdSchema,
        name: z.string().min(2).max(150),
        slug: z.string().min(1).max(160),
        description: z.string().max(2000).optional(),
        contactEmail: z.string().email().max(254).optional(),
        contactPhone: z.string().min(7).max(20).optional(),
        address: z.string().max(1000).optional(),
        logo: organizationLogoResponseSchema.nullable(),
        status: z.enum(ORGANIZATION_STATUSES),
        statusChangedAt: dateTimeSchema.nullable().optional(),
        statusChangeReason: z.string().max(500).nullable().optional(),
        createdAt: dateTimeSchema,
        reviewHistory: z.array(organizationApplicationReviewEntrySchema)
      })
      .strict(),
    membership: z
      .object({
        id: organizationObjectIdSchema,
        role: z.literal("admin"),
        status: z.enum(["pending", "approved", "rejected", "suspended"]),
        rejectionReason: z.string().nullable(),
        requestedAt: dateTimeSchema.nullable()
      })
      .strict()
  })
  .strict();

/** Validates organization approval and rejection response data. */
export const organizationApplicationDecisionResponseSchema = z
  .object({
    organization: z
      .object({
        id: organizationObjectIdSchema,
        name: z.string().min(2).max(150),
        slug: z.string().min(1).max(160),
        status: z.enum(["active", "rejected"]),
        statusChangedAt: dateTimeSchema,
        statusChangeReason: z.string().max(500).optional()
      })
      .strict(),

    membership: organizationApplicationMembershipSchema
  })
  .strict();

/** Validates suspension and reactivation response data. */
export const organizationLifecycleResponseSchema = z
  .object({
    id: organizationObjectIdSchema,
    name: z.string().min(2).max(150),
    slug: z.string().min(1).max(160),
    status: z.enum(["active", "suspended"]),
    statusChangedAt: dateTimeSchema,
    statusChangeReason: z.string().max(500).nullable()
  })
  .strict();
