import { z } from "zod";

/** Audience values supported by the backend announcement model. */
export const ANNOUNCEMENT_AUDIENCES = ["everyone", "trainers", "trainees"];

/** Lifecycle states supported by the backend. */
export const ANNOUNCEMENT_STATUSES = ["draft", "published", "archived"];

/** Fields the backend permits for announcement sorting. */
export const ANNOUNCEMENT_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "publishedAt",
  "title"
];

const titleSchema = z.string().trim().min(3).max(200);
const messageSchema = z.string().trim().min(1).max(5000);

/**
 * Validates announcement creation.
 * The backend creates new announcements as drafts.
 */
export const createAnnouncementSchema = z
  .object({
    title: titleSchema,
    message: messageSchema,
    audience: z.enum(ANNOUNCEMENT_AUDIENCES).default("everyone")
  })
  .strict();

/**
 * Validates partial updates to an existing draft.
 * Published and archived announcements cannot be edited.
 */
export const updateAnnouncementSchema = z
  .object({
    title: titleSchema.optional(),
    message: messageSchema.optional(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES).optional()
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one announcement field must be provided."
  );

/** Validates announcement list filters and pagination. */
export const announcementFiltersSchema = z
  .object({
    organizationId: z.string().min(1),
    status: z.enum(ANNOUNCEMENT_STATUSES).optional(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(ANNOUNCEMENT_SORT_FIELDS).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

/** Validates identifiers used by announcement detail and mutations. */
export const announcementIdentifierSchema = z
  .object({
    organizationId: z.string().min(1),
    announcementId: z.string().regex(/^[0-9a-fA-F]{24}$/)
  })
  .strict();

/** Validates an announcement record returned by the API. */
export const announcementRecordSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    title: z.string(),
    message: z.string(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES),
    status: z.enum(ANNOUNCEMENT_STATUSES),
    publishedAt: z.string().nullable().optional(),
    expiresAt: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
    createdBy: z.unknown().optional(),
    updatedBy: z.unknown().nullable().optional()
  })
  .passthrough();
