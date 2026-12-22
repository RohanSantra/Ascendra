import { z } from "zod";

/** MongoDB ObjectId format used by notification and resource references. */
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

/** Notification lifecycle states supported by the backend. */
export const NOTIFICATION_STATUSES = ["unread", "read", "archived"];

/** Notification event categories supported by the backend. */
export const NOTIFICATION_TYPES = [
  "announcement_published",
  "course_assigned",
  "enrollment_updated",
  "assessment_available",
  "assessment_evaluated",
  "general"
];

/** Resource categories supported by the backend notification model. */
export const NOTIFICATION_RESOURCE_TYPES = [
  "announcement",
  "course",
  "enrollment",
  "assessment",
  "assessment_attempt",
  "other"
];

/** Delivery channels supported by the backend notification model. */
export const NOTIFICATION_CHANNELS = ["in_app", "email", "push"];

/** Validates notification identifiers and organization context. */
export const notificationIdentifierSchema = z
  .object({
    organizationId: objectIdSchema.nullish(),
    notificationId: objectIdSchema
  })
  .strict();

/** Validates filters accepted by GET /notifications. */
export const notificationFiltersSchema = z
  .object({
    organizationId: objectIdSchema.nullish(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(NOTIFICATION_STATUSES).optional(),
    type: z.enum(NOTIFICATION_TYPES).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

/**
 * Validates an optional linked resource.
 *
 * The backend stores resource references as MongoDB ObjectIds.
 * Both the resource object and its individual reference fields
 * may be null because notifications do not always link to a resource.
 */
const notificationResourceSchema = z
  .object({
    type: z.enum(NOTIFICATION_RESOURCE_TYPES).nullable().optional(),
    id: objectIdSchema.nullable().optional()
  })
  .strict();

/**
 * Validates the stable notification fields returned by the backend.
 *
 * Actor may be a populated user object or an ObjectId reference.
 * Metadata remains flexible for future event-specific information.
 */
export const notificationRecordSchema = z
  .object({
    id: objectIdSchema,
    _id: objectIdSchema.optional(),

    org: z.unknown(),
    recipient: z.unknown(),
    actor: z.unknown().nullable(),

    type: z.enum(NOTIFICATION_TYPES),
    title: z.string().min(1).max(200),
    message: z.string().min(1).max(1000),

    resource: notificationResourceSchema.nullable().optional(),

    channels: z.array(z.enum(NOTIFICATION_CHANNELS)),

    status: z.enum(NOTIFICATION_STATUSES),

    readAt: z.string().datetime({ offset: true }).nullable(),
    expiresAt: z.string().datetime({ offset: true }).nullable(),

    metadata: z.unknown().nullable(),

    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true })
  })
  .passthrough();

/** Validates the result returned by PATCH /notifications/read-all. */
export const markAllNotificationsReadResultSchema = z
  .object({
    matchedCount: z.number().int().nonnegative(),
    modifiedCount: z.number().int().nonnegative()
  })
  .strict();
