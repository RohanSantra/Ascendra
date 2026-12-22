import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must contain at least 2 characters.")
  .max(120, "Name cannot exceed 120 characters.");

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(140)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const descriptionSchema = z.string().trim().max(1500).optional();
const categorySchema = z.string().trim().max(100).optional();
const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const skillIdSchema = objectIdSchema;
const dateTimeSchema = z.string().datetime();

const competencyIdsSchema = z
  .array(objectIdSchema)
  .max(50)
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Duplicate competencies are not allowed."
  );

/** Form contract for creating a skill; an empty slug asks the backend to generate it. */
export const skillFormSchema = z
  .object({
    name: nameSchema,
    slug: slugSchema.optional().or(z.literal("")),
    description: descriptionSchema,
    category: categorySchema,
    competencies: competencyIdsSchema
  })
  .strict();

export const createSkillPayloadSchema = z
  .object({
    name: nameSchema,
    slug: slugSchema.optional(),
    description: descriptionSchema,
    category: categorySchema,
    competencies: competencyIdsSchema.optional().default([])
  })
  .strict();

/** PATCH contract matching the backend's partial skill update validator. */
export const skillUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    slug: slugSchema.optional(),
    description: descriptionSchema,
    category: categorySchema,
    competencies: competencyIdsSchema.optional()
  })
  .strict()
  .refine(
    (values) => Object.keys(values).length > 0,
    "Provide at least one skill field."
  );

export const skillListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).optional(),
    category: z.string().trim().max(100).optional(),
    competencyId: objectIdSchema.optional(),
    status: z.enum(["active", "archived", "all"]).default("active")
  })
  .strict();

/** Validates the public skill DTO serialized by the backend. */
export const skillResponseSchema = z.object({
  id: objectIdSchema,
  org: objectIdSchema,
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  competencies: z.array(objectIdSchema),
  status: z.enum(["active", "archived"]),
  createdBy: objectIdSchema,
  updatedBy: objectIdSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
});

export const skillPaginationSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative()
});

export const skillsResultSchema = z.object({
  items: z.array(skillResponseSchema),
  pagination: skillPaginationSchema
});
